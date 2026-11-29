import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { create } from 'zustand';
import { StatusUnavailable, STATUS_QUERY } from '@/core/lib/serverStatus.ts';
import { alertsSupport, enableAlerts, fetchNotifyStatus, notificationPermission, syncAlerts, type AlertTarget } from '@/core/notify/push.ts';
import type { Place } from '@/core/weather/model.ts';
import { TABS, useNav, type Tab } from '@/state/nav.ts';
import { toast } from '@/ui/toast-store.ts';
import { usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';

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
  };
}

const UNREACHABLE = 'Can’t reach Halcyon’s server right now. Check your connection and try again.';

export type TurnOnResult = { ok: true; placeName: string } | { ok: false; reason: 'unavailable' | 'denied' | 'dismissed' | 'error'; message: string };

/**
 * Asks for notification permission (must run from a tap) and switches alerts
 * on. With `all`, every kind of alert is turned on, as the welcome offer promises.
 */
export async function turnOnAlerts(knownKey: string | undefined, { all = false } = {}): Promise<TurnOnResult> {
  const support = alertsSupport();
  if (support === 'unsupported') return { ok: false, reason: 'unavailable', message: 'This browser can’t show notifications.' };
  if (support === 'needs-install') return { ok: false, reason: 'unavailable', message: 'On iPhone, add Halcyon to your Home Screen first, then turn alerts on in Settings.' };
  const places = usePlaces.getState();
  const place = places.gps ?? places.saved[0] ?? null;
  if (!place) return { ok: false, reason: 'unavailable', message: 'Add a place or use your location first, so Halcyon knows where to watch.' };
  let publicKey = knownKey;
  if (!publicKey) {
    // The status check hasn't answered yet (or failed): ask the server once more, right now.
    try {
      const status = await fetchNotifyStatus();
      publicKey = status.enabled ? status.publicKey : undefined;
    } catch (error) {
      if (error instanceof StatusUnavailable) return { ok: false, reason: 'error', message: UNREACHABLE };
      throw error;
    }
    if (!publicKey) return { ok: false, reason: 'unavailable', message: 'Alerts aren’t available on this server yet.' };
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
    if (detail === 'denied') return { ok: false, reason: 'denied', message: 'Notifications are blocked for Halcyon. Allow them in your browser or phone settings, then try again.' };
    if (detail === 'dismissed') return { ok: false, reason: 'dismissed', message: 'Alerts stay off until you allow notifications.' };
    return { ok: false, reason: 'error', message: detail || 'Alerts couldn’t be turned on. Please try again.' };
  }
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
    if (key === usePrefs.getState().alertsSynced && checkedThisSession) return;
    const timer = window.setTimeout(() => {
      void syncAlerts(target, publicKey).then((ok) => {
        checkedThisSession = true;
        if (ok) usePrefs.getState().setAlertsSynced(key);
      });
    }, 2000);
    return () => window.clearTimeout(timer);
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

const REMIND_EVERY = 60 * 60_000;

/** The Today reminder shown when the browser won't show its own prompt (blocked or auto-quieted). */
export const useAlertsReminder = create<{ visible: boolean; setVisible: (visible: boolean) => void }>()((set) => ({
  visible: false,
  setVisible: (visible) => set({ visible }),
}));

/** Chromium browsers (Chrome, Edge, Samsung Internet) may prompt without a tap; Safari and Firefox need one. */
const promptsWithoutTap = () => typeof navigator !== 'undefined' && 'userAgentData' in navigator;

/**
 * Until alerts are on, asks with the browser's own permission prompt whenever
 * the app opens or comes back to the foreground, at most once an hour.
 * Chrome and Edge show it straight away; Safari and Firefox only allow it
 * from a tap, so there it appears with the first tap in the app. When the
 * browser will not prompt (notifications blocked, or quieted after repeated
 * dismissals) a reminder on Today explains how to turn them on. Allowing
 * turns every alert on. Anyone who switched alerts off in Settings is left alone.
 */
export function useAlertsOnOpen(): void {
  const status = useNotifyStatus();
  const publicKey = status.data?.enabled ? status.data.publicKey : undefined;
  const onboarded = usePrefs((s) => s.onboarded);
  const hasPlace = usePlaces((s) => Boolean(s.gps ?? s.saved[0]));

  useEffect(() => {
    if (!publicKey || !onboarded || !hasPlace) return;
    const events = ['click', 'keydown'] as const;
    let armed = false;
    let timer: number | undefined;

    const disarm = () => {
      if (!armed) return;
      armed = false;
      events.forEach((type) => document.removeEventListener(type, onGesture, true));
    };
    // Runs synchronously up to the permission request, so it counts as part of a tap.
    const request = () => {
      disarm();
      usePrefs.getState().markAlertsOffered();
      const started = Date.now();
      void turnOnAlerts(publicKey, { all: true }).then((result) => {
        if (result.ok) {
          useAlertsReminder.getState().setVisible(false);
          toast(`Alerts are on for ${result.placeName}. Change them any time in Settings.`, 'success');
        } else if (result.reason === 'error') {
          // Permission was given but the subscription failed: say so instead of failing silently.
          toast(result.message, 'warning');
        } else if (result.reason === 'denied' || (result.reason === 'dismissed' && Date.now() - started < 400)) {
          // Blocked, or answered without showing anything: the browser is holding the prompt back.
          useAlertsReminder.getState().setVisible(true);
        }
      });
    };
    function onGesture() {
      request();
    }
    const attempt = () => {
      const prefs = usePrefs.getState();
      if (prefs.alerts.enabled || prefs.alertsOptedOut || alertsSupport() !== 'supported') return;
      if (prefs.alertsOfferedAt && Date.now() - prefs.alertsOfferedAt < REMIND_EVERY) return;
      const permission = notificationPermission();
      if (permission === 'denied') {
        prefs.markAlertsOffered();
        useAlertsReminder.getState().setVisible(true);
      } else if (permission === 'granted' || promptsWithoutTap()) {
        request();
      } else if (!armed) {
        armed = true;
        events.forEach((type) => document.addEventListener(type, onGesture, true));
      }
    };
    const onVisibility = () => {
      window.clearTimeout(timer);
      if (document.visibilityState === 'visible') timer = window.setTimeout(attempt, 1200);
      else disarm();
    };

    timer = window.setTimeout(attempt, 1500);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      disarm();
    };
  }, [publicKey, onboarded, hasPlace]);
}

/** Renders nothing; isolates alert syncing and the permission request so preference changes don't re-render the app shell. */
export function AlertSync(): null {
  useAlertSync();
  useAlertsOnOpen();
  return null;
}
