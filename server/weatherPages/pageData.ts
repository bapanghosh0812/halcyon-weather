import type { OfficialAir, StationAirReading, StationWeather } from '../../shared/station-contract.ts';
import { alignHourly } from '../../src/core/weather/align.ts';
import type { HourPoint } from '../../src/core/weather/derive.ts';
import type { AirQuality } from '../../src/core/weather/model.ts';

/**
 * Live data behind a weather page: where to ask for it, and how to read the
 * answers safely. The visitor's browser asks for it when the page opens
 * (src/page/main.ts), and the daily build may put a forecast into the page
 * itself (scripts/build-pages.mts). Nothing here touches the server.
 */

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


export interface Spot {
  latitude: number;
  longitude: number;
}

const list = (spots: readonly Spot[], key: keyof Spot) => spots.map((s) => s[key]).join(',');

/** Hourly forecast for one place, or for several at once (the answer is then an array). */
export const forecastUrl = (spots: readonly Spot[]) =>
  `https://api.open-meteo.com/v1/forecast?latitude=${list(spots, 'latitude')}&longitude=${list(spots, 'longitude')}` +
  `&hourly=${HOURLY.join(',')}&timezone=auto&timeformat=unixtime&forecast_days=14`;

/** Hourly air quality. The past day is there for India's AQI, which averages the last 24 hours. */
export const airUrl = (spots: readonly Spot[]) =>
  `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${list(spots, 'latitude')}&longitude=${list(spots, 'longitude')}` +
  `&current=us_aqi,european_aqi&hourly=${AIR_HOURLY.join(',')}&timezone=auto&timeformat=unixtime&past_days=1&forecast_days=4`;

const isSeries = (value: unknown, length: number): value is Series =>
  Array.isArray(value) && value.length === length && value.every((v) => v === null || (typeof v === 'number' && Number.isFinite(v)));

/** Checks Open-Meteo's answer has every series, all the same length as the timeline. */
export function readForecast(raw: unknown): ForecastData | null {
  const data = raw as { timezone?: unknown; utc_offset_seconds?: unknown; hourly?: Record<string, unknown> } | null;
  const time = data?.hourly?.time;
  if (!data || typeof data.timezone !== 'string' || !Array.isArray(time) || time.length < 24 || !time.every((t) => typeof t === 'number')) return null;
  const hourly = { time: time as number[] } as ForecastData['hourly'];
  for (const key of HOURLY) {
    const series = data.hourly?.[key];
    if (!isSeries(series, time.length)) return null;
    hourly[key] = series;
  }
  const offset = typeof data.utc_offset_seconds === 'number' ? data.utc_offset_seconds : 0;
  return { timezone: data.timezone, hourly: { ...alignHourly(hourly, offset), time: hourly.time } };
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
