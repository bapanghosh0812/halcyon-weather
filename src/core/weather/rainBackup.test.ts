import { describe, expect, it } from 'vitest';
import { fetchBackupGrid, rainHours } from './rainBackup.ts';

const NOW = Date.UTC(2027, 0, 1, 10, 5) / 1000;
/** Thirty hours from MET Norway, raining 2 mm an hour west of 88°E only. */
const answer = (longitude: number) => ({
  properties: {
    timeseries: Array.from({ length: 30 }, (_, i) => ({
      time: new Date((Date.UTC(2027, 0, 1, 8) / 1000 + i * 3600) * 1000).toISOString(),
      data: {
        instant: { details: { air_temperature: 20, relative_humidity: 60, wind_speed: 2 } },
        next_1_hours: { summary: { symbol_code: longitude < 88 ? 'heavyrainandthunder' : 'cloudy' }, details: { precipitation_amount: longitude < 88 ? 2 : 0 } },
      },
    })),
  },
});

describe('the backup rain grid', () => {
  it('spreads sixteen MET Norway places over the map grid', async () => {
    let asked = 0;
    const grid = await fetchBackupGrid(23.5, 87.3, async (_lat, lon) => (asked++, answer(Number(lon))), NOW);
    expect(asked).toBe(16);
    expect(grid.times).toEqual(rainHours(NOW));
    expect(grid.rain[0]).toHaveLength(81);
    expect(grid.rain[0]![36]).toBe(2);
    expect(grid.rain[0]![44]).toBe(0);
    expect(grid.codes[0]![36]).toBe(95);
  });

  it('fails when too few places answer', async () => {
    await expect(fetchBackupGrid(23.5, 87.3, () => Promise.reject(new Error('down')), NOW)).rejects.toThrow();
  });
});
