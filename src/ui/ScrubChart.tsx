import { useId, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { useHaptics } from '@/hooks/useDevice.ts';
import { smoothPath, type Point } from './curve.ts';
import styles from './ScrubChart.module.css';

export interface ScrubPoint {
  time: number;
  value: number;
  /** A second, quieter line on the same scale: gusts, the air temperature. */
  second?: number;
  /** The reading in words: "23°". */
  text: string;
  /** What belongs to it: "gusts 20 km/h". */
  note?: string;
  /** The moment in words: "Now", "tomorrow 3 AM". */
  when: string;
  color?: string;
}

interface ScrubChartProps {
  /** What the chart shows, for screen readers. */
  label: string;
  points: readonly ScrubPoint[];
  /** The hour under the finger. */
  index: number;
  onIndex: (index: number) => void;
  kind?: 'line' | 'bars';
  min: number;
  max: number;
  /** A line across the chart at this value, such as the horizon. */
  baseline?: number;
  /** Words for the top and the bottom of the scale. */
  scale?: { top: string; bottom: string };
  /** Under the chart: at which point, and what to write. */
  ticks: readonly { index: number; label: string }[];
  /** Points before which a new day begins: a fine line stands there. */
  marks?: readonly number[];
  /** Any CSS colour; bars may bring their own. */
  color?: string;
}

/**
 * A day of one reading under the finger: slide over it, or use the arrow
 * keys, and the value and its hour follow. Time runs from left to right in
 * every language. Drawn in percentages with letters as text, so it fits any
 * width and grows with the reader's text size.
 */
export function ScrubChart({ label, points, index, onIndex, kind = 'line', min, max, baseline, scale, ticks, marks, color = 'var(--accent-text)' }: ScrubChartProps) {
  const ref = useRef<HTMLDivElement>(null);
  const haptic = useHaptics();
  const gid = `scrub-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const n = points.length;
  const at = Math.min(n - 1, Math.max(0, index));
  const chosen = points[at];
  if (n < 2 || !chosen) return null;

  const x = (i: number) => ((i + 0.5) / n) * 100;
  const y = (v: number) => 100 - (Math.min(max, Math.max(min, v)) - min) * (100 / Math.max(1e-6, max - min));
  const line: Point[] = points.map((p, i) => [x(i), y(p.value)]);
  const second: Point[] = points.every((p) => p.second !== undefined) ? points.map((p, i) => [x(i), y(p.second ?? 0)]) : [];
  const path = kind === 'line' ? smoothPath(line) : '';
  const floor = baseline === undefined ? 100 : y(baseline);

  const move = (next: number) => {
    const clamped = Math.min(n - 1, Math.max(0, next));
    if (clamped === at) return;
    haptic('tap');
    onIndex(clamped);
  };
  const follow = (event: PointerEvent) => {
    const box = ref.current?.getBoundingClientRect();
    if (box?.width) move(Math.floor(((event.clientX - box.left) / box.width) * n));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const far = Math.max(1, Math.round(n / 4));
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: far, PageDown: -far, Home: -n, End: n }[event.key];
    if (!step) return;
    event.preventDefault();
    move(at + step);
  };

  return (
    <div className={styles.chart} dir="ltr">
      <div
        ref={ref}
        className={styles.plot}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={n - 1}
        aria-valuenow={at}
        aria-valuetext={[`${chosen.when}: ${chosen.text}`, chosen.note].filter(Boolean).join(', ')}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          follow(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) follow(event);
        }}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={styles.drawing} aria-hidden="true">
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: color, stopOpacity: 0.34 }} />
              <stop offset="1" style={{ stopColor: color, stopOpacity: 0.02 }} />
            </linearGradient>
          </defs>
          <line x1="0" x2="100" y1="0" y2="0" className={styles.grid} />
          <line x1="0" x2="100" y1="50" y2="50" className={styles.grid} />
          <line x1="0" x2="100" y1="100" y2="100" className={styles.grid} />
          {marks?.map((i) => <line key={i} x1={(i / n) * 100} x2={(i / n) * 100} y1="0" y2="100" className={styles.mark} />)}
          {kind === 'bars' ? (
            points.map((p, i) => {
              const height = Math.max(p.value > min ? 2.5 : 1, 100 - y(p.value));
              return <rect key={p.time} x={x(i) - 38 / n} y={100 - height} width={76 / n} height={height} style={{ fill: p.color ?? color }} opacity={i === at ? 1 : 0.62} />;
            })
          ) : (
            <>
              <path d={`${path}L${x(n - 1)},${floor}L${x(0)},${floor}Z`} fill={`url(#${gid})`} />
              {second.length ? <path d={smoothPath(second)} className={styles.second} /> : null}
              <path d={path} className={styles.line} style={{ stroke: color }} />
            </>
          )}
          {baseline !== undefined ? <line x1="0" x2="100" y1={floor} y2={floor} className={styles.baseline} /> : null}
        </svg>
        <span className={styles.cursor} style={{ left: `${x(at)}%` }} aria-hidden="true" />
        {kind === 'line' ? <span className={styles.dot} style={{ left: `${x(at)}%`, top: `${y(chosen.value)}%`, background: color }} aria-hidden="true" /> : null}
        {scale ? (
          <span className={styles.scale} aria-hidden="true">
            <span>{scale.top}</span>
            <span>{scale.bottom}</span>
          </span>
        ) : null}
      </div>
      <div className={styles.ticks} aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick.index} dir="auto" style={{ left: `${x(tick.index)}%` }} data-edge={tick.index === 0 ? 'start' : tick.index === n - 1 ? 'end' : undefined}>
            {tick.label}
          </span>
        ))}
      </div>
    </div>
  );
}
