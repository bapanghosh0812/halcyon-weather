import { describe, expect, it } from 'vitest';
import { makeForecast } from '../../test/fixtures.ts';
import { rainSoon } from './rainSoon.ts';

const forecast = (mm: number[], late = 0) => {
  const f = makeForecast();
  const start = f.current.time;
  return { f: { ...f, quarters: { time: mm.map((_, i) => start + i * 900), precipitation: mm } }, now: start + late };
};
const dry = Array<number>(16).fill(0);
const rain = (...at: number[]) => dry.map((_, i) => (at.includes(i) ? 0.6 : 0));

describe('rain in the next two hours', () => {
  it('says when it starts and when it should be over', () => {
    const { f, now } = forecast(rain(2, 3, 4), 420);
    expect(rainSoon(f, now)).toMatchObject({ state: 'starts', minutes: 25, until: f.current.time + 5 * 900 });
  });

  it('says when it stops, and does not take a short gap for the end', () => {
    const { f, now } = forecast(rain(0, 1, 3));
    expect(rainSoon(f, now)).toMatchObject({ state: 'stops', minutes: 60 });
  });

  it('says when it lasts, with the end if that is known', () => {
    const long = forecast(rain(0, 1, 2, 3, 4, 5, 6, 7, 8, 9));
    expect(rainSoon(long.f, long.now)).toMatchObject({ state: 'lasts', until: long.f.current.time + 10 * 900 });
    const endless = forecast(dry.map(() => 1));
    expect(rainSoon(endless.f, endless.now)).toMatchObject({ state: 'lasts', until: null });
  });

  it('stays silent when it is dry, when rain is further off, and for a forecast that is too old', () => {
    for (const mm of [dry, rain(9), dry.map(() => 0.04)]) {
      const { f, now } = forecast(mm);
      expect(rainSoon(f, now)).toBeNull();
    }
    const old = forecast(rain(14, 15), 12 * 900);
    expect(rainSoon(old.f, old.now)).toBeNull();
    expect(rainSoon(makeForecast(), makeForecast().current.time)).toBeNull();
  });
});
