import { LANG_INFO, type Lang } from '@shared/langs.ts';
import { fill, t } from '@/i18n/active.ts';
import { switchLanguage } from '@/i18n/load.ts';
import { usePrefs } from '@/state/prefs.ts';
import { toast } from '@/ui/toast-store.ts';

/** Switches the app's language and remembers it; says so in the new language. */
export async function chooseLanguage(lang: Lang): Promise<boolean> {
  const ok = await switchLanguage(lang);
  if (!ok) {
    toast(t().settings.languageFailed, 'warning');
    return false;
  }
  usePrefs.getState().setLanguage(lang);
  toast(fill(t().settings.languageChanged, { language: LANG_INFO[lang].name }), 'success');
  return true;
}
