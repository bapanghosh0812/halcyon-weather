import { useId, useMemo, useState } from 'react';
import type { Analysis } from '@/core/insights/analyze.ts';
import { convert, round, unitLabel } from '@/core/weather/units.ts';
import { Segmented } from '@/ui/Controls.tsx';
import { Panel } from '@/ui/Panel.tsx';
import styles from './Forecast.module.css';
import { fill } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

type Metric = 'temp' | 'rain' | 'wind' | 'uv' | 'humidity';

const W = 340;
const H = 150;
const PAD = { top: 16, right: 10, bottom: 26, left: 30 };

export function TrendChart({ a }: { a: Analysis }) {
  const [metric, setMetric] = useState<Metric>('temp');
  const gid = `trend-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const hours = a.hours48;
  const u = a.units;
  const words = useT();
  const w = words.outlook;

  const { values, secondary, unit, bars, max, min } = useMemo(() => {
    switch (metric) {
      case 'rain':
        return { values: hours.map((h) => h.precipProbability), secondary: null, unit: '%', bars: true, min: 0, max: 100 };
      case 'wind': {
        const v = hours.map((h) => round(convert.wind(h.windSpeed, u.wind), 1));
        const g = hours.map((h) => round(convert.wind(h.windGusts, u.wind), 1));
        return { values: v, secondary: g, unit: unitLabel(u.wind), bars: false, min: 0, max: Math.max(10, ...g) * 1.1 };
      }
      case 'uv':
        return { values: hours.map((h) => h.uvIndex), secondary: null, unit: 'UV', bars: true, min: 0, max: Math.max(6, ...hours.map((h) => h.uvIndex)) };
      case 'humidity':
        return { values: hours.map((h) => h.humidity), secondary: null, unit: '%', bars: false, min: 0, max: 100 };
      default: {
        const t = hours.map((h) => convert.temperature(h.temperature, u.temperature));
        const f = hours.map((h) => convert.temperature(h.feelsLike, u.temperature));
        const lo = Math.min(...t, ...f);
        const hi = Math.max(...t, ...f);
        return { values: t, secondary: f, unit: '°', bars: false, min: Math.floor(lo - 1), max: Math.ceil(hi + 1) };
      }
    }
  }, [hours, metric, u.temperature, u.wind]);

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const step = innerW / Math.max(1, values.length - 1);
  const x = (i: number) => PAD.left + i * step;
  const y = (v: number) => PAD.top + (1 - (v - min) / Math.max(1e-6, max - min)) * innerH;
  const line = (series: number[]) => series.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');

  const peakIndex = values.reduce((best, v, i) => (v > (values[best] ?? -Infinity) ? i : best), 0);
  const midnights = hours.map((h, i) => ({ i, h })).filter(({ h }, i) => i > 0 && a.clock.hourOfDay(h.time) === 0);
  const ticks = hours.map((h, i) => ({ i, h })).filter(({ i }) => i % 6 === 0);

  const peakTime = a.fmt.hour(hours[peakIndex]?.time ?? a.now);
  const summary =
    metric === 'temp'
      ? fill(w.peaksAt, { temp: a.fmt.temp(hours[peakIndex]?.temperature ?? 0), time: peakTime })
      : metric === 'rain'
        ? (values[peakIndex] ?? 0) >= 20
          ? fill(w.rainHighest, { percent: Math.round(values[peakIndex] ?? 0), time: peakTime })
          : w.mostlyDry
        : metric === 'wind'
          ? fill(w.windStrongest, { time: peakTime, wind: a.fmt.wind(hours[peakIndex]?.windGusts ?? 0) })
          : metric === 'uv'
            ? fill(w.uvPeaks, { uv: Math.round(values[peakIndex] ?? 0), time: peakTime })
            : fill(w.humidityRange, { min: Math.round(Math.min(...values)), max: Math.round(Math.max(...values)) });

  return (
    <Panel title={w.next48} help={metric === 'uv' ? 'uv' : metric === 'wind' ? 'wind' : metric === 'humidity' ? 'humidity' : metric === 'rain' ? 'precipitation' : 'feels'}>
      <Segmented<Metric>
        label={w.metric}
        value={metric}
        onChange={setMetric}
        options={(['temp', 'rain', 'wind', 'uv', 'humidity'] as const).map((value) => ({ value, label: w.metrics[value] }))}
      />
      <p className={styles.chartSummary} aria-live="polite">
        {summary}
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.chart} role="img" aria-label={summary} style={{ direction: 'ltr' }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: metric === 'rain' ? 'var(--rain)' : 'var(--accent-text)', stopOpacity: 0.35 }} />
            <stop offset="1" style={{ stopColor: metric === 'rain' ? 'var(--rain)' : 'var(--accent-text)', stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((f) => {
          const v = min + (max - min) * (1 - f);
          return (
            <g key={f}>
              <line x1={PAD.left} x2={W - PAD.right} y1={PAD.top + f * innerH} y2={PAD.top + f * innerH} className={styles.gridLine} />
              <text x={PAD.left - 6} y={PAD.top + f * innerH + 3.5} textAnchor="end" className={styles.axis}>
                {Math.round(v)}
                {unit === '°' ? '°' : ''}
              </text>
            </g>
          );
        })}
        {midnights.map(({ i, h }) => (
          <g key={h.time}>
            <line x1={x(i)} x2={x(i)} y1={PAD.top - 6} y2={H - PAD.bottom} className={styles.dayLine} />
            <text x={x(i) + 4} y={PAD.top - 4} className={styles.dayLabel}>
              {a.clock.weekdayShort(h.time)}
            </text>
          </g>
        ))}
        {bars
          ? values.map((v, i) => {
              const top = y(v);
              return (
                <rect
                  key={i}
                  x={x(i) - step * 0.36}
                  y={top}
                  width={Math.max(1.5, step * 0.72)}
                  height={Math.max(0, H - PAD.bottom - top)}
                  rx={1.5}
                  style={{ fill: metric === 'rain' ? 'var(--rain)' : 'var(--accent-text)', opacity: 0.35 + (v / Math.max(1, max)) * 0.6 }}
                />
              );
            })
          : (
            <>
              <path d={`${line(values)} L${x(values.length - 1)},${H - PAD.bottom} L${x(0)},${H - PAD.bottom} Z`} fill={`url(#${gid})`} />
              {secondary ? <path d={line(secondary)} className={styles.secondaryLine} /> : null}
              <path d={line(values)} className={styles.primaryLine} />
              <circle cx={x(peakIndex)} cy={y(values[peakIndex] ?? 0)} r={3.5} className={styles.peak} />
            </>
          )}
        <circle cx={x(0)} cy={H - PAD.bottom} r={2.5} className={styles.nowDot} />
        {ticks.map(({ i, h }) => (
          <text key={h.time} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : 'middle'} className={styles.axis}>
            {i === 0 ? words.common.now : a.fmt.hour(h.time)}
          </text>
        ))}
      </svg>
      {secondary ? (
        <p className={styles.legend}>
          <span className={styles.legendPrimary} /> {metric === 'temp' ? w.temperature : w.wind}
          <span className={styles.legendSecondary} /> {metric === 'temp' ? w.feelsLike : w.gusts}
        </p>
      ) : null}
    </Panel>
  );
}
