import type { AirQuality } from '../weather/model.ts';
import { SCALE_MAX, bandFor, indiaAqi, type AqiReading, type AqiScale } from './aqi.ts';
import type { Level } from './comfort.ts';

/**
 * Hour-by-hour air quality for the next four days, on the place's own scale
 * (India's CPCB AQI, the European AQI or the US AQI).
 *
 * The numbers come from the CAMS atmospheric model. When an official monitor
 * or a measuring station reports right now, the model is scaled to agree with
 * it: fully at first, easing to half the correction after a day, so the
 * curve starts where the real reading is instead of where the model guessed.
 */

export interface AqiForecastPoint {
  time: number;
  value: number;
  label: string;
  color: string;
  tone: Level['tone'];
}

export interface AqiForecastDay {
  /** "2026-12-02" in the place's calendar. */
  key: string;
  /** Start of the first forecast hour of that day. */
  time: number;
  peak: AqiForecastPoint;
  low: number;
}

export interface AqiForecast {
  scale: AqiScale;
  /** Hourly, starting with the current hour; at most 96 hours. */
  points: AqiForecastPoint[];
  /** Today and the next days, each with its worst hour. */
  days: AqiForecastDay[];
  /** The cleanest three daytime hours in the next 36 hours. */
  cleanest: { start: number; end: number; value: number } | null;
  /** The worst hour in the next 24 hours. */
  peak: AqiForecastPoint | null;
  /** True when the curve was matched to an official or measured reading. */
  adjusted: boolean;
}

interface ForecastClock {
  hourOfDay(t: number): number;
  dayKey(t: number): string;
}

function modelValue(air: AirQuality, scale: AqiScale, index: number, time: number): number | null {
  if (scale === 'in') return indiaAqi(air, time)?.value ?? null;
  const series = scale === 'eu' ? air.hourly.europeanAqi : air.hourly.usAqi;
  const value = series?.[index];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

const point = (scale: AqiScale, time: number, value: number): AqiForecastPoint => {
  const band = bandFor(scale, value);
  return { time, value, label: band.label, color: band.color, tone: band.tone };
};

export function forecastAqi(air: AirQuality | null, scale: AqiScale, now: number, current: AqiReading | null, clock: ForecastClock, hours = 96): AqiForecast | null {
  if (!air || air.hourly.time.length === 0) return null;
  const times = air.hourly.time;
  const first = times.findIndex((t) => t + 3600 > now);
  if (first === -1) return null;

  // Match the model to a real reading taken now (official CPCB monitor or a measuring station).
  let ratio = 1;
  if (current && current.source !== 'model' && current.scale === scale) {
    const modelNow = modelValue(air, scale, first, now);
    if (modelNow !== null && modelNow >= 5) ratio = Math.min(3, Math.max(0.4, current.value / modelNow));
  }

  const points: AqiForecastPoint[] = [];
  for (let i = first; i < times.length && points.length < hours; i++) {
    const time = times[i] as number;
    const raw = modelValue(air, scale, i, Math.max(time, now));
    if (raw === null) continue;
    const ahead = Math.max(0, (time - now) / 3600);
    const weight = ahead <= 24 ? 1 - (0.5 * ahead) / 24 : 0.5;
    const value = Math.round(Math.min(SCALE_MAX[scale], Math.max(0, raw * (1 + (ratio - 1) * weight))));
    points.push(point(scale, time, value));
  }
  if (points.length < 6) return null;

  const days: AqiForecastDay[] = [];
  for (const p of points) {
    const key = clock.dayKey(p.time);
    const day = days.find((d) => d.key === key);
    if (!day) days.push({ key, time: p.time, peak: p, low: p.value });
    else {
      if (p.value > day.peak.value) day.peak = p;
      day.low = Math.min(day.low, p.value);
    }
  }

  // Cleanest three consecutive hours between 6 AM and 9 PM local time, within 36 hours.
  let cleanest: AqiForecast['cleanest'] = null;
  const soon = points.filter((p) => p.time - now < 36 * 3600);
  for (let i = 0; i + 2 < soon.length; i++) {
    const trio = soon.slice(i, i + 3);
    if (trio.some((p) => clock.hourOfDay(p.time) < 6 || clock.hourOfDay(p.time) > 20)) continue;
    const mean = trio.reduce((total, p) => total + p.value, 0) / 3;
    if (!cleanest || mean < cleanest.value) cleanest = { start: trio[0]!.time, end: trio[2]!.time + 3600, value: Math.round(mean) };
  }

  const next24 = points.filter((p) => p.time - now < 24 * 3600);
  const peak = next24.reduce<AqiForecastPoint | null>((worst, p) => (!worst || p.value > worst.value ? p : worst), null);

  return { scale, points, days: days.slice(0, 4), cleanest, peak, adjusted: ratio !== 1 };
}
