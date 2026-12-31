import { describe, expect, it } from 'vitest';
import type { StationWeather } from '../../../shared/station-contract.ts';
import { makeForecast } from '../../test/fixtures.ts';
import { applyObservation, atPresent, codeFromMetar } from './observe.ts';

const station = (over: Partial<StationWeather> = {}): StationWeather => ({ id: 'VECC', name: 'Kolkata', distanceKm: 13, observedAt: 0, temperature: 24, dewPoint: null, windSpeed: null, windDirection: null, windGusts: null, visibility: null, pressure: null, ...over });

describe('station weather reports', () => {
  it('are read by their strength, and only for the station itself', () => {
    const expected: Record<string, number | null> = {
      '-RA': 61, RA: 63, '+RA': 65, '-SHRA': 80, '-DZ': 51, '-FZDZ': 56, FZRA: 67, '-SN': 71, '+SN': 75, '-SHSN': 85, PL: 77, FG: 45, FZFG: 48, '-TSRA': 95, TSGR: 96,
      VCTS: null, VCFG: null, MIFG: null, BCFG: null, BLSN: null, BR: null, HZ: null, '-RA BR': 61, 'VCTS -RA': 61,
    };
    for (const [group, code] of Object.entries(expected)) expect(codeFromMetar(group), group).toBe(code);
    expect(codeFromMetar(undefined)).toBeNull();
  });
});

describe('a saved forecast', () => {
  it('says how it is now, not how it was when it was saved', () => {
    const forecast = makeForecast();
    const later = forecast.current.time + 9 * 3600;
    const now = atPresent(forecast, later);
    const hour = forecast.hourly.time.findIndex((t) => t > later) - 1;
    expect(now.current.isDay).toBe(forecast.hourly.isDay[hour]);
    expect(now.current.uvIndex).toBe(forecast.hourly.uvIndex[hour]);
    expect(now.current.time).toBe(later);
    expect(atPresent(forecast, forecast.current.time + 600)).toBe(forecast);
  });
});

describe('a station’s measurement', () => {
  it('keeps the sunshine in "feels like" when it agrees with the forecast', () => {
    const forecast = makeForecast();
    forecast.current.feelsLike = forecast.current.temperature + 4;
    const c = forecast.current;
    const seen = applyObservation(forecast, station({ observedAt: c.time, temperature: c.temperature, windSpeed: c.windSpeed }), c.time);
    expect(seen.forecast.current.feelsLike).toBeCloseTo(c.feelsLike, 5);
  });

  it('is not used for a place far above or below it', () => {
    const forecast = { ...makeForecast(), elevation: 2005 };
    const { time } = forecast.current;
    expect(applyObservation(forecast, station({ observedAt: time, elevation: 558 }), time).observation).toBeNull();
    expect(applyObservation(forecast, station({ observedAt: time, elevation: 1900 }), time).observation).not.toBeNull();
    expect(applyObservation(forecast, station({ observedAt: time }), time).observation).not.toBeNull();
  });
});

describe('the age of a report', () => {
  const forecast = makeForecast();
  const c = forecast.current;
  const series = forecast.hourly.temperature;
  const modelAt = (t: number) => {
    const i = forecast.hourly.time.findIndex((h) => h > t) - 1;
    const t0 = forecast.hourly.time[i] as number;
    return (series[i] as number) + ((t - t0) / 3600) * ((series[i + 1] as number) - (series[i] as number));
  };

  it('under 20 minutes is shown as measured', () => {
    const seen = applyObservation(forecast, station({ observedAt: c.time - 15 * 60, temperature: 23, windSpeed: 20, pressure: 1001 }), c.time);
    expect(seen.forecast.current).toMatchObject({ temperature: 23, windSpeed: 20, pressure: 1001 });
  });

  it('older corrects the forecast for now, less the older it is, instead of being shown', () => {
    const at = c.time - 98 * 60;
    const measured = modelAt(at) + 3;
    const seen = applyObservation(forecast, station({ observedAt: at, temperature: measured }), c.time);
    expect(seen.forecast.current.temperature).toBeCloseTo(c.temperature + 3 * (1 - 78 / 160), 5);
    expect(seen.forecast.current.temperature).not.toBeCloseTo(measured, 1);
    expect(seen.observation?.bias).toBeCloseTo(3, 5);
  });

  it('keeps an old report’s weather and wind direction out of "now"', () => {
    const seen = applyObservation(forecast, station({ observedAt: c.time - 90 * 60, conditions: '+RA', windDirection: 200 }), c.time);
    expect(seen.forecast.current.weatherCode).toBe(c.weatherCode);
    expect(seen.forecast.current.windDirection).toBe(c.windDirection);
  });
});
