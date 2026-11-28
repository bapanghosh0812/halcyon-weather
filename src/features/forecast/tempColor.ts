import { mix } from '@/core/astro/sky.ts';

const RAMP: [number, string][] = [
  [-15, '#9bb8ff'],
  [0, '#8fd3f0'],
  [10, '#a8e0b8'],
  [20, '#f2d27a'],
  [30, '#f3a35f'],
  [40, '#ec6f5d'],
];

/** Perceptual temperature colour (input in °C) for range bars. */
export function tempColor(celsius: number): string {
  const first = RAMP[0]!;
  const last = RAMP[RAMP.length - 1]!;
  if (celsius <= first[0]) return first[1];
  if (celsius >= last[0]) return last[1];
  for (let i = 1; i < RAMP.length; i++) {
    const [t1, c1] = RAMP[i]!;
    const [t0, c0] = RAMP[i - 1]!;
    if (celsius <= t1) return mix(c0, c1, (celsius - t0) / (t1 - t0));
  }
  return last[1];
}
