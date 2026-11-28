import { describe, expect, it } from 'vitest';
import { moonState, nextPhase } from './moon.ts';
import { computeSky, mix } from './sky.ts';
import { sunAltitude, sunEvents } from './sun.ts';

const KOLKATA = { lat: 22.57, lon: 88.36 };
const at = (iso: string) => Date.parse(iso) / 1000;

describe('sun', () => {
  it('matches published sunrise and sunset for Kolkata within three minutes', () => {
    // Reference (Open-Meteo, 28 Nov 2026): sunrise 05:57, sunset 16:51 IST.
    const events = sunEvents(at('2026-11-28T06:30:00Z'), KOLKATA.lat, KOLKATA.lon);
    const sunrise = at('2026-11-28T00:27:00Z');
    const sunset = at('2026-11-28T11:21:00Z');
    expect(Math.abs((events.sunrise ?? 0) - sunrise)).toBeLessThan(180);
    expect(Math.abs((events.sunset ?? 0) - sunset)).toBeLessThan(180);
  });

  it('orders the light phases correctly', () => {
    const e = sunEvents(at('2026-06-21T12:00:00Z'), 51.5, -0.12);
    expect(e.dawn!).toBeLessThan(e.sunrise!);
    expect(e.sunrise!).toBeLessThan(e.goldenMorningEnd!);
    expect(e.goldenEveningStart!).toBeLessThan(e.sunset!);
    expect(e.sunset!).toBeLessThan(e.dusk!);
  });

  it('reports polar night without inventing a sunrise', () => {
    const e = sunEvents(at('2026-12-21T12:00:00Z'), 78.2, 15.6);
    expect(e.sunrise).toBeNull();
  });

  it('puts the sun high at local noon and below the horizon at midnight', () => {
    expect(sunAltitude(at('2026-11-28T06:24:00Z'), KOLKATA.lat, KOLKATA.lon)).toBeGreaterThan(40);
    expect(sunAltitude(at('2026-11-28T18:30:00Z'), KOLKATA.lat, KOLKATA.lon)).toBeLessThan(-40);
  });
});

describe('moon', () => {
  it('recognises a known full moon and new moon', () => {
    const full = moonState(at('2024-01-25T17:54:00Z'));
    expect(full.illumination).toBeGreaterThan(0.98);
    expect(full.name).toBe('Full moon');
    const newMoon = moonState(at('2024-01-11T11:57:00Z'));
    expect(newMoon.illumination).toBeLessThan(0.02);
  });

  it('finds the next full moon within a lunar month', () => {
    const from = at('2024-01-11T12:00:00Z');
    const next = nextPhase(from, 0.5);
    expect(Math.abs(next - at('2024-01-25T17:54:00Z'))).toBeLessThan(6 * 3600);
  });
});

describe('sky palette', () => {
  it('blends colours in OKLab and returns valid hex', () => {
    expect(mix('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mix('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(mix('#123456', '#abcdef', 0.5)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('shows stars only on clear nights', () => {
    const night = computeSky({ sunAltitude: -40, sunAzimuth: 0, cloudCover: 0, kind: 'clear', moonIllumination: 0.1 });
    const cloudyNight = computeSky({ sunAltitude: -40, sunAzimuth: 0, cloudCover: 100, kind: 'cloudy', moonIllumination: 0.1 });
    const noon = computeSky({ sunAltitude: 60, sunAzimuth: 180, cloudCover: 0, kind: 'clear', moonIllumination: 0.1 });
    expect(night.isNight).toBe(true);
    expect(night.stars).toBeGreaterThan(0.9);
    expect(cloudyNight.stars).toBeLessThan(0.05);
    expect(noon.stars).toBe(0);
    expect(noon.isNight).toBe(false);
  });
});
