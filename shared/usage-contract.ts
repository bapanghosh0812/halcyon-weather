/**
 * Contract for the anonymous usage counts (/api/pulse) and crash reports
 * (/api/crash). Nothing here identifies a person: no IDs, no exact location,
 * no IP address. The server turns each visit into a daily, one-way hash that
 * cannot be traced back and is forgotten the next day.
 */
import { boolean, literal, object, optional, string, type Infer } from './schema.ts';

export const PULSE_ENDPOINT = '/api/pulse';
export const CRASH_ENDPOINT = '/api/crash';
export const PULSE_MAX_BYTES = 512;
export const CRASH_MAX_BYTES = 2048;

/** Where Halcyon is running: a browser tab, the installed web app, the Play Store app, or a weather page (city or AQI page). */
export const SURFACES = ['browser', 'installed', 'play', 'page'] as const;
export type Surface = (typeof SURFACES)[number];

export const PLATFORMS = ['android', 'ios', 'windows', 'mac', 'linux', 'chromeos', 'other'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const VERSION_PATTERN = /^\d{1,3}\.\d{1,3}\.\d{1,3}(?:-[a-z0-9.]{1,12})?$/;
export const LANG_PATTERN = /^[a-z]{2,3}$/;

export const pulseSchema = object({
  kind: literal('open', 'install'),
  version: string({ min: 5, max: 20 }),
  surface: literal(...SURFACES),
  platform: literal(...PLATFORMS),
  /** Primary language of the device, such as "en" or "hi". */
  lang: string({ min: 2, max: 3 }),
  /** Whether weather alerts are switched on. */
  alerts: boolean,
});

export const crashSchema = object({
  version: string({ min: 5, max: 20 }),
  surface: literal(...SURFACES),
  platform: literal(...PLATFORMS),
  /** How the error surfaced: a crash while drawing a screen, an uncaught error, or an unhandled promise. */
  where: literal('render', 'error', 'promise'),
  message: string({ min: 1, max: 300 }),
  /** First frame of the stack inside Halcyon's own code, as "file.js:line:column". */
  frame: optional(string({ max: 120 })),
  /** The tab that was open. */
  screen: optional(string({ max: 20 })),
});

export type PulseRequest = Infer<typeof pulseSchema>;
export type CrashRequest = Infer<typeof crashSchema>;

/**
 * Removes anything that could be personal from an error message: links,
 * email addresses, long numbers and long identifiers.
 */
export function scrubMessage(message: string): string {
  return message
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, '[email]')
    .replace(/\b(?:https?|wss?|blob|data|file):[^\s'")]+/gi, '[link]')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[id]')
    .replace(/\b[0-9a-f]{16,}\b/gi, '[id]')
    .replace(/\d{6,}/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}
