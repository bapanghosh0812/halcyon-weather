import { describe, expect, it } from 'vitest';
import type { HourPoint } from '@/core/weather/derive.ts';
import { bestHours } from './series.ts';

const day = 1_800_000_000 - (1_800_000_000 % 86_400);
const hour = (h: number, over: Partial<HourPoint> = {}): HourPoint => ({
  index: h, time: day + h * 3600, temperature: 20, feelsLike: 20, precipProbability: 0, precipitation: 0, weatherCode: 0, uvIndex: 2, isDay: h >= 6 && h < 18,
  windSpeed: 8, windGusts: 15, windDirection: 0, humidity: 50, dewPoint: 10, visibility: 20_000, pressure: 1012, cloudCover: 10, ...over,
});
const hours = (over: (h: number) => Partial<HourPoint>) => Array.from({ length: 24 }, (_, h) => hour(h, over(h)));
const span = (list: HourPoint[], now = 0) => {
  const best = bestHours(list, now);
  return best && [(best.from - day) / 3600, (best.to - day) / 3600];
};

describe('the best hours outdoors', () => {
  it('are the dry, mild ones in daylight', () => {
    expect(span(hours((h) => (h < 14 ? { precipProbability: 80, precipitation: 2 } : {})))).toEqual([14, 17]);
    expect(span(hours((h) => (h >= 9 && h < 17 ? { feelsLike: 41 } : { feelsLike: 26 })))).toEqual([6, 9]);
  });

  it('never lie in the past or in the dark', () => {
    expect(span(hours(() => ({})), day + 15 * 3600)).toEqual([15, 18]);
    expect(span(hours(() => ({})), day + 17 * 3600)).toBeNull();
  });

  it('are not named when no part of the day is pleasant', () => {
    expect(span(hours(() => ({ precipProbability: 95, precipitation: 4 })))).toBeNull();
    expect(span(hours(() => ({ feelsLike: -20 })))).toBeNull();
  });
});
