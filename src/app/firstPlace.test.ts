import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const disk = new Map<string, string>();
const store = { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v), removeItem: (k: string) => void disk.delete(k) };
const answer = (body: unknown, status = 200) => vi.fn(async () => Response.json(body, { status }));
const KOLKATA = { place: { name: 'Kolkata', region: 'West Bengal', countryCode: 'IN', latitude: 22.56, longitude: 88.36 } };

async function launch(fetchStub: typeof fetch, search = '') {
  vi.resetModules();
  vi.stubGlobal('window', { localStorage: store, sessionStorage: store, location: { search } });
  vi.stubGlobal('navigator', { onLine: true, language: 'en-IN', languages: ['en-IN'] });
  vi.stubGlobal('fetch', fetchStub);
  const { findFirstPlace, useFirstPlace } = await import('./firstPlace.ts');
  const { usePlaces } = await import('@/state/places.ts');
  const { usePrefs } = await import('@/state/prefs.ts');
  await findFirstPlace();
  return { places: usePlaces.getState(), prefs: usePrefs.getState(), asking: useFirstPlace.getState().asking };
}

beforeEach(() => disk.clear());
afterEach(() => void vi.unstubAllGlobals());

describe('a first visit', () => {
  it('starts with the weather of the city the connection points to', async () => {
    const { places, prefs, asking } = await launch(answer(KOLKATA));
    expect(places.saved).toEqual([{ id: 'near:22.56,88.36', name: 'Kolkata', region: 'West Bengal', country: 'India', countryCode: 'IN', latitude: 22.56, longitude: 88.36 }]);
    expect(prefs.onboarded).toBe(true);
    expect(prefs.units.temperature).toBe('c');
    expect(asking).toBe(false);
  });

  it('asks as before when the connection does not tell', async () => {
    for (const stub of [answer({ place: null }), answer({}, 500), answer({ place: { name: 'X', latitude: 'north' } }), vi.fn(async () => Promise.reject(new Error('offline')))]) {
      disk.clear();
      const { places, prefs, asking } = await launch(stub as unknown as typeof fetch);
      expect(places.saved).toEqual([]);
      expect(prefs.onboarded).toBe(false);
      expect(asking).toBe(false);
    }
  });

  it('is not guessed for a link to a place, nor for people who have been here', async () => {
    const link = answer(KOLKATA);
    await launch(link, '?lat=1&lon=2&name=X');
    expect(link).not.toHaveBeenCalled();
    await launch(answer(KOLKATA));
    const again = answer(KOLKATA);
    await launch(again);
    expect(again).not.toHaveBeenCalled();
  });
});
