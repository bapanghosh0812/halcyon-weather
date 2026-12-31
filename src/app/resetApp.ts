import { stopAlerts } from '@/hooks/useAlerts.ts';
import { usePrefs } from '@/state/prefs.ts';
import { clearAllAppData } from '@/state/storage.ts';

/**
 * Erases everything on this device and starts Halcyon again. The alert
 * subscription goes first, here and on the server, so nothing keeps arriving
 * for a place the app no longer knows. The language stays: the person still
 * reads the app in it.
 */
export async function resetApp(): Promise<void> {
  try {
    await stopAlerts();
  } finally {
    clearAllAppData();
    usePrefs.getState().reset();
    window.location.replace('/');
  }
}
