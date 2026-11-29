/**
 * Contract for /api/report: issue reports sent from the app. Shared by the
 * app and the server so both validate the same shapes.
 */
import { boolean, literal, number, object, optional, string, type Infer } from './schema.ts';

export const REPORT_ENDPOINT = '/api/report';
export const REPORT_MAX_BYTES = 8192;
export const REPORT_MESSAGE = { min: 10, max: 2000 } as const;

export const REPORT_TOPICS = ['bug', 'weather', 'air', 'alerts', 'idea', 'other'] as const;
export type ReportTopic = (typeof REPORT_TOPICS)[number];

export const REPORT_TOPIC_LABELS: Record<ReportTopic, string> = {
  bug: 'Something is broken',
  weather: 'Wrong weather',
  air: 'Air quality',
  alerts: 'Alerts',
  idea: 'Idea',
  other: 'Other',
};

/** A pragmatic address check: one @, a dot in the domain, no spaces or brackets. */
export const EMAIL_PATTERN = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

export const reportContextSchema = object({
  version: string({ max: 20 }),
  place: optional(string({ max: 120 })),
  screen: optional(string({ max: 20 })),
  device: optional(string({ max: 200 })),
  language: optional(string({ max: 20 })),
  online: optional(boolean),
  installed: optional(boolean),
});

export const reportRequestSchema = object({
  topic: literal(...REPORT_TOPICS),
  message: string({ min: REPORT_MESSAGE.min, max: REPORT_MESSAGE.max, multiline: true }),
  email: string({ min: 6, max: 120 }),
  name: optional(string({ max: 80 })),
  context: optional(reportContextSchema),
  /** Hidden field: people never fill it, bots usually do. */
  website: optional(string({ max: 200 })),
  /** How long the form was open, in milliseconds. */
  elapsedMs: number({ min: 0, max: 86_400_000 }),
});

export const reportResponseSchema = object({
  ok: boolean,
  ticket: string({ min: 1, max: 40 }),
  confirmationSent: boolean,
});

export const reportStatusSchema = object({ enabled: boolean });

export type ReportRequest = Infer<typeof reportRequestSchema>;
export type ReportContext = Infer<typeof reportContextSchema>;
export type ReportResponse = Infer<typeof reportResponseSchema>;
