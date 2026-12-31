import { describe, expect, it } from 'vitest';
import { bodyInSky, sunLook, throughClouds } from './heavens.ts';

const at = (iso: string) => Date.parse(iso) / 1000;
const KOLKATA = [22.56, 88.36] as const;

describe('bodyInSky', () => {
  it('moves the sun from the left in the morning over the top to the right in the evening', () => {
    const [morning, noon, evening] = ['02:00', '06:10', '10:30'].map((t) => bodyInSky(at(`2026-06-15T${t}:00Z`), ...KOLKATA, 0, 'clear'));
    expect(morning?.kind).toBe('sun');
    expect(morning!.x).toBeLessThan(noon!.x);
    expect(noon!.x).toBeLessThan(evening!.x);
    expect(noon!.x).toBeCloseTo(0.5, 1);
    expect(noon!.height).toBe(1);
    expect(morning!.height).toBeLessThan(0.7);
  });

  it('shows the full moon at midnight and no moon on the night of a new moon', () => {
    // Full on 24 December 2026, new on 9 December 2026.
    expect(bodyInSky(at('2026-12-24T18:30:00Z'), ...KOLKATA, 0, 'clear')?.kind).toBe('moon');
    expect(bodyInSky(at('2026-12-09T18:30:00Z'), ...KOLKATA, 0, 'clear')).toBeNull();
  });

  it('crosses the sky the other way round south of the equator', () => {
    const [morning, evening] = ['22:30', '06:00'].map((t, i) => bodyInSky(at(`2026-06-${14 + i}T${t}:00Z`), -33.87, 151.21, 0, 'clear'));
    expect(morning!.x).toBeGreaterThan(evening!.x);
  });

  it('hides both under a closed deck and in the rain', () => {
    expect(bodyInSky(at('2026-06-15T06:10:00Z'), ...KOLKATA, 100, 'cloudy')).toBeNull();
    expect(bodyInSky(at('2026-06-15T06:10:00Z'), ...KOLKATA, 40, 'rain')).toBeNull();
  });
});

describe('throughClouds', () => {
  it('leaves less of the sun the more clouds there are', () => {
    expect(throughClouds(10, 'clear')).toBe(1);
    expect(throughClouds(90, 'partly')).toBeLessThan(throughClouds(20, 'partly'));
    expect(throughClouds(100, 'cloudy')).toBe(0);
  });
});

describe('sunLook', () => {
  it('is hard and white at noon, wide and golden at sunset, without rays in haze', () => {
    const [noon, sunset, haze] = [sunLook(60, 1, 0), sunLook(0, 1, 0), sunLook(60, 1, 1)];
    expect(noon.burst).toBeGreaterThan(sunset.burst);
    expect(noon.size).toBeLessThan(sunset.size);
    expect(noon.colour).not.toBe(sunset.colour);
    expect(haze.burst).toBeLessThan(0.2);
  });
});
