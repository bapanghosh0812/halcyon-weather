import { describe, expect, it, vi } from 'vitest';
import { defaultUnits } from '@/core/weather/units.ts';
import type { StationResponse } from '@shared/station-contract.ts';
import { makeForecast } from '@/test/fixtures.ts';
import { analyzeSafely } from './useAnalysis.ts';
import { sameSpot } from './useWeather.ts';

const DELHI = { id: 'om:1', name: 'Delhi', countryCode: 'IN', latitude: 28.61, longitude: 77.21 };
const NOW = Date.UTC(2026, 10, 28, 8) / 1000;

describe('the forecast that stays while the next one loads', () => {
  const key = ['forecast', 28.61, 77.21];

  it('is kept when the current location moved a little', () => {
    expect(sameSpot(key, { ...DELHI, latitude: 28.63 })).toBe(true);
  });

  it('is never another city’s', () => {
    expect(sameSpot(key, { ...DELHI, name: 'Reykjavik', latitude: 64.14, longitude: -21.94 })).toBe(false);
    expect(sameSpot(['forecast', 'none'], DELHI)).toBe(false);
    expect(sameSpot(undefined, DELHI)).toBe(false);
    expect(sameSpot(key, null)).toBe(false);
  });
});

describe('an error inside the calculation', () => {
  const units = defaultUnits('en-IN');
  // An answer the calculation trips over, like a function an older phone does not have.
  const broken = new Proxy({}, { get: () => { throw new TypeError('findLastIndex is not a function'); } }) as StationResponse;

  it('from live station data leaves the plain forecast on screen', () => {
    const { analysis, failed } = analyzeSafely(DELHI, makeForecast(), null, units, NOW, broken, 'auto');
    expect(analysis?.place.name).toBe('Delhi');
    expect(failed).toBeNull();
  });

  it('in the forecast itself becomes an error the screen can show', () => {
    const { analysis, failed } = analyzeSafely(DELHI, {} as ReturnType<typeof makeForecast>, null, units, NOW, null, 'auto');
    expect(analysis).toBeNull();
    expect(failed).toBeInstanceOf(Error);
  });

  it('does not need functions that phones from before 2022 lack', () => {
    vi.spyOn(Array.prototype as unknown as { findLastIndex: () => number }, 'findLastIndex').mockImplementation(() => {
      throw new TypeError('findLastIndex is not a function');
    });
    const weather = { id: 'VIDP', name: 'Delhi', distanceKm: 5, observedAt: NOW - 600, temperature: 24, dewPoint: 15, humidity: 58, windSpeed: 8, windGusts: null, windDirection: 20, visibility: 5000, pressure: 1014, conditions: 'HZ' };
    const station = { weather, air: null, official: null, warnings: [], nearest: null } as unknown as StationResponse;
    const { analysis } = analyzeSafely(DELHI, makeForecast(), null, units, NOW, station, 'auto');
    vi.restoreAllMocks();
    expect(analysis?.forecast.current.temperature).toBe(24);
  });
});
