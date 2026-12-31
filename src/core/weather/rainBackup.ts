import { RequestFailure } from '../lib/http.ts';
import { t } from '../../i18n/active.ts';
import { fromMetno, snapCoord } from './metno.ts';
import { GRID_SIZE, gridFor, RAIN_STEPS, type RainGrid, type SpotRain } from './rain.ts';

/** Points per side of the backup: 4 x 4 = 16 places about 78 km apart. */
const SIDE = 4;
const STEP_DEG = 0.7;
/** Requests under way at once, so sixteen places do not arrive at our Worker in one burst. */
const AT_ONCE = 3;

/** One point's answer from /api/forecast; the caller decides how it is fetched and kept. */
export type LoadPoint = (latitude: string, longitude: string) => Promise<unknown>;

/** MET Norway's hours as the map reads them: what falls in the hour from each of `times`. */
export function spotFromMetno(json: unknown, latitude: number, longitude: number, times: readonly number[], now: number): SpotRain | null {
  // In UTC the rows stand on whole hours, and each holds the rain of the hour before it.
  const forecast = fromMetno(json, latitude, longitude, 'UTC', now);
  if (!forecast) return null;
  const { time, precipitation, weather_code: codes } = forecast.hourly;
  const at = times.map((start) => time!.indexOf(start + 3600));
  if (at.some((i) => i < 0 || precipitation![i] === null)) return null;
  return { times: [...times], rain: at.map((i) => precipitation![i] as number), codes: at.map((i) => codes![i] ?? -1) };
}

export const rainHours = (now: number): number[] => Array.from({ length: RAIN_STEPS }, (_, k) => Math.floor(now / 3600) * 3600 + k * 3600);

/**
 * The forecast grid when Open-Meteo cannot be had: MET Norway at a few places
 * around, spread smoothly over the same points the map already draws.
 */
export async function fetchBackupGrid(latitude: number, longitude: number, load: LoadPoint, now = Date.now() / 1000, signal?: AbortSignal): Promise<RainGrid> {
  const { points, ...frame } = gridFor(latitude, longitude);
  const times = rainHours(now);
  const half = (SIDE - 1) / 2;
  const stretch = frame.dLon / frame.dLat;
  const coarse = Array.from({ length: SIDE * SIDE }, (_, i) => ({
    latitude: Math.max(-89.9, Math.min(89.9, frame.latitude + (Math.floor(i / SIDE) - half) * STEP_DEG)),
    longitude: ((((frame.longitude + ((i % SIDE) - half) * STEP_DEG * stretch + 180) % 360) + 360) % 360) - 180,
  }));
  const spots: (SpotRain | null)[] = [];
  let next = 0;
  const worker = async () => {
    while (next < coarse.length && !signal?.aborted) {
      const i = next++;
      const p = coarse[i]!;
      spots[i] = await load(snapCoord(p.latitude), snapCoord(p.longitude))
        .then((json) => spotFromMetno(json, p.latitude, p.longitude, times, now))
        .catch(() => null);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  // Most places must answer; the odd missing one borrows from the nearest that did.
  if (spots.filter(Boolean).length < coarse.length * 0.75) throw new RequestFailure('invalid', t().errors.rainIncomplete);
  const filled = coarse.map((_, i) => {
    if (spots[i]) return spots[i] as SpotRain;
    const far = (j: number) => Math.hypot((j % SIDE) - (i % SIDE), Math.floor(j / SIDE) - Math.floor(i / SIDE));
    const near = coarse.map((_p, j) => j).filter((j) => spots[j]).sort((a, b) => far(a) - far(b))[0]!;
    return spots[near] as SpotRain;
  });

  const middle = (GRID_SIZE - 1) / 2;
  const clamp = (v: number) => Math.max(0, Math.min(SIDE - 1, v));
  // Where each map point lies among the coarse ones; beyond the outermost it takes their value.
  const where = points.map((_, i) => {
    const x = clamp((((i % GRID_SIZE) - middle) * frame.dLat) / STEP_DEG + half);
    const y = clamp(((Math.floor(i / GRID_SIZE) - middle) * frame.dLat) / STEP_DEG + half);
    const [c, r] = [Math.min(SIDE - 2, Math.floor(x)), Math.min(SIDE - 2, Math.floor(y))];
    return { c, r, tx: x - c, ty: y - r, near: Math.round(y) * SIDE + Math.round(x) };
  });
  const rain = times.map((_, k) =>
    where.map(({ c, r, tx, ty }) => {
      const at = (row: number, col: number) => filled[row * SIDE + col]!.rain[k]!;
      return (at(r, c) * (1 - tx) + at(r, c + 1) * tx) * (1 - ty) + (at(r + 1, c) * (1 - tx) + at(r + 1, c + 1) * tx) * ty;
    }),
  );
  const codes = times.map((_, k) => where.map(({ near }) => filled[near]!.codes[k]!));
  return { ...frame, times, rain, codes };
}
