import { fill, t } from '../../i18n/active.ts';
import { RAIN_ENDPOINT, RAIN_VIEW_KM, rainResponseSchema, type RainReport, type RainResponse } from '@shared/rain-contract.ts';
import { numberSeries, object, safeParse } from '@shared/schema.ts';
import { RequestFailure } from '../lib/http.ts';
import { openMeteoJson } from './openMeteo.ts';

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

/** Points per side of the forecast grid: 9 × 9 = 81 places about 33 km apart. */
export const GRID_SIZE = 9;
const GRID_STEP_DEG = 0.3;
/** The wider grid for a map that shows a whole region: points about 130 km apart, 1,000 km across. */
export const WIDE_STEP_DEG = 1.2;
/** The current hour and the twelve after it. */
export const RAIN_STEPS = 13;
/** Millimetres in an hour that count as rain in words; the map draws from 0.1 mm. */
export const RAIN_MIN_MM = 0.2;

const KM_PER_LAT = 110.57;
const kmPerLon = (latitude: number) => 111.32 * Math.cos((latitude * Math.PI) / 180);
const round3 = (value: number) => Math.round(value * 1000) / 1000;
const wrapLon = (value: number) => ((((value + 180) % 360) + 360) % 360) - 180;

export interface RainGrid {
  /** Centre of the grid. */
  latitude: number;
  longitude: number;
  /** Spacing between neighbouring points, in degrees. */
  dLat: number;
  dLon: number;
  /** Start of each hour shown (unix seconds); its rain falls in the hour after. */
  times: number[];
  /** Millimetres of rain (or melted snow) per hour: [step][row * GRID_SIZE + col], row 0 in the south, col 0 in the west. */
  rain: number[][];
  /** WMO weather code per hour and point, −1 where missing. */
  codes: number[][];
}

interface Point {
  latitude: number;
  longitude: number;
}

/** The grid around a place: centred to a tenth of a degree so neighbours share it, and square on the ground. */
export function gridFor(latitude: number, longitude: number, stepDeg = GRID_STEP_DEG): Omit<RainGrid, 'times' | 'rain' | 'codes'> & { points: Point[] } {
  const lat = Math.max(-85, Math.min(85, Math.round(latitude * 10) / 10));
  const lon = Math.round(wrapLon(longitude) * 10) / 10;
  const dLat = stepDeg;
  const dLon = Math.min(5 * stepDeg, stepDeg / Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  const half = (GRID_SIZE - 1) / 2;
  const points: Point[] = [];
  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      points.push({
        latitude: round3(Math.max(-89.9, Math.min(89.9, lat + (row - half) * dLat))),
        longitude: round3(wrapLon(lon + (col - half) * dLon)),
      });
    }
  }
  return { latitude: lat, longitude: lon, dLat, dLon, points };
}

const cellSchema = object({
  hourly: object({
    time: numberSeries({ max: 48 }),
    precipitation: numberSeries({ max: 48 }),
    weather_code: numberSeries({ max: 48 }),
  }),
});

/**
 * Forecast rain for the next 12 hours on a grid around a place (Open-Meteo,
 * the same models as the rest of the app). Open-Meteo labels each hour's rain
 * at the hour's end, so the rain falling from `times[k]` is read at `times[k] + 1 h`.
 */
export async function fetchRainGrid(latitude: number, longitude: number, now = Date.now() / 1000, signal?: AbortSignal, stepDeg = GRID_STEP_DEG): Promise<RainGrid> {
  const grid = gridFor(latitude, longitude, stepDeg);
  const params = new URLSearchParams({
    latitude: grid.points.map((p) => p.latitude).join(','),
    longitude: grid.points.map((p) => p.longitude).join(','),
    hourly: 'precipitation,weather_code',
    forecast_hours: String(RAIN_STEPS + 2),
    timeformat: 'unixtime',
  });
  const json = await openMeteoJson(`${FORECAST_URL}?${params}`, { timeoutMs: 15_000, ...(signal ? { signal } : {}) });
  const list: unknown[] = Array.isArray(json) ? json : [json];
  const hour = Math.floor(now / 3600) * 3600;
  const times = Array.from({ length: RAIN_STEPS }, (_, k) => hour + k * 3600);
  const cells = GRID_SIZE * GRID_SIZE;
  const rain = times.map(() => new Array<number>(cells).fill(0));
  const codes = times.map(() => new Array<number>(cells).fill(-1));
  let filled = 0;
  for (let i = 0; i < cells; i++) {
    const parsed = safeParse(cellSchema, list[i]);
    if (!parsed.ok) continue;
    const { time, precipitation, weather_code: code } = parsed.value.hourly;
    times.forEach((start, k) => {
      const at = time.indexOf(start + 3600);
      const mm = at === -1 ? null : precipitation[at];
      if (mm === null || mm === undefined) return;
      (rain[k] as number[])[i] = Math.max(0, mm);
      (codes[k] as number[])[i] = code[at] ?? -1;
      filled++;
    });
  }
  // Most of the grid must be there; a map with holes would show rain-free gaps that aren't real.
  if (filled < cells * RAIN_STEPS * 0.9) throw new RequestFailure('invalid', t().errors.rainIncomplete);
  const { points: _points, ...frame } = grid;
  return { ...frame, times, rain, codes };
}

export interface SpotRain {
  /** Start of each hour (unix seconds); its rain falls in the hour after. */
  times: number[];
  /** Millimetres per hour. */
  rain: number[];
  codes: number[];
}

/** The next 12 hours of rain at one spot, for a tap on the map. */
export async function fetchSpotRain(latitude: number, longitude: number, now = Date.now() / 1000, signal?: AbortSignal): Promise<SpotRain> {
  const params = new URLSearchParams({
    latitude: latitude.toFixed(2),
    longitude: wrapLon(longitude).toFixed(2),
    hourly: 'precipitation,weather_code',
    forecast_hours: String(RAIN_STEPS + 2),
    timeformat: 'unixtime',
  });
  const parsed = safeParse(cellSchema, await openMeteoJson(`${FORECAST_URL}?${params}`, { timeoutMs: 12_000, ...(signal ? { signal } : {}) }));
  const hour = Math.floor(now / 3600) * 3600;
  const times = Array.from({ length: RAIN_STEPS }, (_, k) => hour + k * 3600);
  const at = parsed.ok ? times.map((start) => parsed.value.hourly.time.indexOf(start + 3600)) : [];
  if (!parsed.ok || at.includes(-1)) throw new RequestFailure('invalid', t().errors.rainIncomplete);
  const { precipitation, weather_code: codes } = parsed.value.hourly;
  return { times, rain: at.map((i) => Math.max(0, precipitation[i] ?? 0)), codes: at.map((i) => codes[i] ?? -1) };
}

/** Airport reports around a place, via Halcyon's own backend; null when unavailable. */
export async function fetchRainReports(latitude: number, longitude: number, signal?: AbortSignal): Promise<RainResponse | null> {
  const snap = (value: number) => (Math.round(value * 4) / 4).toFixed(2);
  const params = new URLSearchParams({ lat: snap(latitude), lon: snap(longitude) });
  try {
    const response = await fetch(`${RAIN_ENDPOINT}?${params}`, {
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
      ...(signal ? { signal } : {}),
    });
    if (!response.ok || !(response.headers.get('content-type') ?? '').includes('application/json')) return null;
    const parsed = safeParse(rainResponseSchema, await response.json());
    return parsed.ok ? parsed.value : null;
  } catch {
    return null;
  }
}

/* ---------------- Reading the grid ---------------- */

/** Where a point lies from the place: kilometres east (x) and north (y). */
export function project(place: Point, point: Point): { x: number; y: number } {
  return { x: wrapLon(point.longitude - place.longitude) * kmPerLon(place.latitude), y: (point.latitude - place.latitude) * KM_PER_LAT };
}

export type FieldSampler = (values: readonly number[], x: number, y: number) => number | null;

/** Bilinear reading of a grid field at `x` km east and `y` km north of the place; null outside the grid. */
export function samplerFor(grid: Pick<RainGrid, 'latitude' | 'longitude' | 'dLat' | 'dLon'>, place: Point): FieldSampler {
  const half = (GRID_SIZE - 1) / 2;
  const perLon = kmPerLon(place.latitude);
  const offsetLon = wrapLon(place.longitude - grid.longitude);
  const offsetLat = place.latitude - grid.latitude;
  return (values, x, y) => {
    const fx = (x / perLon + offsetLon) / grid.dLon + half;
    const fy = (y / KM_PER_LAT + offsetLat) / grid.dLat + half;
    if (!(fx >= 0 && fy >= 0 && fx <= GRID_SIZE - 1 && fy <= GRID_SIZE - 1)) return null;
    const c0 = Math.min(GRID_SIZE - 2, Math.floor(fx));
    const r0 = Math.min(GRID_SIZE - 2, Math.floor(fy));
    const tx = fx - c0;
    const ty = fy - r0;
    const v = (r: number, c: number) => values[r * GRID_SIZE + c] ?? 0;
    return (v(r0, c0) * (1 - tx) + v(r0, c0 + 1) * tx) * (1 - ty) + (v(r0 + 1, c0) * (1 - tx) + v(r0 + 1, c0 + 1) * tx) * ty;
  };
}

const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
const THUNDER_CODES = new Set([95, 96, 99]);
export const isSnowCode = (code: number) => SNOW_CODES.has(code);
export const isThunderCode = (code: number) => THUNDER_CODES.has(code);

/** 1 where the grid's weather is snow, 0 elsewhere: blended like rain, it tints snowy areas. */
export const snowField = (codes: readonly number[]) => codes.map((c) => (SNOW_CODES.has(c) ? 1 : 0));

export interface RainSpot {
  /** Hour of the grid (0 = now). */
  step: number;
  distanceKm: number;
  /** Degrees clockwise from north, from the place. */
  bearing: number;
}

export interface RainOutlook {
  /** Millimetres expected at the place itself in each hour shown. */
  here: number[];
  /** Hour (step) rain is first expected here, if within the next 12 hours. */
  startsStep: number | null;
  /** When it is raining here now: the first dry hour, if any. */
  stopsStep: number | null;
  /** The nearest rain at the first hour any appears within the map. */
  nearest: RainSpot | null;
  /** When there is rain nearby now but not here: whether it comes closer over the next three hours. */
  trend: 'closer' | 'away' | 'steady' | null;
  /** The nearest thunderstorm the models expect within the map, at the first hour one appears. */
  thunder: RainSpot | null;
  /** The heaviest hourly rain anywhere on the map in the next 12 hours, in millimetres. */
  heaviest: number;
}

const bearingOf = (x: number, y: number) => ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;

/**
 * What the grid says about the place and its surroundings, hour by hour.
 * `measured` is what radar shows over the place right now, which counts for
 * more than the models' current hour.
 */
export function readOutlook(grid: RainGrid, place: Point, viewKm = RAIN_VIEW_KM, measured: boolean | null = null): RainOutlook {
  const sample = samplerFor(grid, place);
  const here = grid.rain.map((field) => Math.max(0, sample(field, 0, 0) ?? 0));
  if (measured === false) here[0] = 0;
  if (measured === true) here[0] = Math.max(RAIN_MIN_MM, here[0] ?? 0);
  const wetNow = (here[0] ?? 0) >= RAIN_MIN_MM;
  const firstWet = here.findIndex((mm) => mm >= RAIN_MIN_MM);
  const stopsAt = wetNow ? here.findIndex((mm) => mm < RAIN_MIN_MM) : -1;

  // Nearest rain at each hour, sampled every 4 km inside the circle the map shows.
  const SPACING = 4;
  const reach = Math.floor(viewKm / SPACING);
  const nearestAt = (step: number): RainSpot | null => {
    const field = grid.rain[step] as number[];
    let best: RainSpot | null = null;
    for (let j = -reach; j <= reach; j++) {
      for (let i = -reach; i <= reach; i++) {
        const x = i * SPACING;
        const y = j * SPACING;
        const d = Math.hypot(x, y);
        if (d > viewKm || (best && d >= best.distanceKm)) continue;
        if ((sample(field, x, y) ?? 0) >= RAIN_MIN_MM) best = { step, distanceKm: d, bearing: bearingOf(x, y) };
      }
    }
    return best;
  };
  const perStep = grid.rain.map((_, step) => nearestAt(step));
  const nearest = perStep.find((spot) => spot !== null) ?? null;

  let trend: RainOutlook['trend'] = null;
  const now = perStep[0];
  if (!wetNow && now) {
    const soon = perStep.slice(1, 4).filter((s): s is RainSpot => s !== null);
    if (!soon.length) trend = 'away';
    else {
      const closest = Math.min(...soon.map((s) => s.distanceKm));
      trend = closest < now.distanceKm - 10 ? 'closer' : closest > now.distanceKm + 10 ? 'away' : 'steady';
    }
  }

  // Thunderstorms: grid points the models flag, inside the map.
  let thunder: RainSpot | null = null;
  const half = (GRID_SIZE - 1) / 2;
  for (let step = 0; step < grid.codes.length; step++) {
    const codes = grid.codes[step] as number[];
    for (let index = 0; index < codes.length; index++) {
      if (!THUNDER_CODES.has(codes[index] as number)) continue;
      const row = Math.floor(index / GRID_SIZE);
      const col = index % GRID_SIZE;
      const { x, y } = project(place, { latitude: grid.latitude + (row - half) * grid.dLat, longitude: grid.longitude + (col - half) * grid.dLon });
      const d = Math.hypot(x, y);
      if (d <= viewKm && (!thunder || d < thunder.distanceKm)) thunder = { step, distanceKm: d, bearing: bearingOf(x, y) };
    }
    if (thunder) break;
  }

  let heaviest = 0;
  for (const field of grid.rain) {
    for (let j = -reach; j <= reach; j += 2) {
      for (let i = -reach; i <= reach; i += 2) {
        if (Math.hypot(i * SPACING, j * SPACING) > viewKm) continue;
        heaviest = Math.max(heaviest, sample(field, i * SPACING, j * SPACING) ?? 0);
      }
    }
  }

  return {
    here,
    startsStep: wetNow ? 0 : firstWet === -1 ? null : firstWet,
    stopsStep: stopsAt === -1 ? null : stopsAt,
    nearest,
    trend,
    thunder,
    heaviest,
  };
}

/* ---------------- Words ---------------- */

const directionIndex = (bearing: number) => Math.round((((bearing % 360) + 360) % 360) / 45) % 8;
/** "northeast", in the active language. */
export const directionName = (bearing: number) => t().rain.directions[directionIndex(bearing)] ?? '';

export interface RainWords {
  /** Distance in metres, written in the user's units. */
  distance: (metres: number) => string;
  /** Clock hour, such as "4 PM". */
  hour: (t: number) => string;
}

/** A distance rounded the way people say it: to 5 km (or 5 miles) past 20. */
const roughly = (km: number, words: RainWords) => words.distance((km < 20 ? Math.max(1, Math.round(km)) : Math.round(km / 5) * 5) * 1000);

/** The map's summary: a headline about the place and a line about what is around it. */
export function outlookText(o: RainOutlook, times: readonly number[], words: RainWords, viewKm = RAIN_VIEW_KM): { headline: string; detail: string } {
  const w = t().rain;
  const at = (step: number) => (step === 0 ? w.now : fill(w.around, { time: words.hour(times[step] as number) }));
  const where = (spot: RainSpot) => fill(w.where, { distance: roughly(spot.distanceKm, words), direction: directionName(spot.bearing) });
  const storm = o.thunder ? ` ${fill(w.storm, { where: where(o.thunder), when: at(o.thunder.step) })}` : '';

  if (o.startsStep === 0) {
    const ends = o.stopsStep !== null ? fill(w.easeOff, { when: at(o.stopsStep) }) : w.continues;
    return { headline: w.hereNow, detail: `${ends}${storm}` };
  }
  if (o.startsStep !== null) {
    const now = o.nearest && o.nearest.step === 0 ? fill(w.nearestNow, { where: where(o.nearest) }) : '';
    return { headline: fill(w.likelyFrom, { when: at(o.startsStep) }), detail: `${now}${storm}`.trim() || w.dryUntilThen };
  }
  if (o.nearest) {
    const nearest = o.trend === 'closer' ? w.nearestCloser : o.trend === 'away' ? w.nearestAway : w.nearest;
    const line = o.nearest.step === 0 ? fill(nearest, { where: where(o.nearest) }) : fill(w.mayPass, { where: where(o.nearest), when: at(o.nearest.step) });
    return { headline: w.noneHere, detail: `${line}${storm}` };
  }
  return {
    headline: w.noneNearby,
    detail: `${fill(w.noneWithin, { distance: words.distance(viewKm * 1000) })}${storm}`,
  };
}

/** What the next hours bring at one spot, in a sentence. `wetNow` is what radar shows there, when it is known. */
export function spotText(spot: SpotRain, words: RainWords, wetNow: boolean | null): string {
  const w = t().rain;
  const wet = spot.rain.map((mm) => mm >= RAIN_MIN_MM);
  if (wetNow !== null) wet[0] = wetNow;
  const at = (step: number) => fill(w.around, { time: words.hour(spot.times[step] as number) });
  if (wet[0]) {
    const stops = wet.indexOf(false);
    return stops === -1 ? w.continues : fill(w.easeOff, { when: at(stops) });
  }
  const starts = wet.indexOf(true);
  return starts === -1 ? w.noneHere : fill(w.likelyFrom, { when: at(starts) });
}

/** How hard it rains or snows, in words: "Light rain", "Heavy snow", "No rain". */
export function amountText(mm: number, snow = false): string {
  const w = t().rain;
  const kind = snow ? 'snow' : 'rain';
  if (mm < RAIN_MIN_MM * 0.75) return w.noRain;
  return (mm < 2.5 ? w.kindsLight : mm < 7.6 ? w.kinds : w.kindsHeavy)[kind];
}

/** An airport's weather in words: "Light rain", "Showers nearby", "No rain, mist". */
export function reportText(r: Pick<RainReport, 'kind' | 'intensity' | 'nearby' | 'code'>): string {
  const w = t().rain;
  if (r.kind === 'dry') {
    const code = r.code ?? '';
    const extra = /FG/.test(code) ? 'fog' : /BR/.test(code) ? 'mist' : /HZ/.test(code) ? 'haze' : /FU/.test(code) ? 'smoke' : /DU|SA|SS|DS/.test(code) ? 'dust' : null;
    return extra ? fill(w.noRainWith, { extra: w.extras[extra] }) : w.noRain;
  }
  if (r.nearby) return fill(w.nearby, { kind: w.kinds[r.kind] });
  if (r.intensity === 'light') return w.kindsLight[r.kind];
  if (r.intensity === 'heavy') return w.kindsHeavy[r.kind];
  return w.kinds[r.kind];
}
