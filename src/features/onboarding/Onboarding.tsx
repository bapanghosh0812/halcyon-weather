import { AnimatePresence, motion } from 'motion/react';
import { LocateFixed, Search, ShieldCheck, Sparkles, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks/useDevice.ts';
import { useGeolocation } from '@/hooks/useGeolocation.ts';
import { useNav } from '@/state/nav.ts';
import { usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { Button } from '@/ui/Button.tsx';
import { Segmented } from '@/ui/Controls.tsx';
import styles from './Onboarding.module.css';

const STEPS = 3;

export function Onboarding() {
  const [step, setStep] = useState(0);
  const complete = usePrefs((s) => s.completeOnboarding);
  const units = usePrefs((s) => s.units);
  const setUnits = usePrefs((s) => s.setUnits);
  const hasPlace = usePlaces((s) => s.gps !== null || s.saved.length > 0);
  const setTab = useNav((s) => s.setTab);
  const { locate, status, message } = useGeolocation();
  const reduced = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
  }, [step]);

  const finish = () => complete();
  const next = () => (step < STEPS - 1 ? setStep(step + 1) : finish());

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Welcome to Halcyon" ref={dialogRef} tabIndex={-1}>
      <div className={styles.top}>
        <ol className={styles.progress} aria-label={`Step ${step + 1} of ${STEPS}`}>
          {Array.from({ length: STEPS }, (_, i) => (
            <li key={i} className={i <= step ? styles.progressOn : undefined} />
          ))}
        </ol>
        <button type="button" className={styles.skip} onClick={finish}>
          {hasPlace ? 'Close' : 'Skip'}
        </button>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          className={styles.step}
          initial={reduced ? { opacity: 0 } : { opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, x: -24 }}
          transition={{ duration: reduced ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
        >
          {step === 0 ? (
            <>
              <img src="/logo-mark.png" alt="" width={84} height={84} className={styles.mark} />
              <h1 className={styles.title}>The sky, interpreted.</h1>
              <p className={styles.text}>Halcyon reads hyper-local forecasts, air quality and the sun’s real position, then tells you what it means for your day.</p>
              <ul className={styles.points}>
                <li>
                  <Sparkles aria-hidden="true" />
                  <span>A weather concierge you can ask anything</span>
                </li>
                <li>
                  <WifiOff aria-hidden="true" />
                  <span>Works offline once installed</span>
                </li>
                <li>
                  <ShieldCheck aria-hidden="true" />
                  <span>No account, no tracking, no ads</span>
                </li>
              </ul>
            </>
          ) : step === 1 ? (
            <>
              <span className={styles.orb} aria-hidden="true" />
              <h1 className={styles.title}>Ask, don’t decode.</h1>
              <p className={styles.text}>Skip the charts when you want to. Ask in your own words and Halcyon answers from the live forecast.</p>
              <div className={styles.examples} aria-label="Example questions">
                <p>“Do I need an umbrella this evening?”</p>
                <p>“When’s the best hour for a run?”</p>
                <p>“Is tonight clear enough for stars?”</p>
              </div>
              <p className={styles.fine}>Look for the question mark on any card for a plain-language explanation, and the sparkle to ask about it.</p>
            </>
          ) : (
            <>
              <span className={styles.locationIcon} aria-hidden="true">
                <LocateFixed />
              </span>
              <h1 className={styles.title}>Where should we look?</h1>
              <p className={styles.text}>Your location gives the most precise forecast. It’s rounded to about 100 m and never stored on a server.</p>
              <div className={styles.units}>
                <span>Temperature in</span>
                <Segmented label="Temperature unit" value={units.temperature} onChange={(temperature) => setUnits({ temperature })} options={[{ value: 'c', label: '°C' }, { value: 'f', label: '°F' }]} />
              </div>
              {message ? (
                <p className={styles.error} role="alert">
                  {message}
                </p>
              ) : null}
            </>
          )}
        </motion.div>
      </AnimatePresence>

      <div className={styles.actions}>
        {step < STEPS - 1 ? (
          <Button variant="primary" block onClick={next}>
            Continue
          </Button>
        ) : (
          <>
            <Button
              variant="primary"
              block
              icon={<LocateFixed />}
              disabled={status === 'locating'}
              onClick={async () => {
                const place = await locate();
                if (place) {
                  finish();
                  setTab('today');
                }
              }}
            >
              {status === 'locating' ? 'Finding you…' : 'Use my location'}
            </Button>
            <Button
              block
              icon={<Search />}
              onClick={() => {
                finish();
                setTab('places');
              }}
            >
              Search for a city instead
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
