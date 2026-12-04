import type { Lang } from '@shared/langs.ts';
import { t } from './active.ts';
import type { Dict } from './en.ts';
import { useLanguage } from './load.ts';

/**
 * The active dictionary for a component. Reading it through this hook makes
 * the component re-render when the language changes.
 */
export function useT(): Dict {
  useLanguage((s) => s.lang);
  return t();
}

/** The active language, for memoised work that depends on it. */
export function useLang(): Lang {
  return useLanguage((s) => s.lang);
}
