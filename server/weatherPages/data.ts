import type { City } from '../../shared/cities.ts';
import type { OfficialAir, StationAirReading, StationWeather } from '../../shared/station-contract.ts';
import type { AirQuality } from '../../src/core/weather/model.ts';
import type { HourPoint } from '../../src/core/weather/derive.ts';
import { jsonStore, type JsonStore } from '../blobs.ts';
import { nearestCpcb, readCpcb, withBudget } from '../cpcb.ts';
import { nearestMetar, nearestWaqi } from '../station.ts';
import { recordServerError } from '../usage.ts';

/**
 * Live data behind a weather page: the forecast, air quality and the nearest
 * stations' readings. Fetched once per place and kept for half an hour, so the
 * same city's pages in every language share one set of upstream calls; when
 * the upstream services fail, the last good data (up to six hours old) is
 * shown with its own time rather than an error.
 */

const FRESH_MS = 3 * 60 * 60 * 1000;
/** Data that came back without air quality is tried again this soon, so a slow answer costs the page its AQI for minutes, not hours. */
export const PARTIAL_FRESH_MS = 15 * 60 * 1000;
const STALE_MS = 24 * 60 * 60 * 1000;
/** How long air quality and station readings may take before the page goes ahead without them. A visitor waits for this on a page nobody opened lately, so it stays short. */
export const OPTIONAL_MS = 2000;
const STORE = 'weather-pages';

const HOURLY = [
  'temperature_2m',
  'apparent_temperature',
  'relative_humidity_2m',
  'dew_point_2m',
  'precipitation_probability',
  'precipitation',
  'weather_code',
  'pressure_msl',
  'cloud_cover',
  'visibility',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'uv_index',
  'is_day',
] as const;
type HourlyKey = (typeof HOURLY)[number];

const AIR_HOURLY = ['us_aqi', 'european_aqi', 'pm2_5', 'pm10', 'nitrogen_dioxide', 'sulphur_dioxide', 'ozone', 'carbon_monoxide'] as const;
type AirKey = (typeof AIR_HOURLY)[number];

type Series = (number | null)[];

export interface ForecastData {
  timezone: string;
  hourly: { time: number[] } & Record<HourlyKey, Series>;
}

export interface AirData {
  current: { us_aqi: number | null; european_aqi: number | null };
  hourly: { time: number[] } & Record<AirKey, Series>;
}

export interface PageData {
  /** When the data was fetched (ms). */
  fetchedAt: number;
  forecast: ForecastData;
  air: AirData | null;
  station: StationWeather | null;
  stationAir: StationAirReading | null;
  official: OfficialAir | null;
}

export interface PageKeys {
  waqi?: string | undefined;
  cpcb?: string | undefined;
}

export async function fetchJson(url: string, timeoutMs = 9000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const isSeries = (value: unknown, length: number): value is Series =>
  Array.isArray(value) && value.length === length && value.every((v) => v === null || (typeof v === 'number' && Number.isFinite(v)));

/** Checks Open-Meteo's answer has every series, all the same length as the timeline. */
export function readForecast(raw: unknown): ForecastData | null {
  const data = raw as { timezone?: unknown; hourly?: Record<string, unknown> } | null;
  const time = data?.hourly?.time;
  if (!data || typeof data.timezone !== 'string' || !Array.isArray(time) || time.length < 24 || !time.every((t) => typeof t === 'number')) return null;
  const hourly = { time: time as number[] } as ForecastData['hourly'];
  for (const key of HOURLY) {
    const series = data.hourly?.[key];
    if (!isSeries(series, time.length)) return null;
    hourly[key] = series;
  }
  return { timezone: data.timezone, hourly };
}

export function readAir(raw: unknown): AirData | null {
  const data = raw as { current?: Record<string, unknown>; hourly?: Record<string, unknown> } | null;
  const time = data?.hourly?.time;
  if (!data || !Array.isArray(time) || time.length === 0 || !time.every((t) => typeof t === 'number')) return null;
  const hourly = { time: time as number[] } as AirData['hourly'];
  for (const key of AIR_HOURLY) {
    const series = data.hourly?.[key];
    hourly[key] = isSeries(series, time.length) ? series : time.map(() => null);
  }
  const current = (key: string) => {
    const v = data.current?.[key];
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  };
  return { current: { us_aqi: current('us_aqi'), european_aqi: current('european_aqi') }, hourly };
}

async function fetchPageData(city: City, keys: PageKeys): Promise<PageData | null> {
  const { latitude: lat, longitude: lon } = city;
  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&hourly=${HOURLY.join(',')}&timezone=auto&timeformat=unixtime&forecast_days=14`;
  // The past day is there for India's AQI, which averages the last 24 hours.
  const airUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
    `&current=us_aqi,european_aqi&hourly=${AIR_HOURLY.join(',')}&timezone=auto&timeformat=unixtime&past_days=1&forecast_days=4`;

  // The forecast is the page; everything else is a bonus that never holds the page up
  // for long, so a slow service can't push the function past its time limit.
  const extra = <T>(work: Promise<T>) => withBudget(work, OPTIONAL_MS);
  const [forecastRaw, airRaw, station, stationAir, official] = await Promise.all([
    fetchJson(forecastUrl, 7000),
    extra(fetchJson(airUrl, OPTIONAL_MS)),
    extra(nearestMetar(lat, lon)),
    keys.waqi ? extra(nearestWaqi(lat, lon, keys.waqi)) : Promise.resolve(null),
    city.countryCode === 'IN' && keys.cpcb
      ? withBudget(readCpcb(), OPTIONAL_MS)
          .then((state) => nearestCpcb(lat, lon, state?.snapshot?.stations ?? null))
          .catch(() => null)
      : Promise.resolve(null),
  ]);
  const forecast = readForecast(forecastRaw);
  if (!forecast) return null;
  return { fetchedAt: Date.now(), forecast, air: readAir(airRaw), station, stationAir, official };
}

let store: JsonStore | null = null;
const pageStore = () => (store ??= jsonStore(STORE, { consistency: 'eventual' }));

/** Fresh data for a place: cached, fetched, or (when fetching fails) cached data up to a day old. The page picks the current hour from the forecast and says when it was updated. */
export async function loadPageData(city: City, keys: PageKeys = {}, now = Date.now()): Promise<PageData | null> {
  const key = `v1/${city.id}`;
  const cached = await pageStore()
    .get<PageData>(key)
    .catch(() => null);
  if (cached && now - cached.fetchedAt < (cached.air ? FRESH_MS : PARTIAL_FRESH_MS)) return cached;

  const fresh = await fetchPageData(city, keys).catch(async (error: unknown) => {
    await recordServerError('weather-page', error);
    return null;
  });
  if (fresh) {
    await pageStore()
      .set(key, fresh)
      .catch(() => undefined);
    return fresh;
  }
  return cached && now - cached.fetchedAt < STALE_MS ? cached : null;
}

/* ---------------- Reading the data ---------------- */

const at = (series: Series, i: number, fallback: number) => {
  const v = series[i];
  return typeof v === 'number' ? v : fallback;
};

/** The forecast as the app's hour points, from index `start`. */
export function hourPoints(f: ForecastData, start = 0, count = Infinity): HourPoint[] {
  const h = f.hourly;
  const out: HourPoint[] = [];
  for (let i = Math.max(0, start); i < h.time.length && out.length < count; i++) {
    out.push({
      index: i,
      time: h.time[i] as number,
      temperature: at(h.temperature_2m, i, 0),
      feelsLike: at(h.apparent_temperature, i, at(h.temperature_2m, i, 0)),
      precipProbability: at(h.precipitation_probability, i, 0),
      precipitation: at(h.precipitation, i, 0),
      weatherCode: at(h.weather_code, i, 0),
      uvIndex: at(h.uv_index, i, 0),
      isDay: at(h.is_day, i, 1) === 1,
      windSpeed: at(h.wind_speed_10m, i, 0),
      windGusts: at(h.wind_gusts_10m, i, at(h.wind_speed_10m, i, 0)),
      windDirection: at(h.wind_direction_10m, i, 0),
      humidity: at(h.relative_humidity_2m, i, 50),
      dewPoint: at(h.dew_point_2m, i, at(h.temperature_2m, i, 0) - 10),
      visibility: at(h.visibility, i, 20_000),
      pressure: at(h.pressure_msl, i, 1013),
      cloudCover: at(h.cloud_cover, i, 0),
    });
  }
  return out;
}

/** The air data in the shape the app's AQI code reads. */
export function airQuality(air: AirData | null, fetchedAt: number): AirQuality | null {
  if (!air) return null;
  const h = air.hourly;
  // The hour the data was fetched in gives the levels right now.
  const nowSec = fetchedAt / 1000;
  let i = -1;
  for (let k = 0; k < h.time.length; k++) if ((h.time[k] ?? Infinity) <= nowSec) i = k;
  const level = (series: (number | null)[] | undefined) => {
    const v = i >= 0 ? series?.[i] : null;
    return typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) / 10 : null;
  };
  return {
    fetchedAt,
    usAqi: air.current.us_aqi,
    europeanAqi: air.current.european_aqi,
    pollutants: {
      pm2_5: level(h.pm2_5),
      pm10: level(h.pm10),
      ozone: level(h.ozone),
      nitrogenDioxide: level(h.nitrogen_dioxide),
      sulphurDioxide: level(h.sulphur_dioxide),
      carbonMonoxide: level(h.carbon_monoxide),
      dust: null,
    },
    pollen: null,
    hourly: {
      time: h.time,
      usAqi: h.us_aqi,
      europeanAqi: h.european_aqi,
      pm2_5: h.pm2_5,
      pm10: h.pm10,
      no2: h.nitrogen_dioxide,
      so2: h.sulphur_dioxide,
      o3: h.ozone,
      co: h.carbon_monoxide,
    },
  };
}
