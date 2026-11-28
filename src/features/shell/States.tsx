import { CloudOff, LocateFixed, Search } from 'lucide-react';
import { useOnline } from '@/hooks/useDevice.ts';
import { useGeolocation } from '@/hooks/useGeolocation.ts';
import { relativeFromNow } from '@/core/weather/time.ts';
import { useNav } from '@/state/nav.ts';
import { Button } from '@/ui/Button.tsx';
import { Skeleton } from '@/ui/Panel.tsx';
import styles from './States.module.css';

export function NoPlaceState() {
  const { locate, status, message } = useGeolocation();
  const setTab = useNav((s) => s.setTab);
  return (
    <div className={styles.empty}>
      <img src="/logo-mark.png" alt="" width={64} height={64} className={styles.mark} />
      <h1 className={styles.title}>Where should Halcyon look?</h1>
      <p className={styles.text}>Share your location for a forecast down to your street, or search for any city in the world.</p>
      <div className={styles.actions}>
        <Button variant="primary" block icon={<LocateFixed />} onClick={() => void locate()} disabled={status === 'locating'}>
          {status === 'locating' ? 'Finding you…' : 'Use my location'}
        </Button>
        <Button block icon={<Search />} onClick={() => setTab('places')}>
          Search for a city
        </Button>
      </div>
      {message ? <p className={styles.error} role="alert">{message}</p> : null}
      <p className={styles.fine}>Coordinates are rounded to about 100 m and stay on your device.</p>
    </div>
  );
}

export function LoadErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const online = useOnline();
  return (
    <div className={styles.empty} role="alert">
      <CloudOff className={styles.icon} aria-hidden="true" />
      <h1 className={styles.title}>{online ? 'The forecast didn’t load' : 'You’re offline'}</h1>
      <p className={styles.text}>{online ? message : 'Connect to the internet and Halcyon will fetch the latest forecast automatically.'}</p>
      <div className={styles.actions}>
        <Button variant="primary" block onClick={onRetry}>
          Try again
        </Button>
      </div>
    </div>
  );
}

export function TodaySkeleton() {
  return (
    <div className={styles.skeleton} aria-busy="true" aria-label="Loading forecast">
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
  return (
    <div className={styles.skeleton} aria-busy="true" aria-label="Loading outlook">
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

export function FreshnessNote({ updatedAt }: { updatedAt: number | null }) {
  const online = useOnline();
  return (
    <footer className={styles.footnote}>
      <p>
        {online ? null : <span className={styles.offline}>Offline. </span>}
        {updatedAt ? `Updated ${relativeFromNow(updatedAt)}.` : null}
      </p>
      <p>
        Weather data by{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
          Open-Meteo.com
        </a>{' '}
        (CC BY 4.0). Advisories are Halcyon’s own interpretation; follow your national weather service for official warnings.
      </p>
      <p>
        <a href="/weather">Weather in 200+ cities</a>
      </p>
    </footer>
  );
}
