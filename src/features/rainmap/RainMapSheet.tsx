import { useQuery } from '@tanstack/react-query';
import { LocateFixed, Minus, Pause, Play, Plus, RotateCw, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { cellsIn, type MapTown } from '@shared/map-cells.ts';
import { RAIN_VIEW_KM, type RainReport, type RainResponse } from '@shared/rain-contract.ts';
import { useWeather } from '@/app/WeatherProvider.tsx';
import type { Analysis } from '@/core/insights/analyze.ts';
import { describeFailure } from '@/core/lib/http.ts';
import { fetchRainFrames, rainOver, type RainFrame } from '@/core/weather/radar.ts';
import { directionName, fetchRainGrid, fetchRainReports, gridFor, outlookText, project, RAIN_STEPS, readOutlook, reportText, type RainGrid } from '@/core/weather/rain.ts';
import { relativeFromNow } from '@/core/weather/time.ts';
import { unitLabel } from '@/core/weather/units.ts';
import { useNav } from '@/state/nav.ts';
import { Button } from '@/ui/Button.tsx';
import { Sheet } from '@/ui/Sheet.tsx';
import { drawRainMap, forecastField, frameTiles, RAIN_RAMP, readColors, rgba, SNOW_RAMP, TileStore, type MapColors, type Scene, type Town } from './drawRainMap.ts';
import { fromWorld, kmPerPixel, pan, toWorld, zoomAt, type View } from './mercator.ts';
import styles from './RainMapSheet.module.css';
import { appLocale, fill, inSentence, t } from '@/i18n/active.ts';
import { useLang, useT } from '@/i18n/react.ts';

const MILE_KM = 1.609344;
const START_ZOOM = 7.3;

/** Measured rain of the last two hours and the forecast for the next twelve, on one map. */
export function RainMapSheet({ onClose }: { onClose: () => void }) {
  const { analysis: a } = useWeather();
  const ask = useNav((s) => s.ask);
  const words = useT();
  const w = words.rainMap;
  return (
    <Sheet
      onClose={onClose}
      title={w.title}
      subtitle={a ? fill(w.subtitle, { place: a.place.name }) : undefined}
      footer={
        <Button variant="primary" block icon={<Sparkles />} onClick={() => ask(w.ask)}>
          {fill(words.sheets.ask, { question: w.ask })}
        </Button>
      }
    >
      {a ? <RainMapBody a={a} /> : <p className={styles.body}>{w.needsPlace}</p>}
    </Sheet>
  );
}

/** One stop of the time slider: a measured picture or a forecast hour. */
interface Stop {
  time: number;
  frame: RainFrame | null;
  step: number | null;
}

function RainMapBody({ a }: { a: Analysis }) {
  const { latitude, longitude } = a.place;
  const hour = Math.floor(a.now / 3600) * 3600;
  const quarter = Math.floor(a.now / 600);
  const area = gridFor(latitude, longitude);
  const words = useT();
  const w = words.rainMap;
  const grid = useQuery({
    queryKey: ['rain-grid', area.latitude, area.longitude, hour],
    queryFn: ({ signal }) => fetchRainGrid(latitude, longitude, hour + 60, signal),
    staleTime: 15 * 60_000,
    gcTime: 30 * 60_000,
    retry: 1,
  });
  const live = useQuery({
    queryKey: ['rain-reports', Math.round(latitude * 4) / 4, Math.round(longitude * 4) / 4],
    queryFn: ({ signal }) => fetchRainReports(latitude, longitude, signal),
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
    retry: 1,
  });
  const measured = useQuery({
    queryKey: ['rain-frames', area.latitude, area.longitude, quarter],
    queryFn: ({ signal }) => fetchRainFrames(latitude, longitude, signal),
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    meta: { persist: false },
  });

  const latest = measured.data?.[measured.data.length - 1] ?? null;
  const overhead = useQuery({
    queryKey: ['rain-overhead', latitude, longitude, latest?.time],
    queryFn: ({ signal }) => rainOver(latest as RainFrame, latitude, longitude, signal),
    enabled: latest?.kind === 'radar',
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    meta: { persist: false },
  });
  const seen = overhead.data ?? null;

  const { stops, nowIndex } = useMemo(() => {
    const frames = measured.data ?? [];
    const last = frames[frames.length - 1]?.time ?? 0;
    const past: Stop[] = frames.map((frame) => ({ time: frame.time, frame, step: null }));
    const hours = grid.data?.times ?? Array.from({ length: RAIN_STEPS }, (_, k) => hour + k * 3600);
    const ahead: Stop[] = hours.flatMap((time, step) => (time > last ? [{ time, frame: null, step }] : []));
    return { stops: [...past, ...ahead], nowIndex: past.length ? past.length - 1 : 0 };
  }, [measured.data, grid.data, hour]);

  const [chosen, setChosen] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const index = Math.min(chosen ?? nowIndex, stops.length - 1);
  const stop = stops[index] as Stop;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setChosen(index >= stops.length - 1 ? 0 : index + 1), index >= stops.length - 1 ? 1600 : stop.frame ? 420 : 760);
    const pause = () => document.hidden && setPlaying(false);
    document.addEventListener('visibilitychange', pause);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', pause);
    };
  }, [playing, index, stops.length, stop.frame]);

  const outlook = useMemo(() => (grid.data ? readOutlook(grid.data, a.place, RAIN_VIEW_KM, seen) : null), [grid.data, a.place, seen]);
  // Model hours are whole hours in UTC, so where the clock is offset by half an hour (India) they start at :30.
  const hourLabel = (time: number) => {
    const text = a.fmt.time(time);
    return /:00(?!\d)/.test(text) ? a.fmt.hour(time) : text;
  };
  const text = outlook && grid.data ? outlookText(outlook, grid.data.times, { distance: a.fmt.distance, hour: hourLabel }) : null;
  const reports = useMemo(() => nearbyReports(live.data ?? null, a.place), [live.data, a.place]);
  const clock = stop.frame ? a.fmt.time(stop.time) : hourLabel(stop.time);
  const stopLabel = fill(stop.frame ? (stop.frame.kind === 'radar' ? w.radarAt : w.satelliteAt) : w.forecastAt, { time: clock });
  const share = stops.length > 1 ? index / (stops.length - 1) : 0;
  const nowShare = stops.length > 1 ? nowIndex / (stops.length - 1) : 0;

  return (
    <>
      <div className={styles.summary} aria-live="polite">
        {grid.isPending ? (
          <p className={styles.headline}>{w.reading}</p>
        ) : grid.isError ? (
          <p className={styles.headline}>{w.failed}</p>
        ) : text ? (
          <>
            <p className={styles.headline}>{text.headline}</p>
            <p className={styles.detail}>{text.detail}</p>
          </>
        ) : null}
        <p className={styles.live}>{seen !== null ? (seen ? w.radarWet : w.radarDry) : describeLive(live.data ?? null, live.isPending, reports, a)}</p>
      </div>

      <MapView
        key={a.place.id}
        a={a}
        grid={grid.data ?? null}
        stop={stop}
        frames={playing ? (measured.data ?? []) : []}
        reports={Math.abs(index - nowIndex) <= 1 ? reports : []}
        stopLabel={stopLabel}
        busy={measured.isPending}
        label={text ? fill(w.mapLabel, { time: stopLabel, headline: text.headline, detail: text.detail }) : fill(w.mapAround, { place: a.place.name })}
      />

      <div className={styles.time}>
        <button type="button" className={styles.play} aria-label={playing ? w.pause : w.play} onClick={() => setPlaying((p) => !p)}>
          {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        </button>
        <div className={styles.slider} dir="ltr">
          <input
            type="range"
            min={0}
            max={stops.length - 1}
            step={1}
            value={index}
            aria-label={w.hourShown}
            style={{ ['--progress' as string]: `${share * 100}%` }}
            aria-valuetext={stopLabel}
            onChange={(e) => {
              setPlaying(false);
              setChosen(Number(e.target.value));
            }}
          />
          <div className={styles.ticks} aria-hidden="true">
            {nowIndex > 0 ? <span style={{ insetInlineStart: 0 }}>{a.fmt.time(stops[0]!.time)}</span> : null}
            <span className={styles.nowTick} style={{ insetInlineStart: `${nowShare * 100}%` }} data-start={nowIndex === 0 || undefined}>
              {words.common.now}
            </span>
            <span style={{ insetInlineEnd: 0 }}>{hourLabel(stops[stops.length - 1]!.time)}</span>
          </div>
        </div>
      </div>

      {grid.isError ? (
        <div className={styles.error}>
          <p>{describeFailure(grid.error)}</p>
          <Button icon={<RotateCw />} onClick={() => void grid.refetch()}>
            {w.retry}
          </Button>
        </div>
      ) : null}

      <Legend />

      {reports.length ? (
        <>
          <h3 className={styles.h3}>{w.airportsNow}</h3>
          <ul className={styles.reports}>
            {reports.slice(0, 6).map((r) => (
              <li key={r.id} className={styles.report}>
                <span className={styles.reportDot} data-kind={r.kind} aria-hidden="true" />
                <div>
                  <p className={styles.reportWhat}>{reportText(r)}</p>
                  <p className={styles.reportWhere}>
                    {fill(w.reportWhere, { airport: r.name, distance: a.fmt.distance(Math.max(1, Math.round(r.distanceKm)) * 1000), direction: directionName(r.bearing), ago: ago(a.now - r.observedAt) })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <p className={styles.note}>{w.note}</p>
      <p className={styles.note}>
        <a href="https://www.rainviewer.com/" target="_blank" rel="noopener noreferrer">
          RainViewer
        </a>{' '}
        ·{' '}
        <a href="https://www.eumetsat.int/" target="_blank" rel="noopener noreferrer">
          © EUMETSAT
        </a>{' '}
        ·{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
          Open-Meteo
        </a>{' '}
        · NASA GIBS ·{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
          © OpenStreetMap
        </a>
      </p>
    </>
  );
}

/* ---------------- The map ---------------- */

/** The town names around the view, from the build's own files; each piece is asked for once. */
const pieces = new Map<string, Promise<MapTown[]>>();
function townsOf(cell: string): Promise<MapTown[]> {
  let piece = pieces.get(cell);
  if (!piece) {
    piece = fetch(`/map/${cell}.json`)
      .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? (r.json() as Promise<MapTown[]>) : []))
      .catch(() => {
        pieces.delete(cell);
        return [];
      });
    pieces.set(cell, piece);
  }
  return piece;
}

const SCALES = [5, 10, 20, 50, 100, 200, 500, 1000];

function MapView({
  a,
  grid,
  stop,
  frames,
  reports,
  stopLabel,
  busy,
  label,
}: {
  a: Analysis;
  grid: RainGrid | null;
  stop: Stop;
  /** Pictures to fetch ahead while playing. */
  frames: RainFrame[];
  reports: NearbyReport[];
  stopLabel: string;
  busy: boolean;
  label: string;
}) {
  const { latitude, longitude } = a.place;
  const words = useT();
  const w = words.rainMap;
  const lang = useLang();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState<View>({ latitude, longitude, zoom: START_ZOOM });
  const [towns, setTowns] = useState<Town[]>([]);
  const [colors, setColors] = useState<MapColors | null>(null);
  const [tick, setTick] = useState(0);
  const [tiles] = useState(() => new TileStore());
  const previous = useRef<RainFrame | null>(null);

  // Tiles arrive one by one; the map is drawn again at most once per screen refresh, and only when something changed.
  useEffect(() => {
    let frame = 0;
    const close = tiles.open(() => {
      frame ||= window.requestAnimationFrame(() => {
        frame = 0;
        setTick((n) => n + 1);
      });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      close();
    };
  }, [tiles]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const box = el.getBoundingClientRect();
      setSize({ width: Math.round(box.width), height: Math.round(box.height) });
    };
    const theme = () => setColors(readColors(el));
    measure();
    theme();
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    const themeWatch = new MutationObserver(theme);
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      resize.disconnect();
      themeWatch.disconnect();
    };
  }, []);

  // Town names for the pieces in view, in the app's language where the catalogue has them.
  const cells = useMemo(() => {
    if (!size.width) return '';
    const c = toWorld(view.latitude, view.longitude, view.zoom);
    const nw = fromWorld(c.x - size.width / 2, c.y - size.height / 2, view.zoom);
    const se = fromWorld(c.x + size.width / 2, c.y + size.height / 2, view.zoom);
    return cellsIn(se.latitude, nw.longitude, nw.latitude, se.longitude < nw.longitude ? se.longitude + 360 : se.longitude)
      .slice(0, 12)
      .sort()
      .join(' ');
  }, [view, size]);
  useEffect(() => {
    if (!cells) return;
    let stale = false;
    void Promise.all(cells.split(' ').map(townsOf)).then((lists) => {
      if (stale) return;
      setTowns(
        lists
          .flat()
          .map(([name, lat, lon, population, names]) => ({ name: names?.[lang] ?? name, latitude: lat, longitude: lon, population }))
          .sort((p, q) => q.population - p.population),
      );
    });
    return () => {
      stale = true;
    };
  }, [cells, lang]);

  const field = useMemo(() => (grid && stop.step !== null ? forecastField(grid, stop.step) : null), [grid, stop.step]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !colors || size.width < 50) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const [pw, ph] = [Math.round(size.width * dpr), Math.round(size.height * dpr)];
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const miles = a.units.distance === 'mi';
    const unit = miles ? MILE_KM : 1;
    const most = (size.width * 0.3 * kmPerPixel(view)) / unit;
    const round = [...SCALES].reverse().find((n) => n <= most) ?? SCALES[0]!;
    const scene: Scene = {
      ...size,
      view,
      place: a.place,
      frame: stop.frame,
      previous: previous.current,
      grid,
      step: stop.step,
      field,
      reports,
      towns,
      scale: { km: round * unit, label: `${round} ${unitLabel(miles ? 'mi' : 'km')}` },
    };
    drawRainMap(ctx, scene, tiles, colors, dpr);
    if (stop.frame && tiles.settled(frameTiles(scene, stop.frame).map((s) => s.url))) previous.current = stop.frame;
    for (const frame of frames) for (const spot of frameTiles(scene, frame)) tiles.get(spot.url);
  }, [size, view, colors, grid, stop, field, reports, towns, frames, tiles, tick, a.place, a.units.distance]);

  /* Fingers, mouse, wheel and keys. */
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const lastTap = useRef(0);
  const at = (event: { clientX: number; clientY: number }) => {
    const box = wrapRef.current!.getBoundingClientRect();
    return { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 };
  };
  const onDown = (event: ReactPointerEvent) => {
    if (event.button) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    const p = at(event);
    if (!pointers.current.size) {
      const now = performance.now();
      if (now - lastTap.current < 300) setView((v) => zoomAt(v, v.zoom + 1, p.x, p.y));
      lastTap.current = now;
    }
    pointers.current.set(event.pointerId, p);
  };
  const onMove = (event: ReactPointerEvent) => {
    const before = pointers.current.get(event.pointerId);
    if (!before) return;
    const p = at(event);
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, p);
    if (!other) {
      setView((v) => pan(v, p.x - before.x, p.y - before.y));
      return;
    }
    const was = Math.hypot(before.x - other.x, before.y - other.y) || 1;
    const is = Math.hypot(p.x - other.x, p.y - other.y) || 1;
    setView((v) => zoomAt(pan(v, (p.x - before.x) / 2, (p.y - before.y) / 2), v.zoom + Math.log2(is / was), (p.x + other.x) / 2, (p.y + other.y) / 2));
  };
  const onUp = (event: ReactPointerEvent) => void pointers.current.delete(event.pointerId);
  const onKey = (event: KeyboardEvent) => {
    const step = 60;
    const moves: Record<string, () => View> = {
      ArrowLeft: () => pan(view, step, 0),
      ArrowRight: () => pan(view, -step, 0),
      ArrowUp: () => pan(view, 0, step),
      ArrowDown: () => pan(view, 0, -step),
      '+': () => zoomAt(view, view.zoom + 0.5),
      '=': () => zoomAt(view, view.zoom + 0.5),
      '-': () => zoomAt(view, view.zoom - 0.5),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    setView(move());
  };
  const onWheel = useCallback((event: WheelEvent) => {
    event.preventDefault();
    const p = at(event);
    setView((v) => zoomAt(v, v.zoom - Math.sign(event.deltaY) * Math.min(0.5, Math.abs(event.deltaY) / 240), p.x, p.y));
  }, []);
  useEffect(() => {
    const canvas = canvasRef.current;
    canvas?.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas?.removeEventListener('wheel', onWheel);
  }, [onWheel]);

  const moved = Math.abs(view.latitude - latitude) > 0.01 || Math.abs(view.longitude - longitude) > 0.01;
  return (
    <div ref={wrapRef} className={styles.map} dir="ltr">
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label={label}
        tabIndex={0}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
      />
      <span className={styles.when} data-kind={stop.frame ? 'measured' : 'forecast'}>
        {stopLabel}
      </span>
      <div className={styles.controls}>
        <button type="button" aria-label={w.zoomIn} onClick={() => setView((v) => zoomAt(v, v.zoom + 1))}>
          <Plus aria-hidden="true" />
        </button>
        <button type="button" aria-label={w.zoomOut} onClick={() => setView((v) => zoomAt(v, v.zoom - 1))}>
          <Minus aria-hidden="true" />
        </button>
        {moved ? (
          <button type="button" aria-label={fill(w.recentre, { place: a.place.name })} onClick={() => setView({ latitude, longitude, zoom: START_ZOOM })}>
            <LocateFixed aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {busy || !size.width ? <span className={styles.loading} aria-hidden="true" /> : null}
    </div>
  );
}

/* ---------------- Airport reports ---------------- */

interface NearbyReport extends RainReport {
  distanceKm: number;
  bearing: number;
}

/** Reports around the place, rain first, then nearest first. */
function nearbyReports(data: RainResponse | null, place: Analysis['place']): NearbyReport[] {
  if (!data) return [];
  return data.reports
    .map((r) => {
      const { x, y } = project(place, r);
      return { ...r, distanceKm: Math.hypot(x, y), bearing: ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360 };
    })
    .filter((r) => r.distanceKm <= RAIN_VIEW_KM * 1.4)
    .sort((p, q) => Number(p.kind === 'dry') - Number(q.kind === 'dry') || p.distanceKm - q.distanceKm);
}

/** "25 min ago", "2 hr. ago" in the active language. */
const ago = (seconds: number): string => relativeFromNow(0, Math.max(60, seconds) * 1000);

function describeLive(data: RainResponse | null, pending: boolean, reports: NearbyReport[], a: Analysis): string {
  const w = t().rainMap;
  if (pending) return w.checking;
  if (!data || !data.live) return w.liveUnavailable;
  if (!reports.length) return fill(w.noAirport, { distance: a.fmt.distance(RAIN_VIEW_KM * 1000) });
  const wet = reports.find((r) => r.kind !== 'dry');
  if (wet) return fill(w.liveWet, { report: inSentence(reportText(wet)), airport: wet.name, distance: a.fmt.distance(Math.max(1, Math.round(wet.distanceKm)) * 1000), direction: directionName(wet.bearing) });
  return reports.length === 1 ? fill(w.liveDryOne, { airport: reports[0]!.name }) : fill(w.liveDryMany, { count: new Intl.NumberFormat(appLocale()).format(reports.length) });
}

function Legend() {
  const w = useT().rainMap;
  const solid = (color: readonly number[]) => rgba([color[0]!, color[1]!, color[2]!, 1]);
  const swatch = (mm: number) => solid((RAIN_RAMP.find(([v]) => v >= mm) ?? RAIN_RAMP[RAIN_RAMP.length - 1]!)[1]);
  const items: { label: string; color: string }[] = [
    { label: w.light, color: swatch(0.5) },
    { label: w.moderate, color: swatch(4) },
    { label: w.heavy, color: swatch(8) },
    { label: w.veryHeavy, color: swatch(28) },
    { label: w.snow, color: solid(SNOW_RAMP[2]![1]) },
  ];
  return (
    <div className={styles.legend}>
      {items.map((item) => (
        <span key={item.label} style={{ ['--swatch' as string]: item.color }}>
          {item.label}
        </span>
      ))}
      <span className={styles.legendStorm}>{w.storm}</span>
      <span className={styles.legendWet}>{w.airportWet}</span>
      <span className={styles.legendDry}>{w.airportDry}</span>
    </div>
  );
}
