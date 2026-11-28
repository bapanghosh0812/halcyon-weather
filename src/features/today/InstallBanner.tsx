import { Download, X } from 'lucide-react';
import { useHaptics, useInstall } from '@/hooks/useDevice.ts';
import { useNow } from '@/hooks/useNow.ts';
import { useNav } from '@/state/nav.ts';
import { usePrefs } from '@/state/prefs.ts';
import { toast } from '@/ui/toast-store.ts';
import styles from './InstallBanner.module.css';

const HIDE_FOR = 3 * 24 * 60 * 60_000;

/**
 * A quiet, persistent invitation on Today for visitors using Halcyon in a
 * browser tab: installed, it opens from the home screen with no searching.
 */
export function InstallBanner() {
  const install = useInstall();
  const hiddenAt = usePrefs((s) => s.installBannerHiddenAt);
  const hide = usePrefs((s) => s.hideInstallBanner);
  const openSheet = useNav((s) => s.openSheet);
  const haptic = useHaptics();
  const now = useNow() * 1000;

  if (install.installed || (hiddenAt && now - hiddenAt < HIDE_FOR)) return null;

  const onInstall = async () => {
    haptic('tap');
    if (!install.canPrompt) {
      openSheet({ kind: 'install' });
      return;
    }
    const outcome = await install.install();
    if (outcome === 'accepted') toast('Halcyon installed. Open it from your home screen.', 'success');
  };

  return (
    <aside className={styles.banner} aria-label="Install Halcyon">
      <img src="/pwa-192x192.png" alt="" width={44} height={44} className={styles.icon} />
      <div className={styles.text}>
        <p className={styles.title}>Get the app</p>
        <p className={styles.body}>Your weather on the home screen. No searching every day.</p>
      </div>
      <button type="button" className={styles.install} onClick={() => void onInstall()}>
        <Download aria-hidden="true" />
        Install
      </button>
      <button type="button" className={styles.close} onClick={hide} aria-label="Hide for now">
        <X aria-hidden="true" />
      </button>
    </aside>
  );
}
