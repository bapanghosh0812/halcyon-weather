import { afterEach, describe, expect, it, vi } from 'vitest';
import { DAILY_BATCH, INDEXNOW_KEY, dailyUrls, submitIndexNow } from './indexnow.ts';
import { readFileSync } from 'node:fs';

describe('IndexNow', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('serves the key at the site root, as the protocol requires', () => {
    expect(readFileSync(new URL(`../public/${INDEXNOW_KEY}.txt`, import.meta.url), 'utf8').trim()).toBe(INDEXNOW_KEY);
  });

  it('announces every page once, in modest daily batches, then stops', () => {
    const paths = Array.from({ length: 7_000 }, (_, i) => `/p/${i}`);
    const seen: string[] = [];
    for (let day = 100; day < 110; day++) {
      const urls = dailyUrls('https://halcyonweather.com', paths, day, DAILY_BATCH, 100);
      expect(urls.length).toBeLessThanOrEqual(DAILY_BATCH);
      seen.push(...urls);
    }
    expect(seen[0]).toBe('https://halcyonweather.com/p/0');
    expect(new Set(seen).size).toBe(7_000);
    expect(seen.length).toBe(7_000);
    expect(dailyUrls('https://halcyonweather.com', paths, 99, DAILY_BATCH, 100)).toEqual([]);
  });

  it('posts the list with the key and its location', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await submitIndexNow('https://halcyonweather.com', ['https://halcyonweather.com/hi']);
    expect(result).toEqual({ sent: 1, failed: 0, statuses: [202] });
    const body = JSON.parse(String((fetchMock.mock.calls as unknown as [string, RequestInit][])[0]?.[1].body));
    expect(body).toEqual({ host: 'halcyonweather.com', key: INDEXNOW_KEY, keyLocation: `https://halcyonweather.com/${INDEXNOW_KEY}.txt`, urlList: ['https://halcyonweather.com/hi'] });
  });
});
