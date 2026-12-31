import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { overHorizon, readStars, siderealAt } from '../src/features/sky/nightSky.ts';

const RAD = Math.PI / 180;

describe('the stars of the night sky', () => {
  it('are the real ones: Sirius stands in the south at its hour', () => {
    const file = readFileSync('public/sky/stars.bin');
    const stars = readStars(new Uint8Array(file).buffer);
    const sirius = stars.find((s) => Math.abs(s.ra / RAD - 101.29) < 0.2 && Math.abs(s.dec / RAD + 16.72) < 0.2);
    expect(sirius?.magnitude).toBeLessThan(0.5);
    // It crosses the south of Kolkata at about twenty to midnight on New Year's Eve, 51 degrees high.
    const place = overHorizon(sirius!.ra, sirius!.dec, siderealAt(Date.parse('2026-12-31T18:09:00Z') / 1000, 88.36), 22.56 * RAD);
    expect(place.altitude / RAD).toBeGreaterThan(49.5);
    expect(Math.abs(place.azimuth) / RAD).toBeGreaterThan(174);
  });
});
