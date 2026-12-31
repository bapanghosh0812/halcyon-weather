import { create } from 'zustand';
import { WHERE_ENDPOINT, whereSchema } from '@shared/where-contract.ts';
import { safeParse } from '@shared/schema.ts';
import { withTimeLimit } from '@/core/lib/http.ts';
import type { Place } from '@/core/weather/model.ts';
import { appLocale } from '@/i18n/active.ts';
import { NEAR_PREFIX, usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';

/**
 * A first visit starts with weather, not with questions: the city the internet
 * connection points to is shown at once, and a card on Today asks whether it
 * is right. Without a guess, the welcome asks as before.
 */

const PATIENCE_MS = 2500;

const isNewcomer = () => {
  if (typeof window === 'undefined' || navigator.onLine === false) return false;
  const { gps, saved } = usePlaces.getState();
  // A link to a place ("/?lat=…") brings its own.
  return !usePrefs.getState().onboarded && !gps && saved.length === 0 && !new URLSearchParams(window.location.search).has('lat');
};

/** True for the moment the first place is still being asked for. */
export const useFirstPlace = create<{ asking: boolean }>(() => ({ asking: false }));

function countryName(code: string | undefined): string | undefined {
  if (!code) return undefined;
  try {
    return new Intl.DisplayNames([appLocale()], { type: 'region' }).of(code);
  } catch {
    return undefined;
  }
}

export async function guessPlace(): Promise<Place | null> {
  const body: unknown = await withTimeLimit(PATIENCE_MS, async (signal) => {
    const response = await fetch(WHERE_ENDPOINT, { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store', signal });
    return response.ok && (response.headers.get('content-type') ?? '').includes('application/json') ? await response.json() : null;
  }).catch(() => null);
  const parsed = safeParse(whereSchema, body);
  const found = parsed.ok ? parsed.value.place : null;
  if (!found) return null;
  const { name, region, countryCode, latitude, longitude } = found;
  return { id: `${NEAR_PREFIX}${latitude},${longitude}`, name, region, country: countryName(countryCode), countryCode, latitude, longitude };
}

/** Called once at launch, before the first paint, so the answer is on its way while the app starts. */
export async function findFirstPlace(): Promise<void> {
  if (!isNewcomer()) return;
  useFirstPlace.setState({ asking: true });
  const place = await guessPlace();
  // Meanwhile a link or a tap may have chosen a place.
  if (place && isNewcomer()) {
    usePlaces.getState().add(place);
    usePrefs.getState().applyRegionalUnits(place.countryCode);
    usePrefs.getState().completeOnboarding();
  }
  useFirstPlace.setState({ asking: false });
}
