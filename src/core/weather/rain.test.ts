import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  directionName,
  fetchRainGrid,
  GRID_SIZE,
  gridFor,
  outlookText,
  RAIN_STEPS,
  readOutlook,
  reportText,
  samplerFor,
  type RainGrid,
} from './rain.ts';

const KOLKATA = { latitude: 22.57, longitude: 88.36 };
const HOUR = 1_796_220_000;
const words = { distance: (m: number) => `${Math.round(m / 1000)} km`, hour: (t: number) => `${(t - HOUR) / 3600}h` };

/** A grid around Kolkata where `rainAt(step, row, col)` gives each point's millimetres. */
function makeGrid(rainAt: (step: number, row: number, col: number) => number, codeAt: (step: number, row: number, col: number) => number = () => 3): RainGrid {
  const frame = gridFor(KOLKATA.latitude, KOLKATA.longitude);
  const fields = (fn: (s: number, r: number, c: number) => number) =>
    Array.from({ length: RAIN_STEPS }, (_, s) => Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, i) => fn(s, Math.floor(i / GRID_SIZE), i % GRID_SIZE)));
  return {
    latitude: frame.latitude,
    longitude: frame.longitude,
    dLat: frame.dLat,
    dLon: frame.dLon,
    times: Array.from({ length: RAIN_STEPS }, (_, k) => HOUR + k * 3600),
    rain: fields(rainAt),
    codes: fields(codeAt),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('rain grid', () => {
  it('lays 81 points about 33 km apart, square on the ground, around a snapped centre', () => {
    const g = gridFor(22.57, 88.36);
    expect(g.points).toHaveLength(81);
    expect(g.latitude).toBe(22.6);
    expect(g.longitude).toBe(88.4);
    expect(g.points[0]).toEqual({ latitude: 21.4, longitude: Number((88.4 - 4 * g.dLon).toFixed(3)) });
    expect(g.points[80]!.latitude).toBe(23.8);
    // East–west spacing in km matches north–south spacing.
    expect(g.dLon * 111.32 * Math.cos((22.6 * Math.PI) / 180)).toBeCloseTo(0.3 * 111.32, 0);
  });

  it('wraps across the date line', () => {
    const g = gridFor(-17.8, 179.9);
    expect(Math.max(...g.points.map((p) => p.longitude))).toBeLessThanOrEqual(180);
    expect(Math.min(...g.points.map((p) => p.longitude))).toBeGreaterThanOrEqual(-180);
    expect(g.points.some((p) => p.longitude < 0)).toBe(true);
  });

  it('reads each hour’s rain from the value Open-Meteo labels at the end of that hour', async () => {
    const entry = (i: number) => ({
      latitude: 0,
      longitude: 0,
      hourly: {
        time: Array.from({ length: 15 }, (_, h) => HOUR + h * 3600),
        // At the end of hour h the label carries h + the point index / 100.
        precipitation: Array.from({ length: 15 }, (_, h) => h + i / 100),
        weather_code: Array.from({ length: 15 }, (_, h) => (h === 3 ? 95 : 61)),
      },
    });
    const body = Array.from({ length: 81 }, (_, i) => entry(i));
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const grid = await fetchRainGrid(22.57, 88.36, HOUR + 1200);
    expect(grid.times[0]).toBe(HOUR);
    expect(grid.rain[0]![0]).toBeCloseTo(1);
    expect(grid.rain[2]![5]).toBeCloseTo(3.05);
    expect(grid.codes[2]![0]).toBe(95);
    const url = new URL(String((fetchMock.mock.calls[0] as unknown[])[0]));
    expect(url.searchParams.get('latitude')!.split(',')).toHaveLength(81);
    expect(url.searchParams.get('hourly')).toBe('precipitation,weather_code');
  });

  it('refuses a grid with holes rather than drawing dry gaps', async () => {
    const body = [{ hourly: { time: [HOUR + 3600], precipitation: [1], weather_code: [61] } }];
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })));
    await expect(fetchRainGrid(22.57, 88.36, HOUR)).rejects.toThrow(/incomplete/);
  });
});

describe('reading the grid', () => {
  it('interpolates between points and knows where the grid ends', () => {
    const grid = makeGrid((_s, _r, c) => c);
    const sample = samplerFor(grid, { latitude: grid.latitude, longitude: grid.longitude });
    const field = grid.rain[0]!;
    const cellKm = grid.dLon * 111.32 * Math.cos((grid.latitude * Math.PI) / 180);
    expect(sample(field, 0, 0)).toBeCloseTo(4);
    expect(sample(field, cellKm / 2, 0)).toBeCloseTo(4.5);
    expect(sample(field, -cellKm * 4, 0)).toBeCloseTo(0);
    expect(sample(field, cellKm * 4.2, 0)).toBeNull();
  });

  it('sees rain coming from the west, says when it arrives and that it is moving closer', () => {
    // A band of rain three columns wide that moves one column east every hour, starting at the western edge.
    const grid = makeGrid((s, _r, c) => (c >= s && c <= s + 2 ? 2 : 0));
    const o = readOutlook(grid, { latitude: grid.latitude, longitude: grid.longitude });
    expect(o.startsStep).toBe(2);
    expect(o.here[0]).toBe(0);
    expect(o.nearest!.step).toBe(0);
    expect(directionName(o.nearest!.bearing)).toBe('west');
    expect(o.nearest!.distanceKm).toBeGreaterThanOrEqual(36);
    expect(o.nearest!.distanceKm).toBeLessThanOrEqual(44);
    expect(o.trend).toBe('closer');
    const text = outlookText(o, grid.times, words);
    expect(text.headline).toBe('Rain likely here from around 2h');
    expect(text.detail).toMatch(/^Right now the nearest rain is \d+ km to the west\.$/);
  });

  it('says when rain here eases off, and flags thunderstorms', () => {
    const grid = makeGrid((s) => (s < 4 ? 3 : 0), (s, r, c) => (s === 1 && r === 6 && c === 6 ? 95 : 61));
    const o = readOutlook(grid, KOLKATA);
    expect(o.startsStep).toBe(0);
    expect(o.stopsStep).toBe(4);
    expect(o.thunder).toMatchObject({ step: 1 });
    expect(directionName(o.thunder!.bearing)).toBe('northeast');
    const text = outlookText(o, grid.times, words);
    expect(text.headline).toBe('Rain is likely here now');
    expect(text.detail).toMatch(/^It should ease off around 4h\. Thunderstorms are possible \d+ km to the northeast around 1h\.$/);
  });

  it('trusts the radar over the models for right now', () => {
    const wet = makeGrid((step) => (step <= 1 ? 2 : 0));
    expect(readOutlook(wet, KOLKATA).startsStep).toBe(0);
    expect(readOutlook(wet, KOLKATA, undefined, false).startsStep).toBe(1);
    expect(readOutlook(makeGrid(() => 0), KOLKATA, undefined, true).startsStep).toBe(0);
  });

  it('notices rain that stays away, and a dry map', () => {
    const passing = readOutlook(makeGrid((s, r) => (s === 5 && r === 8 ? 4 : 0)), KOLKATA);
    expect(passing.startsStep).toBeNull();
    expect(passing.nearest).toMatchObject({ step: 5 });
    expect(directionName(passing.nearest!.bearing)).toBe('north');
    expect(outlookText(passing, makeGrid(() => 0).times, words)).toEqual({
      headline: 'No rain expected here in the next 12 hours',
      detail: expect.stringMatching(/^Rain may pass \d+ km to the north around 5h\.$/),
    });
    const dry = readOutlook(makeGrid(() => 0), KOLKATA);
    expect(dry).toMatchObject({ startsStep: null, nearest: null, thunder: null, heaviest: 0 });
    expect(outlookText(dry, makeGrid(() => 0).times, words).headline).toBe('No rain expected nearby');
  });
});

describe('airport reports in words', () => {
  it('names the weather the way people say it', () => {
    expect(reportText({ kind: 'rain', intensity: 'light', nearby: false })).toBe('Light rain');
    expect(reportText({ kind: 'thunder', intensity: 'heavy', nearby: false })).toBe('Heavy thunderstorm');
    expect(reportText({ kind: 'showers', intensity: null, nearby: true })).toBe('Showers nearby');
    expect(reportText({ kind: 'dry', intensity: null, nearby: false, code: 'BR' })).toBe('No rain, mist');
    expect(reportText({ kind: 'dry', intensity: null, nearby: false })).toBe('No rain');
  });
});
