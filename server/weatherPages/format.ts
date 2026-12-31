import { LANG_INFO, type Lang } from '../../shared/langs.ts';

/** Places that read temperatures in Fahrenheit (English pages only; every other language is metric). */
const FAHRENHEIT = new Set(['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'UM', 'LR', 'BS', 'BZ', 'KY', 'PW', 'FM', 'MH']);
/** …and those that give wind and distance in miles. */
const MILES = new Set([...FAHRENHEIT, 'GB', 'IM', 'JE', 'GG']);
/** Languages whose weather reports give wind in metres per second. */
const METRES_PER_SECOND = new Set<Lang>(['ru', 'uk', 'ja', 'ko', 'zh']);
/** Kilometres per hour where the runtime's own short form is not what people read. */
const KMH: Partial<Record<Lang, string>> = { fa: 'کیلومتر/ساعت', bn: 'কিমি/ঘ', ur: 'کلومیٹر/گھنٹہ', mr: 'किमी/तास', or: 'କିମି/ଘଣ୍ଟା' };

export interface PageFormat {
  /** BCP 47 locale with Latin digits, e.g. "hi-u-nu-latn". */
  locale: string;
  timeZone: string;
  /** "C" or "F". */
  unit: 'C' | 'F';
  /** "31°" */
  temp(celsius: number): string;
  /** "31°C", for titles. */
  tempWithUnit(celsius: number): string;
  wind(kmh: number): string;
  rain(mm: number): string;
  /** A difference between two temperatures (given in °C). */
  tempDelta(celsius: number): string;
  distance(km: number): string;
  /** Metres above sea level: "11 m", "1,240 ft" */
  height(metres: number): string;
  /** 0–100 → "40%" (or "%40", "40 %"…). */
  percent(value: number): string;
  number(value: number): string;
  /** "6 PM", "18:00" */
  hour(t: number): string;
  /** "6:12 PM", "18:12" */
  time(t: number): string;
  /** "6 – 9 PM" */
  hourRange(start: number, end: number): string;
  /** "Wednesday, 3 Dec" */
  day(t: number): string;
  weekday(t: number): string;
  /** Date and time for "updated…". */
  full(t: number): string;
  /** "2026-12-02" in the place's calendar. */
  dayKey(t: number): string;
  hourOfDay(t: number): number;
  /** "12 hr 30 min" */
  duration(seconds: number): string;
  /** "a, b and c" */
  list(items: readonly string[]): string;
  compare(a: string, b: string): number;
}

function validZone(timeZone: string): string {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return timeZone;
  } catch {
    return 'UTC';
  }
}

/** The locale a page formats with: English takes the place's country (en-IN, en-US…), with Latin digits everywhere. */
export function pageLocale(lang: Lang, countryCode: string): string {
  const base = lang === 'en' ? `en-${countryCode}` : LANG_INFO[lang].tag;
  try {
    return Intl.getCanonicalLocales(`${base}-u-nu-latn`)[0] ?? 'en-u-nu-latn';
  } catch {
    return lang === 'en' ? 'en-u-nu-latn' : `${LANG_INFO[lang].tag}-u-nu-latn`;
  }
}

const formats = new Map<string, PageFormat>();

/** Formats are costly to set up, so pages of the same language, country and time zone share one. */
export function pageFormat(lang: Lang, countryCode: string, zone: string): PageFormat {
  const key = `${lang}:${countryCode}:${zone}`;
  const known = formats.get(key);
  if (known) return known;
  const made = makeFormat(lang, countryCode, zone);
  formats.set(key, made);
  return made;
}

function makeFormat(lang: Lang, countryCode: string, zone: string): PageFormat {
  const locale = pageLocale(lang, countryCode);
  const timeZone = validZone(zone);
  const fahrenheit = lang === 'en' && FAHRENHEIT.has(countryCode);
  const miles = lang === 'en' && MILES.has(countryCode);
  const windUnit = miles ? 'mile-per-hour' : METRES_PER_SECOND.has(lang) ? 'meter-per-second' : 'kilometer-per-hour';

  const integer = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  // Units in plain international English ("km/h", "10 hr 50 min") rather than regional forms like "kph".
  const unitLocale = lang === 'en' ? 'en-u-nu-latn' : locale;
  const unitFormat = (unit: string, digits = 0) => new Intl.NumberFormat(unitLocale, { style: 'unit', unit, unitDisplay: 'short', maximumFractionDigits: digits });
  const windFormat = unitFormat(windUnit);
  const mm = unitFormat('millimeter', 1);
  const inch = unitFormat('inch', 2);
  const km = unitFormat(miles ? 'mile' : 'kilometer');
  const height = unitFormat(fahrenheit ? 'foot' : 'meter');
  const hours = unitFormat('hour');
  const minutes = unitFormat('minute');
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });

  const dt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...options, timeZone });
  // Where clocks run to 24 hours, an hour on its own reads as "18:00" rather than a bare "18".
  const h23 = /h2[34]/.test(dt({ hour: 'numeric' }).resolvedOptions().hourCycle ?? '');
  const hourFormat = dt(h23 ? { hour: '2-digit', minute: '2-digit' } : { hour: 'numeric' });
  const timeFormat = dt({ hour: 'numeric', minute: '2-digit' });
  const dayFormat = dt({ weekday: 'long', day: 'numeric', month: 'short' });
  const weekdayFormat = dt({ weekday: 'long' });
  const fullFormat = dt({ weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  const keyFormat = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const clockFormat = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' });
  const lists = new Intl.ListFormat(locale, { type: 'conjunction' });
  const collator = new Intl.Collator(locale);

  const round = (value: number) => Math.round(value) || 0;
  const toTemp = (c: number) => (fahrenheit ? c * 1.8 + 32 : c);

  return {
    locale,
    timeZone,
    unit: fahrenheit ? 'F' : 'C',
    temp: (c) => `${integer.format(round(toTemp(c)))}°`,
    tempDelta: (c) => `${integer.format(round(toTemp(c) - toTemp(0)))}°`,
    tempWithUnit: (c) => `${integer.format(round(toTemp(c)))}°${fahrenheit ? 'F' : 'C'}`,
    wind: (kmh) => (KMH[lang] ? `${integer.format(round(kmh))} ${KMH[lang]}` : windFormat.format(round(windUnit === 'mile-per-hour' ? kmh / 1.609344 : windUnit === 'meter-per-second' ? kmh / 3.6 : kmh))),
    rain: (value) => (fahrenheit ? inch.format(value / 25.4) : mm.format(value < 10 ? Math.round(value * 10) / 10 : Math.round(value))),
    distance: (value) => km.format(round(miles ? value / 1.609344 : value)),
    height: (value) => height.format(round(fahrenheit ? value * 3.28084 : value)),
    percent: (value) => (value < 0 ? '—' : percent.format(Math.max(0, Math.min(100, round(value))) / 100)),
    number: (value) => integer.format(round(value)),
    hour: (t) => hourFormat.format(t * 1000),
    time: (t) => timeFormat.format(t * 1000),
    hourRange: (start, end) => hourFormat.formatRange(start * 1000, end * 1000),
    day: (t) => dayFormat.format(t * 1000),
    weekday: (t) => weekdayFormat.format(t * 1000),
    full: (t) => fullFormat.format(t * 1000),
    dayKey: (t) => keyFormat.format(t * 1000),
    hourOfDay: (t) => Number(clockFormat.format(t * 1000)) % 24,
    duration: (seconds) => {
      const total = Math.max(0, Math.round(seconds / 60));
      return `${hours.format(Math.floor(total / 60))} ${minutes.format(total % 60)}`;
    },
    list: (items) => lists.format(items),
    compare: (a, b) => collator.compare(a, b),
  };
}
