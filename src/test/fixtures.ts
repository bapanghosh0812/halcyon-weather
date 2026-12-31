import type { Forecast } from '@/core/weather/model.ts';

interface HourOverrides {
  temperature?: number;
  feelsLike?: number;
  precipProbability?: number;
  precipitation?: number;
  weatherCode?: number;
  uvIndex?: number;
  windSpeed?: number;
  windGusts?: number;
  visibility?: number;
  cloudCover?: number;
}

/**
 * Builds a deterministic forecast for Kolkata, starting at yesterday's local
 * midnight (yesterday, today, tomorrow…), with optional per-hour overrides.
 */
export function makeForecast(overrides: (hourIndex: number) => HourOverrides = () => ({}), dayCount = 3): Forecast {
  const offset = 19_800; // UTC+5:30
  const yesterdayMidnight = Date.UTC(2026, 10, 27) / 1000 - offset;
  const hours = dayCount * 24;
  const time = Array.from({ length: hours }, (_, i) => yesterdayMidnight + i * 3600);
  const field = <K extends keyof HourOverrides>(key: K, base: (i: number) => number) => time.map((_, i) => overrides(i)[key] ?? base(i));
  const diurnal = (i: number) => 22 + 7 * Math.sin(((i % 24) - 9) * (Math.PI / 12));

  const hourly = {
    time,
    temperature: field('temperature', diurnal),
    feelsLike: field('feelsLike', (i) => diurnal(i) + 1),
    precipProbability: field('precipProbability', () => 5),
    precipitation: field('precipitation', () => 0),
    weatherCode: field('weatherCode', () => 0),
    uvIndex: field('uvIndex', (i) => Math.max(0, 6 * Math.sin(((i % 24) - 6) * (Math.PI / 12)))),
    isDay: time.map((_, i) => i % 24 >= 6 && i % 24 < 17),
    windSpeed: field('windSpeed', () => 8),
    windGusts: field('windGusts', () => 15),
    windDirection: time.map(() => 20),
    humidity: time.map(() => 60),
    dewPoint: time.map(() => 16),
    visibility: field('visibility', () => 12_000),
    pressure: time.map((_, i) => 1015 - i * 0.05),
    cloudCover: field('cloudCover', () => 10),
  };

  const days = Array.from({ length: dayCount }, (_, d) => yesterdayMidnight + d * 86_400);
  const slice = (values: number[], d: number) => values.slice(d * 24, d * 24 + 24);
  const daily = {
    time: days,
    weatherCode: days.map((_, d) => Math.max(...slice(hourly.weatherCode, d))),
    tempMax: days.map((_, d) => Math.max(...slice(hourly.temperature, d))),
    tempMin: days.map((_, d) => Math.min(...slice(hourly.temperature, d))),
    feelsMax: days.map((_, d) => Math.max(...slice(hourly.feelsLike, d))),
    feelsMin: days.map((_, d) => Math.min(...slice(hourly.feelsLike, d))),
    sunrise: days.map((t) => t + 5 * 3600 + 57 * 60),
    sunset: days.map((t) => t + 16 * 3600 + 51 * 60),
    daylight: days.map(() => 10.9 * 3600),
    sunshine: days.map(() => 9 * 3600),
    uvMax: days.map(() => 6),
    precipSum: days.map((_, d) => slice(hourly.precipitation, d).reduce((a, b) => a + b, 0)),
    precipProbMax: days.map((_, d) => Math.max(...slice(hourly.precipProbability, d))),
    precipHours: days.map(() => 0),
    windMax: days.map(() => 12),
    gustMax: days.map(() => 20),
    windDirection: days.map(() => 20),
  };

  const nowIndex = 24 + 13; // today 13:00 local
  return {
    latitude: 22.57,
    longitude: 88.36,
    timezone: 'Asia/Kolkata',
    utcOffset: offset,
    elevation: 11,
    fetchedAt: 0,
    current: {
      time: time[nowIndex]!,
      temperature: hourly.temperature[nowIndex]!,
      feelsLike: hourly.feelsLike[nowIndex]!,
      humidity: 60,
      dewPoint: 16,
      isDay: true,
      weatherCode: hourly.weatherCode[nowIndex]!,
      cloudCover: hourly.cloudCover[nowIndex]!,
      pressure: 1014,
      windSpeed: 8,
      windGusts: 15,
      windDirection: 20,
      precipitation: hourly.precipitation[nowIndex]!,
      visibility: 12_000,
      uvIndex: 5,
    },
    hourly,
    daily,
  };
}

/** 13:05 local time "today" in the fixture. */
export const FIXTURE_NOW = Date.UTC(2026, 10, 28, 13, 5) / 1000 - 19_800;

export const PLACE = { id: 'om:1275004', name: 'Kolkata', region: 'West Bengal', country: 'India', latitude: 22.57, longitude: 88.36 };

export const METRIC_UNITS = { temperature: 'c', wind: 'kmh', precipitation: 'mm', pressure: 'hpa', distance: 'km', timeFormat: '24h' } as const;
