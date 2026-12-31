import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetRest, openMeteoRests, withBackup } from './fallback.ts';
import { dayCode, fromMetno, wmoFromSymbol, zoneFor, zoneOfCountry } from './metno.ts';

const START = Date.parse('2026-12-31T00:00:00Z') / 1000;

/** Two days of hourly steps, then three days of six-hour steps, as MET sends them. */
function sample() {
  const times = [...Array.from({ length: 48 }, (_, i) => i), ...Array.from({ length: 13 }, (_, i) => 48 + i * 6)];
  return {
    geometry: { coordinates: [88.35, 22.55, 11] },
    properties: {
      timeseries: times.map((h, i) => {
        const step = { summary: { symbol_code: h === 5 ? 'rain' : 'clearsky_day' }, details: { precipitation_amount: h === 5 ? 2 : h >= 48 ? 6 : 0 } };
        return {
          time: new Date((START + h * 3600) * 1000).toISOString(),
          data: {
            instant: { details: { air_temperature: h >= 48 ? 10 + ((h - 48) % 12) : 20, relative_humidity: 60, wind_speed: 5, wind_from_direction: 350, cloud_area_fraction: 0, ...(i < 40 ? { ultraviolet_index_clear_sky: 6 } : {}) } },
            ...(h < 48 ? { next_1_hours: step } : i < times.length - 1 ? { next_6_hours: step } : {}),
          },
        };
      }),
    },
  };
}

describe('MET Norway in Open-Meteo’s shape', () => {
  const raw = fromMetno(sample(), 22.55, 88.35, 'Asia/Kolkata', START + 1800)!;
  const at = (time: number) => raw.hourly.time!.indexOf(time);

  it('keeps Open-Meteo’s labels for a half-hour zone: local whole hours, rain under the hour’s end', () => {
    expect(raw.utc_offset_seconds).toBe(19_800);
    expect(raw.hourly.time![0]).toBe(START - 1800);
    expect(raw.hourly.precipitation![at(START + 6 * 3600 - 1800)]).toBe(2);
    expect(raw.hourly.weather_code![at(START + 6 * 3600 - 1800)]).toBe(63);
  });

  it('interpolates six-hour steps and shares their rain evenly', () => {
    const i = at(START + 51 * 3600 - 1800);
    expect(raw.hourly.temperature_2m![i]).toBe(13);
    expect(raw.hourly.precipitation![i]).toBe(1);
  });

  it('gives null, never a guess, where MET gives nothing', () => {
    expect(raw.hourly.precipitation_probability!.every((v) => v === null)).toBe(true);
    expect(raw.hourly.wind_gusts_10m!.every((v) => v === null)).toBe(true);
    expect(raw.hourly.visibility![0]).toBeNull();
    expect(raw.daily.uv_index_max![raw.daily.uv_index_max!.length - 1]).toBeNull();
    expect(raw.daily.sunshine_duration![0]).toBeNull();
  });

  it('counts days by the place’s calendar, with its sunrise and sunset', () => {
    expect(raw.daily.time![0]).toBe(START - 19_800);
    expect(raw.daily.time!.length).toBeLessThanOrEqual(6);
    const rise = new Date((raw.daily.sunrise![0]! + 19_800) * 1000).getUTCHours();
    expect(rise).toBe(6);
    expect(raw.current.wind_speed_10m).toBe(18);
  });

  it('is null without a forecast', () => {
    expect(fromMetno({ error: true }, 0, 0, 'UTC')).toBeNull();
  });

  it('reads symbols, zones and a day’s weather', () => {
    expect(wmoFromSymbol('heavyrainshowers_night')).toBe(82);
    expect(wmoFromSymbol('lightsleet')).toBe(71);
    expect(wmoFromSymbol('rainandthunder')).toBe(95);
    expect(zoneFor(0, 'Europe/Paris')).toBe('Europe/Paris');
    expect(zoneOfCountry('in')).toBe('Asia/Kolkata');
    expect(dayCode([0, 3, 3], [1, 1, 1])).toBe(2);
    expect(dayCode([0, 61, 3], [1, 1, 1])).toBe(61);
  });
});

describe('switching sources', () => {
  beforeEach(forgetRest);
  const limit = Object.assign(new Error('limit'), { status: 429 });

  it('takes the backup at once and leaves Open-Meteo alone until 00:00 UTC', async () => {
    const first = vi.fn(() => Promise.reject(limit));
    expect(await withBackup(first, async () => 'backup')).toBe('backup');
    expect(await withBackup(first, async () => 'backup')).toBe('backup');
    expect(first).toHaveBeenCalledTimes(1);
    const midnight = (Math.floor(Date.now() / 86_400_000) + 1) * 86_400_000;
    expect(openMeteoRests(midnight - 1)).toBe(true);
    expect(openMeteoRests(midnight)).toBe(false);
  });

  it('passes on the first failure when both fail, and a cancelled request at once', async () => {
    await expect(withBackup(() => Promise.reject(new Error('first')), () => Promise.reject(new Error('second')))).rejects.toThrow('first');
    const backup = vi.fn(async () => 1);
    await expect(withBackup(() => Promise.reject(Object.assign(new Error('gone'), { kind: 'aborted' })), backup)).rejects.toThrow('gone');
    expect(backup).not.toHaveBeenCalled();
  });
});
