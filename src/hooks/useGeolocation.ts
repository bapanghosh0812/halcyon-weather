import { useCallback, useState } from 'react';
import { reverseGeocode } from '@/core/weather/api.ts';
import type { Place } from '@/core/weather/model.ts';
import { usePlaces } from '@/state/places.ts';

export type LocateStatus = 'idle' | 'locating' | 'denied' | 'unavailable' | 'error';

const MESSAGES: Record<Exclude<LocateStatus, 'idle' | 'locating'>, string> = {
  denied: 'Location access is off. Allow it in your browser’s site settings, or search for a city instead.',
  unavailable: 'This device can’t share its location. Search for a city instead.',
  error: 'Your location couldn’t be found just now. Try again, or search for a city.',
};

function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 15_000,
      maximumAge: 10 * 60_000,
    });
  });
}

/** Device location → place name, stored as the "Current location" entry. */
export function useGeolocation() {
  const setGps = usePlaces((s) => s.setGps);
  const setActive = usePlaces((s) => s.setActive);
  const [status, setStatus] = useState<LocateStatus>('idle');

  const locate = useCallback(async (): Promise<Place | null> => {
    if (!('geolocation' in navigator) || !window.isSecureContext) {
      setStatus('unavailable');
      return null;
    }
    setStatus('locating');
    try {
      const position = await getPosition();
      const place = await reverseGeocode(position.coords.latitude, position.coords.longitude);
      setGps(place);
      setActive('gps');
      setStatus('idle');
      return place;
    } catch (error) {
      const code = (error as GeolocationPositionError | undefined)?.code;
      setStatus(code === 1 ? 'denied' : code === 2 ? 'unavailable' : 'error');
      return null;
    }
  }, [setGps, setActive]);

  const message = status === 'idle' || status === 'locating' ? null : MESSAGES[status];
  return { status, locate, message, reset: () => setStatus('idle') };
}
