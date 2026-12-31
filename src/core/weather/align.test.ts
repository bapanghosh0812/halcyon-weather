import { describe, expect, it } from 'vitest';
import { alignHourly, localMidnights } from './align.ts';

describe('hourly series', () => {
  it('put the rain of an hour under the hour it falls in', () => {
    const out = alignHourly({ precipitation: [0, 0, 4, 0], precipitation_probability: [0, 10, 80, 20], weather_code: [1, 1, 63, 1], temperature_2m: [20, 21, 22, 23] }, 0);
    expect(out.precipitation).toEqual([0, 4, 0, 0]);
    expect(out.precipitation_probability).toEqual([10, 80, 20, 20]);
    expect(out.weather_code).toEqual([1, 63, 1, 1]);
    expect(out.temperature_2m).toEqual([20, 21, 22, 23]);
  });

  it('read India’s half hour between the whole UTC hours around it', () => {
    const out = alignHourly({ temperature_2m: [20, 22, 24], precipitation: [0, 2, 0], weather_code: [1, 61, 1] }, 19_800);
    expect(out.temperature_2m).toEqual([20, 21, 23]);
    // Half of the stored hour falls into each of the two hours it straddles, and both count as wet.
    expect(out.precipitation).toEqual([1, 1, 0]);
    expect(out.weather_code).toEqual([61, 61, 1]);
  });

  it('read Newfoundland’s half hour, which lies the other way', () => {
    // Local 12:30 is 16:00 UTC (22°) and local 13:30 is 17:00 UTC (24°): under 13:00 belongs 23°.
    const out = alignHourly({ time: [0, 3600, 7200], temperature_2m: [20, 22, 24] }, -12_600);
    expect(out.time).toEqual([0, 3600, 7200]);
    expect(out.temperature_2m?.[1]).toBe(23);
  });

  it('weigh Nepal’s three quarters', () => {
    expect(alignHourly({ temperature_2m: [10, 14] }, 20_700).temperature_2m).toEqual([10, 11]);
  });

  it('keep gaps as gaps and other series as they are', () => {
    const out = alignHourly({ temperature_2m: [null, 5, null], is_day: [0, 1, 1] }, 0);
    expect(out.temperature_2m).toEqual([null, 5, null]);
    expect(out.is_day).toEqual([0, 1, 1]);
  });
});

describe('days', () => {
  it('start at local midnight across a clock change', () => {
    // Open-Meteo's answer for New York from 30 October 2026, before the clocks go back on 1 November.
    const start = Date.UTC(2026, 9, 30, 4) / 1000;
    const days = localMidnights([0, 1, 2, 3, 4].map((d) => start + d * 86_400), 'America/New_York');
    const names = days.map((t) => new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', weekday: 'short', day: 'numeric', hour: '2-digit', hourCycle: 'h23' }).format(t * 1000));
    expect(names).toEqual(['Fri 30, 00', 'Sat 31, 00', 'Sun 1, 00', 'Mon 2, 00', 'Tue 3, 00']);
  });

  it('are left alone where nothing changes', () => {
    const days = [0, 1, 2].map((d) => Date.UTC(2026, 11, 30, 18, 30) / 1000 + d * 86_400);
    expect(localMidnights(days, 'Asia/Kolkata')).toEqual(days);
  });
});
