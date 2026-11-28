import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { fetchNotifyStatus, syncAlerts, type AlertTarget } from '@/core/notify/push.ts';
import type { Place } from '@/core/weather/model.ts';
import { TABS, useNav, type Tab } from '@/state/nav.ts';
import { usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';

/** Whether this deployment can send alerts, and the key browsers subscribe with. */
export function useNotifyStatus() {
  return useQuery({ queryKey: ['notify-status'], queryFn: ({ signal }) => fetchNotifyStatus(signal), staleTime: 60 * 60_000, retry: 1 });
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

/** Renders nothing; isolates alert syncing so preference changes don't re-render the app shell. */
export function AlertSync(): null {
  useAlertSync();
  return null;
}
