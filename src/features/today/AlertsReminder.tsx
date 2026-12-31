import { Bell, X } from 'lucide-react';
import { notificationPermission } from '@/core/notify/push.ts';
import { turnOnAlerts, useAlertsReminder, useNotifyStatus } from '@/hooks/useAlerts.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useNav } from '@/state/nav.ts';
import { usePrefs } from '@/state/prefs.ts';
import { toast } from '@/ui/toast-store.ts';
import styles from './InstallBanner.module.css';
import { fill } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

/**
 * Offers weather alerts on Today: from the second visit, now and then, and
 * never again after a second "no" (see useAlerts.ts). When the browser blocks
 * notifications it shows how to allow them instead.
 */
export function AlertsReminder() {
  const visible = useAlertsReminder((s) => s.visible);
  const setVisible = useAlertsReminder((s) => s.setVisible);
  const enabled = usePrefs((s) => s.alerts.enabled);
  const status = useNotifyStatus();
  const setTab = useNav((s) => s.setTab);
  const haptic = useHaptics();
  const w = useT();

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
      toast(fill(w.reminder.on, { place: result.placeName }), 'success');
    } else {
      toast(result.message, 'warning');
    }
  };

  return (
    <aside className={styles.banner} aria-label={w.reminder.label}>
      <span className={styles.bell} aria-hidden="true">
        <Bell />
      </span>
      <div className={styles.text}>
        <p className={styles.title}>{w.reminder.title}</p>
        <p className={styles.body}>{w.reminder.body}</p>
      </div>
      <button type="button" className={styles.install} onClick={() => void onTurnOn()}>
        {blocked ? w.reminder.howTo : w.reminder.turnOn}
      </button>
      <button type="button" className={styles.close} onClick={() => setVisible(false)} aria-label={w.common.hideForNow}>
        <X aria-hidden="true" />
      </button>
    </aside>
  );
}
