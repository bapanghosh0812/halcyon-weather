import { afterEach, describe, expect, it, vi } from 'vitest';
import { between, codeOf, dbzOf, fetchRadarFrames, mmOf, nearestWet, radarCode, satelliteFrames, satelliteRain, SNOW_BIT } from './radar.ts';

afterEach(() => vi.unstubAllGlobals());

const answer = (body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => Response.json(body)));

describe('radar pictures', () => {
  it('are listed oldest first, on the known host only', async () => {
    answer({ host: 'https://evil.example', radar: { past: [{ time: 200, path: '/v2/radar/bb' }, { time: 100, path: '/v2/radar/aa' }, { time: 300, path: '//evil/x' }] } });
    const frames = await fetchRadarFrames();
    expect(frames.map((f) => f.time)).toEqual([100, 200]);
    expect(frames[0]!.tile(6, 47, 28)).toBe('https://tilecache.rainviewer.com/v2/radar/aa/512/6/47/28/2/1_1.png');
  });

  it('are simply missing when the service sends something else', async () => {
    answer({ hello: 'world' });
    expect(await fetchRadarFrames()).toEqual([]);
  });
});

describe('satellite rain', () => {
  const now = Date.UTC(2026, 11, 31, 6, 7) / 1000;

  it('comes from the satellite that sees the place, two hours back', () => {
    const cairo = satelliteFrames(30, 31, now);
    expect(cairo).toHaveLength(13);
    expect(cairo[12]!.time).toBe(Date.UTC(2026, 11, 31, 5, 30) / 1000);
    const url = new URL(cairo[0]!.tile(1, 1, 0));
    expect(url.searchParams.get('layers')).toBe('mtg_fd:h40b');
    expect(url.searchParams.get('bbox')).toBe('0.00,0.00,20037508.34,20037508.34');
    expect(url.searchParams.get('time')).toBe('2026-12-31T03:30:00Z');
    expect(new URL(satelliteFrames(25, 67, now)[0]!.tile(3, 5, 3)).searchParams.get('layers')).toBe('msg_iodc:h63');
  });

  it('is empty where these satellites do not look', () => {
    expect(satelliteFrames(40, -120, now)).toEqual([]);
    expect(satelliteFrames(70, 20, now)).toEqual([]);
  });
});

describe('reading rain out of the pictures', () => {
  it('knows the published colours of the radar scale', () => {
    expect(radarCode(0, 0, 0, 0)).toBe(0);
    expect(radarCode(0, 163, 224, 255)).toBe(codeOf(20));
    expect(radarCode(255, 238, 0, 255)).toBe(codeOf(35));
    expect(radarCode(191, 255, 255, 255)).toBe(codeOf(10) | SNOW_BIT);
    // A colour that a browser has blurred by a step or two is still the same strength.
    expect(radarCode(1, 161, 226, 255)).toBe(codeOf(20));
  });

  it('turns strength into millimetres and back', () => {
    expect(mmOf(0)).toBe(0);
    expect(mmOf(codeOf(23))).toBeCloseTo(1, 1);
    expect(mmOf(codeOf(39))).toBeCloseTo(10, 0);
    expect(dbzOf(1)).toBeCloseTo(23, 1);
    expect(mmOf(codeOf(39) | SNOW_BIT)).toBe(mmOf(codeOf(39)));
  });

  it('reads the satellite legend', () => {
    expect(satelliteRain(216)).toBe(1);
    expect(satelliteRain(164)).toBe(5);
    expect(satelliteRain(171.5)).toBeCloseTo(4);
    expect(satelliteRain(10)).toBe(50);
  });

  it('finds the nearest rain, and takes a lone pixel for something else', () => {
    const size = 64;
    const codes = new Uint8Array(size * size);
    const put = (x: number, y: number) => (codes[y * size + x] = codeOf(30));
    put(33, 32);
    expect(nearestWet(codes, size, { x: 32, y: 32 }, 40)).toBeNull();
    for (const [x, y] of [[50, 32], [51, 32], [50, 33], [51, 33]] as const) put(x, y);
    expect(nearestWet(codes, size, { x: 32, y: 32 }, 40)).toEqual({ x: 50.5, y: 32.5 });
    expect(nearestWet(codes, size, { x: 32, y: 32 }, 10)).toBeNull();
  });

  it('measures over the round earth, across the date line too', () => {
    const { distanceKm, bearing } = between({ latitude: 0, longitude: 179.5 }, { latitude: 0, longitude: -179.5 });
    expect(distanceKm).toBeCloseTo(111.2, 0);
    expect(bearing).toBeCloseTo(90);
  });
});
