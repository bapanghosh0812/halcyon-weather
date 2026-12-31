import { hourAt, hourIndexAt } from '../weather/derive.ts';
import type { Forecast } from '../weather/model.ts';

/**
 * Rain in the next two hours, quarter by quarter: when it starts, when it
 * stops, how hard it falls. Null when none is due, so the card only shows up
 * when there is something to say.
 */

const QUARTER = 15 * 60;
export const RAIN_QUARTERS = 8;
/** Less than this in a quarter hour is a trace nobody opens an umbrella for (mm). */
const WET_MM = 0.1;

export interface RainSoon {
  state: 'starts' | 'stops' | 'lasts';
  /** Minutes until it starts or stops, in steps of five. */
  minutes: number;
  /** When rain that is still to come should be over; null when it goes on past the two hours. */
  until: number | null;
  /** Weather code of the hour the rain falls in, for its name. */
  code: number;
  /** mm in each quarter hour. */
  bars: { time: number; mm: number }[];
}

const inFives = (seconds: number) => Math.max(5, Math.round(seconds / 300) * 5);

export function rainSoon(forecast: Forecast, now: number): RainSoon | null {
  const quarters = forecast.quarters;
  if (!quarters) return null;
  const from = quarters.time.findIndex((t) => t + QUARTER > now);
  if (from === -1) return null;
  const all = quarters.time.slice(from).map((time, i) => ({ time, mm: quarters.precipitation[from + i] ?? 0 }));
  const bars = all.slice(0, RAIN_QUARTERS);
  // An old forecast (offline) runs out before the two hours do.
  if (bars.length < RAIN_QUARTERS || (bars[0] as { time: number }).time > now) return null;

  const wet = (i: number) => (all[i]?.mm ?? 0) >= WET_MM;
  /** The first quarter from `i` that starts a dry half hour: one dry quarter between showers is no end. */
  const dryFrom = (i: number) => {
    for (let k = i; k < all.length; k += 1) if (!wet(k) && !wet(k + 1)) return k;
    return -1;
  };
  const start = bars.findIndex((_, i) => wet(i));
  if (start === -1) return null;
  const end = dryFrom(start);
  const code = hourAt(forecast, hourIndexAt(forecast, (all[start] as { time: number }).time)).weatherCode;
  if (start > 0) {
    const begins = (all[start] as { time: number }).time;
    return { state: 'starts', minutes: inFives(begins - now), until: end === -1 ? null : (all[end] as { time: number }).time, code, bars };
  }
  if (end === -1 || end >= RAIN_QUARTERS) return { state: 'lasts', minutes: 0, until: end === -1 ? null : (all[end] as { time: number }).time, code, bars };
  const stops = (all[end] as { time: number }).time;
  return { state: 'stops', minutes: inFives(stops - now), until: stops, code, bars };
}
