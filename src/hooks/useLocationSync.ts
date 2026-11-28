import { useEffect, useState } from 'react';
import { usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { useGeolocation } from './useGeolocation.ts';

export type LocationPermission = 'granted' | 'prompt' | 'denied' | 'unsupported';

const STALE_MS = 15 * 60_000;
const ASKED_KEY = 'halcyon.location-asked';

/** Live view of the browser's geolocation permission, including later changes. */
export function useLocationPermission(): LocationPermission {
  const supported = typeof navigator !== 'undefined' && 'geolocation' in navigator && typeof window !== 'undefined' && window.isSecureContext;
  const [state, setState] = useState<LocationPermission>(supported ? 'prompt' : 'unsupported');

  useEffect(() => {
    if (!supported || !navigator.permissions?.query) return;
    let status: PermissionStatus | null = null;
    let cancelled = false;
    const update = () => {
      if (status && !cancelled) setState(status.state as LocationPermission);
    };
    navigator.permissions
      .query({ name: 'geolocation' as PermissionName })
      .then((result) => {
        status = result;
        update();
        result.addEventListener('change', update);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      status?.removeEventListener('change', update);
    };
  }, [supported]);

  return state;
}

function askedThisSession(): boolean {
  try {
    return window.sessionStorage.getItem(ASKED_KEY) === '1';
  } catch {
    return false;
  }
}

function markAsked(): void {
  try {
    window.sessionStorage.setItem(ASKED_KEY, '1');
  } catch {
    /* ignore */
  }
}

/**
 * Keeps "Current location" fresh without the user lifting a finger:
 * - permission already granted: refresh silently on launch and whenever the
 *   app returns to the foreground with a stale fix;
 * - permission not decided and no place chosen yet: ask once per session;
 * - permission blocked: do nothing (Settings explains how to allow it).
 */
export function useAutoLocation(): void {
  const onboarded = usePrefs((s) => s.onboarded);
  const enabled = usePrefs((s) => s.autoLocate);
  const permission = useLocationPermission();
  const { locate } = useGeolocation();

  useEffect(() => {
    if (!onboarded || !enabled) return;
    const { gps, gpsUpdatedAt, saved } = usePlaces.getState();

    if (permission === 'granted') {
      const stale = !gpsUpdatedAt || Date.now() - gpsUpdatedAt > STALE_MS;
      if (stale) void locate({ activate: !gps && saved.length === 0, silent: true });
    } else if (permission === 'prompt' && !gps && saved.length === 0 && !askedThisSession()) {
      markAsked();
      void locate({ activate: true });
    }
  }, [onboarded, enabled, permission, locate]);

  useEffect(() => {
    if (!onboarded || !enabled || permission !== 'granted') return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const { gpsUpdatedAt } = usePlaces.getState();
      if (!gpsUpdatedAt || Date.now() - gpsUpdatedAt > STALE_MS) void locate({ activate: false, silent: true });
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [onboarded, enabled, permission, locate]);
}
