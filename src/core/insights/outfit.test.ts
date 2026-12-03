import { describe, expect, it } from 'vitest';
import type { HourPoint } from '../weather/derive.ts';
import { createClock } from '../weather/time.ts';
import { outfitFor, planOutfit, type OutfitFormat } from './outfit.ts';

// 2 Dec 2026, 00:00 in Kolkata.
const MIDNIGHT = Date.UTC(2026, 11, 1, 18, 30) / 1000;
const clock = createClock('Asia/Kolkata', '12h');
const fmt: OutfitFormat = { temp: (c) => `${Math.round(c)}°`, wind: (k) => `${Math.round(k)} km/h`, hour: clock.hour };

/** An hour at `h` o'clock local time; daytime between 6 AM and 6 PM with a midday UV peak. */
function hour(h: number, patch: Partial<HourPoint> = {}): HourPoint {
  const local = h % 24;
  const isDay = local >= 6 && local < 18;
  return {
    index: h,
    time: MIDNIGHT + h * 3600,
    temperature: 20,
    feelsLike: 20,
    precipProbability: 0,
    precipitation: 0,
    weatherCode: 1,
    uvIndex: isDay ? Math.max(0, 9 - Math.abs(local - 12) * 1.5) : 0,
    isDay,
    windSpeed: 8,
    windGusts: 14,
    windDirection: 180,
    humidity: 60,
    dewPoint: 12,
    visibility: 10_000,
    pressure: 1012,
    cloudCover: 20,
    ...patch,
  };
}

const day = (from: number, count: number, feels: (h: number) => number, patch: (h: number) => Partial<HourPoint> = () => ({})) =>
  Array.from({ length: count }, (_, i) => hour(from + i, { feelsLike: feels(from + i), ...patch(from + i) }));

describe('what to wear', () => {
  it('never suggests sunglasses for the dark hours of the night', () => {
    const plan = planOutfit({ hours: day(1, 18, () => 19), fmt, clock, now: MIDNIGHT + 3600 + 300 });
    const now = plan.segments![0]!;
    expect(now.label).toBe('Now');
    expect(now.items.map((i) => i.id)).not.toContain('sunglasses');
    const morning = plan.segments!.find((s) => s.label === 'This morning');
    expect(morning?.items.map((i) => i.id)).toContain('sunglasses');
  });

  it('dresses each part of the day for its own temperature, with the numbers', () => {
    const plan = planOutfit({ hours: day(9, 18, (h) => (h % 24 >= 12 && h % 24 <= 16 ? 33 : 18)), fmt, clock, now: MIDNIGHT + 9 * 3600 + 300 });
    const [now, later] = plan.segments!;
    expect(now!.headline).toBe('Mild: a light layer over a tee');
    expect(now!.facts[0]).toBe('Feels 18°');
    expect(later!.label).toBe('This afternoon');
    expect(later!.items.map((i) => i.id)).toEqual(expect.arrayContaining(['linen', 'water', 'sunscreen', 'sunglasses', 'hat']));
    expect(later!.items.find((i) => i.id === 'sunscreen')?.why).toMatch(/^UV 9 around 12 PM$/i);
    expect(plan.headline).toBe('A light layer over a tee now, feels 18°. This afternoon: loose, light-coloured clothes and water, feels 33°.');
  });

  it('brings an umbrella with the chance and time of rain', () => {
    const plan = planOutfit({ hours: day(14, 18, () => 24, (h) => (h === 16 ? { precipProbability: 70, precipitation: 2.2 } : {})), fmt, clock, now: MIDNIGHT + 14 * 3600 });
    const umbrella = plan.segments![0]!.items.find((i) => i.id === 'umbrella');
    expect(umbrella?.why).toMatch(/^70% chance of rain around 4 PM$/i);
    expect(plan.segments![0]!.facts).toContain('Rain 70%');
  });

  it('suggests a mask only when the air is actually poor, with its reading', () => {
    const clean = planOutfit({ hours: day(9, 12, () => 22), fmt, clock, now: MIDNIGHT + 9 * 3600, airAt: () => ({ value: 80, label: 'Satisfactory', tone: 'calm' }) });
    expect(clean.items.map((i) => i.id)).not.toContain('mask');
    const poor = planOutfit({ hours: day(9, 12, () => 22), fmt, clock, now: MIDNIGHT + 9 * 3600, airAt: () => ({ value: 245, label: 'Poor', tone: 'high' }) });
    expect(poor.segments![0]!.items.find((i) => i.id === 'mask')?.why).toBe('Air quality 245, poor');
  });

  it('keeps at most three parts and skips parts that change nothing', () => {
    const plan = planOutfit({ hours: day(8, 18, () => 23), fmt, clock, now: MIDNIGHT + 8 * 3600 });
    expect(plan.segments!.length).toBeLessThanOrEqual(3);
    for (let i = 1; i < plan.segments!.length; i++) {
      expect(plan.segments![i]!.items.map((x) => x.id)).not.toEqual(plan.segments![i - 1]!.items.map((x) => x.id));
    }
  });

  it('layers up for cold and wind', () => {
    const plan = planOutfit({ hours: day(7, 6, () => -3, () => ({ windSpeed: 35, windGusts: 60 })), fmt, clock, now: MIDNIGHT + 7 * 3600 });
    const ids = plan.segments![0]!.items.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(['insulated', 'scarf', 'gloves', 'beanie', 'windbreaker']));
  });

  it('still gives a single list for the assistant', () => {
    const outfit = outfitFor(day(9, 8, () => 30), false, fmt);
    expect(outfit.headline).toBe('Hot: short sleeves and water.');
    expect(outfit.items.map((i) => i.id)).toEqual(expect.arrayContaining(['tee', 'water']));
  });
});
