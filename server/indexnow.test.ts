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

  it('sends a daily share of every page, India’s moving faster, one request a day', () => {
    const groups = { india: Array.from({ length: 7_000 }, (_, i) => `/in/${i}`), world: Array.from({ length: 35_000 }, (_, i) => `/w/${i}`) };
    const seen = new Set<string>();
    for (let day = 0; day < 5; day++) {
      const urls = dailyUrls('https://halcyonweather.com', groups, day);
      expect(urls.length).toBeLessThanOrEqual(DAILY_BATCH);
      expect(urls.filter((u) => u.includes('/w/')).length).toBe(7_000);
      expect(urls.filter((u) => u.includes('/in/')).length).toBeLessThanOrEqual(3_000);
      for (const u of urls) seen.add(u);
    }
    // India's 7,000 pages all go out within three days; the day after starts again at the top.
    for (let i = 0; i < 7_000; i++) expect(seen.has(`https://halcyonweather.com/in/${i}`)).toBe(true);
    expect(dailyUrls('https://halcyonweather.com', groups, 3)[0]).toBe('https://halcyonweather.com/in/0');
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
