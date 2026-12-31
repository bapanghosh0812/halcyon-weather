import { describe, expect, it } from 'vitest';
import { smoothPath } from './curve.ts';

/** The y of every control and end point in a path. */
const heights = (path: string) => [...path.matchAll(/,(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));

describe('smoothPath', () => {
  it('draws nothing for fewer than two points', () => {
    expect(smoothPath([])).toBe('');
    expect(smoothPath([[0, 1]])).toBe('');
  });

  it('starts and ends on the given points', () => {
    const path = smoothPath([[0, 10], [10, 20], [20, 5]]);
    expect(path.startsWith('M0.00,10.00')).toBe(true);
    expect(path.endsWith('20.00,5.00')).toBe(true);
  });

  it('never swings past the readings it joins', () => {
    const ys = heights(smoothPath([[0, 0], [1, 0], [2, 80], [3, 81], [4, 0], [5, 0]]));
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(81);
  });
});
