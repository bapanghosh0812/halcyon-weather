import { AnimatePresence, m } from 'motion/react';
import { Languages, LocateFixed, Search, ShieldCheck, Sparkles, WifiOff } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/useDevice.ts';
import { useGeolocation } from '@/hooks/useGeolocation.ts';
import { useLocationPermission } from '@/hooks/useLocationSync.ts';
import { useNav } from '@/state/nav.ts';
import { usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { Button } from '@/ui/Button.tsx';
import { Segmented } from '@/ui/Controls.tsx';
import { motionState } from '@/ui/motionState.ts';
import robot from '@/assets/halcyon-ai-192.png';
import styles from './Onboarding.module.css';
import { LANG_INFO, LANGS, type Lang } from '@shared/langs.ts';
import { fill } from '@/i18n/active.ts';
import { deviceLanguage } from '@/i18n/load.ts';
import { LANGUAGE_OFFER } from '@/i18n/offer.ts';
import { useLang, useT } from '@/i18n/react.ts';
import { chooseLanguage } from '../settings/chooseLanguage.ts';

const STEPS = 3;

/**
 * The welcome, and its replay from Settings. The steps live in the
 * navigation store, so the phone's Back returns to the step before.
 */
export function Onboarding() {
  const step = Math.min(useNav((s) => s.welcomeStep), STEPS - 1);
  const nextStep = useNav((s) => s.nextWelcomeStep);
  const leave = useNav((s) => s.leaveWelcome);
  const complete = usePrefs((s) => s.completeOnboarding);
  const units = usePrefs((s) => s.units);
  const setUnits = usePrefs((s) => s.setUnits);
  const hasPlace = usePlaces((s) => s.gps !== null || s.saved.length > 0);
  const setTab = useNav((s) => s.setTab);
  const { locate, status, message } = useGeolocation();
  const reduced = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);
  const words = useT();
  const w = words.onboarding;
  const lang = useLang();
  const device = deviceLanguage();

  useEffect(() => {
    dialogRef.current?.focus();
  }, [step]);

  const markLanguageOffered = usePrefs((s) => s.markLanguageOffered);
  // The welcome screen already offered the phone's language, so Today doesn't offer it again.
  const finish = () => {
    if (device) markLanguageOffered();
    complete();
    leave();
  };
  const rtl = LANG_INFO[lang].rtl === true;
  const next = () => (step < STEPS - 1 ? nextStep() : finish());
  const locateAndOpen = async () => {
    const place = await locate();
    if (place) {
      finish();
      setTab('today');
    }
  };

  // Location already allowed on this device: the last step finds the spot by itself.
  const permission = useLocationPermission();
  const autoTried = useRef(false);
  useEffect(() => {
    if (step !== STEPS - 1 || permission !== 'granted' || autoTried.current) return;
    autoTried.current = true;
    void locateAndOpen();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when the last step first shows with permission
  }, [step, permission]);

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label={w.label} ref={dialogRef} tabIndex={-1}>
      <div className={styles.top}>
        <ol className={styles.progress} aria-label={fill(w.step, { step: step + 1, total: STEPS })}>
          {Array.from({ length: STEPS }, (_, i) => (
            <li key={i} className={i <= step ? styles.progressOn : undefined} />
          ))}
        </ol>
        <button type="button" className={styles.skip} onClick={finish}>
          {hasPlace ? w.close : w.skip}
        </button>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <m.div
          key={step}
          className={styles.step}
          initial={!motionState.ready ? false : reduced ? { opacity: 0 } : { opacity: 0, x: rtl ? -24 : 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, x: rtl ? 24 : -24 }}
          transition={{ duration: reduced ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
        >
          {step === 0 ? (
            <>
              <img src="/logo-mark.png" alt="" width={84} height={84} className={styles.mark} />
              <h1 className={styles.title}>{w.title1}</h1>
              <p className={styles.text}>{w.text1}</p>
              <ul className={styles.points}>
                <li>
                  <Sparkles aria-hidden="true" />
                  <span>{w.point1}</span>
                </li>
                <li>
                  <WifiOff aria-hidden="true" />
                  <span>{w.point2}</span>
                </li>
                <li>
                  <ShieldCheck aria-hidden="true" />
                  <span>{w.point3}</span>
                </li>
              </ul>
              <p className={styles.browse}>
                <a href={lang === 'en' ? '/weather' : `/${lang}/weather`}>{words.shell.cityPages}</a>
              </p>
              <div className={styles.language}>
                {device && device !== lang ? (
                  <button type="button" className={styles.offer} lang={LANG_INFO[device].tag} dir={LANG_INFO[device].rtl ? 'rtl' : 'ltr'} onClick={() => void chooseLanguage(device)}>
                    <Languages aria-hidden="true" />
                    {LANGUAGE_OFFER[device]}
                  </button>
                ) : null}
                <label className={styles.languagePick}>
                  <Languages aria-hidden="true" />
                  <span className="visually-hidden">{w.language}</span>
                  <select value={lang} onChange={(event) => void chooseLanguage(event.target.value as Lang)} aria-label={w.language}>
                    {LANGS.map((code) => (
                      <option key={code} value={code} lang={LANG_INFO[code].tag}>
                        {LANG_INFO[code].name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </>
          ) : step === 1 ? (
            <>
              <span className={styles.orb} aria-hidden="true">
                <img src={robot} alt="" width={82} height={82} />
              </span>
              <h1 className={styles.title}>{w.title2}</h1>
              <p className={styles.text}>{w.text2}</p>
              <div className={styles.examples} aria-label={w.examples}>
                <p>{w.example1}</p>
                <p>{w.example2}</p>
                <p>{w.example3}</p>
              </div>
              <p className={styles.fine}>{w.fine2}</p>
            </>
          ) : (
            <>
              <span className={styles.locationIcon} aria-hidden="true">
                <LocateFixed />
              </span>
              <h1 className={styles.title}>{w.title3}</h1>
              <p className={styles.text}>{w.text3}</p>
              <div className={styles.units}>
                <span>{w.temperatureIn}</span>
                <Segmented label={w.temperatureIn} value={units.temperature} onChange={(temperature) => setUnits({ temperature })} options={[{ value: 'c', label: '°C' }, { value: 'f', label: '°F' }]} />
              </div>
              {message ? (
                <p className={styles.error} role="alert">
                  {message}
                </p>
              ) : null}
            </>
          )}
        </m.div>
      </AnimatePresence>

      <div className={styles.actions}>
        {step < STEPS - 1 ? (
          <Button variant="primary" block onClick={next}>
            {w.continue}
          </Button>
        ) : (
          <>
            <Button
              variant="primary"
              block
              icon={<LocateFixed />}
              disabled={status === 'locating'}
              onClick={() => void locateAndOpen()}
            >
              {status === 'locating' ? w.findingYou : w.useLocation}
            </Button>
            <Button
              block
              icon={<Search />}
              onClick={() => {
                finish();
                setTab('places');
              }}
            >
              {w.searchInstead}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
