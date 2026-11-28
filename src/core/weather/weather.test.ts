import { describe, expect, it } from 'vitest';
import { fillSeries, roundCoord } from './api.ts';
import { conditionLabel, iconFor, skyGroup } from './codes.ts';
import { dayIndexAt, hourIndexAt, hoursOfDay } from './derive.ts';
import { convert, defaultUnits, fmtPrecip, fmtPressure, fmtTemp, fmtWind } from './units.ts';
import { FIXTURE_NOW, makeForecast } from '@/test/fixtures.ts';

describe('units', () => {
  it('converts temperature, wind, rain and pressure accurately', () => {
    expect(convert.temperature(100, 'f')).toBe(212);
    expect(convert.temperatureDelta(10, 'f')).toBe(18);
    expect(convert.wind(36, 'ms')).toBeCloseTo(10);
    expect(convert.wind(1.852, 'kn')).toBeCloseTo(1);
    expect(convert.precipitation(25.4, 'in')).toBeCloseTo(1);
    expect(convert.pressure(1013.25, 'inhg')).toBeCloseTo(29.92, 2);
  });

  it('formats readings for display', () => {
    expect(fmtTemp(-0.4, 'c')).toBe('0°');
    expect(fmtWind(10, 'ms')).toBe('2.8 m/s');
    expect(fmtPrecip(0, 'mm')).toBe('0 mm');
    expect(fmtPrecip(3.25, 'mm')).toBe('3.3 mm');
    expect(fmtPressure(1013.25, 'hpa')).toBe('1013 hPa');
  });

  it('picks regional defaults from the locale', () => {
    expect(defaultUnits('en-US').temperature).toBe('f');
    expect(defaultUnits('en-IN').temperature).toBe('c');
    expect(defaultUnits('en-GB').wind).toBe('mph');
  });
});

describe('weather codes', () => {
  it('labels and groups conditions', () => {
    expect(conditionLabel(0, true)).toBe('Sunny');
    expect(conditionLabel(0, false)).toBe('Clear');
    expect(iconFor(2, false)).toBe('moon-cloud');
    expect(iconFor(95)).toBe('storm');
    expect(skyGroup(63)).toBe('wet');
    expect(skyGroup(3)).toBe('dry-cloudy');
  });
});

describe('series helpers', () => {
  it('fills null gaps from neighbours', () => {
    expect(fillSeries([null, 2, null, 4, null], 5)).toEqual([2, 2, 2, 4, 4]);
    expect(fillSeries([null, null], 2, 7)).toEqual([7, 7]);
  });

  it('rounds coordinates to ~100 m before they leave the device', () => {
    expect(roundCoord(22.572645)).toBe(22.573);
  });

  it('locates the current hour and day', () => {
    const forecast = makeForecast();
    expect(hourIndexAt(forecast, FIXTURE_NOW)).toBe(37);
    expect(dayIndexAt(forecast, FIXTURE_NOW)).toBe(1);
    expect(hoursOfDay(forecast, 1)).toHaveLength(24);
  });
});
