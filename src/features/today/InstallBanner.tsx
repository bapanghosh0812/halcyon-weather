import { Download, X } from 'lucide-react';
import { useAlertsReminder } from '@/hooks/useAlerts.ts';
import { useHaptics, useInstall } from '@/hooks/useDevice.ts';
import { useNow } from '@/hooks/useNow.ts';
import { useNav } from '@/state/nav.ts';
import { usePrefs } from '@/state/prefs.ts';
import { isReturning } from '@/state/visit.ts';
import { toast } from '@/ui/toast-store.ts';
import styles from './InstallBanner.module.css';
import { useT } from '@/i18n/react.ts';

const HIDE_FOR = 3 * 24 * 60 * 60_000;

/**
 * A quiet, persistent invitation on Today for visitors using Halcyon in a
 * browser tab: installed, it opens from the home screen with no searching.
 * First visits stay calm, and it waits while the alerts card is asking.
 */
export function InstallBanner() {
  const install = useInstall();
  const hiddenAt = usePrefs((s) => s.installBannerHiddenAt);
  const hide = usePrefs((s) => s.hideInstallBanner);
  const openSheet = useNav((s) => s.openSheet);
  const haptic = useHaptics();
  const now = useNow() * 1000;
  const w = useT();
  const alertsCard = useAlertsReminder((s) => s.visible);

  if (alertsCard || !isReturning() || install.installed || (hiddenAt && now - hiddenAt < HIDE_FOR)) return null;

  const onInstall = async () => {
    haptic('tap');
    if (!install.canPrompt) {
      openSheet({ kind: 'install' });
      return;
    }
    const outcome = await install.install();
    if (outcome === 'accepted') toast(w.install.done, 'success');
  };

  return (
    <aside className={styles.banner} aria-label={w.install.label}>
      <img src="/pwa-192x192.png" alt="" width={44} height={44} className={styles.icon} />
      <div className={styles.text}>
        <p className={styles.title}>{w.install.title}</p>
        <p className={styles.body}>{w.install.body}</p>
      </div>
      <button type="button" className={styles.install} onClick={() => void onInstall()}>
        <Download aria-hidden="true" />
        {w.install.action}
      </button>
      <button type="button" className={styles.close} onClick={hide} aria-label={w.common.hideForNow}>
        <X aria-hidden="true" />
      </button>
    </aside>
  );
}
