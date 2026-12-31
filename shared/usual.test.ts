import { describe, expect, it } from 'vitest';
import { usualPieces } from '../server/weatherPages/climate.ts';
import { cellOf } from './map-cells.ts';
import { USUAL_ROW_LENGTH, usualAt } from './usual.ts';

const pieces = usualPieces();
const usual = (lat: number, lon: number, height: number, day: number) => usualAt(pieces.get(cellOf(lat, lon)) ?? [], lat, lon, height, day);

describe('usual temperatures', () => {
  it('match what is known of well-known cities', () => {
    const kolkata = usual(22.57, 88.36, 9, 15)!;
    expect(kolkata.high).toBeGreaterThan(24);
    expect(kolkata.high).toBeLessThan(28);
    expect(kolkata.low).toBeGreaterThan(11);
    expect(kolkata.low).toBeLessThan(15);
    const london = usual(51.51, -0.13, 25, 196)!;
    expect(london.high).toBeGreaterThan(20);
    expect(london.high).toBeLessThan(24);
  });

  it('move gradually from month to month, also over New Year', () => {
    const at = (day: number) => usual(28.65, 77.23, 216, day)!.high;
    for (let day = 1; day < 365; day += 1) expect(Math.abs(at(day + 1) - at(day))).toBeLessThan(0.4);
    expect(Math.abs(at(365) - at(1))).toBeLessThan(0.4);
  });

  it('are cooler higher up, and unknown far from any town', () => {
    expect(usual(27.04, 88.26, 2042, 135)!.high).toBeLessThan(usual(26.72, 88.43, 122, 135)!.high - 6);
    expect(usual(0.5, -30, 0, 100)).toBeNull();
  });

  it('come in complete rows', () => {
    for (const rows of pieces.values()) for (const row of rows) expect(row).toHaveLength(USUAL_ROW_LENGTH);
    const sizes = [...pieces.values()].map((rows) => JSON.stringify(rows).length);
    expect(Math.max(...sizes)).toBeLessThan(120_000);
    expect(pieces.size).toBeLessThan(400);
  });
});
