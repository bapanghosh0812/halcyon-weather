import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { create } from 'zustand';
import { StatusUnavailable, STATUS_QUERY } from '@/core/lib/serverStatus.ts';
import { alertsSupport, disableAlerts, enableAlerts, fetchNotifyStatus, syncAlerts, type AlertTarget } from '@/core/notify/push.ts';
import type { Place } from '@/core/weather/model.ts';
import { TABS, useNav, type Tab } from '@/state/nav.ts';
import { usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { isReturning, takeOffer } from '@/state/visit.ts';
import { activeLang, t } from '@/i18n/active.ts';
import { deviceLanguage } from '@/i18n/load.ts';

/** Whether this deployment can send alerts, and the key browsers subscribe with. */
export function useNotifyStatus() {
  return useQuery({ queryKey: ['notify-status'], queryFn: ({ signal }) => fetchNotifyStatus(signal), ...STATUS_QUERY });
}

/** Alerts follow the device location, or the first saved place without one. */
export function useAlertPlace(): Place | null {
  return usePlaces((s) => s.gps ?? s.saved[0] ?? null);
}

export function alertTarget(place: Place, prefs: ReturnType<typeof usePrefs.getState>): AlertTarget {
  const { enabled: _enabled, ...choices } = prefs.alerts;
  return {
    place: {
      name: place.name.slice(0, 80),
      latitude: Math.round(place.latitude * 100) / 100,
      longitude: Math.round(place.longitude * 100) / 100,
      ...(place.countryCode ? { countryCode: place.countryCode.slice(0, 2).toUpperCase() } : {}),
    },
    prefs: choices,
    temperatureUnit: prefs.units.temperature,
    aqiScale: prefs.aqiScale,
    language: prefs.language,
  };
}


export type TurnOnResult = { ok: true; placeName: string } | { ok: false; reason: 'unavailable' | 'denied' | 'dismissed' | 'error'; message: string };

/**
 * Asks for notification permission (must run from a tap) and switches alerts
 * on. With `all`, every kind of alert is turned on, as the welcome offer promises.
 */
export async function turnOnAlerts(knownKey: string | undefined, { all = false } = {}): Promise<TurnOnResult> {
  const support = alertsSupport();
  const w = t().alertsOn;
  if (support === 'unsupported') return { ok: false, reason: 'unavailable', message: w.unsupported };
  if (support === 'needs-install') return { ok: false, reason: 'unavailable', message: w.needsInstall };
  const places = usePlaces.getState();
  const place = places.gps ?? places.saved[0] ?? null;
  if (!place) return { ok: false, reason: 'unavailable', message: w.noPlace };
  let publicKey = knownKey;
  if (!publicKey) {
    // The status check hasn't answered yet (or failed): ask the server once more, right now.
    try {
      const status = await fetchNotifyStatus();
      publicKey = status.enabled ? status.publicKey : undefined;
    } catch (error) {
      if (error instanceof StatusUnavailable) return { ok: false, reason: 'error', message: w.unreachable };
      throw error;
    }
    if (!publicKey) return { ok: false, reason: 'unavailable', message: w.notOnServer };
  }

  const current = usePrefs.getState();
  const alerts = all ? { enabled: true, briefs: true, rain: true, severe: true, air: true } : { ...current.alerts, enabled: true };
  const target = alertTarget(place, { ...current, alerts });
  try {
    await enableAlerts(target, publicKey);
    current.setAlerts(alerts);
    current.setAlertsOptedOut(false);
    current.setAlertsSynced(JSON.stringify(target));
    return { ok: true, placeName: place.name };
  } catch (error) {
    const detail = error instanceof Error ? error.message : '';
    if (detail === 'denied') return { ok: false, reason: 'denied', message: w.blocked };
    if (detail === 'dismissed') return { ok: false, reason: 'dismissed', message: w.dismissed };
    if (detail === 'not-ready') return { ok: false, reason: 'error', message: w.notReady };
    // The server's own explanation is in English; everyone else gets the general one.
    return { ok: false, reason: 'error', message: activeLang() === 'en' && detail ? detail : w.failed };
  }
}

/** Long enough for a normal connection; a dead one must not hold up a reset. */
const STOP_WITHIN = 4_000;

/** Switches alerts off here and on the server, e.g. when their place is removed. */
export async function stopAlerts(): Promise<void> {
  const prefs = usePrefs.getState();
  const wereOn = prefs.alerts.enabled;
  prefs.setAlerts({ enabled: false });
  prefs.setAlertsSynced(null);
  if (wereOn) await Promise.race([disableAlerts(), new Promise((resolve) => setTimeout(resolve, STOP_WITHIN))]);
}

let checkedThisSession = false;

/**
 * Keeps the server's copy of the alert settings current: after a change of
 * place, units or choices, and once per launch (which also restores a
 * subscription the browser dropped).
 */
export function useAlertSync(): void {
  const place = useAlertPlace();
  const prefs = usePrefs();
  const status = useNotifyStatus();
  const publicKey = status.data?.enabled ? status.data.publicKey : undefined;
  const target = prefs.alerts.enabled && place ? alertTarget(place, prefs) : null;
  const key = target ? JSON.stringify(target) : null;

  useEffect(() => {
    if (!key || !target || !publicKey) return;
    let saved = key === usePrefs.getState().alertsSynced && checkedThisSession;
    let timer: number | undefined;
    const save = () => {
      window.clearTimeout(timer);
      if (saved) return;
      timer = window.setTimeout(() => {
        void syncAlerts(target, publicKey).then((ok) => {
          if (!ok) return;
          saved = true;
          checkedThisSession = true;
          usePrefs.getState().setAlertsSynced(key);
        });
      }, 2000);
    };
    // A save that failed is tried again when the connection returns, and when the app comes back.
    const onVisible = () => {
      if (document.visibilityState === 'visible') save();
    };
    save();
    window.addEventListener('online', save);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', save);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // `target` is derived from `key`; re-running on `key` alone is intended.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, publicKey]);
}

/** A tapped notification focuses the app on the tab it points to. */
export function useNotificationClicks(): void {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: unknown; search?: unknown } | null;
      if (!data || data.type !== 'halcyon:open' || typeof data.search !== 'string') return;
      const tab = new URLSearchParams(data.search).get('tab');
      if (tab && (TABS as string[]).includes(tab)) useNav.getState().setTab(tab as Tab);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);
}

const REMIND_EVERY = 14 * 24 * 60 * 60_000;

/**
 * The card on Today that offers alerts. Its "Turn on" button asks for the
 * permission, so the browser's own question only ever follows a tap. Closing
 * it without turning alerts on counts as "not now"; the second time as "never".
 */
export const useAlertsReminder = create<{ visible: boolean; setVisible: (visible: boolean) => void }>()((set, get) => ({
  visible: false,
  setVisible: (visible) => {
    if (get().visible && !visible && !usePrefs.getState().alerts.enabled) usePrefs.getState().dismissAlertsOffer();
    set({ visible });
  },
}));

/** Whether alerts may be offered now: from the second visit on, at most every two weeks, and never after a clear no. */
export function alertsOfferDue(prefs: Pick<ReturnType<typeof usePrefs.getState>, 'alerts' | 'alertsOptedOut' | 'alertsOfferedAt'>, returning: boolean, now = Date.now()): boolean {
  if (!returning || prefs.alerts.enabled || prefs.alertsOptedOut) return false;
  return !prefs.alertsOfferedAt || now - prefs.alertsOfferedAt >= REMIND_EVERY;
}

/** The offer to switch to the phone's language is on Today; it goes first. */
const languageOfferShowing = () => {
  const { language, languageOffered } = usePrefs.getState();
  const device = deviceLanguage();
  return !languageOffered && device !== null && device !== language;
};

/** Offers alerts on Today, a moment after the app opens or comes back to the foreground. */
export function useAlertsOffer(): void {
  const status = useNotifyStatus();
  const available = status.data?.enabled === true && Boolean(status.data.publicKey);
  const onboarded = usePrefs((s) => s.onboarded);
  const hasPlace = usePlaces((s) => Boolean(s.gps ?? s.saved[0]));

  useEffect(() => {
    if (!available || !onboarded || !hasPlace) return;
    let timer: number | undefined;
    const attempt = () => {
      if (!alertsOfferDue(usePrefs.getState(), isReturning()) || alertsSupport() !== 'supported') return;
      if (languageOfferShowing() || !takeOffer('alerts')) return;
      usePrefs.getState().markAlertsOffered();
      useAlertsReminder.getState().setVisible(true);
    };
    const onVisibility = () => {
      window.clearTimeout(timer);
      if (document.visibilityState === 'visible') timer = window.setTimeout(attempt, 1200);
    };
    timer = window.setTimeout(attempt, 1500);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [available, onboarded, hasPlace]);
}

/** Renders nothing; isolates alert syncing and the offer so preference changes don't re-render the app shell. */
export function AlertSync(): null {
  useAlertSync();
  useAlertsOffer();
  return null;
}
