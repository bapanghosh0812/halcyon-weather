import { CloudOff, RefreshCw } from 'lucide-react';
import { deferUpdateBanner, installUpdate, useUpdates } from '@/app/updates.ts';
import { useOnline } from '@/hooks/useDevice.ts';
import styles from './SystemBanners.module.css';

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div className={styles.offline} role="status">
      <CloudOff aria-hidden="true" />
      Offline. Showing your last forecast.
    </div>
  );
}

/** A calm notice when a new version is ready mid-use; it also installs by itself when the app is left. */
export function UpdatePrompt() {
  const available = useUpdates((s) => s.available);
  const deferred = useUpdates((s) => s.deferred);
  const status = useUpdates((s) => s.status);
  if (!available || deferred || status === 'updating') return null;
  return (
    <div className={styles.update} role="alert">
      <RefreshCw aria-hidden="true" className={styles.updateIcon} />
      <p>
        A new version of Halcyon is ready.
        <span className={styles.updateHint}> It installs by itself when you leave the app.</span>
      </p>
      <button type="button" className={styles.later} onClick={deferUpdateBanner}>
        Later
      </button>
      <button type="button" className={styles.apply} onClick={() => void installUpdate()}>
        Update now
      </button>
    </div>
  );
}

/** Full-screen progress while a new version takes over. */
export function UpdatingOverlay() {
  const status = useUpdates((s) => s.status);
  if (status !== 'updating') return null;
  return (
    <div className={styles.updating} role="status" aria-live="assertive">
      <img src="/logo-mark.png" alt="" width={72} height={72} className={styles.updatingMark} />
      <p className={styles.updatingTitle}>Updating Halcyon…</p>
      <span className={styles.updatingBar} aria-hidden="true" />
      <p className={styles.updatingText}>This takes a few seconds. Your places and settings stay as they are.</p>
    </div>
  );
}
