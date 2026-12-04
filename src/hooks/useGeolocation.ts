import { useCallback, useState } from 'react';
import { reverseGeocode } from '@/core/weather/api.ts';
import type { Place } from '@/core/weather/model.ts';
import { usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { t } from '@/i18n/active.ts';

export type LocateStatus = 'idle' | 'locating' | 'denied' | 'unavailable' | 'error';

/** A failure in words, in the active language. */
const failureText = (status: Exclude<LocateStatus, 'idle' | 'locating'>): string => t().locate[status];

function getPosition(highAccuracy: boolean): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: highAccuracy,
      timeout: highAccuracy ? 20_000 : 12_000,
      maximumAge: 5 * 60_000,
    });
  });
}

export interface LocateOptions {
  /** Switch the app to "Current location" once found (default true). */
  activate?: boolean;
  /** Background refresh: never surface a failure message. */
  silent?: boolean;
}

/** Device location → named place, stored as the "Current location" entry. */
export function useGeolocation() {
  const setGps = usePlaces((s) => s.setGps);
  const setActive = usePlaces((s) => s.setActive);
  const [status, setStatus] = useState<LocateStatus>('idle');

  const locate = useCallback(
    async ({ activate = true, silent = false }: LocateOptions = {}): Promise<Place | null> => {
      if (!('geolocation' in navigator) || !window.isSecureContext) {
        if (!silent) setStatus('unavailable');
        return null;
      }
      if (!silent) setStatus('locating');
      try {
        let position: GeolocationPosition;
        try {
          position = await getPosition(false);
        } catch (error) {
          // A coarse fix can time out indoors; retry once with satellite accuracy.
          if ((error as GeolocationPositionError | undefined)?.code === 1) throw error;
          position = await getPosition(true);
        }
        const place = await reverseGeocode(position.coords.latitude, position.coords.longitude);
        setGps(place);
        usePrefs.getState().applyRegionalUnits(place.countryCode);
        if (activate) setActive('gps');
        setStatus('idle');
        return place;
      } catch (error) {
        const code = (error as GeolocationPositionError | undefined)?.code;
        setStatus(silent ? 'idle' : code === 1 ? 'denied' : code === 2 ? 'unavailable' : 'error');
        return null;
      }
    },
    [setGps, setActive],
  );

  const message = status === 'idle' || status === 'locating' ? null : failureText(status);
  return { status, locate, message, reset: () => setStatus('idle') };
}
