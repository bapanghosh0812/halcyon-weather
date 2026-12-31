import { LANG_INFO, type Lang } from '../../shared/langs.ts';
import { en, type Dict } from './en.ts';

/**
 * The language the app is showing right now. Everything that writes words
 * (screens, advice, alerts, the on-device assistant) reads them from `t()` at
 * the moment it runs, so switching language never needs a reload.
 *
 * This module only knows English; the other languages are loaded on demand
 * by ./load.ts, so code shared with the server never pulls them in.
 */

let dict: Dict = en;
let lang: Lang = 'en';

/** The active dictionary. */
export const t = (): Dict => dict;

/** The active language. */
export const activeLang = (): Lang => lang;

export function setActiveDictionary(next: Lang, words: Dict): void {
  lang = next;
  dict = words;
  localeCache = null;
}

let localeCache: string | null = null;

/**
 * Runs `work` with English as the active language, then restores the
 * language. The cloud AI's weather data is always sent in English (its
 * fields have fixed formats), whatever language the app is shown in.
 */
export function inEnglish<T>(work: () => T): T {
  return inLanguage('en', en, work);
}

/** Runs synchronous `work` in another language, then restores the active one. */
export function inLanguage<T>(next: Lang, words: Dict, work: () => T): T {
  const saved = { dict, lang, localeCache };
  dict = words;
  lang = next;
  localeCache = null;
  try {
    return work();
  } finally {
    dict = saved.dict;
    lang = saved.lang;
    localeCache = saved.localeCache;
  }
}

/**
 * The Intl locale for dates and numbers in the active language, always with
 * Latin digits so times read the same as the app's own numbers. English
 * keeps the device's own English variant (en-US, en-IN…) for date order.
 */
export function appLocale(): string {
  if (localeCache) return localeCache;
  const device = typeof navigator !== 'undefined' ? navigator.language : 'en-GB';
  const primary = device.split('-')[0]?.toLowerCase();
  let base: string;
  if (lang === 'en') base = primary === 'en' ? device : 'en-GB';
  else if (primary === lang && lang !== 'zh') base = device;
  else base = LANG_INFO[lang].tag;
  let locale = `${base}-u-nu-latn`;
  try {
    locale = Intl.getCanonicalLocales(locale)[0] ?? locale;
    new Intl.DateTimeFormat(locale);
  } catch {
    locale = lang === 'en' ? 'en-GB' : `${LANG_INFO[lang].tag}-u-nu-latn`;
  }
  localeCache = locale;
  return locale;
}

/**
 * Puts values into a template: "Feels {temp}" with { temp: '21°' }.
 * A placeholder without a value stays visible, so a gap is noticed, never hidden.
 */
export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole: string, name: string, at: number) => {
    const value = vars[name];
    if (value === undefined) return whole;
    const text = String(value);
    // "1 a. m." before the template's own full stop would end in "..".
    return text.endsWith('.') && template.charAt(at + whole.length) === '.' ? text.slice(0, -1) : text;
  });
}

/** Sentences side by side. Chinese and Japanese end a sentence with "。", which needs no space after it. */
export function joinSentences(parts: readonly (string | null | undefined)[]): string {
  return parts
    .filter((part): part is string => Boolean(part))
    .join(' ')
    .replace(/([。！？])\s+/gu, '$1');
}

/** A word written all in capitals, such as "SPF", "UV" or "N95", keeps its capitals inside a sentence. */
const isAcronym = (word: string, locale: string) => word.length > 1 && word === word.toLocaleUpperCase(locale) && word !== word.toLocaleLowerCase(locale);

/** Lower-cases a phrase for use inside a sentence, where the language does that. */
export function inSentence(text: string): string {
  if (!dict.meta.lowerInSentence) return text;
  const locale = appLocale();
  return text.replace(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu, (word) => (isAcronym(word, locale) ? word : word.toLocaleLowerCase(locale)));
}

/** Capitalises the first letter, where the language has capitals. */
export function capitalise(text: string): string {
  const first = text.charAt(0);
  return first.toLocaleUpperCase(appLocale()) + text.slice(1);
}

/** "a, b and c" in the active language. */
export function listOf(items: string[]): string {
  try {
    return new Intl.ListFormat(appLocale(), { style: 'long', type: 'conjunction' }).format(items);
  } catch {
    return items.join(', ');
  }
}

/** "a, b, c" for short readings and place names; empty items are left out. */
export function shortList(items: readonly (string | null | undefined)[]): string {
  return items.filter(Boolean).join(dict.meta.listSeparator);
}

/** "tomorrow", "in 3 days", in the active language. */
export function inDays(days: number): string {
  try {
    return new Intl.RelativeTimeFormat(appLocale(), { numeric: 'auto' }).format(days, 'day');
  } catch {
    return `+${days}`;
  }
}

let percentFormat: { locale: string; format: Intl.NumberFormat } | null = null;

/** 0–100 as a percentage, in pieces, for a sign drawn smaller than the number. */
export function percentParts(value: number): { text: string; sign: boolean }[] {
  const locale = appLocale();
  try {
    if (percentFormat?.locale !== locale) percentFormat = { locale, format: new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }) };
    return percentFormat.format.formatToParts(value / 100).map((part) => ({ text: part.value, sign: part.type !== 'integer' }));
  } catch {
    return [
      { text: String(Math.round(value)), sign: false },
      { text: '%', sign: true },
    ];
  }
}

/** 0–100 as the active language writes it: "40%", "40 %" in German, "%40" in Turkish. */
/** A negative figure means the source gave none. */
export const percent = (value: number): string => (value < 0 ? '—' : percentParts(value).map((part) => part.text).join(''));

/** Keeps a reading such as "-3°" in one piece in Arabic, Persian and Urdu, where its sign and degree would change sides. */
export const leftToRight = (text: string): string => (LANG_INFO[lang].rtl ? `\u2066${text}\u2069` : text);

/** A whole number or decimal in the active language's style (2.5 → "2,5" in German). */
export function num(value: number, decimals = 0): string {
  try {
    return new Intl.NumberFormat(appLocale(), { maximumFractionDigits: decimals, minimumFractionDigits: 0, useGrouping: false }).format(value);
  } catch {
    return String(value);
  }
}
