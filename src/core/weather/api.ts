import {
  array,
  integer,
  nullable,
  number,
  numberSeries,
  object,
  optional,
  SchemaError,
  string,
} from '@shared/schema.ts';
import { getJson, RequestFailure } from '../lib/http.ts';
import type { AirQuality, DailySeries, Forecast, HourlySeries, Place, PlaceSnapshot } from './model.ts';

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const AIR_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const REVERSE_URL = 'https://api.bigdatacloud.net/data/reverse-geocode-client';

/** ~110 m precision: enough for weather, kinder to privacy, better for caching. */
export const roundCoord = (value: number) => Math.round(value * 1000) / 1000;

const CURRENT_VARS = [
  'temperature_2m',
  'relative_humidity_2m',
  'apparent_temperature',
  'is_day',
  'precipitation',
  'weather_code',
  'cloud_cover',
  'pressure_msl',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'visibility',
  'uv_index',
  'dew_point_2m',
] as const;

const HOURLY_VARS = [
  'temperature_2m',
  'apparent_temperature',
  'precipitation_probability',
  'precipitation',
  'weather_code',
  'uv_index',
  'is_day',
  'wind_speed_10m',
  'wind_gusts_10m',
  'wind_direction_10m',
  'relative_humidity_2m',
  'dew_point_2m',
  'visibility',
  'pressure_msl',
  'cloud_cover',
] as const;

const DAILY_VARS = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'apparent_temperature_max',
  'apparent_temperature_min',
  'sunrise',
  'sunset',
  'daylight_duration',
  'sunshine_duration',
  'uv_index_max',
  'precipitation_sum',
  'precipitation_probability_max',
  'precipitation_hours',
  'wind_speed_10m_max',
  'wind_gusts_10m_max',
  'wind_direction_10m_dominant',
] as const;

const maybeNumber = nullable(number());

function seriesShape<const K extends readonly string[]>(keys: K, max: number) {
  const shape = { time: numberSeries({ max }) } as Record<string, ReturnType<typeof numberSeries>>;
  for (const key of keys) shape[key] = numberSeries({ max });
  return object(shape);
}

const forecastSchema = object({
  latitude: number({ min: -90, max: 90 }),
  longitude: number({ min: -180, max: 180 }),
  timezone: string({ min: 1, max: 64 }),
  utc_offset_seconds: integer({ min: -50_400, max: 50_400 }),
  elevation: optional(number()),
  current: object(Object.fromEntries([['time', number()], ...CURRENT_VARS.map((key) => [key, maybeNumber])]) as Record<string, typeof maybeNumber>),
  hourly: seriesShape(HOURLY_VARS, 480),
  daily: seriesShape(DAILY_VARS, 20),
});

/**
 * Weather series occasionally contain `null` gaps. Fill each gap from its
 * nearest neighbour (or a neutral fallback) so charts and maths stay finite.
 */
export function fillSeries(values: (number | null)[] | undefined, length: number, fallback = 0): number[] {
  const source = values ?? [];
  const out = new Array<number>(length);
  let last: number | null = null;
  for (let i = 0; i < length; i++) {
    const value = source[i] ?? null;
    if (value !== null) last = value;
    out[i] = value ?? last ?? Number.NaN;
  }
  let next: number | null = null;
  for (let i = length - 1; i >= 0; i--) {
    if (!Number.isNaN(out[i])) next = out[i] ?? null;
    else out[i] = next ?? fallback;
  }
  return out;
}

function toForecast(raw: ReturnType<typeof forecastSchema>): Forecast {
  const h = raw.hourly as Record<string, (number | null)[]>;
  const d = raw.daily as Record<string, (number | null)[]>;
  const c = raw.current as Record<string, number | null>;

  const hourTimes = (h.time ?? []).filter((t): t is number => t !== null);
  const dayTimes = (d.time ?? []).filter((t): t is number => t !== null);
  const hn = hourTimes.length;
  const dn = dayTimes.length;
  if (hn < 24 || dn < 2) throw new RequestFailure('invalid', 'The forecast came back incomplete.');

  const hs = (key: string, fallback = 0) => fillSeries(h[key], hn, fallback);
  const ds = (key: string, fallback = 0) => fillSeries(d[key], dn, fallback);

  const hourly: HourlySeries = {
    time: hourTimes,
    temperature: hs('temperature_2m'),
    feelsLike: hs('apparent_temperature'),
    precipProbability: hs('precipitation_probability'),
    precipitation: hs('precipitation'),
    weatherCode: hs('weather_code'),
    uvIndex: hs('uv_index'),
    isDay: hs('is_day').map((v) => v >= 0.5),
    windSpeed: hs('wind_speed_10m'),
    windGusts: hs('wind_gusts_10m'),
    windDirection: hs('wind_direction_10m'),
    humidity: hs('relative_humidity_2m', 50),
    dewPoint: hs('dew_point_2m'),
    visibility: hs('visibility', 10_000),
    pressure: hs('pressure_msl', 1013),
    cloudCover: hs('cloud_cover'),
  };

  const daily: DailySeries = {
    time: dayTimes,
    weatherCode: ds('weather_code'),
    tempMax: ds('temperature_2m_max'),
    tempMin: ds('temperature_2m_min'),
    feelsMax: ds('apparent_temperature_max'),
    feelsMin: ds('apparent_temperature_min'),
    sunrise: ds('sunrise'),
    sunset: ds('sunset'),
    daylight: ds('daylight_duration'),
    sunshine: ds('sunshine_duration'),
    uvMax: ds('uv_index_max'),
    precipSum: ds('precipitation_sum'),
    precipProbMax: ds('precipitation_probability_max'),
    precipHours: ds('precipitation_hours'),
    windMax: ds('wind_speed_10m_max'),
    gustMax: ds('wind_gusts_10m_max'),
    windDirection: ds('wind_direction_10m_dominant'),
  };

  // Fill any missing "current" reading from the matching hourly slot.
  const time = typeof c.time === 'number' ? c.time : Math.floor(Date.now() / 1000);
  let slot = 0;
  for (let i = 0; i < hn; i++) if ((hourTimes[i] ?? 0) <= time) slot = i;
  const pick = (key: string, hourly: number[]) => (typeof c[key] === 'number' ? (c[key] as number) : (hourly[slot] ?? 0));

  return {
    latitude: raw.latitude,
    longitude: raw.longitude,
    timezone: raw.timezone,
    utcOffset: raw.utc_offset_seconds,
    elevation: raw.elevation ?? 0,
    fetchedAt: Date.now(),
    current: {
      time,
      temperature: pick('temperature_2m', hourly.temperature),
      feelsLike: pick('apparent_temperature', hourly.feelsLike),
      humidity: pick('relative_humidity_2m', hourly.humidity),
      dewPoint: pick('dew_point_2m', hourly.dewPoint),
      isDay: typeof c.is_day === 'number' ? c.is_day >= 0.5 : (hourly.isDay[slot] ?? true),
      weatherCode: pick('weather_code', hourly.weatherCode),
      cloudCover: pick('cloud_cover', hourly.cloudCover),
      pressure: pick('pressure_msl', hourly.pressure),
      windSpeed: pick('wind_speed_10m', hourly.windSpeed),
      windGusts: pick('wind_gusts_10m', hourly.windGusts),
      windDirection: pick('wind_direction_10m', hourly.windDirection),
      precipitation: pick('precipitation', hourly.precipitation),
      visibility: pick('visibility', hourly.visibility),
      uvIndex: pick('uv_index', hourly.uvIndex),
    },
    hourly,
    daily,
  };
}

function parseOrFail<T>(parse: () => T): T {
  try {
    return parse();
  } catch (error) {
    if (error instanceof SchemaError) throw new RequestFailure('invalid', 'The weather service sent data Halcyon could not verify.');
    throw error;
  }
}

export async function fetchForecast(latitude: number, longitude: number, signal?: AbortSignal): Promise<Forecast> {
  const params = new URLSearchParams({
    latitude: String(roundCoord(latitude)),
    longitude: String(roundCoord(longitude)),
    current: CURRENT_VARS.join(','),
    hourly: HOURLY_VARS.join(','),
    daily: DAILY_VARS.join(','),
    timezone: 'auto',
    timeformat: 'unixtime',
    forecast_days: '14',
    past_days: '1',
  });
  const json = await getJson(`${FORECAST_URL}?${params}`, signal ? { signal } : {});
  return parseOrFail(() => toForecast(forecastSchema(json)));
}

const AIR_CURRENT = [
  'us_aqi',
  'european_aqi',
  'pm2_5',
  'pm10',
  'ozone',
  'nitrogen_dioxide',
  'sulphur_dioxide',
  'carbon_monoxide',
  'dust',
  'alder_pollen',
  'birch_pollen',
  'grass_pollen',
  'mugwort_pollen',
  'olive_pollen',
  'ragweed_pollen',
] as const;

const airSchema = object({
  current: optional(object(Object.fromEntries(AIR_CURRENT.map((key) => [key, maybeNumber])) as Record<string, typeof maybeNumber>)),
  hourly: optional(object({ time: numberSeries({ max: 200 }), us_aqi: numberSeries({ max: 200 }) })),
});

export async function fetchAirQuality(latitude: number, longitude: number, signal?: AbortSignal): Promise<AirQuality> {
  const params = new URLSearchParams({
    latitude: String(roundCoord(latitude)),
    longitude: String(roundCoord(longitude)),
    current: AIR_CURRENT.join(','),
    hourly: 'us_aqi',
    timezone: 'auto',
    timeformat: 'unixtime',
    forecast_days: '4',
  });
  const json = await getJson(`${AIR_URL}?${params}`, signal ? { signal } : {});
  const raw = parseOrFail(() => airSchema(json));
  const c = (raw.current ?? {}) as Record<string, number | null | undefined>;
  const v = (key: string) => (typeof c[key] === 'number' ? (c[key] as number) : null);

  const pollen = {
    alder: v('alder_pollen'),
    birch: v('birch_pollen'),
    grass: v('grass_pollen'),
    mugwort: v('mugwort_pollen'),
    olive: v('olive_pollen'),
    ragweed: v('ragweed_pollen'),
  };
  const hasPollen = Object.values(pollen).some((value) => value !== null);

  const times = (raw.hourly?.time ?? []).filter((t): t is number => t !== null);
  return {
    fetchedAt: Date.now(),
    usAqi: v('us_aqi'),
    europeanAqi: v('european_aqi'),
    pollutants: {
      pm2_5: v('pm2_5'),
      pm10: v('pm10'),
      ozone: v('ozone'),
      nitrogenDioxide: v('nitrogen_dioxide'),
      sulphurDioxide: v('sulphur_dioxide'),
      carbonMonoxide: v('carbon_monoxide'),
      dust: v('dust'),
    },
    pollen: hasPollen ? pollen : null,
    hourly: { time: times, usAqi: (raw.hourly?.us_aqi ?? []).slice(0, times.length) },
  };
}

const geocodeSchema = object({
  results: optional(
    array(
      object({
        id: integer({ min: 0 }),
        name: string({ min: 1, max: 120 }),
        latitude: number({ min: -90, max: 90 }),
        longitude: number({ min: -180, max: 180 }),
        country: optional(string({ max: 80 })),
        country_code: optional(string({ max: 4 })),
        admin1: optional(string({ max: 120 })),
        timezone: optional(string({ max: 64 })),
        population: optional(number({ min: 0 })),
      }),
      { max: 20 },
    ),
  ),
});

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const name = query.trim().slice(0, 80);
  if (name.length < 2) return [];
  const params = new URLSearchParams({ name, count: '8', language: 'en', format: 'json' });
  const json = await getJson(`${GEOCODE_URL}?${params}`, signal ? { signal, timeoutMs: 8000 } : { timeoutMs: 8000 });
  const parsed = parseOrFail(() => geocodeSchema(json));
  return (parsed.results ?? []).map((r) => ({
    id: `om:${r.id}`,
    name: r.name,
    region: r.admin1,
    country: r.country,
    countryCode: r.country_code?.toUpperCase(),
    latitude: r.latitude,
    longitude: r.longitude,
    timezone: r.timezone,
  }));
}

const reverseSchema = object({
  city: optional(string({ max: 120 })),
  locality: optional(string({ max: 120 })),
  principalSubdivision: optional(string({ max: 120 })),
  countryName: optional(string({ max: 120 })),
  countryCode: optional(string({ max: 4 })),
});

export async function reverseGeocode(latitude: number, longitude: number, signal?: AbortSignal): Promise<Place> {
  const fallback: Place = { id: 'gps', name: 'Current location', latitude, longitude };
  try {
    const params = new URLSearchParams({
      latitude: String(roundCoord(latitude)),
      longitude: String(roundCoord(longitude)),
      localityLanguage: 'en',
    });
    const json = await getJson(`${REVERSE_URL}?${params}`, signal ? { signal, timeoutMs: 8000 } : { timeoutMs: 8000 });
    const r = reverseSchema(json);
    const name = r.city || r.locality;
    if (!name) return fallback;
    return {
      ...fallback,
      name,
      region: r.principalSubdivision || undefined,
      country: r.countryName || undefined,
      countryCode: r.countryCode?.toUpperCase() || undefined,
    };
  } catch {
    return fallback;
  }
}

const snapshotSchema = object({
  timezone: string({ max: 64 }),
  current: object({ temperature_2m: number(), weather_code: number(), is_day: number() }),
  daily: object({ temperature_2m_max: numberSeries({ max: 2 }), temperature_2m_min: numberSeries({ max: 2 }) }),
});

/** One request for every saved place: Open-Meteo accepts coordinate lists. */
export async function fetchSnapshots(places: Place[], signal?: AbortSignal): Promise<Record<string, PlaceSnapshot>> {
  if (places.length === 0) return {};
  const limited = places.slice(0, 20);
  const params = new URLSearchParams({
    latitude: limited.map((p) => roundCoord(p.latitude)).join(','),
    longitude: limited.map((p) => roundCoord(p.longitude)).join(','),
    current: 'temperature_2m,weather_code,is_day',
    daily: 'temperature_2m_max,temperature_2m_min',
    timezone: 'auto',
    forecast_days: '1',
  });
  const json = await getJson(`${FORECAST_URL}?${params}`, signal ? { signal } : {});
  const list = Array.isArray(json) ? json : [json];
  const out: Record<string, PlaceSnapshot> = {};
  list.slice(0, limited.length).forEach((entry, index) => {
    const place = limited[index];
    if (!place) return;
    try {
      const s = snapshotSchema(entry);
      out[place.id] = {
        temperature: s.current.temperature_2m,
        weatherCode: s.current.weather_code,
        isDay: s.current.is_day >= 0.5,
        high: s.daily.temperature_2m_max[0] ?? s.current.temperature_2m,
        low: s.daily.temperature_2m_min[0] ?? s.current.temperature_2m,
        timezone: s.timezone,
      };
    } catch {
      /* skip a malformed entry rather than failing the whole list */
    }
  });
  return out;
}
