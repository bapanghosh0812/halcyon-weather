/**
 * The single source of truth for the client ⇄ AI gateway contract.
 * Imported by the React app (to build requests) and by the Netlify function
 * (to validate them), so the two sides can never drift apart.
 */
import {
  array,
  boolean,
  literal,
  nullable,
  number,
  object,
  optional,
  string,
  type Infer,
} from './schema.ts';

export const AI_ENDPOINT = '/api/ai';

export const AI_LIMITS = {
  maxMessages: 12,
  maxMessageChars: 800,
  maxBodyBytes: 32_000,
  maxHours: 24,
  maxDays: 7,
  maxAlerts: 5,
  maxPlans: 9,
} as const;

export const AI_TONES = ['concise', 'warm', 'poetic'] as const;
export const AI_LANGUAGES = ['en', 'hi', 'hinglish', 'bn', 'es', 'fr', 'de', 'ar', 'ja'] as const;

export type AiTone = (typeof AI_TONES)[number];
export type AiLanguage = (typeof AI_LANGUAGES)[number];

export const AI_LANGUAGE_LABELS: Record<AiLanguage, string> = {
  en: 'English',
  hi: 'हिन्दी (Hindi)',
  hinglish: 'Hinglish',
  bn: 'বাংলা (Bengali)',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  ar: 'العربية',
  ja: '日本語',
};

const temperature = number({ min: -150, max: 150 });
const percent = number({ min: 0, max: 100 });
const nonNegative = number({ min: 0, max: 100_000 });
const label = (max: number) => string({ max });

const unitsSchema = object({
  temperature: literal('°C', '°F'),
  wind: literal('km/h', 'mph', 'm/s', 'kn'),
  precipitation: literal('mm', 'in'),
  pressure: literal('hPa', 'inHg', 'mmHg'),
  distance: literal('km', 'mi'),
});

const hourSchema = object({
  time: label(12),
  condition: label(40),
  temperature,
  precipChance: percent,
  wind: nonNegative,
  uv: number({ min: 0, max: 20 }),
});

const daySchema = object({
  day: label(16),
  condition: label(40),
  high: temperature,
  low: temperature,
  precipChance: percent,
  precipTotal: nonNegative,
  uvMax: number({ min: 0, max: 20 }),
  windMax: nonNegative,
});

export const weatherContextSchema = object({
  place: string({ min: 1, max: 100 }),
  localTime: string({ min: 1, max: 48 }),
  units: unitsSchema,
  current: object({
    condition: label(40),
    isDay: boolean,
    temperature,
    feelsLike: temperature,
    humidity: percent,
    dewPoint: temperature,
    windSpeed: nonNegative,
    windGusts: nonNegative,
    windFrom: label(3),
    uv: number({ min: 0, max: 20 }),
    pressure: number({ min: 0, max: 2000 }),
    pressureTrend: literal('rising', 'falling', 'steady'),
    visibility: nonNegative,
    cloudCover: percent,
  }),
  air: nullable(
    object({
      index: number({ min: 0, max: 1000 }),
      scale: literal('India AQI (CPCB)', 'European AQI', 'US AQI'),
      category: label(40),
      dominant: label(24),
      source: label(80),
    }),
  ),
  sun: object({
    sunrise: label(12),
    sunset: label(12),
    goldenHour: optional(label(32)),
  }),
  moon: optional(label(40)),
  hours: array(hourSchema, { max: AI_LIMITS.maxHours }),
  days: array(daySchema, { max: AI_LIMITS.maxDays }),
  alerts: array(label(140), { max: AI_LIMITS.maxAlerts }),
  /** The app's own activity planner: each plan's best time and the readings then. */
  plans: optional(array(label(220), { max: AI_LIMITS.maxPlans })),
  /** The air quality forecast in one line. */
  airOutlook: optional(label(240)),
});

export const aiMessageSchema = object({
  role: literal('user', 'assistant'),
  content: string({ min: 1, max: AI_LIMITS.maxMessageChars, multiline: true }),
});

export const aiRequestSchema = object({
  messages: array(aiMessageSchema, { min: 1, max: AI_LIMITS.maxMessages }),
  context: weatherContextSchema,
  prefs: object({
    tone: literal(...AI_TONES),
    language: literal(...AI_LANGUAGES),
  }),
});

export type WeatherContext = Infer<typeof weatherContextSchema>;
export type AiMessage = Infer<typeof aiMessageSchema>;
export type AiRequest = Infer<typeof aiRequestSchema>;

export interface AiStatus {
  enabled: boolean;
}

export type AiErrorCode =
  | 'bad_request'
  | 'forbidden'
  | 'method_not_allowed'
  | 'payload_too_large'
  | 'unsupported_media_type'
  | 'rate_limited'
  | 'not_configured'
  | 'upstream_error'
  | 'timeout';

export interface AiErrorBody {
  error: { code: AiErrorCode; message: string };
}
