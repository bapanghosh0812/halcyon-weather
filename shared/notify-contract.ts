/**
 * Contract for /api/notify: opt-in weather alerts delivered by Web Push.
 * Shared by the app and the server so both validate the same shapes.
 */
import { boolean, literal, nullable, number, object, optional, string, type Infer } from './schema.ts';
import { LANGS } from './langs.ts';

export const NOTIFY_ENDPOINT = '/api/notify';

/** Request size ceiling for subscribe and unsubscribe calls. */
export const NOTIFY_MAX_BYTES = 4096;

export const alertPrefsSchema = object({
  /** A morning brief at 7 AM and an evening outlook at 6 PM, local time. */
  briefs: boolean,
  /** Rain expected within the hour. */
  rain: boolean,
  /** Thunderstorms and damaging gusts. */
  severe: boolean,
  /** Air quality turning poor. */
  air: boolean,
});

export const pushSubscriptionSchema = object({
  endpoint: string({ min: 12, max: 1000 }),
  expirationTime: optional(nullable(number({ min: 0 }))),
  keys: object({
    p256dh: string({ min: 20, max: 200 }),
    auth: string({ min: 8, max: 64 }),
  }),
});

export const subscribeSchema = object({
  subscription: pushSubscriptionSchema,
  place: object({
    name: string({ min: 1, max: 80 }),
    latitude: number({ min: -90, max: 90 }),
    longitude: number({ min: -180, max: 180 }),
    countryCode: optional(string({ max: 2 })),
  }),
  prefs: alertPrefsSchema,
  temperatureUnit: literal('c', 'f'),
  aqiScale: literal('auto', 'in', 'eu', 'us'),
  /** The language alerts are written in; older subscriptions without it get English. */
  language: optional(literal(...LANGS)),
});

export const unsubscribeSchema = object({
  endpoint: string({ min: 12, max: 1000 }),
});

export const notifyStatusSchema = object({
  enabled: boolean,
  publicKey: optional(string({ max: 200 })),
});

/** What the service worker receives and shows. */
export const pushPayloadSchema = object({
  title: string({ min: 1, max: 80 }),
  body: string({ min: 1, max: 240 }),
  tag: string({ min: 1, max: 32 }),
  url: string({ min: 1, max: 120 }),
});

export type AlertPrefs = Infer<typeof alertPrefsSchema>;
export type PushSubscriptionJson = Infer<typeof pushSubscriptionSchema>;
export type SubscribeRequest = Infer<typeof subscribeSchema>;
export type NotifyStatus = Infer<typeof notifyStatusSchema>;
export type PushPayload = Infer<typeof pushPayloadSchema>;
