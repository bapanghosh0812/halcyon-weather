import { create } from 'zustand';
import { LANG_INFO, LANGS, type Lang } from '@shared/langs.ts';
import { activeLang, setActiveDictionary } from './active.ts';
import { en, type Dict } from './en.ts';

/**
 * Loading languages in the browser. English ships with the app; every other
 * language is its own small file, fetched the first time it is chosen and
 * then kept by the service worker, so the app stays light on slow networks.
 */

type Loader = () => Promise<{ default: Dict }>;

const LOADERS: Record<Exclude<Lang, 'en'>, Loader> = {
  hi: () => import('./dicts/hi.ts'),
  bn: () => import('./dicts/bn.ts'),
  ta: () => import('./dicts/ta.ts'),
  te: () => import('./dicts/te.ts'),
  mr: () => import('./dicts/mr.ts'),
  gu: () => import('./dicts/gu.ts'),
  kn: () => import('./dicts/kn.ts'),
  ml: () => import('./dicts/ml.ts'),
  pa: () => import('./dicts/pa.ts'),
  or: () => import('./dicts/or.ts'),
  es: () => import('./dicts/es.ts'),
  pt: () => import('./dicts/pt.ts'),
  fr: () => import('./dicts/fr.ts'),
  de: () => import('./dicts/de.ts'),
  it: () => import('./dicts/it.ts'),
  nl: () => import('./dicts/nl.ts'),
  pl: () => import('./dicts/pl.ts'),
  ru: () => import('./dicts/ru.ts'),
  uk: () => import('./dicts/uk.ts'),
  tr: () => import('./dicts/tr.ts'),
  ar: () => import('./dicts/ar.ts'),
  fa: () => import('./dicts/fa.ts'),
  ur: () => import('./dicts/ur.ts'),
  id: () => import('./dicts/id.ts'),
  vi: () => import('./dicts/vi.ts'),
  th: () => import('./dicts/th.ts'),
  zh: () => import('./dicts/zh.ts'),
  ja: () => import('./dicts/ja.ts'),
  ko: () => import('./dicts/ko.ts'),
};

export const isLang = (value: unknown): value is Lang => typeof value === 'string' && (LANGS as readonly string[]).includes(value);

/** Re-renders everything that shows words when the language changes. */
export const useLanguage = create<{ lang: Lang; loading: Lang | null }>(() => ({ lang: 'en', loading: null }));

function applyToDocument(lang: Lang): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = LANG_INFO[lang].tag;
  root.dir = LANG_INFO[lang].rtl ? 'rtl' : 'ltr';
}

let request = 0;

/**
 * Switches the app to a language. Resolves true once its words are in use;
 * false when they could not be loaded (offline before it was ever saved),
 * in which case the current language stays.
 */
export async function switchLanguage(lang: Lang): Promise<boolean> {
  const ticket = ++request;
  if (lang === activeLang() && useLanguage.getState().lang === lang) {
    applyToDocument(lang);
    return true;
  }
  let words: Dict = en;
  if (lang !== 'en') {
    useLanguage.setState({ loading: lang });
    try {
      words = (await LOADERS[lang]()).default;
    } catch {
      if (ticket === request) useLanguage.setState({ loading: null });
      return false;
    }
  }
  // A later choice wins over a slower earlier one.
  if (ticket !== request) return false;
  setActiveDictionary(lang, words);
  applyToDocument(lang);
  useLanguage.setState({ lang, loading: null });
  return true;
}

/** Same as switchLanguage, but gives up waiting after `ms` so a slow network never holds up the first paint. */
export function switchLanguageWithin(lang: Lang, ms: number): Promise<boolean> {
  return Promise.race([switchLanguage(lang), new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms))]);
}

/** The app language that best matches the device's languages, or null when none does. */
export function deviceLanguage(): Lang | null {
  if (typeof navigator === 'undefined') return null;
  const wanted = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of wanted) {
    const lower = tag.toLowerCase();
    // Traditional Chinese readers are not offered the Simplified app.
    if (/^zh-(hant|tw|hk|mo)/.test(lower)) continue;
    const primary = lower.split('-')[0];
    if (isLang(primary)) return primary;
  }
  return null;
}
