import { describe, expect, it } from 'vitest';
import { codeOf, SNOW_BIT, worldAt } from '@/core/weather/radar.ts';
import { GRID_SIZE, gridFor, type RainGrid } from '@/core/weather/rain.ts';
import { atTime } from './airGrid.ts';
import { latitudeAt, lookup, mosaic, RAIN_RAMP, rainField, rainLevel, rainOfLevel, rampColor, regionFor } from './field.ts';
import { nameIn } from './mapStyle.ts';
import { circle, kmPerPixelAt, ranges, reachOf, ringsFor, zoomFor } from './range.ts';
import { stopsOf } from './stops.ts';

describe('strength as one byte', () => {
  it('keeps rain within a few percent and dry ground dry', () => {
    expect(rainLevel(0)).toBe(0);
    for (const mm of [0.2, 1, 5, 20, 60]) expect(rainOfLevel(rainLevel(mm)) / mm).toBeCloseTo(1, 1);
  });

  it('gives no colour to what does not reach the ground', () => {
    const colours = lookup('rain');
    expect(colours[3]).toBe(0);
    expect(colours[rainLevel(0.05) * 4 + 3]).toBe(0);
    expect(colours[rainLevel(1) * 4 + 3]).toBeGreaterThan(150);
    expect(rampColor(RAIN_RAMP, 1000)).toEqual(RAIN_RAMP[RAIN_RAMP.length - 1]![1]);
  });
});

describe('tiles for a view', () => {
  it('cover it, at the zoom that exists, four across at most', () => {
    const { x, y } = worldAt(23.52, 87.31);
    const near = regionFor({ west: x - 0.0004, north: y - 0.0004, east: x + 0.0004, south: y + 0.0004 }, 10, 7);
    expect(near.z).toBe(7);
    expect(near.cols * near.rows).toBeLessThanOrEqual(4);
    const world = regionFor({ west: -0.2, north: 0, east: 1.2, south: 1 }, 6, 7);
    expect(world.cols).toBeLessThanOrEqual(4);
    expect(world.x0).toBeLessThan(0);
  });

  it('join into one field, with snow kept apart', () => {
    const tile = new Uint8Array(4).fill(codeOf(20));
    tile[3] = codeOf(20) | SNOW_BIT;
    const field = mosaic('k', { z: 1, x0: 0, y0: 0, cols: 2, rows: 1 }, 2, (x) => (x === 1 ? tile : null));
    expect([field.width, field.height, field.west, field.east, field.south]).toEqual([4, 2, 0, 1, 0.5]);
    expect(field.data[0]).toBe(0);
    expect(field.data[4]).toBe(codeOf(20) * 3);
    expect(field.data[5]).toBe(0);
    expect(field.data[(4 + 3) * 2 + 1]).toBe(codeOf(20) * 3);
  });
});

describe('forecast fields', () => {
  it('put the north at the top', () => {
    const { points: _points, ...shape } = gridFor(50, 10);
    const rain = Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, i) => (i >= GRID_SIZE * (GRID_SIZE - 1) ? 5 : 0));
    const grid: RainGrid = { ...shape, times: [0], rain: [rain], codes: [rain.map(() => 61)] };
    const field = rainField('k', grid, rain.map(() => 0), 0);
    expect(field.data[field.width]).toBeGreaterThan(rainLevel(3));
    expect(field.data[(field.height - 1) * field.width * 2]).toBe(0);
    expect(latitudeAt(field.north)).toBeCloseTo(50 + 4 * shape.dLat, 5);
  });

  it('blend the hours of temperature and wind', () => {
    expect(atTime([0, 3600], [[10], [20]], 900)).toEqual([12.5]);
    expect(atTime([0, 3600], [[10], [20]], 9999)).toEqual([20]);
  });
});

describe('distances on the map', () => {
  it('opens about 30 km wide on a phone', () => {
    const zoom = zoomFor(10, 23.5, 335, 340);
    expect(kmPerPixelAt(23.5, zoom) * 335).toBeGreaterThan(25);
    expect(kmPerPixelAt(23.5, zoom) * 335).toBeLessThan(32);
    expect(reachOf(23.5, zoom, 335, 340)).toBeCloseTo(10);
  });

  it('draws two to four round rings at every scale', () => {
    for (let km = 3; km < 1200; km *= 1.3) expect([2, 3, 4]).toContain(ringsFor(km, false).length);
    expect(ringsFor(ranges(true, 'mi')[0]!.km, true)).toContain(5);
  });

  it('keeps a ring round on the ground', () => {
    const line = circle(60, 10, 100);
    expect(line[0]![1]).toBeCloseTo(60 + 100 / 111.2, 1);
    expect(line[0]).toEqual(line[line.length - 1]!.map((v) => expect.closeTo(v, 6)));
  });
});

describe('names and times', () => {
  it('prefer the language of the app, then letters its reader knows', () => {
    expect(nameIn('hi')).toEqual(['coalesce', ['get', 'name:hi'], ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']]);
    expect(nameIn('de')).toHaveLength(4);
  });

  it('put the forecast after the last picture', () => {
    const frame = (time: number) => ({ time, kind: 'radar' as const, maxZoom: 7, size: 512, tile: () => '' });
    const { stops, now } = stopsOf([frame(1000), frame(1600)], [0, 3600, 7200]);
    expect(stops.map((s) => s.time)).toEqual([1000, 1600, 3600, 7200]);
    expect([now, stops[2]!.step]).toEqual([1, 1]);
    expect(stopsOf([], [0, 3600]).now).toBe(0);
  });
});
