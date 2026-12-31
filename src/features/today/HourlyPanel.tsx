import { sunRisesAndSets } from '@/core/weather/derive.ts';
import { Sunrise, Sunset } from 'lucide-react';
import { useId, useMemo } from 'react';
import type { Analysis } from '@/core/insights/analyze.ts';
import { iconFor } from '@/core/weather/codes.ts';
import type { HourPoint } from '@/core/weather/derive.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useNav } from '@/state/nav.ts';
import { Card } from '@/ui/Card.tsx';
import { smoothPath, type Point } from '@/ui/curve.ts';
import { tempColor } from '../forecast/tempColor.ts';
import { WeatherIcon } from '../icons/WeatherIcon.tsx';
import styles from './HourlyPanel.module.css';
import { fill, percent } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

/** The band the curve moves in, below room for the number on top of it, in the units of the stylesheet (1 px at normal text size). */
const CURVE_TOP = 26;
const CURVE_H = 34;
/** From here on a chance of rain is worth a number. */
const WORTH_SAYING = 10;

type Item = { type: 'hour'; hour: HourPoint; temp: number } | { type: 'sun'; time: number; rise: boolean; temp: number };

/** The hour we are in shows what is measured now, the same number as the big one above it. */
const atPresent = (a: Analysis, hour: HourPoint): HourPoint => {
  if (a.now < hour.time || a.now >= hour.time + 3600) return hour;
  const { temperature, weatherCode, isDay } = a.forecast.current;
  return { ...hour, temperature, weatherCode, isDay };
};

/** The hours in order, with sunrise and sunset standing between the hours they fall into. */
function withSun(a: Analysis, hours: HourPoint[], showSun: boolean): Item[] {
  const list: Item[] = hours.map((h) => atPresent(a, h)).map((hour) => ({ type: 'hour', hour, temp: hour.temperature }));
  const start = hours[0]?.time;
  if (!showSun || start === undefined || hours.length < 2) return list;
  const end = hours[hours.length - 1]!.time + 3600;
  for (const d of a.days.slice(0, 3)) {
    if (!sunRisesAndSets(d)) continue;
    for (const e of [{ time: d.sunrise, rise: true }, { time: d.sunset, rise: false }]) {
      if (e.time <= start || e.time >= end || e.time <= a.now) continue;
      const at = list.findIndex((item) => (item.type === 'hour' ? item.hour.time : item.time) > e.time);
      const before = list[at === -1 ? list.length - 1 : at - 1];
      const after = list[at];
      const temp = before && after ? (before.temp + after.temp) / 2 : ((before ?? after)?.temp ?? 0);
      list.splice(at === -1 ? list.length : at, 0, { type: 'sun', time: e.time, rise: e.rise, temp });
    }
  }
  return list;
}

/**
 * The hours ahead as one ribbon: the temperature as a curve in its own
 * colours, the chance of rain rising under it, day and night along the top.
 * On Today a tap on an hour opens the temperature in detail, at that hour.
 */
export function HourlyStrip({ a, hours, title, showSun = true }: { a: Analysis; hours: HourPoint[]; title?: string; showSun?: boolean }) {
  const w = useT();
  const openSheet = useNav((s) => s.openSheet);
  const haptic = useHaptics();
  const curveId = `hours-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const items = useMemo(() => withSun(a, hours, showSun), [a, hours, showSun]);
  const onToday = title === undefined;

  const isNow = (t: number) => a.now >= t && a.now < t + 3600;
  const temps = items.map((i) => i.temp);
  const min = Math.min(...temps);
  // A day of even temperature stays a calm line instead of being stretched into mountains.
  const span = Math.max(4, Math.max(...temps) - min);
  const count = items.length;
  const y = (temp: number) => CURVE_TOP + (1 - (temp - min) / span) * CURVE_H;
  const points: Point[] = items.map((item, i) => [i + 0.5, y(item.temp)]);
  const wet = hours.some((h) => h.precipProbability >= WORTH_SAYING);

  return (
    <Card title={title ?? w.hourly.title} quietTitle={onToday} className={styles.ribbon}>
      <div className={styles.scroller} role="list" aria-label={title ?? w.hourly.title} dir="ltr">
        <div className={styles.track}>
          <svg className={styles.curve} viewBox={`0 0 ${count} ${CURVE_TOP + CURVE_H + 8}`} preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id={curveId} gradientUnits="userSpaceOnUse" x1="0" x2={count} y1="0" y2="0">
                {items.map((item, i) =>
                  i % 2 ? null : <stop key={i} offset={points[i]![0] / count} stopColor={tempColor(item.temp)} style={{ stopColor: `color-mix(in oklab, ${tempColor(item.temp)} var(--curve-tint), var(--text))` }} />,
                )}
              </linearGradient>
            </defs>
            <path d={smoothPath(points)} fill="none" stroke={`url(#${curveId})`} strokeWidth="2.6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {items.map((item) => {
            if (item.type === 'sun') {
              const Icon = item.rise ? Sunrise : Sunset;
              return (
                <div key={`sun-${item.time}`} className={`${styles.col} ${styles.sun}`} role="listitem" aria-label={fill(item.rise ? w.hourly.sunrise : w.hourly.sunset, { time: a.fmt.time(item.time) })}>
                  <span dir="auto" className={styles.time}>{a.fmt.time(item.time)}</span>
                  <Icon className={styles.sunIcon} aria-hidden="true" />
                </div>
              );
            }
            const { hour } = item;
            const now = isNow(hour.time);
            const chance = Math.round(hour.precipProbability / 5) * 5;
            const label = fill(w.hourly.hourLabel, { time: now ? w.common.now : a.fmt.hour(hour.time), temp: a.fmt.temp(hour.temperature), percent: Math.round(hour.precipProbability) });
            const inside = (
              <>
                <span dir="auto" className={now && w.common.now.length > 6 ? `${styles.time} ${styles.tight}` : styles.time}>{now ? w.common.now : a.fmt.hour(hour.time)}</span>
                <WeatherIcon icon={iconFor(hour.weatherCode, hour.isDay)} size={30} />
                <span className={styles.temp} style={{ ['--y' as string]: y(hour.temperature) }}>
                  {a.fmt.temp(hour.temperature)}
                </span>
                {wet ? (
                  <span className={styles.rain}>
                    <span className={styles.fill} style={{ height: `${chance >= WORTH_SAYING ? hour.precipProbability : 0}%` }} />
                    <span>{chance >= WORTH_SAYING ? percent(chance) : ''}</span>
                  </span>
                ) : null}
              </>
            );
            const className = [styles.col, hour.isDay ? styles.day : '', now ? styles.now : ''].join(' ');
            return (
              <div key={hour.time} role="listitem">
                {onToday ? (
                  <button
                    type="button"
                    className={className}
                    aria-label={label}
                    aria-haspopup="dialog"
                    // One stop for the Tab key; the others are for fingers and screen readers.
                    tabIndex={now ? 0 : -1}
                    onClick={() => {
                      haptic('tap');
                      openSheet({ kind: 'metric', metric: 'feels', at: hour.time });
                    }}
                  >
                    {inside}
                  </button>
                ) : (
                  <div className={className} aria-label={label} role="img">
                    {inside}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
