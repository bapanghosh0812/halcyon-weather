/**
 * The languages Halcyon's city pages are written in. English pages live at
 * /weather/…, every other language under its own prefix (/hi/weather/…).
 *
 * The order is part of the city catalogue's format: each city stores the
 * languages it has pages in as bits in this order. Only ever append.
 */
export const PAGE_LANGS = [
  'hi',
  'bn',
  'ta',
  'te',
  'mr',
  'gu',
  'kn',
  'ml',
  'pa',
  'or',
  'es',
  'pt',
  'fr',
  'de',
  'it',
  'nl',
  'pl',
  'ru',
  'uk',
  'tr',
  'ar',
  'fa',
  'ur',
  'id',
  'vi',
  'th',
  'zh',
  'ja',
  'ko',
] as const;

export type PageLang = (typeof PAGE_LANGS)[number];
export type Lang = 'en' | PageLang;

export const LANGS: readonly Lang[] = ['en', ...PAGE_LANGS];

export interface LangInfo {
  /** The language's name in itself, for the language menu. */
  name: string;
  /** BCP 47 tag for <html lang> and hreflang. */
  tag: string;
  rtl?: true;
}

export const LANG_INFO: Record<Lang, LangInfo> = {
  en: { name: 'English', tag: 'en' },
  hi: { name: 'हिन्दी', tag: 'hi' },
  bn: { name: 'বাংলা', tag: 'bn' },
  ta: { name: 'தமிழ்', tag: 'ta' },
  te: { name: 'తెలుగు', tag: 'te' },
  mr: { name: 'मराठी', tag: 'mr' },
  gu: { name: 'ગુજરાતી', tag: 'gu' },
  kn: { name: 'ಕನ್ನಡ', tag: 'kn' },
  ml: { name: 'മലയാളം', tag: 'ml' },
  pa: { name: 'ਪੰਜਾਬੀ', tag: 'pa' },
  or: { name: 'ଓଡ଼ିଆ', tag: 'or' },
  es: { name: 'Español', tag: 'es' },
  pt: { name: 'Português', tag: 'pt' },
  fr: { name: 'Français', tag: 'fr' },
  de: { name: 'Deutsch', tag: 'de' },
  it: { name: 'Italiano', tag: 'it' },
  nl: { name: 'Nederlands', tag: 'nl' },
  pl: { name: 'Polski', tag: 'pl' },
  ru: { name: 'Русский', tag: 'ru' },
  uk: { name: 'Українська', tag: 'uk' },
  tr: { name: 'Türkçe', tag: 'tr' },
  ar: { name: 'العربية', tag: 'ar', rtl: true },
  fa: { name: 'فارسی', tag: 'fa', rtl: true },
  ur: { name: 'اردو', tag: 'ur', rtl: true },
  id: { name: 'Bahasa Indonesia', tag: 'id' },
  vi: { name: 'Tiếng Việt', tag: 'vi' },
  th: { name: 'ไทย', tag: 'th' },
  zh: { name: '简体中文', tag: 'zh-Hans' },
  ja: { name: '日本語', tag: 'ja' },
  ko: { name: '한국어', tag: 'ko' },
};

export const isPageLang = (value: string): value is PageLang => (PAGE_LANGS as readonly string[]).includes(value);

/** The page languages stored in a city's bit mask, in PAGE_LANGS order. */
export function langsFromBits(bits: number): PageLang[] {
  const out: PageLang[] = [];
  for (let i = 0; i < PAGE_LANGS.length; i++) if ((bits >>> i) & 1) out.push(PAGE_LANGS[i] as PageLang);
  return out;
}

export function bitsFromLangs(langs: Iterable<PageLang>): number {
  let bits = 0;
  for (const lang of langs) bits |= 1 << PAGE_LANGS.indexOf(lang);
  return bits >>> 0;
}
