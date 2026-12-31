/**
 * Contract for /api/where: the city Cloudflare guesses from the visitor's
 * internet connection, so a first visit can start with weather instead of
 * questions. It is worked out for the answer and not stored anywhere.
 */
import { nullable, number, object, optional, string, type Infer } from './schema.ts';

export const WHERE_ENDPOINT = '/api/where';

export const whereSchema = object({
  place: nullable(
    object({
      name: string({ min: 1, max: 80 }),
      region: optional(string({ max: 80 })),
      countryCode: optional(string({ max: 2 })),
      latitude: number({ min: -90, max: 90 }),
      longitude: number({ min: -180, max: 180 }),
    }),
  ),
});

export type WhereResponse = Infer<typeof whereSchema>;
