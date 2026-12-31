/**
 * Contract for /api/station: live measurements from the nearest official
 * stations, used to correct model output. Shared by the function and the app.
 */
import { array, boolean, literal, nullable, number, object, optional, string, type Infer } from './schema.ts';

export const STATION_ENDPOINT = '/api/station';

const maybe = nullable(number({ min: -1000, max: 200_000 }));

export const stationWeatherSchema = object({
  id: string({ min: 1, max: 8 }),
  name: string({ min: 1, max: 80 }),
  distanceKm: number({ min: 0, max: 100 }),
  observedAt: number({ min: 0 }),
  /** Metres above sea level. */
  elevation: optional(number({ min: -500, max: 9000 })),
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

/**
 * A warning issued by a government agency for the spot (CAP: India's NDMA
 * SACHET system, which carries IMD and state disaster authorities, the US
 * National Weather Service, and other national services through the WMO's
 * Severe Weather Information Centre). Shown as published, in its own language.
 */
export const officialWarningSchema = object({
  id: string({ min: 1, max: 160 }),
  source: literal('NDMA', 'NWS', 'WMO'),
  sender: string({ min: 1, max: 160 }),
  event: string({ min: 1, max: 160 }),
  headline: string({ min: 1, max: 600 }),
  severity: literal('Extreme', 'Severe', 'Moderate', 'Minor', 'Unknown'),
  /** Unix seconds. */
  expires: number({ min: 0 }),
  onset: nullable(number({ min: 0 })),
  instruction: nullable(string({ max: 800 })),
  /** BCP 47 tag from the alert, e.g. "en-IN" or "pa-IN"; "und" when the agency does not say. */
  language: string({ min: 2, max: 16 }),
  /** The districts or regions the warning names. */
  area: optional(string({ max: 300 })),
});

export const stationResponseSchema = object({
  weather: nullable(stationWeatherSchema),
  air: nullable(stationAirSchema),
  official: optional(nullable(officialAirSchema)),
  /** Only when `weather` is null: the nearest station that has reported in the last 12 hours (many airports close at night). */
  nearestWeather: optional(nullable(weatherStationSchema)),
  warnings: optional(array(officialWarningSchema, { max: 40 })),
  /** Only when asked for with `monitors=1`: official CPCB monitors within 25 km, worst air first. */
  monitors: optional(array(officialAirSchema, { max: 20 })),
  /** Some lookups were still running; asking again in a few seconds gets the rest. */
  incomplete: optional(boolean),
});

export type StationWeather = Infer<typeof stationWeatherSchema>;
export type StationAirReading = Infer<typeof stationAirSchema>;
export type WeatherStationInfo = Infer<typeof weatherStationSchema>;
export type OfficialAir = Infer<typeof officialAirSchema>;
export type OfficialWarning = Infer<typeof officialWarningSchema>;
export type StationResponse = Infer<typeof stationResponseSchema>;
