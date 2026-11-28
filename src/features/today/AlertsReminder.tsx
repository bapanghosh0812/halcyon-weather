import { Bell, X } from 'lucide-react';
import { notificationPermission } from '@/core/notify/push.ts';
import { turnOnAlerts, useAlertsReminder, useNotifyStatus } from '@/hooks/useAlerts.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useNav } from '@/state/nav.ts';
import { usePrefs } from '@/state/prefs.ts';
import { toast } from '@/ui/toast-store.ts';
import styles from './InstallBanner.module.css';

/**
 * Appears (at most once an hour) when the browser will not show its own
 * notification prompt: blocked, or quieted after repeated dismissals.
 */
export function AlertsReminder() {
  const visible = useAlertsReminder((s) => s.visible);
  const setVisible = useAlertsReminder((s) => s.setVisible);
  const enabled = usePrefs((s) => s.alerts.enabled);
  const status = useNotifyStatus();
  const setTab = useNav((s) => s.setTab);
  const haptic = useHaptics();

  if (!visible || enabled) return null;
  const blocked = notificationPermission() === 'denied';

  const onTurnOn = async () => {
    haptic('tap');
    if (blocked) {
      setVisible(false);
      setTab('settings');
      return;
    }
    const result = await turnOnAlerts(status.data?.publicKey, { all: true });
    if (result.ok) {
      setVisible(false);
      toast(`Alerts are on for ${result.placeName}. Change them any time in Settings.`, 'success');
    } else {
      toast(result.message, 'warning');
    }
  };

  return (
    <aside className={styles.banner} aria-label="Turn on alerts">
      <span className={styles.bell} aria-hidden="true">
        <Bell />
      </span>
      <div className={styles.text}>
        <p className={styles.title}>Notifications are off</p>
        <p className={styles.body}>Turn them on to hear about rain and bad air before it happens.</p>
      </div>
      <button type="button" className={styles.install} onClick={() => void onTurnOn()}>
        {blocked ? 'How to' : 'Turn on'}
      </button>
      <button type="button" className={styles.close} onClick={() => setVisible(false)} aria-label="Hide for now">
        <X aria-hidden="true" />
      </button>
    </aside>
  );
}
