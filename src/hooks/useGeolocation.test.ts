import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePlaces } from '@/state/places.ts';
import { getPosition, keepKnownName, useGeolocation } from './useGeolocation.ts';

const KOLKATA = { id: 'gps', name: 'Sector V', region: 'Kolkata, West Bengal', country: 'India', countryCode: 'IN', latitude: 22.57, longitude: 88.43 };
const MUMBAI = { id: 'om:1', name: 'Mumbai', countryCode: 'IN', latitude: 19.07, longitude: 72.88 };

describe('a position whose name could not be looked up', () => {
  const nameless = { id: 'gps', name: 'Current location', latitude: 22.58, longitude: 88.44 };

  it('keeps the last known name and country nearby', () => {
    expect(keepKnownName(nameless, KOLKATA)).toMatchObject({ name: 'Sector V', countryCode: 'IN', latitude: 22.58 });
  });

  it('takes nothing over from another city, or from nothing', () => {
    expect(keepKnownName({ ...nameless, latitude: 19.07, longitude: 72.88 }, KOLKATA).name).toBe('Current location');
    expect(keepKnownName(nameless, null).name).toBe('Current location');
  });

  it('gives way to a name that was found', () => {
    expect(keepKnownName({ ...KOLKATA, name: 'Salt Lake' }, KOLKATA).name).toBe('Salt Lake');
  });
});

describe('finding the position', () => {
  let answer: () => void = () => undefined;

  beforeEach(() => {
    vi.stubGlobal('window', { isSecureContext: true });
    vi.stubGlobal('navigator', {
      language: 'en-IN',
      onLine: true,
      geolocation: {
        getCurrentPosition: (found: (position: unknown) => void) => {
          answer = () => found({ coords: { latitude: 22.57, longitude: 88.43 } });
        },
      },
    });
    // The position needs no internet; looking up its name does.
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    usePlaces.setState({ gps: KOLKATA, gpsUpdatedAt: 1, activeId: 'gps', saved: [MUMBAI], guest: null });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const locateNow = (options: { silent: boolean }) => {
    let locate: ReturnType<typeof useGeolocation>['locate'] | undefined;
    const Probe = () => {
      locate = useGeolocation().locate;
      return null;
    };
    renderToString(createElement(Probe));
    return locate!({ activate: true, ...options });
  };

  it('in the background never leaves the city the person picked meanwhile', async () => {
    const done = locateNow({ silent: true });
    usePlaces.getState().setActive('om:1');
    answer();
    await done;
    expect(usePlaces.getState().activeId).toBe('om:1');
    expect(usePlaces.getState().gps).toMatchObject({ name: 'Sector V', countryCode: 'IN' });
  });

  it('after a tap on "Use my location" shows it', async () => {
    usePlaces.getState().setActive('om:1');
    const done = locateNow({ silent: false });
    answer();
    await done;
    expect(usePlaces.getState().activeId).toBe('gps');
  });

  it('gives up when the permission question is never answered', async () => {
    vi.useFakeTimers();
    const waiting = expect(getPosition(false)).rejects.toMatchObject({ code: 3 });
    await vi.advanceTimersByTimeAsync(30_000);
    await waiting;
  });
});
