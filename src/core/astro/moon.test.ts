import { describe, expect, it } from 'vitest';
import { moonAltitude, moonState } from './moon.ts';
import { sunAltitude } from './sun.ts';

// Total lunar eclipse of 3 March 2026, greatest at about 11:33 UTC: the moon
// sits opposite the sun, overhead near 7° N in the central Pacific.
const ECLIPSE = Date.UTC(2026, 2, 3, 11, 33) / 1000;

describe('moon position', () => {
  it('puts the eclipsed full moon overhead on the night side', () => {
    expect(moonState(ECLIPSE).phase).toBeGreaterThan(0.47);
    expect(moonState(ECLIPSE).phase).toBeLessThan(0.53);
    expect(moonAltitude(ECLIPSE, 7, -176)).toBeGreaterThan(80);
    expect(sunAltitude(ECLIPSE, 7, -176)).toBeLessThan(-80);
  });

  it('has the moon below the horizon on the day side at the same moment', () => {
    expect(moonAltitude(ECLIPSE, -7, 4)).toBeLessThan(-80);
    expect(sunAltitude(ECLIPSE, -7, 4)).toBeGreaterThan(80);
  });

  it('rises and sets over a day', () => {
    const samples = Array.from({ length: 25 }, (_, i) => moonAltitude(ECLIPSE + i * 3600, 22.5, 88.4));
    expect(Math.max(...samples)).toBeGreaterThan(30);
    expect(Math.min(...samples)).toBeLessThan(-30);
  });
});
