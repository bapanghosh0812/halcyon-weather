import { CloudOff, RefreshCw } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useOnline } from '@/hooks/useDevice.ts';
import { toast } from '@/ui/toast-store.ts';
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

/** Service-worker lifecycle: offline-ready notice and a calm "update available" prompt. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onOfflineReady() {
      toast('Halcyon is ready to work offline', 'success');
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      window.setInterval(() => void registration.update().catch(() => undefined), 60 * 60_000);
    },
  });

  if (!needRefresh) return null;
  return (
    <div className={styles.update} role="alert">
      <RefreshCw aria-hidden="true" className={styles.updateIcon} />
      <p>A new version of Halcyon is ready.</p>
      <button type="button" className={styles.later} onClick={() => setNeedRefresh(false)}>
        Later
      </button>
      <button type="button" className={styles.apply} onClick={() => void updateServiceWorker(true)}>
        Update
      </button>
    </div>
  );
}
