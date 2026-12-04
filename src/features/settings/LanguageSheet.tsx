import { Check, LoaderCircle } from 'lucide-react';
import { LANG_INFO, LANGS } from '@shared/langs.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { deviceLanguage, useLanguage } from '@/i18n/load.ts';
import { languageName } from '@/i18n/names.ts';
import { useLang, useT } from '@/i18n/react.ts';
import { Sheet } from '@/ui/Sheet.tsx';
import { chooseLanguage } from './chooseLanguage.ts';
import styles from './LanguageSheet.module.css';

/** Every language Halcyon speaks, each written in itself, with its name in the current language beneath. */
export function LanguageSheet({ onClose }: { onClose: () => void }) {
  const current = useLang();
  const loading = useLanguage((s) => s.loading);
  const haptic = useHaptics();
  const w = useT().settings;
  const device = deviceLanguage();

  return (
    <Sheet onClose={onClose} title={w.languageTitle} subtitle={w.languageSheetHint}>
      <ul className={styles.list} role="radiogroup" aria-label={w.languageTitle}>
        {LANGS.map((lang) => {
          const active = lang === current;
          const busy = loading === lang;
          const info = LANG_INFO[lang];
          const local = languageName(lang);
          return (
            <li key={lang}>
              <button
                type="button"
                role="radio"
                aria-checked={active}
                className={active ? `${styles.row} ${styles.active}` : styles.row}
                disabled={busy}
                onClick={() => {
                  if (active) return;
                  haptic('select');
                  void chooseLanguage(lang).then((ok) => ok && onClose());
                }}
              >
                <span className={styles.names}>
                  <span className={styles.autonym} lang={info.tag} dir={info.rtl ? 'rtl' : 'ltr'}>
                    {info.name}
                  </span>
                  <span className={styles.local}>
                    {local !== info.name ? local : null}
                    {lang === device && device !== current ? <span className={styles.badge}>{w.phoneLanguage}</span> : null}
                  </span>
                </span>
                <span className={styles.mark} aria-hidden="true">
                  {busy ? <LoaderCircle className={styles.spin} /> : active ? <Check /> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
