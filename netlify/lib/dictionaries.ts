import { isPageLang, type Lang } from '../../shared/langs.ts';
import { inLanguage } from '../../src/i18n/active.ts';
import { en, type Dict } from '../../src/i18n/en.ts';
import ar from '../../src/i18n/dicts/ar.ts';
import bn from '../../src/i18n/dicts/bn.ts';
import de from '../../src/i18n/dicts/de.ts';
import es from '../../src/i18n/dicts/es.ts';
import fa from '../../src/i18n/dicts/fa.ts';
import fr from '../../src/i18n/dicts/fr.ts';
import gu from '../../src/i18n/dicts/gu.ts';
import hi from '../../src/i18n/dicts/hi.ts';
import id from '../../src/i18n/dicts/id.ts';
import it from '../../src/i18n/dicts/it.ts';
import ja from '../../src/i18n/dicts/ja.ts';
import kn from '../../src/i18n/dicts/kn.ts';
import ko from '../../src/i18n/dicts/ko.ts';
import ml from '../../src/i18n/dicts/ml.ts';
import mr from '../../src/i18n/dicts/mr.ts';
import nl from '../../src/i18n/dicts/nl.ts';
import or from '../../src/i18n/dicts/or.ts';
import pa from '../../src/i18n/dicts/pa.ts';
import pl from '../../src/i18n/dicts/pl.ts';
import pt from '../../src/i18n/dicts/pt.ts';
import ru from '../../src/i18n/dicts/ru.ts';
import ta from '../../src/i18n/dicts/ta.ts';
import te from '../../src/i18n/dicts/te.ts';
import th from '../../src/i18n/dicts/th.ts';
import tr from '../../src/i18n/dicts/tr.ts';
import uk from '../../src/i18n/dicts/uk.ts';
import ur from '../../src/i18n/dicts/ur.ts';
import vi from '../../src/i18n/dicts/vi.ts';
import zh from '../../src/i18n/dicts/zh.ts';

/** Every app dictionary, for text the server writes on a user's behalf (push alerts). */
const DICTS: Record<Lang, Dict> = { en, hi, bn, ta, te, mr, gu, kn, ml, pa, or, es, pt, fr, de, it, nl, pl, ru, uk, tr, ar, fa, ur, id, vi, th, zh, ja, ko };

/** Runs `work` in the subscriber's language; anything unknown falls back to English. */
export function inUserLanguage<T>(language: string | undefined, work: () => T): T {
  const lang: Lang = language && (language === 'en' || isPageLang(language)) ? language : 'en';
  return inLanguage(lang, DICTS[lang], work);
}
