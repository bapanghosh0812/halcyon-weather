export type Point = readonly [x: number, y: number];

/**
 * A smooth line through points in order of x that never swings past them
 * (monotone cubic, after Fritsch and Carlson): a curve between two dry hours
 * stays dry, and a peak is the peak that was forecast.
 */
export function smoothPath(points: readonly Point[]): string {
  const n = points.length;
  if (n < 2) return '';
  const slope = (i: number) => (points[i + 1]![1] - points[i]![1]) / (points[i + 1]![0] - points[i]![0] || 1);
  const tangents = points.map((_, i) => {
    if (i === 0) return slope(0);
    if (i === n - 1) return slope(n - 2);
    const before = slope(i - 1);
    const after = slope(i);
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  const f = (v: number) => v.toFixed(2);
  let d = `M${f(points[0]![0])},${f(points[0]![1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i]!;
    const [x1, y1] = points[i + 1]!;
    const third = (x1 - x0) / 3;
    d += `C${f(x0 + third)},${f(y0 + tangents[i]! * third)} ${f(x1 - third)},${f(y1 - tangents[i + 1]! * third)} ${f(x1)},${f(y1)}`;
  }
  return d;
}
