import { describe, expect, it } from 'vitest';
import { analyze } from '@/core/insights/analyze.ts';
import type { UnitPrefs } from '@/core/weather/units.ts';
import type { MetricKey } from '@/state/nav.ts';
import { makeForecast } from '@/test/fixtures.ts';
import { detailFor, moment, moonNights, temperatureDetail } from './details.ts';
import { splitUnit } from './readings.ts';

const METRIC: UnitPrefs = { temperature: 'c', wind: 'kmh', precipitation: 'mm', pressure: 'hpa', distance: 'km', timeFormat: '12h' };
const IMPERIAL: UnitPrefs = { temperature: 'f', wind: 'mph', precipitation: 'in', pressure: 'inhg', distance: 'mi', timeFormat: '24h' };
const KOLKATA = { id: 'k', name: 'Kolkata', latitude: 22.57, longitude: 88.36, countryCode: 'IN' };
const MEASURES: MetricKey[] = ['feels', 'uv', 'wind', 'humidity', 'pressure', 'visibility', 'precipitation', 'sun', 'moon'];

// 28 November 2026, 3:20 PM in Kolkata; rain at 6 PM (hour 42 of the forecast, which starts the day before).
const NOW = Date.UTC(2026, 10, 28, 9, 50) / 1000;
const forecast = makeForecast((i) => (i === 42 ? { precipProbability: 80, precipitation: 3 } : {}), 8);
const today = (units = METRIC) => analyze(KOLKATA, forecast, null, units, NOW);

describe('splitUnit', () => {
  it('takes the unit off a reading and leaves degrees with their number', () => {
    expect(splitUnit('6 km/h')).toEqual({ value: '6', unit: 'km/h' });
    expect(splitUnit('58%')).toEqual({ value: '58', unit: '%' });
    expect(splitUnit('29.92 inHg')).toEqual({ value: '29.92', unit: 'inHg' });
    expect(splitUnit('26°')).toEqual({ value: '26°' });
    expect(splitUnit('17:02')).toEqual({ value: '17:02' });
  });
});

describe('detailFor', () => {
  it.each(MEASURES)('%s has a day of finite points inside its scale', (metric) => {
    for (const units of [METRIC, IMPERIAL]) {
      const { chart, lines } = detailFor(metric, today(units))!;
      expect(lines.filter(Boolean).length).toBeGreaterThan(0);
      expect(chart!.points.length).toBeGreaterThanOrEqual(24);
      for (const p of chart!.points) {
        expect(Number.isFinite(p.value)).toBe(true);
        expect(p.value).toBeGreaterThanOrEqual(chart!.min);
        expect(p.value).toBeLessThanOrEqual(chart!.max);
        expect(p.text).not.toMatch(/NaN|undefined/);
      }
    }
  });

  it('starts with this moment and calls the hours after midnight tomorrow', () => {
    const a = today();
    const points = detailFor('feels', a)!.chart!.points;
    expect(points[0]!.when).toBe('Now');
    expect(points[0]!.value).toBe(a.forecast.current.feelsLike);
    expect(moment(a, a.tomorrow!.time + 3 * 3600)).toMatch(/^Tomorrow 3/);
  });

  it('keeps the shape of a chart in every unit', () => {
    const shape = (units: UnitPrefs) => detailFor('wind', today(units))!.chart!.points.map((p) => p.value);
    expect(shape(IMPERIAL)).toEqual(shape(METRIC));
    expect(detailFor('wind', today(IMPERIAL))!.chart!.points[0]!.text).toMatch(/mph/);
  });

  it('shows the wettest hour and the days on one scale from 0 to 1', () => {
    const rain = detailFor('precipitation', today())!;
    const peak = rain.chart!.points.reduce((x, y) => (y.value > x.value ? y : x));
    expect(peak).toMatchObject({ value: 80, note: '3 mm' });
    for (const metric of MEASURES) {
      for (const row of detailFor(metric, today())!.days ?? []) {
        expect(row.from).toBeGreaterThanOrEqual(0);
        expect(row.to).toBeLessThanOrEqual(1);
        expect(row.to).toBeGreaterThanOrEqual(row.from);
      }
    }
  });

  it('puts the sun above the horizon by day and below it at night', () => {
    const { points, start } = detailFor('sun', today())!.chart!;
    expect(points[start]!.value).toBeGreaterThan(0);
    expect(points[start]!.when).toBe('Now');
    expect(points[0]!.note).toBe('Below the horizon');
  });

  it('names the temperature first when it was opened from the ribbon', () => {
    const { points } = temperatureDetail(today(), 'air').chart!;
    expect(points[0]!.note).toMatch(/^Feels like/);
    expect(detailFor('feels', today())!.chart!.points[0]!.note).toMatch(/^Temperature/);
  });
});

describe('moonNights', () => {
  it('follows the moon from night to night', () => {
    const nights = moonNights(today());
    expect(nights[0]!.name).toBe('Today');
    // Four days after the full moon of 24 November 2026 it wanes.
    expect(nights[1]!.phase).toBeGreaterThan(nights[0]!.phase);
    expect(parseInt(nights[1]!.text)).toBeLessThan(parseInt(nights[0]!.text));
  });
});
