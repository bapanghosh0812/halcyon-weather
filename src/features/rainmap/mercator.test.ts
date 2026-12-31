import { describe, expect, it } from 'vitest';
import { cellOf, cellsIn } from '@shared/map-cells.ts';
import { fromWorld, kmPerPixel, MAX_ZOOM, pan, tilesFor, toScreen, toWorld, zoomAt, type View } from './mercator.ts';

const kolkata: View = { latitude: 22.57, longitude: 88.36, zoom: 7 };

describe('map projection', () => {
  it('goes to the map and back', () => {
    for (const [lat, lon] of [[22.57, 88.36], [-33.9, 151.2], [64.1, -21.9], [0, 179.9]] as const) {
      const p = toWorld(lat, lon, 8);
      const back = fromWorld(p.x, p.y, 8);
      expect(back.latitude).toBeCloseTo(lat, 6);
      expect(back.longitude).toBeCloseTo(lon, 6);
    }
  });

  it('keeps the point under the finger in place while zooming', () => {
    const dhaka = toScreen(kolkata, 400, 400, 23.81, 90.41);
    const closer = zoomAt(kolkata, 8.3, dhaka.x - 200, dhaka.y - 200);
    const after = toScreen(closer, 400, 400, 23.81, 90.41);
    expect(after.x).toBeCloseTo(dhaka.x, 3);
    expect(after.y).toBeCloseTo(dhaka.y, 3);
    expect(zoomAt(kolkata, 20).zoom).toBe(MAX_ZOOM);
  });

  it('moves with the finger, across the date line too', () => {
    const moved = pan(kolkata, 50, -30);
    expect(toScreen(moved, 400, 400, kolkata.latitude, kolkata.longitude).x).toBeCloseTo(250, 3);
    const fiji = pan({ latitude: -17, longitude: 179.5, zoom: 6 }, -200, 0);
    expect(fiji.longitude).toBeLessThan(0);
    expect(toScreen(fiji, 400, 400, -17, 179.5).x).toBeCloseTo(0, 1);
  });

  it('covers the whole view with tiles, never finer than the source has', () => {
    const tiles = tilesFor({ ...kolkata, zoom: 9 }, 400, 300, 7);
    expect(tiles.every((t) => t.z === 7)).toBe(true);
    expect(Math.min(...tiles.map((t) => t.left))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((t) => t.left + t.size))).toBeGreaterThanOrEqual(400);
    const edge = tilesFor({ latitude: 0, longitude: 179.9, zoom: 3 }, 800, 400, 7);
    expect(edge.every((t) => t.x >= 0 && t.x < 8)).toBe(true);
    expect(kmPerPixel(kolkata)).toBeCloseTo(1.13, 1);
  });

  it('finds the files with the towns in view', () => {
    expect(cellOf(22.57, 88.36)).toBe('26_11');
    expect(cellsIn(18, 85, 27, 92).sort()).toEqual(['26_10', '26_11', '27_10', '27_11']);
    expect(cellsIn(-20, 175, -10.1, 185)).toContain('0_7');
  });
});
