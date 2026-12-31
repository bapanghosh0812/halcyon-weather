import { codeInfo } from './codes.ts';

/**
 * Open-Meteo labels its hourly series in two ways that need care before
 * "10 AM" can mean the hour from 10 to 11:
 *
 * - Rain, its probability, gusts and the weather code describe the hour that
 *   ends at the label, so the rain of 10 to 11 is stored under 11.
 * - Where clocks differ from UTC by a part of an hour (India by 30 minutes,
 *   Nepal by 45), the series still holds whole UTC hours: the value under
 *   10:00 in India is really the one for 10:30.
 *
 * After aligning, instant values (temperature, wind…) are those at the label,
 * and the rest describe the hour that starts at it.
 */

type Series = readonly (number | null)[];

const INSTANT = ['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'dew_point_2m', 'pressure_msl', 'cloud_cover', 'visibility', 'wind_speed_10m', 'uv_index', 'temperature', 'pm2_5', 'pm10'] as const;
const AMOUNTS = ['precipitation', 'precipitation_probability'] as const;

/** Values at the label itself: between the two whole UTC hours around it. */
function instant(values: Series, lag: number): (number | null)[] {
  if (!lag) return [...values];
  return values.map((v, i) => {
    const before = values[Math.max(0, i - 1)] ?? null;
    if (v === null || before === null) return v ?? before;
    return Math.round((before * lag + v * (1 - lag)) * 100) / 100;
  });
}

/** Amounts of the hour that starts at the label: the parts of the two stored hours that fall into it. */
function amounts(values: Series, lag: number): (number | null)[] {
  return values.map((v, i) => {
    const next = i + 1 < values.length ? (values[i + 1] ?? null) : v;
    if (!lag || v === null || next === null) return next ?? v;
    return Math.round((v * lag + next * (1 - lag)) * 100) / 100;
  });
}

/** One of two stored hours for the hour that starts at the label: the more serious when both cover a good part of it. */
function pick(values: Series, lag: number, rank: (v: number) => number): (number | null)[] {
  return values.map((v, i) => {
    const next = i + 1 < values.length ? (values[i + 1] ?? null) : v;
    if (v === null || next === null || lag < 0.25) return next ?? v;
    return rank(v) > rank(next) ? v : next;
  });
}

/** Aligns Open-Meteo's hourly series (by their API names); series it does not know are kept as they are. */
export function alignHourly<T extends Record<string, Series | undefined>>(hourly: T, utcOffset: number): T {
  const lag = (((utcOffset % 3600) + 3600) % 3600) / 3600;
  const out: Record<string, Series | undefined> = { ...hourly };
  // West of Greenwich (Newfoundland, the Marquesas) the values lie half an hour the other way: one place on, they line up like India's.
  if (utcOffset < 0 && lag) for (const [key, values] of Object.entries(out)) if (values && key !== 'time') out[key] = values.map((v, i) => (i + 1 < values.length ? (values[i + 1] ?? null) : v));
  for (const key of INSTANT) if (out[key]) out[key] = instant(out[key], lag);
  for (const key of AMOUNTS) if (out[key]) out[key] = amounts(out[key], lag);
  if (out.wind_gusts_10m) out.wind_gusts_10m = pick(out.wind_gusts_10m, lag, (v) => v);
  if (out.weather_code) out.weather_code = pick(out.weather_code, lag, (v) => codeInfo(v).severity * 100 + (codeInfo(v).wet ? 50 : 0));
  return out as T;
}

/**
 * Open-Meteo keeps one UTC offset for its whole answer, so days after a clock
 * change start at 23:00 or 01:00. Moves each to the real local midnight.
 */
export function localMidnights(times: readonly number[], timeZone: string): number[] {
  let hourOf: (t: number) => number;
  let dayOf: (t: number) => string;
  try {
    const hour = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' });
    const day = new Intl.DateTimeFormat('en-CA', { timeZone });
    hourOf = (t) => Number(hour.format(t * 1000)) % 24;
    dayOf = (t) => day.format(t * 1000);
  } catch {
    return [...times];
  }
  return times.map((t) => {
    const hour = hourOf(t);
    if (hour === 23) return t + 3600;
    // 01:00 is midnight itself where the clocks went forward at 00:00.
    return hour === 1 && dayOf(t - 3600) === dayOf(t) ? t - 3600 : t;
  });
}
