import { useEffect, useRef, useState } from 'react';
import { usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { useGeolocation } from './useGeolocation.ts';

/** `unknown` only until the browser has answered; browsers without the Permissions API report `prompt`. */
export type LocationPermission = 'granted' | 'prompt' | 'denied' | 'unsupported' | 'unknown';

const STALE_MS = 15 * 60_000;

/** Set when the app was opened on a particular place (a city page's link): that place stays on screen. */
let heldPlace = false;

/** Called when a link opens the app on a place, so finding the current location doesn't switch away from it. */
export function holdPlaceOnOpen(): void {
  heldPlace = true;
}
const ASKED_KEY = 'halcyon.location-asked';

const geolocationSupported = () => typeof navigator !== 'undefined' && 'geolocation' in navigator && typeof window !== 'undefined' && window.isSecureContext;

/** Live view of the browser's geolocation permission, including later changes. */
export function useLocationPermission(): LocationPermission {
  const supported = geolocationSupported();
  const canQuery = supported && typeof navigator.permissions?.query === 'function';
  const [state, setState] = useState<LocationPermission>(!supported ? 'unsupported' : canQuery ? 'unknown' : 'prompt');

  useEffect(() => {
    if (!canQuery) return;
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
      // Some browsers refuse to report geolocation: treat it as undecided.
      .catch(() => !cancelled && setState('prompt'));
    return () => {
      cancelled = true;
      status?.removeEventListener('change', update);
    };
  }, [canQuery]);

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
 * Shows the weather where the person is, the way a phone's own weather app does:
 * - location allowed: on opening, find the spot and show it straight away,
 *   then keep it fresh whenever the app comes back with a stale fix;
 * - not decided yet: ask the device once per session (the system's own prompt);
 * - blocked or switched off in Settings: leave it to the buttons and search.
 * The "Use my location" and "Locate me" buttons keep working either way.
 */
export function useAutoLocation(): void {
  const onboarded = usePrefs((s) => s.onboarded);
  const enabled = usePrefs((s) => s.autoLocate);
  const permission = useLocationPermission();
  const { locate } = useGeolocation();
  /** True once this launch has shown the current location (or tried to). */
  const opened = useRef(false);
  const busy = useRef(false);

  useEffect(() => {
    if (!onboarded || !enabled || busy.current) return;
    const run = (activate: boolean) => {
      busy.current = true;
      void locate({ activate, silent: true }).finally(() => {
        busy.current = false;
      });
    };

    if (permission === 'granted') {
      const { gps, gpsUpdatedAt, setActive } = usePlaces.getState();
      const fresh = gps && gpsUpdatedAt && Date.now() - gpsUpdatedAt < STALE_MS;
      const firstLook = !opened.current && !heldPlace;
      opened.current = true;
      if (fresh) {
        if (firstLook) setActive('gps');
      } else {
        run(firstLook);
      }
    } else if (permission === 'prompt' && !askedThisSession()) {
      // The device shows its own "Allow location?" prompt; once allowed, the spot opens.
      markAsked();
      opened.current = true;
      run(!heldPlace);
    }
  }, [onboarded, enabled, permission, locate]);

  useEffect(() => {
    if (!onboarded || !enabled || permission !== 'granted') return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || busy.current) return;
      const { gpsUpdatedAt } = usePlaces.getState();
      if (gpsUpdatedAt && Date.now() - gpsUpdatedAt <= STALE_MS) return;
      busy.current = true;
      // Coming back to the app refreshes the spot without moving away from the place on screen.
      void locate({ activate: false, silent: true }).finally(() => {
        busy.current = false;
      });
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [onboarded, enabled, permission, locate]);
}
