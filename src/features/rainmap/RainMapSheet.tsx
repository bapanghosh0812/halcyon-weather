import { useQuery, useQueryClient } from '@tanstack/react-query';
import { gridOrBackup } from './backup.ts';
import { Layers, LocateFixed, Maximize2, Minimize2, Minus, Plus, RotateCw, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { RAIN_VIEW_KM, type RainKind, type RainReport, type RainResponse } from '@shared/rain-contract.ts';
import { useWeather } from '@/app/WeatherProvider.tsx';
import type { Analysis } from '@/core/insights/analyze.ts';
import { describeFailure } from '@/core/lib/http.ts';
import { fetchRainFrames, mmOf, nearestRain, NEAREST_REACH_KM, rainCodeAt, SNOW_BIT, WET_CODE, type RainFrame } from '@/core/weather/radar.ts';
import { amountText, directionName, fetchRainGrid, fetchRainReports, GRID_SIZE, gridFor, isSnowCode, isThunderCode, outlookText, project, RAIN_STEPS, readOutlook, reportText, WIDE_STEP_DEG } from '@/core/weather/rain.ts';
import { relativeFromNow } from '@/core/weather/time.ts';
import { unitLabel } from '@/core/weather/units.ts';
import { useReducedMotion } from '@/hooks/useDevice.ts';
import { appLocale, fill, inSentence, t } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';
import { useNav } from '@/state/nav.ts';
import { Button } from '@/ui/Button.tsx';
import { Sheet } from '@/ui/Sheet.tsx';
import { atTime, fetchAirGrid } from './airGrid.ts';
import { CanvasMap } from './CanvasMap.tsx';
import { HEAT_RAMP, RAIN_RAMP, rampColor, rgba, SNOW_RAMP, STORM_MM, WIND_RAMP, type LayerId, type Ramp } from './field.ts';
import { canShowStreets, fetchStreets } from './loadStreets.ts';
import { ranges } from './range.ts';
import styles from './RainMapSheet.module.css';
import { SpotCard } from './SpotCard.tsx';
import type { Spot, StreetMap } from './streetMap.ts';
import { stopsOf, type Stop } from './stops.ts';
import { StreetMapView } from './StreetMapView.tsx';
import { Timeline } from './Timeline.tsx';

/** The rain around the place: measured in the last two hours and forecast for the next twelve, on a street map. */
export function RainMapSheet({ onClose }: { onClose: () => void }) {
  const { analysis: a } = useWeather();
  const w = useT().rainMap;
  return (
    <Sheet
      onClose={onClose}
      title={w.title}
      subtitle={a?.place.name}
    >
      {a ? <RainMapBody key={a.place.id} a={a} /> : <p className={styles.body}>{w.needsPlace}</p>}
    </Sheet>
  );
}

/** Beyond this reach the wider forecast grid is worth its request. */
const WIDE_FROM_KM = 95;
const MEASURED_MS = 380;
const FORECAST_MS = 850;
/** A short rest on "now" and before the loop starts again. */
const HOLD_MS = 1600;
const savesData = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;
const coarsePointer = () => window.matchMedia('(pointer: coarse)').matches;

function RainMapBody({ a }: { a: Analysis }) {
  const { latitude, longitude } = a.place;
  const client = useQueryClient();
  const hour = Math.floor(a.now / 3600) * 3600;
  const area = gridFor(latitude, longitude);
  const ask = useNav((s) => s.ask);
  const words = useT();
  const w = words.rainMap;
  const calm = useReducedMotion();
  const miles = a.units.distance === 'mi';
  const choices = ranges(miles, unitLabel(a.units.distance));

  const [streets, setStreets] = useState(canShowStreets);
  const [map, setMap] = useState<StreetMap | null>(null);
  const [view, setView] = useState({ reachKm: choices[0]!.km, home: true });
  /** For the simple map: a new object sends it back to the place. */
  const [range, setRange] = useState({ km: choices[0]!.km });
  const [layer, setLayer] = useState<LayerId>('rain');
  const [spot, setSpot] = useState<Spot | null>(null);
  /** Rain elsewhere that the person asked to be shown. */
  const [found, setFound] = useState<Spot | null>(null);
  const [full, setFull] = useFullScreen();
  /** The time shown, in unix seconds; null stays with "now" as it moves on. */
  const [chosen, setChosen] = useState<number | null>(null);
  // The map opens moving, unless motion or data are being spared.
  const [playing, setPlaying] = useState(() => !calm && !savesData());
  const shown = useShown();
  const [begun, setBegun] = useState(false);

  const grid = useQuery({
    queryKey: ['rain-grid', area.latitude, area.longitude, hour],
    queryFn: ({ signal }) => gridOrBackup(client, latitude, longitude, hour, signal),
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
    queryKey: ['rain-frames', area.latitude, area.longitude],
    queryFn: ({ signal }) => fetchRainFrames(latitude, longitude, signal),
    staleTime: 4 * 60_000,
    // RainViewer adds a picture every ten minutes; nothing is asked while the app is hidden.
    refetchInterval: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    meta: { persist: false },
  });
  const frames = measured.data ?? null;
  const latest = frames?.[frames.length - 1] ?? null;
  const overhead = useQuery({
    queryKey: ['rain-overhead', latitude, longitude, latest?.time],
    queryFn: ({ signal }) => rainCodeAt(latest as RainFrame, latitude, longitude, signal),
    enabled: latest?.kind === 'radar',
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    meta: { persist: false },
  });
  /** Whether radar shows rain over the place right now; null when it cannot say. */
  const seen = overhead.data === undefined || overhead.data === null ? null : overhead.data > 0;
  const nearest = useQuery({
    queryKey: ['rain-nearest', latitude, longitude, latest?.time],
    queryFn: ({ signal }) => nearestRain(latest as RainFrame, latitude, longitude, signal),
    enabled: latest?.kind === 'radar' && seen === false,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    meta: { persist: false },
  });

  const { stops, now } = useMemo(() => stopsOf(frames ?? [], grid.data?.times ?? (grid.isError ? [] : Array.from({ length: RAIN_STEPS }, (_, k) => hour + k * 3600))), [frames, grid.data, grid.isError, hour]);
  // The first pictures are here: the story starts two hours back.
  if (!begun && playing && frames) {
    setBegun(true);
    if (frames.length) setChosen((frames[0] as RainFrame).time);
  }
  const last = Math.max(0, stops.length - 1);
  const at = chosen === null ? now : stops.findIndex((s) => s.time >= chosen);
  const index = at < 0 ? last : at;
  // With no source at all the line is one empty hour, never nothing.
  const stop = useMemo<Stop>(() => stops[index] ?? { time: hour, frame: null, step: 0 }, [stops, index, hour]);

  const afar = view.reachKm > WIDE_FROM_KM;
  const wide = useQuery({
    queryKey: ['rain-grid-wide', area.latitude, area.longitude, hour],
    queryFn: ({ signal }) => fetchRainGrid(latitude, longitude, hour + 60, signal, WIDE_STEP_DEG),
    enabled: afar && layer === 'rain' && (playing || stop.step !== null),
    staleTime: 15 * 60_000,
    gcTime: 15 * 60_000,
    retry: 1,
    meta: { persist: false },
  });
  const airStep = afar ? WIDE_STEP_DEG : gridStep;
  const air = useQuery({
    queryKey: ['air-grid', area.latitude, area.longitude, airStep, hour],
    queryFn: ({ signal }) => fetchAirGrid(latitude, longitude, airStep, hour, signal),
    enabled: layer !== 'rain',
    staleTime: 15 * 60_000,
    gcTime: 15 * 60_000,
    retry: 1,
    meta: { persist: false },
  });
  const airGrids = useMemo(() => ({ near: afar ? null : (air.data ?? null), wide: afar ? (air.data ?? null) : null }), [afar, air.data]);

  /* ---- Playing ---- */

  useEffect(() => {
    if (!playing || !shown || measured.isPending || (streets && !map)) return;
    const next = index >= last ? 0 : index + 1;
    let tries = 0;
    let timer = 0;
    const step = () => {
      // A slow connection gets a pause, never a blank picture; after six seconds it goes on regardless.
      if (map && !map.has(stops[next] as Stop) && tries++ < 40) timer = window.setTimeout(step, 150);
      else setChosen(next === now ? null : (stops[next] as Stop).time);
    };
    timer = window.setTimeout(step, index === now || index >= last ? HOLD_MS : stop.frame ? MEASURED_MS : FORECAST_MS);
    return () => window.clearTimeout(timer);
  }, [playing, shown, measured.isPending, streets, index, now, last, stop, stops, map]);

  const go = (km: number) => {
    setFound(null);
    setRange({ km });
    map?.go(km);
  };
  const show = (rainAt: { latitude: number; longitude: number; distanceKm: number }) => {
    if (!map) return go(rainAt.distanceKm * 1.12);
    setSpot(null);
    setFound({ latitude: rainAt.latitude, longitude: rainAt.longitude, name: null });
    map.goBoth(rainAt);
  };
  const chooseLayer = (id: LayerId) => {
    setLayer(id);
    // Temperature and wind change over tens of kilometres: a few streets would show a single number.
    if (id !== 'rain' && view.reachKm < choices[1]!.km * 0.7) go(choices[1]!.km);
  };

  /* ---- Words ---- */

  const outlook = useMemo(() => (grid.data ? readOutlook(grid.data, a.place, RAIN_VIEW_KM, seen) : null), [grid.data, a.place, seen]);
  // Model hours are whole hours in UTC, so where the clock is offset by half an hour (India) they start at :30.
  const hourLabel = (time: number) => {
    const text = a.fmt.time(time);
    return /:00(?!\d)/.test(text) ? a.fmt.hour(time) : text;
  };
  const text = outlook && grid.data ? outlookText(outlook, grid.data.times, { distance: a.fmt.distance, hour: hourLabel }) : null;
  const reports = useMemo(() => nearbyReports(live.data ?? null, a.place), [live.data, a.place]);
  const timeOf = (s: Stop) => (s.frame ? a.fmt.time(s.time) : hourLabel(s.time));
  const source = layer === 'rain' && stop.frame ? (stop.frame.kind === 'radar' ? w.radarAt : w.satelliteAt) : w.forecastAt;
  const stopLabel = fill(source, { time: timeOf(stop) });

  const { rain, codes, onTiles } = useRainHere(map, stops, outlook?.here ?? null, layer === 'rain');
  const here = rain[index] ?? null;
  const snowing = stop.frame ? ((codes[index] ?? 0) & SNOW_BIT) > 0 : isSnowCode(grid.data?.codes[stop.step ?? 0]?.[MIDDLE] ?? -1);
  const spotOfRain = nearest.data?.spot ?? null;
  const layerNames: Record<LayerId, string> = { rain: words.tiles.rainTitle, temperature: words.settings.temperature, wind: words.settings.wind };
  const near = spotOfRain
    ? fill(words.rain.nearestNow, { where: fill(words.rain.where, { distance: a.fmt.distance(Math.max(1, Math.round(spotOfRain.distanceKm)) * 1000), direction: directionName(spotOfRain.bearing) }) })
    : fill(w.noneMeasured, { distance: a.fmt.distance(NEAREST_REACH_KM * 1000) });
  const blows = layer === 'rain' || !air.data ? null : (atTime(air.data.times, layer === 'wind' ? air.data.kmh : air.data.celsius, stop.time)[MIDDLE] ?? null);
  /** The sentence above the map: about the coming hours while it shows now, else about the moment it shows. */
  const summary =
    layer !== 'rain'
      ? { headline: blows === null ? layerNames[layer] : `${layerNames[layer]}: ${layer === 'wind' ? a.fmt.wind(blows) : a.fmt.temp(blows)}`, detail: `${a.place.name} · ${timeOf(stop)}` }
      : index !== now && here !== null
        ? { headline: amountText(here, snowing), detail: `${a.place.name} · ${stopLabel}` }
        : !text
          ? null
          : seen
            ? { headline: `${words.common.now}: ${amountText(mmOf(overhead.data ?? 0), snowing)}`, detail: text.detail }
            : // A satellite only estimates rain, half an hour late: it is quoted with its time and never overrules the rest.
              { headline: text.headline, detail: latest?.kind === 'satellite' && here ? `${stopLabel}: ${amountText(here)}` : nearest.data && outlook?.startsStep !== 0 ? near : text.detail };
  // The line under the map never contradicts the sentence above it: "no rain" only when radar, picture and forecast agree on it.
  const radarWetNow = seen === true || (seen !== null && (rain[now] ?? 0) > 0);
  const radarLine = radarWetNow ? w.radarWet : seen === false && outlook?.startsStep !== 0 ? w.radarDry : describeLive(live.data ?? null, live.isPending, reports, a);
  const airports = useMemo(() => (layer === 'rain' && Math.abs(index - now) <= 1 ? reports.map((r) => ({ latitude: r.latitude, longitude: r.longitude, kind: r.kind, colour: REPORT_COLOURS[r.kind], word: reportText(r) })) : []), [layer, index, now, reports]);
  const label = summary ? fill(w.mapLabel, { time: stopLabel, headline: summary.headline, detail: summary.detail }) : fill(w.mapAround, { place: a.place.name });
  const onFail = useCallback(() => {
    setMap(null);
    setStreets(false);
    setLayer('rain');
    setSpot(null);
  }, []);

  const stage = (
    <div className={styles.stage} data-full={full || undefined}>
      <div className={styles.map}>
        {streets ? (
          <StreetMapView
            a={a}
            stop={stop}
            flow={calm ? 0 : playing ? (stop.frame ? MEASURED_MS : FORECAST_MS) : 220}
            frames={frames}
            near={grid.data ?? null}
            wide={wide.data ?? null}
            layer={layer}
            air={airGrids}
            airports={airports}
            km={range.km}
            shareTouch={!full && coarsePointer()}
            label={label}
            pin={spot ?? found}
            onMap={setMap}
            onFail={onFail}
            onView={setView}
            onTap={setSpot}
            onTiles={onTiles}
          />
        ) : (
          <CanvasMap a={a} grid={grid.data ?? null} stop={stop} frames={playing ? (frames ?? []) : NO_FRAMES} reports={airports} range={range} label={label} onView={setView} />
        )}

        {full && summary ? (
          <div className={styles.banner}>
            <p className={styles.headline}>{summary.headline}</p>
            <p className={styles.detail}>{summary.detail}</p>
          </div>
        ) : null}
        <div className={styles.corner}>
          <button type="button" aria-label={full ? w.leaveFullScreen : w.fullScreen} onClick={() => setFull(!full)}>
            {full ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
          </button>
          {streets ? <LayerMenu names={layerNames} title={w.layers} layer={layer} onPick={chooseLayer} /> : null}
          <button type="button" className={styles.zoom} aria-label={w.zoomIn} onClick={() => (map ? map.zoomBy(1) : setRange({ km: view.reachKm / 2 }))}>
            <Plus aria-hidden="true" />
          </button>
          <button type="button" className={styles.zoom} aria-label={w.zoomOut} onClick={() => (map ? map.zoomBy(-1) : setRange({ km: view.reachKm * 2 }))}>
            <Minus aria-hidden="true" />
          </button>
        </div>

        <div className={styles.foot}>
          <div className={styles.ranges} role="group" aria-label={w.distances}>
            {choices.map((c) => (
              <button key={c.km} type="button" aria-pressed={view.home && Math.abs(Math.log2(view.reachKm / c.km)) < 0.12} onClick={() => go(c.km)}>
                {c.label}
              </button>
            ))}
          </div>
          {view.home ? null : (
            <button type="button" className={styles.home} aria-label={fill(w.recentre, { place: a.place.name })} onClick={() => go(choices[0]!.km)}>
              <LocateFixed aria-hidden="true" />
            </button>
          )}
        </div>
        {streets ? (
          <p className={styles.credit} dir="ltr">
            <a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">
              OpenFreeMap
            </a>{' '}
            <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">
              © OpenMapTiles
            </a>{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
              © OpenStreetMap
            </a>
          </p>
        ) : null}
        {spot ? <SpotCard a={a} spot={spot} frame={latest} hour={hour} hourLabel={hourLabel} onClose={() => setSpot(null)} /> : null}
      </div>

      <Timeline
        stops={stops}
        now={now}
        index={index}
        rain={layer === 'rain' ? rain : NO_RAIN}
        kind={
          // The newest radar picture says how old it is.
          latest?.kind === 'radar' && stop.frame === latest
            ? `${fill(source, { time: '' }).replace(/[\s,،、，]+$/, '')}, ${relativeFromNow(latest.time * 1000, a.now * 1000)}`
            : fill(source, { time: '' }).replace(/[\s,،、，]+$/, '')
        }
        measured={layer === 'rain' && stop.frame !== null}
        playing={playing}
        clock={timeOf(stop)}
        label={layer !== 'rain' ? `${stopLabel}: ${summary?.headline ?? ''}` : here === null ? stopLabel : `${stopLabel}: ${amountText(here, snowing)}`}
        time={timeOf}
        onPlay={() => setPlaying((p) => !p)}
        storms={stops.map((s) => layer === 'rain' && s.step !== null && (grid.data?.codes[s.step]?.some((code, i) => isThunderCode(code) && nearPlace(i)) ?? false))}
        onHold={() => setPlaying(false)}
        onPick={(i) => {
          setPlaying(false);
          setChosen(i === now ? null : (stops[i] as Stop).time);
        }}
      />
      <Scale layer={layer} speed={a.fmt.wind} degrees={a.fmt.temp} />
    </div>
  );

  // The hourly forecast grid has no second source: while it rests, the radar stands alone, without an alarm.
  const resting = grid.isError && (grid.error as { status?: number }).status === 429;

  return (
    <div className={styles.layout}>
      <div className={styles.summary} aria-live={playing ? 'off' : 'polite'}>
        <p className={styles.headline}>{summary ? summary.headline : resting ? w.radarOnly : grid.isError ? w.failed : w.reading}</p>
        {summary?.detail ? (
          <p className={styles.detail}>
            {summary.detail}{' '}
            {spotOfRain && !found && layer === 'rain' && index === now && view.reachKm < spotOfRain.distanceKm ? (
              <button type="button" className={styles.show} onClick={() => show(spotOfRain)}>
                {w.show}
              </button>
            ) : null}
          </p>
        ) : null}
      </div>
      <Movable full={full} onLeave={() => setFull(false)} title={w.title}>
        {stage}
      </Movable>
      <div className={styles.more}>
        {grid.isError && !resting ? (
          <div className={styles.error}>
            <p>{describeFailure(grid.error)}</p>
            <Button icon={<RotateCw />} onClick={() => void grid.refetch()}>
              {w.retry}
            </Button>
          </div>
        ) : null}
        <p className={styles.live}>{radarLine}</p>
        {streets ? <p className={styles.hint}>{w.tapHint}</p> : null}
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
        <Button variant="primary" block icon={<Sparkles />} onClick={() => ask(w.ask)}>
          {fill(words.sheets.ask, { question: w.ask })}
        </Button>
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
          </a>
          {' '}
          ·{' '}
          <a href="https://www.met.no/" target="_blank" rel="noopener noreferrer">
            MET Norway
          </a>
          {' '}
          · NASA GIBS
          {streets ? null : (
            <>
              {' '}
              ·{' '}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
                © OpenStreetMap
              </a>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

/** The inner five by five of the grid: within some 65 km of the place. */
const nearPlace = (i: number) => Math.abs((i % GRID_SIZE) - (GRID_SIZE - 1) / 2) <= 2 && Math.abs(Math.floor(i / GRID_SIZE) - (GRID_SIZE - 1) / 2) <= 2;
const NO_FRAMES: RainFrame[] = [];
const NO_RAIN: null[] = [];
/** The grid's point at the place itself. */
const MIDDLE = (GRID_SIZE * GRID_SIZE - 1) / 2;
/** The fine grid's spacing, as gridFor chooses it. */
const gridStep = gridFor(0, 0).dLat;
const REPORT_COLOURS: Record<RainKind, string> = { thunder: '#ffb21f', hail: '#a866d6', snow: rgba(SNOW_RAMP[2]![1]), rain: '#2f8df0', showers: '#2f8df0', drizzle: '#2f8df0', dry: '#8f9ab8' };

/** Fetched as soon as the sheet's own file has arrived, so the map is there when the sheet has slid in. */
if (canShowStreets()) void fetchStreets().catch(() => undefined);

/** Whether the page can be seen: a hidden map stands still. */
function useShown(): boolean {
  const [shown, setShown] = useState(() => !document.hidden);
  useEffect(() => {
    const change = () => setShown(!document.hidden);
    document.addEventListener('visibilitychange', change);
    return () => document.removeEventListener('visibilitychange', change);
  }, []);
  return shown;
}

/* ---------------- The rain at the place, stop by stop ---------------- */

/** Millimetres an hour at the place: read from the measured pictures as they arrive, and from the forecast after now. */
function useRainHere(map: StreetMap | null, stops: readonly Stop[], ahead: readonly number[] | null, active: boolean) {
  const [codes, setCodes] = useState<(number | null)[]>([]);
  const frame = useRef(0);
  const read = useCallback(() => {
    if (!map || !active) return;
    setCodes((before) => {
      const next = stops.map((s, i) => (s.frame ? (map.homeCode(s.frame) ?? before[i] ?? null) : null));
      return next.length === before.length && next.every((v, i) => v === before[i]) ? before : next;
    });
  }, [map, stops, active]);
  const onTiles = useCallback(() => {
    frame.current ||= window.requestAnimationFrame(() => {
      frame.current = 0;
      read();
    });
  }, [read]);
  useEffect(() => {
    onTiles();
    return () => {
      window.cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [onTiles]);
  const rain = stops.map((s, i) => {
    if (!s.frame) return ahead?.[s.step ?? 0] ?? null;
    const code = codes[i] ?? null;
    // Echoes too weak to reach the ground are not rain.
    return code === null ? null : (code & 127) < WET_CODE ? 0 : mmOf(code);
  });
  return { rain, codes, onTiles };
}

/* ---------------- Full screen ---------------- */

/** Whether the map fills the screen. The phone's Back leaves that first, and only then the sheet. */
function useFullScreen(): [boolean, (on: boolean) => void] {
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!full) return;
    const back = () => setFull(false);
    // An entry of the same depth: for the navigation nothing changes when it goes.
    window.history.pushState(window.history.state, '');
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [full]);
  const change = useCallback((on: boolean) => {
    if (on) setFull(true);
    else window.history.back();
  }, []);
  return [full, change];
}

/** Puts the map into its place in the sheet, or over the whole screen when there is none, without losing the focus inside it. */
function settle(host: HTMLElement, slot: HTMLElement | null, title: string): void {
  const focused = document.activeElement as HTMLElement | null;
  host.className = (slot ? styles.host : styles.screen) ?? '';
  for (const [name, value] of [['role', 'dialog'], ['aria-modal', 'true'], ['aria-label', title]] as const) {
    if (slot) host.removeAttribute(name);
    else host.setAttribute(name, value);
  }
  (slot ?? document.body).append(host);
  if (focused && host.contains(focused)) focused.focus({ preventScroll: true });
}

/** Holds the map in one piece while it moves between its place in the sheet and the whole screen. */
function Movable({ full, title, onLeave, children }: { full: boolean; title: string; onLeave: () => void; children: ReactNode }) {
  const slot = useRef<HTMLDivElement>(null);
  const [host] = useState(() => document.createElement('div'));
  useLayoutEffect(() => settle(host, full ? null : slot.current, title), [full, host, title]);
  useEffect(() => () => host.remove(), [host]);
  const onKeyDown = (event: KeyboardEvent) => {
    if (!full) return;
    event.stopPropagation();
    if (event.key === 'Escape') onLeave();
    if (event.key !== 'Tab') return;
    const stops = [...host.querySelectorAll<HTMLElement>('a[href], button, input, [tabindex="0"]')].filter((el) => el.offsetParent !== null);
    const [first, last] = [stops[0], stops[stops.length - 1]];
    const from = document.activeElement;
    if (event.shiftKey ? from === first : from === last) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  };
  return (
    <div ref={slot} className={styles.slot}>
      {createPortal(
        <div className={styles.keys} onKeyDown={onKeyDown}>
          {children}
        </div>,
        host,
      )}
    </div>
  );
}

/* ---------------- Layers and their colours ---------------- */

function LayerMenu({ names, title, layer, onPick }: { names: Record<LayerId, string>; title: string; layer: LayerId; onPick: (id: LayerId) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  return (
    <div
      ref={box}
      className={styles.layers}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        event.stopPropagation();
        setOpen(false);
      }}
    >
      <button type="button" aria-label={title} aria-expanded={open} data-on={layer !== 'rain' || undefined} onClick={() => setOpen((o) => !o)}>
        <Layers aria-hidden="true" />
      </button>
      {open ? (
        <div className={styles.menu} role="group" aria-label={title}>
          {(Object.keys(names) as LayerId[]).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === layer}
              onClick={() => {
                onPick(id);
                setOpen(false);
              }}
            >
              {names[id]}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** What the colours mean, as one line under the map. */
function Scale({ layer, degrees, speed }: { layer: LayerId; degrees: (celsius: number) => string; speed: (kmh: number) => string }) {
  const w = useT().rainMap;
  const solid = ([r, g, b]: readonly number[]) => `rgb(${r} ${g} ${b})`;
  // Colours change where the labels say so: each stop gets an even share of the line.
  const bar = (ramp: Ramp) => ({ ['--scale' as string]: `linear-gradient(to right, ${ramp.map(([, c]) => solid(c)).join(', ')})` });
  if (layer !== 'rain') {
    const ramp = layer === 'temperature' ? HEAT_RAMP : WIND_RAMP;
    const say = layer === 'temperature' ? degrees : speed;
    return (
      <div className={styles.scale} dir="ltr">
        <span className={styles.scaleBar} style={bar(ramp)} />
        <span className={styles.scaleWords}>
          {ramp.filter((_, i) => i % 2 === 0).map(([value]) => (
            <span key={value}>{say(value)}</span>
          ))}
        </span>
      </div>
    );
  }
  return (
    <div className={styles.scale}>
      <span className={styles.scaleBar} data-mirror="" style={bar(RAIN_RAMP.slice(0, 9))} />
      <span className={styles.scaleWords}>
        <span>{w.light}</span>
        <span>{w.moderate}</span>
        <span>{w.heavy}</span>
        <span>{w.veryHeavy}</span>
      </span>
      <span className={styles.scaleKeys}>
        {/* The clouds' pale grey is read from the theme, so it matches the map. */}
        <span className={styles.scaleSnow} data-clouds="">
          {w.clouds}
        </span>
        <span className={styles.scaleSnow} style={{ ['--swatch' as string]: solid(SNOW_RAMP[2]![1]) }}>
          {w.snow}
        </span>
        <span className={styles.scaleSnow} style={{ ['--swatch' as string]: solid(rampColor(RAIN_RAMP, STORM_MM)!) }}>
          {w.stormRain}
        </span>
      </span>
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
