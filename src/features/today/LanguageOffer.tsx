import { Languages, X } from 'lucide-react';
import { LANG_INFO } from '@shared/langs.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { deviceLanguage } from '@/i18n/load.ts';
import { LANGUAGE_OFFER } from '@/i18n/offer.ts';
import { useLang, useT } from '@/i18n/react.ts';
import { usePrefs } from '@/state/prefs.ts';
import { chooseLanguage } from '../settings/chooseLanguage.ts';
import styles from './InstallBanner.module.css';

/**
 * Offered once, on Today, to people whose phone speaks a language Halcyon
 * has: written in that language, so they can read it before switching.
 * Nothing changes until they tap it.
 */
export function LanguageOffer() {
  const offered = usePrefs((s) => s.languageOffered);
  const onboarded = usePrefs((s) => s.onboarded);
  const markOffered = usePrefs((s) => s.markLanguageOffered);
  const current = useLang();
  const haptic = useHaptics();
  const w = useT().common;
  const device = deviceLanguage();

  if (offered || !onboarded || !device || device === current) return null;
  const info = LANG_INFO[device];

  return (
    <aside className={styles.banner} aria-label={LANGUAGE_OFFER[device]} lang={info.tag} dir={info.rtl ? 'rtl' : 'ltr'}>
      <span className={styles.bell} aria-hidden="true">
        <Languages />
      </span>
      <div className={styles.text}>
        <p className={styles.title}>{info.name}</p>
        <p className={styles.body}>{LANGUAGE_OFFER[device]}</p>
      </div>
      <button
        type="button"
        className={styles.install}
        onClick={() => {
          haptic('tap');
          void chooseLanguage(device);
        }}
      >
        {info.name}
      </button>
      <button type="button" className={styles.close} onClick={markOffered} aria-label={w.hideForNow} lang={LANG_INFO[current].tag}>
        <X aria-hidden="true" />
      </button>
    </aside>
  );
}
