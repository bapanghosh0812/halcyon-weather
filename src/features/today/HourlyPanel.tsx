import { sunRisesAndSets } from '@/core/weather/derive.ts';
import { Sunrise, Sunset } from 'lucide-react';
import { useId, useMemo } from 'react';
import type { Analysis } from '@/core/insights/analyze.ts';
import { iconFor } from '@/core/weather/codes.ts';
import type { HourPoint } from '@/core/weather/derive.ts';
import { Panel } from '@/ui/Panel.tsx';
import { WeatherIcon } from '../icons/WeatherIcon.tsx';
import styles from './HourlyPanel.module.css';
import { fill, percent } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

const COL = 58;
const CHART_H = 56;

type Item = { type: 'hour'; hour: HourPoint; temp: number } | { type: 'sun'; time: number; rise: boolean; temp: number };

/** Smooth path through points using Catmull-Rom → cubic Bézier conversion. */
function smoothPath(points: [number, number][]): string {
  if (points.length < 2) return '';
  const [first] = points;
  let d = `M${first![0]},${first![1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

export function HourlyStrip({ a, hours, title: titleProp, showSun = true }: { a: Analysis; hours: HourPoint[]; title?: string; showSun?: boolean }) {
  const w = useT();
  const title = titleProp ?? w.hourly.title;
  const gradientId = `hourly-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const items = useMemo<Item[]>(() => {
    const list: Item[] = hours.map((hour) => ({ type: 'hour', hour, temp: hour.temperature }));
    if (showSun && hours.length > 1) {
      const startT = hours[0]!.time;
      const endT = hours[hours.length - 1]!.time + 3600;
      const events: { time: number; rise: boolean }[] = [];
      for (const d of a.days.slice(0, 3)) {
        if (sunRisesAndSets(d)) events.push({ time: d.sunrise, rise: true }, { time: d.sunset, rise: false });
      }
      for (const e of events) {
        if (e.time <= startT || e.time >= endT || e.time <= a.now) continue;
        const pos = list.findIndex((item) => (item.type === 'hour' ? item.hour.time : item.time) > e.time);
        const before = list[pos - 1];
        const after = list[pos];
        const temp = before && after ? (before.temp + after.temp) / 2 : (before ?? after)?.temp ?? 0;
        list.splice(pos === -1 ? list.length : pos, 0, { type: 'sun', time: e.time, rise: e.rise, temp });
      }
    }
    return list;
  }, [a.days, a.now, hours, showSun]);

  const isNow = (t: number) => a.now >= t && a.now < t + 3600;
  const nowIndex = items.findIndex((item) => item.type === 'hour' && isNow(item.hour.time));
  const temps = items.map((i) => i.temp);
  const min = Math.min(...temps);
  const max = Math.max(...temps);
  const span = Math.max(1, max - min);
  const width = items.length * COL;
  const points: [number, number][] = items.map((item, i) => [i * COL + COL / 2, 10 + (1 - (item.temp - min) / span) * (CHART_H - 20)]);
  const path = smoothPath(points);
  const area = path ? `${path} L${width - COL / 2},${CHART_H} L${COL / 2},${CHART_H} Z` : '';

  return (
    <Panel title={title} help="precipitation" ask={w.hourly.ask}>
      <div className={styles.scroller} role="list" aria-label={title}>
        <div className={styles.track} style={{ width }} dir="ltr">
          <svg className={styles.chart} width={width} height={CHART_H} viewBox={`0 0 ${width} ${CHART_H}`} aria-hidden="true">
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" style={{ stopColor: 'var(--chart-area)', stopOpacity: 0.16 }} />
                <stop offset="1" style={{ stopColor: 'var(--chart-area)', stopOpacity: 0 }} />
              </linearGradient>
            </defs>
            <path d={area} fill={`url(#${gradientId})`} />
            <path d={path} fill="none" style={{ stroke: 'var(--chart-line)' }} strokeWidth="1.6" strokeLinecap="round" />
            {points.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={nowIndex === i ? 3.6 : 2.2} style={{ fill: nowIndex === i ? 'var(--accent-text)' : 'var(--chart-dot)' }} />
            ))}
          </svg>
          {items.map((item) =>
            item.type === 'hour' ? (
              <div key={item.hour.time} className={styles.col} role="listitem" aria-label={fill(w.hourly.hourLabel, { time: isNow(item.hour.time) ? w.common.now : a.fmt.hour(item.hour.time), temp: a.fmt.temp(item.hour.temperature), percent: Math.round(item.hour.precipProbability) })}>
                <span className={styles.temp}>{a.fmt.temp(item.hour.temperature)}</span>
                <span className={styles.spacer} />
                <WeatherIcon icon={iconFor(item.hour.weatherCode, item.hour.isDay)} size={30} />
                <span className={item.hour.precipProbability >= 20 ? styles.rain : styles.rainQuiet}>
                  {item.hour.precipProbability >= 10 ? percent(Math.round(item.hour.precipProbability / 5) * 5) : ''}
                </span>
                <span dir="auto" className={isNow(item.hour.time) ? `${styles.time} ${styles.now}` : styles.time}>{isNow(item.hour.time) ? w.common.now : a.fmt.hour(item.hour.time)}</span>
              </div>
            ) : (
              <div key={`sun-${item.time}`} className={`${styles.col} ${styles.sunCol}`} role="listitem" aria-label={fill(item.rise ? w.hourly.sunrise : w.hourly.sunset, { time: a.fmt.time(item.time) })}>
                <span className={styles.temp} />
                <span className={styles.spacer} />
                {item.rise ? <Sunrise className={styles.sunIcon} aria-hidden="true" /> : <Sunset className={styles.sunIcon} aria-hidden="true" />}
                <span className={styles.rainQuiet} />
                <span dir="auto" className={styles.time}>{a.fmt.time(item.time)}</span>
              </div>
            ),
          )}
        </div>
      </div>
    </Panel>
  );
}
