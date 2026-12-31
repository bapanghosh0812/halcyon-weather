import { describe, expect, it } from 'vitest';
import { coverOf, pickPlates, readingFor, type Cover, type SkyFacts } from './choice.ts';
import { PLATES, type PlateId } from './plates.ts';

const files = Object.keys(import.meta.glob('../../../public/sky/*')).map((path) => path.split('/').pop());

const facts = (more: Partial<SkyFacts>): SkyFacts => ({ kind: 'clear', cloudCover: 0, spotless: false, visibility: 20_000, pm25: 10, ...more });

describe('coverOf', () => {
  it('follows the words on the screen before the measured cover', () => {
    expect(coverOf(facts({ kind: 'clear', cloudCover: 100, spotless: true }))).toBe('clear');
    expect(coverOf(facts({ kind: 'clear', cloudCover: 25 }))).toBe('few');
    expect(coverOf(facts({ kind: 'partly', cloudCover: 80 }))).toBe('broken');
    expect(coverOf(facts({ kind: 'cloudy', cloudCover: 100 }))).toBe('overcast');
  });

  it('shows storms, rain, snow and fog whatever the cover says', () => {
    expect(coverOf(facts({ kind: 'storm' }))).toBe('storm');
    expect(coverOf(facts({ kind: 'drizzle', cloudCover: 20 }))).toBe('rain');
    expect(coverOf(facts({ kind: 'sleet' }))).toBe('snow');
    expect(coverOf(facts({ kind: 'fog' }))).toBe('fog');
  });

  it('sees smog and dust in a dry sky, but not in the rain', () => {
    expect(coverOf(facts({ visibility: 2500 }))).toBe('haze');
    expect(coverOf(facts({ pm25: 180 }))).toBe('haze');
    expect(coverOf(facts({ pm25: null, visibility: 0 }))).toBe('clear');
    expect(coverOf(facts({ kind: 'rain', visibility: 2500 }))).toBe('rain');
  });
});

const COVERS: Cover[] = ['clear', 'few', 'broken', 'overcast', 'rain', 'storm', 'fog', 'haze', 'snow'];

describe('pickPlates', () => {
  it('gives every weather at every height of the sun a photograph that exists', () => {
    const used = new Set<PlateId>();
    for (const cover of COVERS) {
      for (const rising of [true, false]) {
        for (let altitude = -90; altitude <= 90; altitude += 0.5) {
          const { a, b, mix } = pickPlates(cover, altitude, rising);
          expect(mix).toBeGreaterThanOrEqual(0);
          expect(mix).toBeLessThanOrEqual(1);
          used.add(a).add(b);
        }
      }
    }
    expect([...used].sort()).toEqual(Object.keys(PLATES).sort());
    for (const id of used) for (const size of ['t720.avif', 't1080.avif', 't1080.webp', 't1320.avif', 'w1600.avif', 'w1600.webp', 'w2560.avif']) expect(files).toContain(`${id}.${PLATES[id].hash}.${size}`);
  });

  it('never jumps: a little later in the day is never quite another sky', () => {
    for (const cover of COVERS) {
      for (const rising of [true, false]) {
        const seen = (altitude: number) => {
          const { a, b, mix } = pickPlates(cover, altitude, rising);
          return new Map(a === b ? [[a, 1]] : [[a, 1 - mix], [b, mix]]);
        };
        for (let altitude = -20; altitude < 60; altitude += 0.1) {
          const [now, next] = [seen(altitude), seen(altitude + 0.1)];
          for (const [id, share] of now) expect(Math.abs(share - (next.get(id) ?? 0))).toBeLessThan(0.17);
        }
      }
    }
  });

  it('knows the morning from the evening and half past four from ten past five', () => {
    expect(pickPlates('clear', 0, true).a).not.toBe(pickPlates('clear', 0, false).a);
    expect(pickPlates('few', 60, true)).toEqual(pickPlates('few', 60, false));
    // Kolkata in December: the sun stands at 5 degrees at half past four, at 3 below the horizon at ten past five.
    expect(pickPlates('few', 5.2, false)).not.toEqual(pickPlates('few', -3, false));
  });
});

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toScreen = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

describe('readingFor', () => {
  it('leaves light letters a ground dark enough, and dark letters one bright enough, on every photograph', () => {
    for (const id of Object.keys(PLATES) as PlateId[]) {
      for (const wide of [true, false]) {
        for (const theme of ['day', 'night'] as const) {
          const { ink, dim, shade } = readingFor({ a: id, b: id, mix: 0 }, wide, theme);
          const [low, high] = wide ? PLATES[id].wide : PLATES[id].tall;
          const under = (light: number, veil: number, shadeVeil: number) => toLinear((toScreen(light) * (1 - dim) + veil * dim) * (1 - shade) + shadeVeil * shade);
          if (theme === 'night') expect(ink).toBe('light');
          if (ink === 'light') expect(under(high, 0.1, 0.1)).toBeLessThan(0.36);
          else expect(under(low, 0.1, 1)).toBeGreaterThan(0.4);
        }
      }
    }
  });
});
