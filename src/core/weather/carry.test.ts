import { describe, expect, it } from 'vitest';
import { knowsWholeDay, withEarlierHours } from './carry.ts';
import type { Forecast } from './model.ts';

const DAY = 1_798_655_400;
const make = (source: Forecast['source'], fromHour: number, temps: number[], over: Partial<Record<string, number>> = {}): Forecast => {
  const n = temps.length;
  const flat = (v: number) => Array.from({ length: n }, () => v);
  return {
    source,
    hourly: { time: temps.map((_, i) => DAY + (fromHour + i) * 3600), temperature: temps, feelsLike: temps, uvIndex: flat(over.uv ?? 0), windSpeed: flat(5), windGusts: flat(9), precipitation: flat(over.rain ?? 0), isDay: temps.map(() => true) },
    daily: { time: [DAY, DAY + 86_400], tempMax: [Math.max(...temps), 30], tempMin: [Math.min(...temps), 20], feelsMax: [Math.max(...temps), 30], feelsMin: [Math.min(...temps), 20], uvMax: [Number.NaN, 5], windMax: [4, 4], gustMax: [Number.NaN, Number.NaN], precipSum: [1, 0] },
  } as unknown as Forecast;
};

describe('the day so far under the backup forecast', () => {
  const morning = make('open-meteo', 0, [15, 16, 25, 24, 22, 20], { uv: 6, rain: 0.5 });

  it("keeps the afternoon's high, the night's low, the UV peak and the rain that fell", () => {
    const merged = withEarlierHours(make('met-norway', 4, [21, 19]), morning);
    expect(merged.hourly.time).toHaveLength(6);
    expect(merged.hourly.temperature).toEqual([15, 16, 25, 24, 21, 19]);
    expect([merged.daily.tempMax[0], merged.daily.tempMin[0], merged.daily.uvMax[0], merged.daily.gustMax[0], merged.daily.precipSum[0]]).toEqual([25, 15, 6, 9, 3]);
    expect(merged.daily.tempMax[1]).toBe(30);
  });

  it('changes nothing for the main service, another day, or without an earlier forecast', () => {
    const main = make('open-meteo', 4, [21, 19]);
    expect(withEarlierHours(main, morning)).toBe(main);
    const late = make('met-norway', 30, [21, 19]);
    expect(withEarlierHours({ ...late, daily: { ...late.daily, time: [DAY + 86_400] } }, morning).daily.tempMax[0]).toBe(21);
    const alone = make('met-norway', 4, [21, 19]);
    expect(withEarlierHours(alone, undefined)).toBe(alone);
  });

  it('says when only the rest of the day is known, so its high is not shown as the day\'s', () => {
    expect(knowsWholeDay(make('met-norway', 22, [17, 16]))).toBe(false);
    expect(knowsWholeDay(make('met-norway', 3, [15, 14]))).toBe(true);
    expect(knowsWholeDay(make('open-meteo', 22, [17, 16]))).toBe(true);
    expect(knowsWholeDay(withEarlierHours(make('met-norway', 4, [21, 19]), morning))).toBe(true);
  });
});
