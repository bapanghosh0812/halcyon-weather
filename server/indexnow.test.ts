import { afterEach, describe, expect, it, vi } from 'vitest';
import { DAILY_BATCH, INDEXNOW_KEY, dailyUrls, releaseUrls, submitIndexNow } from './indexnow.ts';
import { readFileSync } from 'node:fs';

describe('IndexNow', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('serves the key at the site root, as the protocol requires', () => {
    expect(readFileSync(new URL(`../public/${INDEXNOW_KEY}.txt`, import.meta.url), 'utf8').trim()).toBe(INDEXNOW_KEY);
  });

  it('announces front pages, site pages and the biggest cities, each once', () => {
    const urls = releaseUrls('https://halcyonweather.com/');
    expect(urls).toContain('https://halcyonweather.com/');
    expect(urls).toContain('https://halcyonweather.com/hi');
    expect(urls).toContain('https://halcyonweather.com/contact');
    expect(urls).toContain('https://halcyonweather.com/weather');
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls.length).toBeLessThan(10_000);
  });

  it('announces every page once, India first, in modest daily batches, then stops', () => {
    const groups = { india: Array.from({ length: 7_000 }, (_, i) => `/in/${i}`), world: Array.from({ length: 8_000 }, (_, i) => `/w/${i}`) };
    const seen: string[] = [];
    for (let day = 100; day < 110; day++) {
      const urls = dailyUrls('https://halcyonweather.com', groups, day, DAILY_BATCH, 100);
      expect(urls.length).toBeLessThanOrEqual(DAILY_BATCH);
      seen.push(...urls);
    }
    expect(seen[0]).toBe('https://halcyonweather.com/in/0');
    expect(seen.length).toBe(15_000);
    expect(new Set(seen).size).toBe(15_000);
    expect(dailyUrls('https://halcyonweather.com', groups, 99, DAILY_BATCH, 100)).toEqual([]);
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
