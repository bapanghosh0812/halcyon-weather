/**
 * The usual day and night temperatures around the world, as small files the
 * build writes: one for each 10° × 10° piece (/usual/<column>_<row>.json, the
 * same pieces as the map's town names). Averages of 1961 to 1990, CRU CL 2.0.
 */

/** [latitude, longitude, height in metres, 12 usual highs, 12 usual lows], temperatures in tenths of a degree. */
export type UsualRow = number[];

export const USUAL_ROW_LENGTH = 27;

/** Air cools by about this much with every metre. */
const LAPSE_PER_METRE = 0.0065;
/** The nearest known spot must be this close, and at a height that still compares. */
const MAX_KM = 45;
const MAX_HEIGHT_GAP = 1000;
/** Days of the year the monthly averages stand for. */
const MID_MONTH = [15, 46, 75, 105, 135, 166, 196, 227, 258, 288, 319, 349];

export interface Usual {
  high: number;
  low: number;
}

/** Between the middles of two months the usual temperature moves gradually. */
function onDay(months: readonly number[], dayOfYear: number): number {
  const next = MID_MONTH.findIndex((d) => d > dayOfYear);
  const [a, b] = next <= 0 ? [11, 0] : [next - 1, next];
  const start = (MID_MONTH[a] as number) - (next === 0 ? 365 : 0);
  const end = (MID_MONTH[b] as number) + (next === -1 ? 365 : 0);
  const share = (dayOfYear - start) / (end - start);
  return ((months[a] as number) * (1 - share) + (months[b] as number) * share) / 10;
}

/** What is usual at a place on a day of the year; null where no known spot is near enough. */
export function usualAt(rows: readonly UsualRow[], latitude: number, longitude: number, height: number, dayOfYear: number): Usual | null {
  let best: UsualRow | null = null;
  let nearest = MAX_KM;
  for (const row of rows) {
    if (row.length !== USUAL_ROW_LENGTH) continue;
    const north = ((row[0] as number) - latitude) * 111;
    const east = ((row[1] as number) - longitude) * 111 * Math.cos((latitude * Math.PI) / 180);
    const distance = Math.hypot(north, east);
    if (distance < nearest && Math.abs((row[2] as number) - height) <= MAX_HEIGHT_GAP) {
      nearest = distance;
      best = row;
    }
  }
  if (!best) return null;
  const shift = ((best[2] as number) - height) * LAPSE_PER_METRE;
  return { high: onDay(best.slice(3, 15), dayOfYear) + shift, low: onDay(best.slice(15, 27), dayOfYear) + shift };
}
