import { useCallback, useState } from 'react';
import { reverseGeocode } from '@/core/weather/api.ts';
import type { Place } from '@/core/weather/model.ts';
import { usePlaces } from '@/state/places.ts';
import { takeOffer } from '@/state/visit.ts';
import { usePrefs } from '@/state/prefs.ts';
import { t } from '@/i18n/active.ts';

export type LocateStatus = 'idle' | 'locating' | 'denied' | 'unavailable' | 'error';

/** A failure in words, in the active language. */
const failureText = (status: Exclude<LocateStatus, 'idle' | 'locating'>): string => t().locate[status];

/** The browser's own time limit starts only after the permission question is answered, and that can be never. */
const NO_ANSWER_AFTER = 30_000;
const NO_ANSWER = { code: 3 };

export function getPosition(highAccuracy: boolean): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(NO_ANSWER), NO_ANSWER_AFTER);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        clearTimeout(timer);
        resolve(position);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
      {
        enableHighAccuracy: highAccuracy,
        timeout: highAccuracy ? 20_000 : 12_000,
        maximumAge: 5 * 60_000,
      },
    );
  });
}

/** About 20 km: the last known name still describes the spot. */
const NEARBY = 0.2;

/**
 * Finding the position works without internet, looking up its name does not.
 * The last good name, and the country the air-quality scale follows, stay
 * until a lookup succeeds.
 */
export function keepKnownName(found: Place, known: Place | null): Place {
  if (found.countryCode || !known?.countryCode) return found;
  if (Math.abs(found.latitude - known.latitude) > NEARBY || Math.abs(found.longitude - known.longitude) > NEARBY) return found;
  return { ...known, latitude: found.latitude, longitude: found.longitude };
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
      const before = usePlaces.getState();
      // Asking for the location is this visit's one request: nothing else is offered after it.
      if (!silent && !before.gps) takeOffer('location');
      try {
        let position: GeolocationPosition;
        try {
          position = await getPosition(false);
        } catch (error) {
          // A coarse fix can time out indoors; retry once with satellite accuracy.
          if (error === NO_ANSWER || (error as GeolocationPositionError | undefined)?.code === 1) throw error;
          position = await getPosition(true);
        }
        const place = keepKnownName(await reverseGeocode(position.coords.latitude, position.coords.longitude), usePlaces.getState().gps);
        // By itself, it only switches the screen when the person has not picked another place meanwhile.
        const stayed = usePlaces.getState().activeId === before.activeId;
        setGps(place);
        usePrefs.getState().applyRegionalUnits(place.countryCode);
        if (activate && (!silent || stayed)) setActive('gps');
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
