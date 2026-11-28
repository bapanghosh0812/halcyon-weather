import type { TimeFormat } from './units.ts';

/**
 * Timezone-aware formatting. Every timestamp in the domain model is a Unix
 * time in seconds; formatting always happens in the *location's* timezone,
 * so Tokyo shows Tokyo time even when viewed from Kolkata.
 */

const browserLocale = typeof navigator !== 'undefined' ? navigator.language : 'en-GB';
export const LOCALE = browserLocale.toLowerCase().startsWith('en') ? browserLocale : 'en-GB';

const cache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${timeZone}|${JSON.stringify(options)}`;
  let instance = cache.get(key);
  if (!instance) {
    try {
      instance = new Intl.DateTimeFormat(LOCALE, { ...options, timeZone });
    } catch {
      instance = new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: 'UTC' });
    }
    cache.set(key, instance);
  }
  return instance;
}

const toDate = (unixSeconds: number) => new Date(unixSeconds * 1000);

export interface Clock {
  /** "3 PM" or "15:00" */
  hour(t: number): string;
  /** "3:45 PM" or "15:45" */
  time(t: number): string;
  /** "Mon" */
  weekdayShort(t: number): string;
  /** "Monday" */
  weekday(t: number): string;
  /** "Sat, 28 Nov" */
  date(t: number): string;
  /** "Saturday 28 November, 14:05" */
  full(t: number): string;
  /** "2026-11-28" in the location's calendar */
  dayKey(t: number): string;
  /** Hour of day 0–23 in the location's timezone */
  hourOfDay(t: number): number;
}

export function createClock(timeZone: string, timeFormat: TimeFormat): Clock {
  const hour12 = timeFormat === '12h';
  const hourFmt = formatter(timeZone, hour12 ? { hour: 'numeric', hour12: true } : { hour: '2-digit', minute: '2-digit', hour12: false });
  const timeFmt = formatter(timeZone, { hour: 'numeric', minute: '2-digit', hour12 });
  const weekdayShortFmt = formatter(timeZone, { weekday: 'short' });
  const weekdayFmt = formatter(timeZone, { weekday: 'long' });
  const dateFmt = formatter(timeZone, { weekday: 'short', day: 'numeric', month: 'short' });
  const fullFmt = formatter(timeZone, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12 });
  const keyFmt = formatter(timeZone, { year: 'numeric', month: '2-digit', day: '2-digit' });
  const hourNumFmt = formatter(timeZone, { hour: 'numeric', hourCycle: 'h23' });

  return {
    hour: (t) => hourFmt.format(toDate(t)),
    time: (t) => timeFmt.format(toDate(t)),
    weekdayShort: (t) => weekdayShortFmt.format(toDate(t)),
    weekday: (t) => weekdayFmt.format(toDate(t)),
    date: (t) => dateFmt.format(toDate(t)),
    full: (t) => fullFmt.format(toDate(t)),
    dayKey: (t) => {
      const parts = keyFmt.formatToParts(toDate(t));
      const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
      return `${get('year')}-${get('month')}-${get('day')}`;
    },
    hourOfDay: (t) => Number(hourNumFmt.format(toDate(t))) % 24,
  };
}

export function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

/** "in 5 min", "2 h ago" style relative label for freshness indicators. */
export function relativeFromNow(ms: number, now = Date.now()): string {
  const diff = Math.round((now - ms) / 60000);
  if (diff < 1) return 'just now';
  if (diff < 60) return `${diff} min ago`;
  const hours = Math.round(diff / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
