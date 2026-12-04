import { useQuery } from '@tanstack/react-query';
import { Pause, Play, RotateCw, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RAIN_VIEW_KM, type RainReport, type RainResponse } from '@shared/rain-contract.ts';
import { useWeather } from '@/app/WeatherProvider.tsx';
import type { Analysis } from '@/core/insights/analyze.ts';
import { describeFailure } from '@/core/lib/http.ts';
import {
  directionName,
  fetchRainGrid,
  fetchRainReports,
  gridFor,
  outlookText,
  project,
  RAIN_STEPS,
  readOutlook,
  reportText,
  type RainGrid,
} from '@/core/weather/rain.ts';
import { useNav } from '@/state/nav.ts';
import { Button } from '@/ui/Button.tsx';
import { Sheet } from '@/ui/Sheet.tsx';
import { drawRainMap, RAIN_RAMP, readColors, rgba, SNOW_RAMP, type MapScene } from './drawRainMap.ts';
import styles from './RainMapSheet.module.css';
import { appLocale, fill, inSentence, t } from '@/i18n/active.ts';
import { useLang, useT } from '@/i18n/react.ts';
import { relativeFromNow } from '@/core/weather/time.ts';
import { unitLabel } from '@/core/weather/units.ts';

const MILE_KM = 1.609344;

/** Where rain is around the place over the next 12 hours, with what airports report right now. */
export function RainMapSheet({ onClose }: { onClose: () => void }) {
  const { analysis: a } = useWeather();
  const ask = useNav((s) => s.ask);
  const words = useT();
  const w = words.rainMap;
  return (
    <Sheet
      onClose={onClose}
      title={w.title}
      subtitle={a ? fill(w.subtitle, { place: a.place.name, distance: a.fmt.distance(RAIN_VIEW_KM * 1000) }) : undefined}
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

function RainMapBody({ a }: { a: Analysis }) {
  const { latitude, longitude } = a.place;
  const hour = Math.floor(a.now / 3600) * 3600;
  const frame = gridFor(latitude, longitude);
  const words = useT();
  const w = words.rainMap;
  const lang = useLang();
  const grid = useQuery({
    queryKey: ['rain-grid', frame.latitude, frame.longitude, hour],
    queryFn: ({ signal }) => fetchRainGrid(latitude, longitude, hour + 60, signal),
    staleTime: 15 * 60_000,
    gcTime: 30 * 60_000,
    retry: 1,
  });
  const live = useQuery({
    queryKey: ['rain-reports', Math.round(latitude * 4) / 4, Math.round(longitude * 4) / 4, lang],
    queryFn: ({ signal }) => fetchRainReports(latitude, longitude, lang, signal),
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
    retry: 1,
  });

  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (step >= RAIN_STEPS - 1) setPlaying(false);
      else setStep(step + 1);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [playing, step]);

  const outlook = useMemo(() => (grid.data ? readOutlook(grid.data, a.place) : null), [grid.data, a.place]);
  // Model hours are whole hours in UTC, so where the clock is offset by half an hour (India) they start at :30.
  const hourLabel = (t: number) => {
    const time = a.fmt.time(t);
    return /:00(?!\d)/.test(time) ? a.fmt.hour(t) : time;
  };
  const rainWords = { distance: a.fmt.distance, hour: hourLabel };
  const text = outlook && grid.data ? outlookText(outlook, grid.data.times, rainWords) : null;
  const reports = useMemo(() => nearbyReports(live.data ?? null, a.place), [live.data, a.place]);
  const liveLine = describeLive(live.data ?? null, live.isPending, reports, a);
  const times = grid.data?.times ?? Array.from({ length: RAIN_STEPS }, (_, k) => hour + k * 3600);
  const stepLabel = step === 0 ? words.common.now : hourLabel(times[step] as number);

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
        <p className={styles.live}>{liveLine}</p>
      </div>

      <MapView a={a} grid={grid.data ?? null} step={step} reports={reports} labels={live.data?.labels ?? []} stepLabel={stepLabel} summary={text} />

      {grid.isError ? (
        <div className={styles.error}>
          <p>{describeFailure(grid.error)}</p>
          <Button icon={<RotateCw />} onClick={() => void grid.refetch()}>
            {w.retry}
          </Button>
        </div>
      ) : (
        <div className={styles.time}>
          <button
            type="button"
            className={styles.play}
            aria-label={playing ? w.pause : w.play}
            disabled={!grid.data}
            onClick={() => {
              if (playing) setPlaying(false);
              else {
                if (step >= RAIN_STEPS - 1) setStep(0);
                setPlaying(true);
              }
            }}
          >
            {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          </button>
          <div className={styles.slider}>
            <input
              type="range"
              min={0}
              max={RAIN_STEPS - 1}
              step={1}
              value={step}
              disabled={!grid.data}
              aria-label={w.hourShown}
              style={{ ['--progress' as string]: `${(step / (RAIN_STEPS - 1)) * 100}%` }}
              aria-valuetext={step === 0 ? words.common.now : fill(w.inHours, { time: stepLabel, when: inHours(step) })}
              onChange={(e) => {
                setPlaying(false);
                setStep(Number(e.target.value));
              }}
            />
            <div className={styles.ticks} aria-hidden="true">
              {[0, 6, 12].map((k) => (
                <span key={k}>{k === 0 ? words.common.now : hourLabel(times[k] as number)}</span>
              ))}
            </div>
          </div>
        </div>
      )}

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
    </>
  );
}

interface NearbyReport extends RainReport {
  x: number;
  y: number;
  distanceKm: number;
  bearing: number;
}

/** Reports inside the map, rain first, then nearest first. */
function nearbyReports(data: RainResponse | null, place: Analysis['place']): NearbyReport[] {
  if (!data) return [];
  return data.reports
    .map((r) => {
      const { x, y } = project(place, r);
      return { ...r, x, y, distanceKm: Math.hypot(x, y), bearing: ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360 };
    })
    .filter((r) => Math.abs(r.x) <= RAIN_VIEW_KM && Math.abs(r.y) <= RAIN_VIEW_KM)
    .sort((p, q) => Number(p.kind === 'dry') - Number(q.kind === 'dry') || p.distanceKm - q.distanceKm);
}

/** "25 min ago", "2 hr. ago" in the active language. */
function ago(seconds: number): string {
  return relativeFromNow(0, Math.max(60, seconds) * 1000);
}

/** "in 3 hours" in the active language. */
function inHours(hours: number): string {
  try {
    return new Intl.RelativeTimeFormat(appLocale(), { numeric: 'always' }).format(hours, 'hour');
  } catch {
    return `+${hours}`;
  }
}

function describeLive(data: RainResponse | null, pending: boolean, reports: NearbyReport[], a: Analysis): string {
  const w = t().rainMap;
  if (pending) return w.checking;
  if (!data || !data.live) return w.liveUnavailable;
  if (!reports.length) return fill(w.noAirport, { distance: a.fmt.distance(RAIN_VIEW_KM * 1000) });
  const wet = reports.find((r) => r.kind !== 'dry');
  if (wet) return fill(w.liveWet, { report: inSentence(reportText(wet)), airport: wet.name, distance: a.fmt.distance(Math.max(1, Math.round(wet.distanceKm)) * 1000), direction: directionName(wet.bearing) });
  return reports.length === 1 ? fill(w.liveDryOne, { airport: reports[0]!.name }) : fill(w.liveDryMany, { count: reports.length });
}

function MapView({
  a,
  grid,
  step,
  reports,
  labels,
  stepLabel,
  summary,
}: {
  a: Analysis;
  grid: RainGrid | null;
  step: number;
  reports: NearbyReport[];
  labels: RainResponse['labels'];
  stepLabel: string;
  summary: { headline: string; detail: string } | null;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState(0);
  const [theme, setTheme] = useState(0);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setSize(Math.round(el.getBoundingClientRect().width));
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    const themeWatch = new MutationObserver(() => setTheme((t) => t + 1));
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
    return () => {
      resize.disconnect();
      themeWatch.disconnect();
    };
  }, []);

  const rings = useMemo(
    () =>
      a.units.distance === 'mi'
        ? [15, 30, 60].map((mi) => ({ km: mi * MILE_KM, label: `${mi} ${unitLabel('mi')}` }))
        : [25, 50, 100].map((km) => ({ km, label: `${km} ${unitLabel('km')}` })),
    [a.units.distance],
  );
  const towns = useMemo(() => labels.map((l) => ({ ...project(a.place, l), name: l.name })), [labels, a.place]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size < 50) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const scene: MapScene = {
      size,
      viewKm: RAIN_VIEW_KM,
      placeName: a.place.name,
      place: a.place,
      grid,
      step,
      reports,
      labels: towns,
      rings,
    };
    drawRainMap(ctx, scene, readColors(canvas), dpr);
  }, [size, theme, grid, step, reports, towns, rings, a.place]);

  const w = useT().rainMap;
  const label = summary ? fill(w.mapLabel, { time: stepLabel, headline: summary.headline, detail: summary.detail }) : fill(w.mapAround, { place: a.place.name });

  return (
    <div ref={wrapRef} className={styles.map}>
      <canvas ref={canvasRef} className={styles.canvas} role="img" aria-label={label} style={{ height: size || undefined }} />
      <span className={styles.north} aria-hidden="true">
        {t().comfort.compass[0]}
      </span>
      <span className={styles.when}>{stepLabel}</span>
      {!grid ? <span className={styles.loading} aria-hidden="true" /> : null}
    </div>
  );
}

function Legend() {
  const w = useT().rainMap;
  const swatch = (mm: number) => rgba((RAIN_RAMP.find(([v]) => v >= mm) ?? RAIN_RAMP[RAIN_RAMP.length - 1]!)[1].map((v, i) => (i === 3 ? 1 : v)) as [number, number, number, number]);
  const items: { label: string; color: string }[] = [
    { label: w.light, color: swatch(0.5) },
    { label: w.moderate, color: swatch(2.5) },
    { label: w.heavy, color: swatch(10) },
    { label: w.veryHeavy, color: swatch(40) },
    { label: w.snow, color: rgba([...SNOW_RAMP[2]![1].slice(0, 3), 1] as [number, number, number, number]) },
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
