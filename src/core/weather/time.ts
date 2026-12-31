import { appLocale, fill, t } from '../../i18n/active.ts';
import type { TimeFormat } from './units.ts';

/**
 * Timezone-aware formatting. Every timestamp in the domain model is a Unix
 * time in seconds; formatting always happens in the *location's* timezone,
 * so Tokyo shows Tokyo time even when viewed from Kolkata.
 */

const cache = new Map<string, Intl.DateTimeFormat>();

/**
 * Day keys and hours the app compares and does sums with. They never follow
 * the language: Thai would count years in the Buddhist era, Persian in its own
 * calendar, and Chinese, Japanese, Korean and Vietnamese write "14时" or
 * "14 giờ", which is not a number.
 */
const MACHINE_LOCALE = 'en-US-u-ca-gregory-nu-latn';

function formatter(timeZone: string, options: Intl.DateTimeFormatOptions, locale = appLocale()): Intl.DateTimeFormat {
  const key = `${locale}|${timeZone}|${JSON.stringify(options)}`;
  let instance = cache.get(key);
  if (!instance) {
    try {
      instance = new Intl.DateTimeFormat(locale, { ...options, timeZone });
    } catch {
      instance = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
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
  const keyFmt = formatter(timeZone, { year: 'numeric', month: '2-digit', day: '2-digit' }, MACHINE_LOCALE);
  const hourNumFmt = formatter(timeZone, { hour: 'numeric', hourCycle: 'h23' }, MACHINE_LOCALE);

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
    hourOfDay: (t) => Number(hourNumFmt.formatToParts(toDate(t)).find((p) => p.type === 'hour')?.value ?? 0) % 24,
  };
}

export function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function relative(value: number, unit: Intl.RelativeTimeFormatUnit): string {
  try {
    return new Intl.RelativeTimeFormat(appLocale(), { numeric: 'always', style: 'short' }).format(value, unit);
  } catch {
    return `${value} ${unit}`;
  }
}

/**
 * "5 min ago", "1 h 36 min ago" or "4 hr. ago" for freshness, in the active language. Between one and three
 * hours the minutes matter: a reading 90 minutes old must not be called two hours old.
 */
export function relativeFromNow(ms: number, now = Date.now()): string {
  const diff = Math.round((now - ms) / 60000);
  if (diff < 1) return t().time.justNow;
  if (diff < 60) return relative(-diff, 'minute');
  if (diff < 180) return fill(t().time.ago, { duration: formatDuration(diff * 60) });
  const hours = Math.round(diff / 60);
  if (hours < 24) return relative(-hours, 'hour');
  return relative(-Math.round(hours / 24), 'day');
}

/** "2 h 5 min" */
export function formatDuration(seconds: number): string {
  // Rounded to whole minutes first, so an hour never shows "60 min".
  const total = Math.max(0, Math.round(seconds / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  const w = t().time;
  if (h === 0) return fill(w.minutes, { n: m });
  return m === 0 ? fill(w.hours, { n: h }) : fill(w.hoursMinutes, { h, m });
}
