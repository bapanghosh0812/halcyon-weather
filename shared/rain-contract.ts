/**
 * Contract for /api/rain: what airport weather stations around a place are
 * reporting right now (rain, showers, thunderstorms, snow or dry), plus the
 * names of nearby towns for the rain map's labels. Shared by the function and the app.
 */
import { array, boolean, integer, literal, nullable, number, object, optional, string, type Infer } from './schema.ts';

export const RAIN_ENDPOINT = '/api/rain';

/** How far around the place the map looks, in kilometres. */
export const RAIN_VIEW_KM = 120;

export const RAIN_KINDS = ['thunder', 'hail', 'snow', 'rain', 'showers', 'drizzle', 'dry'] as const;
export type RainKind = (typeof RAIN_KINDS)[number];

export const rainReportSchema = object({
  id: string({ min: 1, max: 8 }),
  name: string({ min: 1, max: 80 }),
  latitude: number({ min: -90, max: 90 }),
  longitude: number({ min: -180, max: 180 }),
  observedAt: number({ min: 0 }),
  kind: literal(...RAIN_KINDS),
  intensity: nullable(literal('light', 'moderate', 'heavy')),
  /** True when the weather is in the station's vicinity rather than over it (METAR "VC"). */
  nearby: boolean,
  /** The station's own weather code, such as "-RA BR". */
  code: optional(string({ max: 40 })),
});

export const rainLabelSchema = object({
  name: string({ min: 1, max: 80 }),
  latitude: number({ min: -90, max: 90 }),
  longitude: number({ min: -180, max: 180 }),
  population: integer({ min: 0 }),
});

export const rainResponseSchema = object({
  /** False when the airport weather service could not be reached. */
  live: boolean,
  reports: array(rainReportSchema, { max: 40 }),
  labels: array(rainLabelSchema, { max: 30 }),
});

export type RainReport = Infer<typeof rainReportSchema>;
export type RainLabel = Infer<typeof rainLabelSchema>;
export type RainResponse = Infer<typeof rainResponseSchema>;
