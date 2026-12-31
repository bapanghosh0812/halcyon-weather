import { numberSeries, object, safeParse } from '@shared/schema.ts';
import { RequestFailure } from '@/core/lib/http.ts';
import { openMeteoJson } from '@/core/weather/openMeteo.ts';
import { GRID_SIZE, gridFor, RAIN_STEPS, type RainGrid } from '@/core/weather/rain.ts';
import { t } from '@/i18n/active.ts';

/** Temperature and wind on the same points as the rain forecast, from two hours ago to twelve ahead. */
export interface AirGrid extends Pick<RainGrid, 'latitude' | 'longitude' | 'dLat' | 'dLon'> {
  times: number[];
  /** Degrees Celsius: [hour][point]. */
  celsius: number[][];
  /** Kilometres per hour. */
  kmh: number[][];
  /** Where the wind comes from, in degrees clockwise from north. */
  from: number[][];
}

const LONGEST = { max: 48 };
const cellSchema = object({
  hourly: object({ time: numberSeries(LONGEST), temperature_2m: numberSeries(LONGEST), wind_speed_10m: numberSeries(LONGEST), wind_direction_10m: numberSeries(LONGEST) }),
});

export async function fetchAirGrid(latitude: number, longitude: number, stepDeg: number, hour: number, signal?: AbortSignal): Promise<AirGrid> {
  const { points, ...shape } = gridFor(latitude, longitude, stepDeg);
  const params = new URLSearchParams({
    latitude: points.map((p) => p.latitude).join(','),
    longitude: points.map((p) => p.longitude).join(','),
    hourly: 'temperature_2m,wind_speed_10m,wind_direction_10m',
    past_hours: '3',
    forecast_hours: String(RAIN_STEPS + 1),
    timeformat: 'unixtime',
  });
  const json = await openMeteoJson(`https://api.open-meteo.com/v1/forecast?${params}`, { timeoutMs: 15_000, ...(signal ? { signal } : {}) });
  const cells = (Array.isArray(json) ? json : [json]).map((cell) => safeParse(cellSchema, cell));
  const times = Array.from({ length: RAIN_STEPS + 2 }, (_, k) => hour + (k - 2) * 3600);
  const read = (name: 'temperature_2m' | 'wind_speed_10m' | 'wind_direction_10m') =>
    times.map((time) =>
      Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, i) => {
        const cell = cells[i];
        const value = cell?.ok ? cell.value.hourly[name][cell.value.hourly.time.indexOf(time)] : null;
        // A map with holes would show weather that is not there.
        if (value === null || value === undefined) throw new RequestFailure('invalid', t().errors.incomplete);
        return value;
      }),
    );
  return { ...shape, times, celsius: read('temperature_2m'), kmh: read('wind_speed_10m'), from: read('wind_direction_10m') };
}

/** The values of a series of hours at one moment, blended between the hour before and the hour after. */
export function atTime(times: readonly number[], hours: readonly number[][], time: number): number[] {
  const last = times.length - 1;
  const at = Math.max(0, Math.min(last, (time - (times[0] as number)) / 3600));
  const i = Math.min(last - 1, Math.floor(at));
  const share = at - i;
  const [a, b] = [hours[i] as number[], hours[i + 1] as number[]];
  return a.map((v, k) => v + ((b[k] as number) - v) * share);
}
