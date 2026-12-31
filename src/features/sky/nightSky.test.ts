import { describe, expect, it } from 'vitest';
import { aim, faintest, moonLook, project } from './nightSky.ts';

const at = (iso: string) => Date.parse(iso) / 1000;
const RAD = Math.PI / 180;

describe('moonLook', () => {
  it('lights the growing moon from the right in the north and from the left in the south', () => {
    // First quarter on 17 December 2026; high in the sky after sunset.
    const london = moonLook(at('2026-12-17T18:00:00Z'), 51.5, -0.13);
    expect(london.light[0]).toBeGreaterThan(0.8);
    expect(Math.abs(london.light[2])).toBeLessThan(0.25);
    const sydney = moonLook(at('2026-12-17T09:00:00Z'), -33.87, 151.2);
    expect(sydney.light[0]).toBeLessThan(-0.8);
  });

  it('lights the full moon from the front and hangs it upside down in the south', () => {
    const north = moonLook(at('2026-12-24T00:00:00Z'), 51.5, -0.13);
    const south = moonLook(at('2026-12-23T13:30:00Z'), -33.87, 151.2);
    expect(north.light[2]).toBeGreaterThan(0.98);
    expect(Math.cos(north.tilt)).toBeGreaterThan(0.6);
    expect(Math.cos(south.tilt)).toBeLessThan(-0.6);
  });

  it('lays the young moon on its back near the equator', () => {
    // Two days after the new moon, just after sunset in Singapore.
    const look = moonLook(at('2026-12-11T11:20:00Z'), 1.29, 103.85);
    expect(look.light[1]).toBeLessThan(-0.05);
    expect(Math.abs(look.light[1])).toBeGreaterThan(Math.abs(look.light[0]) * 0.8);
  });
});

describe('the camera', () => {
  const camera = { azimuth: Math.PI, pitch: 0.36, focal: 440, x: 187, y: 450 };

  it('has east on the left and west on the right when it looks south', () => {
    expect(project(camera, 150 * RAD, 0.4)!.x).toBeLessThan(187);
    expect(project(camera, 210 * RAD, 0.4)!.x).toBeGreaterThan(187);
    expect(project(camera, 0, 0.1)).toBeNull();
  });

  it('turns until the moon stands where it is drawn', () => {
    for (const [azimuth, altitude] of [[1.6, 0.2], [3.2, 1.1], [4.5, 0.6]] as const) {
      const seen = project(aim(camera, azimuth, altitude, 290, 150), azimuth, altitude)!;
      expect(seen.x).toBeCloseTo(290, 0);
      expect(seen.y).toBeCloseTo(150, 0);
    }
  });
});

describe('the stars', () => {
  it('fade in twilight, moonlight and haze', () => {
    expect(faintest(-4, -10, 0, 0)).toBeLessThan(-1.5);
    expect(faintest(-30, -10, 0, 0)).toBeGreaterThan(5);
    expect(faintest(-30, 60, 1, 0)).toBeLessThan(4);
    expect(faintest(-30, -10, 0, 1)).toBeLessThan(3.5);
  });
});
