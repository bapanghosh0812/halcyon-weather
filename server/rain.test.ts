import { describe, expect, it } from 'vitest';
import { rainResponseSchema } from '../shared/rain-contract.ts';
import { safeParse } from '../shared/schema.ts';
import { CITIES } from '../shared/cities.ts';
import { nearbyLabels, readReports, readWeather } from './rain.ts';

const NOW = 1_796_000_000;

describe('airport present weather', () => {
  it('reads rain, showers, drizzle and their intensity', () => {
    expect(readWeather('-RA BR')).toEqual({ kind: 'rain', intensity: 'light', nearby: false });
    expect(readWeather('+RA')).toEqual({ kind: 'rain', intensity: 'heavy', nearby: false });
    expect(readWeather('SHRA')).toEqual({ kind: 'showers', intensity: 'moderate', nearby: false });
    expect(readWeather('-DZ')).toEqual({ kind: 'drizzle', intensity: 'light', nearby: false });
    expect(readWeather('FZRA')).toEqual({ kind: 'rain', intensity: 'moderate', nearby: false });
  });

  it('puts thunder, hail and snow above plain rain', () => {
    expect(readWeather('+TSRA')).toEqual({ kind: 'thunder', intensity: 'heavy', nearby: false });
    expect(readWeather('TS')).toEqual({ kind: 'thunder', intensity: null, nearby: false });
    expect(readWeather('-RA VCTS')).toEqual({ kind: 'thunder', intensity: null, nearby: true });
    expect(readWeather('-SHSN')).toEqual({ kind: 'snow', intensity: 'light', nearby: false });
    expect(readWeather('RASN')).toEqual({ kind: 'snow', intensity: 'moderate', nearby: false });
    expect(readWeather('SHGS')).toEqual({ kind: 'hail', intensity: 'moderate', nearby: false });
  });

  it('marks weather only in the vicinity, and prefers weather over the station', () => {
    expect(readWeather('VCSH')).toEqual({ kind: 'showers', intensity: null, nearby: true });
    expect(readWeather('VCSH SHRA')).toEqual({ kind: 'showers', intensity: 'moderate', nearby: false });
  });

  it('calls mist, haze, fog and no code at all dry', () => {
    for (const code of ['BR', 'HZ', 'FG', 'BCFG FU', 'NSW', '', undefined, 42]) {
      expect(readWeather(code)).toEqual({ kind: 'dry', intensity: null, nearby: false });
    }
  });
});

describe('rain reports', () => {
  const metar = (patch: Record<string, unknown>) => ({ icaoId: 'VECC', name: 'Kolkata/Netaji Subhas, WB, IN', lat: 22.65, lon: 88.45, obsTime: NOW - 600, ...patch });

  it('keeps the newest report per airport, nearest first, and drops old ones', () => {
    const reports = readReports(
      [
        metar({ obsTime: NOW - 2400, wxString: 'RA' }),
        metar({ wxString: '-RA BR' }),
        metar({ icaoId: 'VEAN', name: 'Durgapur', lat: 23.62, lon: 87.24, wxString: '' }),
        metar({ icaoId: 'VEBS', name: 'Bhubaneswar', lat: 20.25, lon: 85.82, obsTime: NOW - 7200 }),
        metar({ icaoId: 'VEGT', name: 'Guwahati', lat: 26.1, lon: 91.59, obsTime: NOW + 3600 }),
        { icaoId: 'BAD', lat: 'x' },
        null,
      ],
      22.57,
      88.36,
      NOW,
    );
    expect(reports.map((r) => r.id)).toEqual(['VECC', 'VEAN']);
    expect(reports[0]).toEqual({
      id: 'VECC',
      name: 'Kolkata/Netaji Subhas',
      latitude: 22.65,
      longitude: 88.45,
      observedAt: NOW - 600,
      kind: 'rain',
      intensity: 'light',
      nearby: false,
      code: '-RA BR',
    });
    expect(reports[1]).toMatchObject({ kind: 'dry', intensity: null });
    expect(reports[1]).not.toHaveProperty('code');
    expect(readReports({ error: 'bad' }, 0, 0, NOW)).toEqual([]);
  });

  it('labels the biggest towns inside the map, and nothing outside it', () => {
    const places = [
      { name: 'Kolkata', latitude: 22.57, longitude: 88.36, population: 4_500_000 },
      { name: 'Howrah', latitude: 22.59, longitude: 88.31, population: 1_000_000 },
      { name: 'Durgapur', latitude: 23.52, longitude: 87.31, population: 520_000 },
      { name: 'Patna', latitude: 25.59, longitude: 85.14, population: 1_700_000 },
    ];
    expect(nearbyLabels(22.57, 88.36, places).map((l) => l.name)).toEqual(['Kolkata', 'Howrah', 'Durgapur']);
  });

  it('answers in the shape the app checks', () => {
    const body = { live: true, reports: readReports([metar({ wxString: '+TSRA' })], 22.57, 88.36, NOW), labels: nearbyLabels(22.57, 88.36, CITIES) };
    expect(safeParse(rainResponseSchema, body).ok).toBe(true);
    expect(body.labels.length).toBeGreaterThan(0);
  });
});
