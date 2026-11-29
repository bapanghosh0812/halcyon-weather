/**
 * Contract for /api/station: live measurements from the nearest official
 * stations, used to correct model output. Shared by the function and the app.
 */
import { nullable, number, object, optional, string, type Infer } from './schema.ts';

export const STATION_ENDPOINT = '/api/station';

const maybe = nullable(number({ min: -1000, max: 200_000 }));

export const stationWeatherSchema = object({
  id: string({ min: 1, max: 8 }),
  name: string({ min: 1, max: 80 }),
  distanceKm: number({ min: 0, max: 100 }),
  observedAt: number({ min: 0 }),
  temperature: number({ min: -90, max: 60 }),
  dewPoint: maybe,
  windSpeed: maybe,
  windDirection: maybe,
  windGusts: maybe,
  visibility: maybe,
  pressure: maybe,
  conditions: optional(string({ max: 40 })),
});

/** The nearest airport weather station and the time of its latest report, sent when that report is too old to use. */
export const weatherStationSchema = object({
  id: string({ min: 1, max: 8 }),
  name: string({ min: 1, max: 80 }),
  distanceKm: number({ min: 0, max: 100 }),
  observedAt: number({ min: 0 }),
});

export const stationAirSchema = object({
  name: string({ min: 1, max: 120 }),
  distanceKm: number({ min: 0, max: 100 }),
  observedAt: number({ min: 0 }),
  usAqi: number({ min: 0, max: 1000 }),
  dominant: nullable(string({ max: 12 })),
  pm25Index: nullable(number({ min: 0, max: 1000 })),
  pm10Index: nullable(number({ min: 0, max: 1000 })),
});

/**
 * Official India AQI from the nearest Central Pollution Control Board monitor:
 * the 24-hour figure CPCB itself publishes (highest pollutant sub-index).
 */
export const officialAirSchema = object({
  name: string({ min: 1, max: 160 }),
  distanceKm: number({ min: 0, max: 100 }),
  observedAt: number({ min: 0 }),
  aqi: number({ min: 0, max: 1000 }),
  dominant: string({ min: 1, max: 12 }),
});

export const stationResponseSchema = object({
  weather: nullable(stationWeatherSchema),
  air: nullable(stationAirSchema),
  official: optional(nullable(officialAirSchema)),
  /** Only when `weather` is null: the nearest station that has reported in the last 12 hours (many airports close at night). */
  nearestWeather: optional(nullable(weatherStationSchema)),
});

export type StationWeather = Infer<typeof stationWeatherSchema>;
export type StationAirReading = Infer<typeof stationAirSchema>;
export type WeatherStationInfo = Infer<typeof weatherStationSchema>;
export type OfficialAir = Infer<typeof officialAirSchema>;
export type StationResponse = Infer<typeof stationResponseSchema>;
