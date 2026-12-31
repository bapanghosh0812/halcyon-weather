import { describe, expect, it } from 'vitest';
import type { OfficialWarning } from '../../../shared/station-contract.ts';
import { makeForecast } from '../../test/fixtures.ts';
import { deriveAlerts, gravestAhead } from './alerts.ts';
import { currentUsIndex } from './aqi.ts';
import ru from '../../i18n/dicts/ru.ts';
import { inLanguage } from '../../i18n/active.ts';
import { pickWarnings, warningName } from './warnings.ts';

const HOUR = 3600;
const fmt = {
  hour: (t: number) => `${new Date((t + 19_800) * 1000).getUTCHours()}:00`,
  temp: (c: number) => `${Math.round(c)}°`,
  precip: (mm: number) => `${mm} mm`,
  wind: (v: number) => `${v} km/h`,
};

describe('advisories in the evening', () => {
  const forecast = makeForecast((i) => ({ feelsLike: i % 24 === 13 ? 43 : 30, uvIndex: i % 24 === 12 ? 10 : 0 }));
  const today = forecast.daily.time.findIndex((t, i) => t <= forecast.current.time && (forecast.daily.time[i + 1] ?? Infinity) > forecast.current.time);
  const midnight = forecast.daily.time[today] as number;
  const at = (hour: number) => deriveAlerts(forecast, null, midnight + hour * HOUR, fmt);

  it('say when the heat is tomorrow’s', () => {
    expect(at(9).find((a) => a.id === 'heat')!.detail).toContain('13:00');
    expect(at(9).find((a) => a.id === 'heat')!.detail).not.toContain('tomorrow');
    expect(at(21).find((a) => a.id === 'heat')!.detail).toContain('tomorrow 13:00');
  });

  it('drop the UV warning once the sun is past it', () => {
    expect(at(9).some((a) => a.id === 'uv')).toBe(true);
    expect(at(21).some((a) => a.id === 'uv')).toBe(false);
  });
});

describe('official warnings', () => {
  const warning = (over: Partial<OfficialWarning>): OfficialWarning => ({ id: String(Math.random()), source: 'NWS', sender: 'NWS Las Vegas NV', event: 'Wind Advisory', headline: 'x', severity: 'Moderate', expires: 2000, onset: null, instruction: null, language: 'en-US', ...over });

  it('keep every different warning of one office, even when they end together', () => {
    const shown = pickWarnings([warning({}), warning({ event: 'Winter Storm Warning', severity: 'Severe' }), warning({ event: 'Flood Watch', severity: 'Severe' }), warning({})], 1000, 'en');
    expect(shown.map((w) => w.event)).toEqual(['Winter Storm Warning', 'Flood Watch', 'Wind Advisory']);
  });

  it('show one language of a warning published in several', () => {
    const copies = [warning({ source: 'NDMA', sender: 'IMD', event: 'धुंध', language: 'hi-IN' }), warning({ source: 'NDMA', sender: 'IMD', event: 'Fog', language: 'en-IN' })];
    expect(pickWarnings(copies, 1000, 'hi').map((w) => w.event)).toEqual(['धुंध']);
    expect(pickWarnings(copies, 1000, 'ta').map((w) => w.event)).toEqual(['Fog']);
  });
});

describe('a station’s index on the US scale', () => {
  it('uses the breakpoints in force since 2024', () => {
    // 11 µg/m³ of PM2.5 was "good" until 2024 and is "moderate" now.
    expect(currentUsIndex({ usAqi: 46, dominant: 'pm25', pm25Index: 46, pm10Index: null })).toBe(55);
    expect(currentUsIndex({ usAqi: 194, dominant: 'pm25', pm25Index: 194, pm10Index: 60 })).toBe(214);
    expect(currentUsIndex({ usAqi: 80, dominant: 'o3', pm25Index: 40, pm10Index: null })).toBe(80);
    expect(currentUsIndex({ usAqi: 70, dominant: 'pm10', pm25Index: null, pm10Index: 70 })).toBe(70);
  });
});

describe('the one warning of a place on the list', () => {
  const calm = { codes: [1, 2], feelsLike: [20, 22], gusts: [20, 25], rain: [0, 0.4] };
  it('names the gravest of the next hours and stays silent when there is none', () => {
    expect(gravestAhead(calm)).toBeNull();
    expect(gravestAhead({ ...calm, feelsLike: [36, 38] })?.title).toBe('Heat stress risk');
    expect(gravestAhead({ ...calm, feelsLike: [36, 42], codes: [95, 1] })).toEqual({ level: 'warning', title: 'Thunderstorms expected' });
    expect(gravestAhead({ ...calm, gusts: [80, 20], rain: [9, 0] })?.title).toBe('Damaging gusts');
    expect(gravestAhead({ ...calm, rain: [9, 0] })).toEqual({ level: 'watch', title: 'Heavy rain' });
  });

  it('says nothing about hours it does not know', () => {
    expect(gravestAhead({ codes: [], feelsLike: [], gusts: [], rain: [] })).toBeNull();
  });
});

describe('the name of an official warning', () => {
  const named = (event: string) => warningName({ event, language: 'en' } as OfficialWarning);
  it('is in the reader’s language for the plain dangers, and the agency’s own for the rest', () => {
    expect(named('Snow')).toEqual({ text: 'Snow', lang: 'en' });
    inLanguage('ru', ru, () => {
      expect(named('Snow')).toEqual({ text: ru.cond.snow, lang: 'ru' });
      expect(named('Strong gale').lang).toBe('ru');
      expect(named('Coastal Flood Advisory')).toEqual({ text: 'Coastal Flood Advisory', lang: 'en' });
    });
  });
});
