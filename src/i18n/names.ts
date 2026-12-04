import { LANG_INFO, type Lang } from '@shared/langs.ts';
import { appLocale } from './active.ts';

/**
 * A language's name as another language says it: languageName('hi', 'en') is
 * "Hindi". Uses the browser's built-in names, so it costs nothing to ship.
 */
export function languageName(lang: Lang, inLang?: Lang): string {
  try {
    const locale = inLang ? LANG_INFO[inLang].tag : appLocale();
    const name = new Intl.DisplayNames([locale], { type: 'language' }).of(LANG_INFO[lang].tag);
    return name && name !== LANG_INFO[lang].tag ? name : LANG_INFO[lang].name;
  } catch {
    return LANG_INFO[lang].name;
  }
}
