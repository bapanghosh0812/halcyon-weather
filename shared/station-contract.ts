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

export const stationAirSchema = object({
  name: string({ min: 1, max: 120 }),
  distanceKm: number({ min: 0, max: 100 }),
  observedAt: number({ min: 0 }),
  usAqi: number({ min: 0, max: 1000 }),
  dominant: nullable(string({ max: 12 })),
  pm25Index: nullable(number({ min: 0, max: 1000 })),
  pm10Index: nullable(number({ min: 0, max: 1000 })),
});

export const stationResponseSchema = object({
  weather: nullable(stationWeatherSchema),
  air: nullable(stationAirSchema),
});

export type StationWeather = Infer<typeof stationWeatherSchema>;
export type StationAirReading = Infer<typeof stationAirSchema>;
export type StationResponse = Infer<typeof stationResponseSchema>;
