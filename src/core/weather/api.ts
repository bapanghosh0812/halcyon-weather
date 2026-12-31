import { activeLang, t } from '../../i18n/active.ts';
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
import { alignHourly, localMidnights } from './align.ts';
import { withBackup } from './fallback.ts';
import { openMeteoJson } from './openMeteo.ts';
import { searchTowns } from './towns.ts';
import { askSearch } from '../search/ask.ts';
import type { Position } from '../search/km.ts';
import type { AirQuality, DailySeries, Forecast, HourlySeries, Place, PlaceSnapshot } from './model.ts';

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const AIR_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const REVERSE_URL = 'https://api.bigdatacloud.net/data/reverse-geocode-client';
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const NOMINATIM_REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse';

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
  'sunrise',
  'sunset',
  'sunshine_duration',
  'wind_direction_10m_dominant',
] as const;

/**
 * Daily figures that follow from the hours are not asked for, because Open-Meteo
 * counts every variable as part of a call: fromHours() sums them here.
 */
type FromHours = 'apparent_temperature_max' | 'apparent_temperature_min' | 'uv_index_max' | 'precipitation_sum' | 'precipitation_probability_max' | 'precipitation_hours' | 'wind_speed_10m_max' | 'wind_gusts_10m_max' | 'daylight_duration';

const maybeNumber = nullable(number());

/** Stored where the source gives no figure: screens show a dash, and no threshold is ever reached. */
const NONE = -1;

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
  source: optional(string({ max: 20 })),
  minutely_15: optional(object({ time: numberSeries({ max: 60 }), precipitation: numberSeries({ max: 60 }) })),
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

const QUARTER = 15 * 60;

/** Rain in quarter hours from now; each value is stored under the END of its quarter. */
function quartersOf(raw: { time: (number | null)[]; precipitation: (number | null)[] } | undefined): Forecast['quarters'] {
  const time: number[] = [];
  const precipitation: number[] = [];
  raw?.time.forEach((end, i) => {
    const mm = raw.precipitation[i];
    if (end === null || mm === null || mm === undefined) return;
    time.push(end - QUARTER);
    precipitation.push(Math.max(0, mm));
  });
  return time.length ? { time, precipitation } : null;
}

const has = (values: (number | null)[] | undefined) => (values ?? []).some((v) => v !== null);

/** Each day's figures from its hours, where the answer does not bring them. */
function fromHours(h: Record<string, (number | null)[]>, hourTimes: number[], days: number[], d: Record<string, (number | null)[]>): Record<string, (number | null)[]> {
  const slots = days.map((start, i) => {
    const end = days[i + 1] ?? start + 86_400;
    return hourTimes.map((_, k) => k).filter((k) => (hourTimes[k] as number) >= start && (hourTimes[k] as number) < end);
  });
  const each = (key: string, sum: (values: number[]) => number) =>
    slots.map((list) => {
      const values = list.map((k) => h[key]?.[k]).filter((v): v is number => typeof v === 'number');
      return values.length ? Math.round(sum(values) * 100) / 100 : null;
    });
  const most = (values: number[]) => Math.max(...values);
  const derived: Record<FromHours, (number | null)[]> = {
    apparent_temperature_max: each('apparent_temperature', most),
    apparent_temperature_min: each('apparent_temperature', (v) => Math.min(...v)),
    uv_index_max: each('uv_index', most),
    precipitation_sum: each('precipitation', (v) => v.reduce((a, b) => a + b, 0)),
    precipitation_probability_max: each('precipitation_probability', most),
    precipitation_hours: each('precipitation', (v) => v.filter((mm) => mm >= 0.1).length),
    wind_speed_10m_max: each('wind_speed_10m', most),
    wind_gusts_10m_max: each('wind_gusts_10m', most),
    daylight_duration: days.map((_, i) => {
      const [rise, set] = [d.sunrise?.[i], d.sunset?.[i]];
      return typeof rise === 'number' && typeof set === 'number' ? set - rise : null;
    }),
  };
  return { ...derived, ...d };
}

function toForecast(raw: ReturnType<typeof forecastSchema>): Forecast {
  const h = alignHourly(raw.hourly as Record<string, (number | null)[]>, raw.utc_offset_seconds);
  const given = raw.daily as Record<string, (number | null)[]>;
  const c = raw.current as Record<string, number | null>;

  const hourTimes = (h.time ?? []).filter((t): t is number => t !== null);
  const dayTimes = (given.time ?? []).filter((t): t is number => t !== null);
  const midnights = localMidnights(dayTimes, raw.timezone);
  const d = fromHours(h, hourTimes, midnights, given);
  const hn = hourTimes.length;
  const dn = dayTimes.length;
  // Without temperatures there is no forecast: better an honest error than a page of zeros.
  if (hn < 24 || dn < 2 || !has(h.temperature_2m) || !has(d.temperature_2m_max)) throw new RequestFailure('invalid', t().errors.incomplete);

  const hs = (key: string, fallback = 0) => fillSeries(h[key], hn, fallback);
  const ds = (key: string, fallback = 0) => fillSeries(d[key], dn, fallback);
  // Figures a source may simply not have are never carried over from a neighbouring hour.
  const bare = (values: (number | null)[] | undefined, length: number) => Array.from({ length }, (_, i) => values?.[i] ?? NONE);

  const hourly: HourlySeries = {
    time: hourTimes,
    temperature: hs('temperature_2m'),
    // Without its own values, "feels like" is the temperature, never zero.
    feelsLike: has(h.apparent_temperature) ? hs('apparent_temperature') : hs('temperature_2m'),
    precipProbability: bare(h.precipitation_probability, hn),
    precipitation: hs('precipitation'),
    weatherCode: hs('weather_code'),
    uvIndex: bare(h.uv_index, hn),
    isDay: hs('is_day').map((v) => v >= 0.5),
    windSpeed: hs('wind_speed_10m'),
    windGusts: bare(h.wind_gusts_10m, hn),
    windDirection: hs('wind_direction_10m'),
    humidity: hs('relative_humidity_2m', 50),
    dewPoint: hs('dew_point_2m'),
    visibility: bare(h.visibility, hn),
    pressure: hs('pressure_msl', 1013),
    cloudCover: hs('cloud_cover'),
  };

  const daily: DailySeries = {
    time: midnights,
    weatherCode: ds('weather_code'),
    tempMax: ds('temperature_2m_max'),
    tempMin: ds('temperature_2m_min'),
    feelsMax: ds(has(d.apparent_temperature_max) ? 'apparent_temperature_max' : 'temperature_2m_max'),
    feelsMin: ds(has(d.apparent_temperature_min) ? 'apparent_temperature_min' : 'temperature_2m_min'),
    sunrise: ds('sunrise'),
    sunset: ds('sunset'),
    daylight: ds('daylight_duration'),
    sunshine: bare(d.sunshine_duration, dn),
    uvMax: bare(d.uv_index_max, dn),
    precipSum: ds('precipitation_sum'),
    precipProbMax: bare(d.precipitation_probability_max, dn),
    precipHours: ds('precipitation_hours'),
    windMax: ds('wind_speed_10m_max'),
    gustMax: bare(d.wind_gusts_10m_max, dn),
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
    source: raw.source === 'met-norway' ? 'met-norway' : 'open-meteo',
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
    quarters: quartersOf(raw.minutely_15),
  };
}

function parseOrFail<T>(parse: () => T): T {
  try {
    return parse();
  } catch (error) {
    if (error instanceof SchemaError) throw new RequestFailure('invalid', t().errors.unverified);
    throw error;
  }
}

/** The second source, through our own server, converted here. */
async function metnoRaw(latitude: number, longitude: number, zone: string | undefined, signal?: AbortSignal) {
  // Loaded only when it is needed, so the usual visit carries none of it.
  const { forecastPath, fromMetno, zoneFor } = await import('./metno.ts');
  const json = await getJson(forecastPath(latitude, longitude), signal ? { signal } : {});
  const raw = fromMetno(json, roundCoord(latitude), roundCoord(longitude), zoneFor(longitude, zone));
  if (!raw) throw new RequestFailure('invalid', t().errors.incomplete);
  return raw;
}

/** Open-Meteo, and MET Norway at once whenever it cannot answer. `zone` is the place's time zone where known. */
export async function fetchForecast(latitude: number, longitude: number, signal?: AbortSignal, zone?: string): Promise<Forecast> {
  const backup = async () => {
    const raw = await metnoRaw(latitude, longitude, zone, signal);
    return parseOrFail(() => toForecast(forecastSchema(raw)));
  };
  return withBackup(() => openMeteoForecast(latitude, longitude, signal), backup, signal);
}

async function openMeteoForecast(latitude: number, longitude: number, signal?: AbortSignal): Promise<Forecast> {
  const params = new URLSearchParams({
    latitude: String(roundCoord(latitude)),
    longitude: String(roundCoord(longitude)),
    current: CURRENT_VARS.join(','),
    hourly: HOURLY_VARS.join(','),
    daily: DAILY_VARS.join(','),
    minutely_15: 'precipitation',
    forecast_minutely_15: '24',
    timezone: 'auto',
    timeformat: 'unixtime',
    forecast_days: '14',
    past_days: '1',
  });
  const json = await getJson(`${FORECAST_URL}?${params}`, signal ? { signal, timeoutMs: 6000 } : { timeoutMs: 6000 });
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

const AIR_HOURLY = ['us_aqi', 'european_aqi', 'pm2_5', 'pm10', 'nitrogen_dioxide', 'sulphur_dioxide', 'ozone', 'carbon_monoxide'] as const;

const inPollenArea = (latitude: number, longitude: number) => latitude > 29 && latitude < 72 && longitude > -26 && longitude < 46;

const airSchema = object({
  current: optional(object(Object.fromEntries(AIR_CURRENT.map((key) => [key, maybeNumber])) as Record<string, typeof maybeNumber>)),
  hourly: optional(seriesShape(AIR_HOURLY, 200)),
});

export async function fetchAirQuality(latitude: number, longitude: number, signal?: AbortSignal): Promise<AirQuality> {
  const params = new URLSearchParams({
    latitude: String(roundCoord(latitude)),
    longitude: String(roundCoord(longitude)),
    // Pollen is only modelled over Europe; elsewhere it would be six variables of nothing.
    current: AIR_CURRENT.filter((key) => !key.endsWith('_pollen') || inPollenArea(latitude, longitude)).join(','),
    hourly: AIR_HOURLY.join(','),
    timezone: 'auto',
    timeformat: 'unixtime',
    past_days: '1',
    forecast_days: '4',
  });
  // No second model of the air: the measured stations carry it until Open-Meteo answers again.
  const json = await openMeteoJson(`${AIR_URL}?${params}`, signal ? { signal, timeoutMs: 8000 } : { timeoutMs: 8000 });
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

  const hourly = (raw.hourly ?? {}) as Record<string, (number | null)[] | undefined>;
  const times = (hourly.time ?? []).filter((t): t is number => t !== null);
  const series = (key: string) => (hourly[key] ?? []).slice(0, times.length);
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
    hourly: {
      time: times,
      usAqi: series('us_aqi'),
      europeanAqi: series('european_aqi'),
      pm2_5: series('pm2_5'),
      pm10: series('pm10'),
      no2: series('nitrogen_dioxide'),
      so2: series('sulphur_dioxide'),
      o3: series('ozone'),
      co: series('carbon_monoxide'),
    },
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

async function searchOpenMeteo(name: string, signal?: AbortSignal): Promise<Place[]> {
  // Names come back in the app's language where the geocoder has them.
  const params = new URLSearchParams({ name, count: '8', language: activeLang(), format: 'json' });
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

const addressText = optional(string({ max: 120 }));
const nominatimSchema = array(
  object({
    place_id: integer({ min: 0 }),
    lat: string({ min: 1, max: 24 }),
    lon: string({ min: 1, max: 24 }),
    name: optional(string({ max: 160 })),
    addresstype: optional(string({ max: 40 })),
    address: optional(
      object({
        postcode: addressText,
        suburb: addressText,
        neighbourhood: addressText,
        quarter: addressText,
        village: addressText,
        town: addressText,
        city: addressText,
        city_district: addressText,
        municipality: addressText,
        county: addressText,
        state_district: addressText,
        state: addressText,
        country: addressText,
        country_code: optional(string({ max: 4 })),
      }),
    ),
  }),
  { max: 20 },
);

// OpenStreetMap's public geocoder allows one request per second per client.
let nominatimNextSlot = 0;
async function nominatimSlot(signal?: AbortSignal): Promise<void> {
  const now = Date.now();
  const wait = Math.max(0, nominatimNextSlot - now);
  nominatimNextSlot = Math.max(now, nominatimNextSlot) + 1100;
  if (wait === 0) return;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, wait);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new RequestFailure('aborted', t().errors.aborted));
    }, { once: true });
  });
}

/** OpenStreetMap search: postal codes (PIN, ZIP), neighbourhoods and landmarks. */
async function searchOpenStreetMap(query: string, signal?: AbortSignal): Promise<Place[]> {
  await nominatimSlot(signal);
  const params = new URLSearchParams({ q: query, format: 'jsonv2', addressdetails: '1', limit: '8', 'accept-language': activeLang() === 'en' ? 'en' : `${activeLang()},en` });
  const json = await getJson(`${NOMINATIM_URL}?${params}`, signal ? { signal, timeoutMs: 9000 } : { timeoutMs: 9000 });
  const results = parseOrFail(() => nominatimSchema(json));
  const places: Place[] = [];
  for (const r of results) {
    const latitude = Number.parseFloat(r.lat);
    const longitude = Number.parseFloat(r.lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) continue;
    const a = r.address ?? {};
    const city = a.city || a.town || a.village || a.municipality || a.state_district || a.county;
    const locality = a.suburb || a.neighbourhood || a.quarter;
    const isPostcode = r.addresstype === 'postcode';
    const name = isPostcode ? `${locality || city || a.state || t().places.area} ${a.postcode || r.name || ''}`.trim() : r.name || locality || city || query;
    const region = [!isPostcode && city && city !== name ? city : undefined, a.state].filter(Boolean).join(', ').slice(0, 120);
    places.push({
      id: `osm:${r.place_id}`,
      name: name.slice(0, 120),
      region: region || undefined,
      country: a.country,
      countryCode: a.country_code?.toUpperCase(),
      latitude,
      longitude,
    });
  }
  return places;
}

/** Town names in the app's language, by page address; fetched once per language. */
const townNames = new Map<string, Promise<Record<string, string>>>();
function namesIn(lang: string): Promise<Record<string, string>> {
  if (lang === 'en') return Promise.resolve({});
  let names = townNames.get(lang);
  if (!names) {
    names = getJson(`/find/n-${lang}.json`, { timeoutMs: 8000 }) as Promise<Record<string, string>>;
    townNames.set(lang, names);
    names.catch(() => townNames.delete(lang));
  }
  return names.catch(() => ({}));
}

export interface Nearby {
  places: Place[];
  /** Nothing else needs to be asked: the name was found. */
  enough: boolean;
}

/**
 * The site's own place search (src/core/search): villages and towns found however they are spelled,
 * ranked by how near the person is. Empty where its files cannot be read.
 */
export async function findNearby(query: string, preferCountry?: string, near?: Position): Promise<Nearby> {
  const { found, enough } = await askSearch(query.slice(0, 80), near, preferCountry);
  const lang = activeLang();
  const names = found.some((f) => f.spot.slug) ? await namesIn(lang) : {};
  const countries = new Intl.DisplayNames([lang], { type: 'region' });
  const places = found.map(({ spot, sure }): Place => {
    const [district, state, cc] = spot.area;
    return {
      id: `find:${spot.latitude.toFixed(3)},${spot.longitude.toFixed(3)}`,
      name: (spot.slug && names[spot.slug]) || spot.name,
      region: [district === state ? '' : district, state].filter(Boolean).join(', ') || undefined,
      country: countries.of(cc) ?? cc,
      countryCode: cc,
      latitude: roundCoord(spot.latitude),
      longitude: roundCoord(spot.longitude),
      ...(sure ? { sure } : {}),
    };
  });
  return { places, enough };
}

/** One list from two sources, each place once. */
export function mergePlaces(first: Place[], then: Place[]): Place[] {
  const out = [...first];
  for (const p of then) {
    if (!out.some((q) => q.name.toLowerCase() === p.name.toLowerCase() && Math.abs(q.latitude - p.latitude) < 0.1 && Math.abs(q.longitude - p.longitude) < 0.1)) out.push(p);
  }
  return out.slice(0, 10);
}

/**
 * The world's geocoders, for what the site's own files do not have: places abroad, streets,
 * landmarks and postal codes. Results from the user's own country are listed first.
 */
export async function searchWorld(query: string, signal?: AbortSignal, preferCountry?: string): Promise<Place[]> {
  const name = query.trim().slice(0, 80);
  if (name.length < 2) return [];

  let places: Place[] = [];
  if (!/\d/.test(name)) {
    // Without Open-Meteo's geocoder the site's own town lists answer.
    places = await withBackup(() => searchOpenMeteo(name, signal), () => searchTowns(name, activeLang(), signal), signal).catch(() => []);
  }
  if (places.length === 0) places = await searchOpenStreetMap(name, signal);

  const seen = new Set<string>();
  const unique = places.filter((p) => {
    const key = `${p.name.toLowerCase()}|${p.latitude.toFixed(2)}|${p.longitude.toFixed(2)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (!preferCountry) return unique;
  const prefer = preferCountry.toUpperCase();
  return [...unique.filter((p) => p.countryCode === prefer), ...unique.filter((p) => p.countryCode !== prefer)];
}

/**
 * Place search for a whole question: the site's own files first, then the world's geocoders where
 * those are not enough.
 */
export async function searchPlaces(query: string, signal?: AbortSignal, preferCountry?: string, near?: Position): Promise<Place[]> {
  const name = query.trim().slice(0, 80);
  if (name.length < 2) return [];
  const own = /\d{4}/.test(name) ? { places: [], enough: false } : await findNearby(name, preferCountry, near);
  if (own.enough) return own.places;
  const world = await searchWorld(name, signal, preferCountry).catch((error: unknown) => {
    if (own.places.length === 0) throw error;
    return [];
  });
  return mergePlaces(own.places, world);
}

const reverseSchema = object({
  city: optional(string({ max: 120 })),
  locality: optional(string({ max: 120 })),
  principalSubdivision: optional(string({ max: 120 })),
  countryName: optional(string({ max: 120 })),
  countryCode: optional(string({ max: 4 })),
});

const areaSchema = object({
  address: optional(
    object({
      suburb: optional(string({ max: 120 })),
      quarter: optional(string({ max: 120 })),
      neighbourhood: optional(string({ max: 120 })),
      hamlet: optional(string({ max: 120 })),
      village: optional(string({ max: 120 })),
      town: optional(string({ max: 120 })),
    }),
  ),
});

const AREA_CACHE_KEY = 'halcyon.areas';
const AREA_TTL_MS = 30 * 24 * 3600_000;
const AREA_CACHE_SIZE = 40;

type AreaCache = Record<string, { name: string | null; at: number }>;

function readAreaCache(): AreaCache {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(AREA_CACHE_KEY) ?? '{}');
    return parsed && typeof parsed === 'object' ? (parsed as AreaCache) : {};
  } catch {
    return {};
  }
}

function writeAreaCache(cache: AreaCache): void {
  try {
    const newest = Object.entries(cache)
      .sort(([, a], [, b]) => b.at - a.at)
      .slice(0, AREA_CACHE_SIZE);
    window.localStorage.setItem(AREA_CACHE_KEY, JSON.stringify(Object.fromEntries(newest)));
  } catch {
    /* storage full or blocked: the name is simply looked up again next time */
  }
}

/**
 * The neighbourhood a point sits in ("Sector V", "Andheri West", "Connaught
 * Place"), from OpenStreetMap. Each device asks once per ~100 m spot a month,
 * which keeps well within OpenStreetMap's fair-use rules; any failure just
 * means the broader name from the main lookup is shown.
 */
export async function neighbourhoodName(latitude: number, longitude: number, signal?: AbortSignal): Promise<string | null> {
  const lat = roundCoord(latitude);
  const lon = roundCoord(longitude);
  const lang = activeLang();
  const key = `${lat},${lon},${lang}`;
  const cache = typeof window === 'undefined' ? {} : readAreaCache();
  const hit = cache[key];
  if (hit && Date.now() - hit.at < AREA_TTL_MS) return hit.name;
  try {
    const params = new URLSearchParams({ format: 'jsonv2', lat: String(lat), lon: String(lon), zoom: '16', addressdetails: '1', 'accept-language': lang });
    const json = await getJson(`${NOMINATIM_REVERSE_URL}?${params}`, signal ? { signal, timeoutMs: 5000 } : { timeoutMs: 5000 });
    const a = areaSchema(json).address;
    const name = a?.suburb || a?.quarter || a?.neighbourhood || a?.hamlet || a?.village || a?.town || null;
    if (typeof window !== 'undefined') writeAreaCache({ ...cache, [key]: { name, at: Date.now() } });
    return name;
  } catch {
    return null;
  }
}

export async function reverseGeocode(latitude: number, longitude: number, signal?: AbortSignal): Promise<Place> {
  const fallback: Place = { id: 'gps', name: t().places.current, latitude, longitude };
  const params = new URLSearchParams({
    latitude: String(roundCoord(latitude)),
    longitude: String(roundCoord(longitude)),
    localityLanguage: activeLang(),
  });
  // Both lookups run side by side: the city and country, and the neighbourhood.
  const [main, area] = await Promise.allSettled([
    getJson(`${REVERSE_URL}?${params}`, signal ? { signal, timeoutMs: 8000 } : { timeoutMs: 8000 }).then((json) => reverseSchema(json)),
    neighbourhoodName(latitude, longitude, signal),
  ]);
  const r = main.status === 'fulfilled' ? main.value : null;
  const neighbourhood = area.status === 'fulfilled' ? area.value : null;
  const locality = r?.locality || r?.city;
  // The most precise name first ("Sector V"), then the town and state as context.
  const name = neighbourhood && neighbourhood !== locality && neighbourhood !== r?.city ? neighbourhood : locality;
  if (!name) return fallback;
  const context = [locality !== name ? locality : undefined, r?.city && r.city !== name && r.city !== locality ? r.city : undefined, r?.principalSubdivision];
  return {
    ...fallback,
    name,
    region: context.filter(Boolean).join(', ').slice(0, 120) || undefined,
    country: r?.countryName || undefined,
    countryCode: r?.countryCode?.toUpperCase() || undefined,
  };
}

const snapshotSchema = object({
  timezone: string({ max: 64 }),
  current: object({ temperature_2m: number(), weather_code: number(), is_day: number() }),
  daily: object({ temperature_2m_max: numberSeries({ max: 2 }), temperature_2m_min: numberSeries({ max: 2 }) }),
  hourly: object({ weather_code: numberSeries({ max: 24 }), apparent_temperature: numberSeries({ max: 24 }), wind_gusts_10m: numberSeries({ max: 24 }), precipitation: numberSeries({ max: 24 }) }),
});

const known = (series: readonly (number | null)[]): number[] => series.filter((value): value is number => value !== null);

/** One request for every saved place: Open-Meteo accepts coordinate lists. */
export async function fetchSnapshots(places: Place[], signal?: AbortSignal): Promise<Record<string, PlaceSnapshot>> {
  if (places.length === 0) return {};
  const limited = places.slice(0, 20);
  return withBackup(() => openMeteoSnapshots(limited, signal), () => metnoSnapshots(limited, signal), signal);
}

/** The same small picture of each place from the second source, one place at a time. */
async function metnoSnapshots(places: Place[], signal?: AbortSignal): Promise<Record<string, PlaceSnapshot>> {
  const out: Record<string, PlaceSnapshot> = {};
  await Promise.all(
    places.map(async (place) => {
      try {
        const raw = await metnoRaw(place.latitude, place.longitude, place.timezone, signal);
        const start = Math.max(0, (raw.hourly.time ?? []).findIndex((time) => (time ?? 0) > raw.current.time - 3600));
        const next = (key: string) => known((raw.hourly[key] ?? []).slice(start, start + 12));
        const temperature = raw.current.temperature_2m ?? 0;
        // Late in the day this source no longer knows the day's high and low (see carry.ts).
        const whole = (raw.hourly.time?.[0] ?? 0) - (raw.daily.time?.[0] ?? 0) <= 5 * 3600;
        out[place.id] = {
          temperature,
          weatherCode: raw.current.weather_code ?? 0,
          isDay: raw.current.is_day === 1,
          high: whole ? (raw.daily.temperature_2m_max?.[0] ?? temperature) : Number.NaN,
          low: whole ? (raw.daily.temperature_2m_min?.[0] ?? temperature) : Number.NaN,
          timezone: raw.timezone,
          ahead: { codes: next('weather_code'), feelsLike: next('apparent_temperature'), gusts: next('wind_gusts_10m'), rain: next('precipitation') },
        };
      } catch {
        /* this place is left out; the others still show */
      }
    }),
  );
  if (Object.keys(out).length === 0) throw new RequestFailure('invalid', t().errors.incomplete);
  return out;
}

async function openMeteoSnapshots(limited: Place[], signal?: AbortSignal): Promise<Record<string, PlaceSnapshot>> {
  const params = new URLSearchParams({
    latitude: limited.map((p) => roundCoord(p.latitude)).join(','),
    longitude: limited.map((p) => roundCoord(p.longitude)).join(','),
    current: 'temperature_2m,weather_code,is_day',
    daily: 'temperature_2m_max,temperature_2m_min',
    hourly: 'weather_code,apparent_temperature,wind_gusts_10m,precipitation',
    timezone: 'auto',
    forecast_days: '1',
    forecast_hours: '12',
  });
  const json = await getJson(`${FORECAST_URL}?${params}`, signal ? { signal, timeoutMs: 6000 } : { timeoutMs: 6000 });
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
        ahead: { codes: known(s.hourly.weather_code), feelsLike: known(s.hourly.apparent_temperature), gusts: known(s.hourly.wind_gusts_10m), rain: known(s.hourly.precipitation) },
      };
    } catch {
      /* skip a malformed entry rather than failing the whole list */
    }
  });
  return out;
}
