import { describe, expect, it } from 'vitest';
import { cloudField, cloudLook, paintClouds } from './clouds.ts';
import { bodyInSky, paintedCover, throughClouds } from './heavens.ts';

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

  it('hides both under a closed deck and in the rain', () => {
    expect(bodyInSky(at('2026-06-15T06:10:00Z'), ...KOLKATA, 100, 'cloudy')).toBeNull();
    expect(bodyInSky(at('2026-06-15T06:10:00Z'), ...KOLKATA, 40, 'rain')).toBeNull();
  });
});

describe('paintedCover', () => {
  it('never contradicts the condition on screen', () => {
    expect(paintedCover(100, 'clear')).toBeLessThanOrEqual(0.3);
    expect(paintedCover(0, 'clear')).toBe(0);
    expect(paintedCover(20, 'rain')).toBeGreaterThan(0.8);
    expect(throughClouds(90, 'partly')).toBeLessThan(throughClouds(20, 'partly'));
  });
});

describe('clouds', () => {
  const W = 128;
  const H = 48;
  const work = cloudField(W, H);
  let done = work.next();
  while (!done.done) done = work.next();
  const field = done.value;
  const covered = (cover: number) => {
    const pixels = new Uint8ClampedArray(W * H * 4);
    paintClouds(field, cloudLook({ cover, day: false, daylight: 1, dark: false }), pixels, W, H);
    let n = 0;
    // The rows between the two soft edges.
    for (let y = 8; y < 24; y++) for (let x = 0; x < W; x++) if (pixels[(y * W + x) * 4 + 3]! > 12) n++;
    return n / (16 * W);
  };

  it('repeats from left to right without a seam', () => {
    let worst = 0;
    for (let y = 0; y < H; y++) worst = Math.max(worst, Math.abs(field[y * W]! - field[y * W + W - 1]!));
    expect(worst).toBeLessThan(0.12);
  });

  it('covers more of the sky the cloudier it is', () => {
    expect(covered(0.2)).toBeLessThan(covered(0.5));
    expect(covered(0.5)).toBeLessThan(covered(0.9));
    expect(covered(0.2)).toBeLessThan(0.4);
    expect(covered(0.9)).toBeGreaterThan(0.75);
  });
});
