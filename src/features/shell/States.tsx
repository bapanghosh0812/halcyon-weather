import { CloudOff, LocateFixed, Search } from 'lucide-react';
import { useOnline } from '@/hooks/useDevice.ts';
import { useGeolocation } from '@/hooks/useGeolocation.ts';
import { relativeFromNow } from '@/core/weather/time.ts';
import { useNav } from '@/state/nav.ts';
import { Button } from '@/ui/Button.tsx';
import { Skeleton } from '@/ui/Panel.tsx';
import styles from './States.module.css';
import { fill } from '@/i18n/active.ts';
import { useLang, useT } from '@/i18n/react.ts';
import { Screen } from './Screen.tsx';

export function NoPlaceState() {
  const { locate, status, message } = useGeolocation();
  const setTab = useNav((s) => s.setTab);
  const w = useT().shell;
  const lang = useLang();
  return (
    <div className={styles.empty}>
      <img src="/logo-mark.png" alt="" width={64} height={64} className={styles.mark} />
      <h1 className={styles.title}>{w.whereTitle}</h1>
      <p className={styles.text}>{w.whereText}</p>
      <div className={styles.actions}>
        <Button variant="primary" block icon={<LocateFixed />} onClick={() => void locate()} disabled={status === 'locating'}>
          {status === 'locating' ? w.findingYou : w.useLocation}
        </Button>
        <Button block icon={<Search />} onClick={() => setTab('places')}>
          {w.searchCity}
        </Button>
      </div>
      {message ? <p className={styles.error} role="alert">{message}</p> : null}
      <p className={styles.fine}>{w.roundedNote}</p>
      <p className={styles.fine}>
        <a href={lang === 'en' ? '/weather' : `/${lang}/weather`}>{w.cityPages}</a>
      </p>
    </div>
  );
}

export function LoadErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const online = useOnline();
  const w = useT().shell;
  return (
    <div className={styles.empty} role="alert">
      <CloudOff className={styles.icon} aria-hidden="true" />
      <h1 className={styles.title}>{online ? w.loadFailed : w.offlineTitle}</h1>
      <p className={styles.text}>{online ? message : w.offlineText}</p>
      <div className={styles.actions}>
        <Button variant="primary" block onClick={onRetry}>
          {w.tryAgain}
        </Button>
      </div>
    </div>
  );
}

export function TodaySkeleton() {
  const w = useT().shell;
  return (
    <div className={styles.skeleton} aria-busy="true" aria-label={w.loadingForecast}>
      <Skeleton width={150} height={38} radius={20} />
      <Skeleton width={190} height={14} />
      <div className={styles.skeletonHero}>
        <Skeleton width={170} height={120} radius={18} />
        <Skeleton width={74} height={74} radius={37} />
      </div>
      <Skeleton width="80%" height={20} />
      <Skeleton width="60%" height={20} />
      <Skeleton height={150} radius={24} />
      <Skeleton height={180} radius={24} />
      <div className={styles.skeletonGrid}>
        <Skeleton height={150} radius={18} />
        <Skeleton height={150} radius={18} />
      </div>
    </div>
  );
}

export function OutlookSkeleton() {
  const w = useT().shell;
  return (
    <div className={styles.skeleton} aria-busy="true" aria-label={w.loadingOutlook}>
      <Skeleton width={140} height={34} radius={16} />
      <Skeleton width={200} height={14} />
      <Skeleton height={110} radius={24} />
      <Skeleton height={230} radius={24} />
      {Array.from({ length: 7 }, (_, i) => (
        <Skeleton key={i} height={46} radius={14} />
      ))}
    </div>
  );
}

/** Any other tab while its file downloads. */
export function ScreenSkeleton({ label }: { label: string }) {
  return (
    <Screen label={label}>
      <div className={styles.skeleton} aria-busy="true" aria-label={label}>
        <Skeleton width={160} height={34} radius={16} />
        <Skeleton width={210} height={14} />
        <Skeleton height={130} radius={24} />
        <Skeleton height={190} radius={24} />
        <Skeleton height={130} radius={24} />
      </div>
    </Screen>
  );
}

export function FreshnessNote({ updatedAt }: { updatedAt: number | null }) {
  const online = useOnline();
  const w = useT().shell;
  const lang = useLang();
  const [before, after = ''] = w.dataBy.split('{source}');
  return (
    <footer className={styles.footnote}>
      <p>
        {online ? null : <span className={styles.offline}>{w.offline} </span>}
        {updatedAt ? fill(w.updated, { time: relativeFromNow(updatedAt) }) : null}
      </p>
      <p>
        {before}
        <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
          Open-Meteo.com
        </a>
        {after}
      </p>
      <p>
        <a href={lang === 'en' ? '/weather' : `/${lang}/weather`}>{w.cityPages}</a>
      </p>
    </footer>
  );
}
