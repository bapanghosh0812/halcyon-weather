import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchRadarFrames, satelliteFrames } from './radar.ts';

afterEach(() => vi.unstubAllGlobals());

const answer = (body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => Response.json(body)));

describe('radar pictures', () => {
  it('are listed oldest first, on the known host only', async () => {
    answer({ host: 'https://evil.example', radar: { past: [{ time: 200, path: '/v2/radar/bb' }, { time: 100, path: '/v2/radar/aa' }, { time: 300, path: '//evil/x' }] } });
    const frames = await fetchRadarFrames();
    expect(frames.map((f) => f.time)).toEqual([100, 200]);
    expect(frames[0]!.tile(6, 47, 28)).toBe('https://tilecache.rainviewer.com/v2/radar/aa/256/6/47/28/2/1_1.png');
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
