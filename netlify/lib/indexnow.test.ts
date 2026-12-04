import { afterEach, describe, expect, it, vi } from 'vitest';
import { INDEXNOW_KEY, releaseUrls, submitIndexNow } from './indexnow.ts';
import { readFileSync } from 'node:fs';

describe('IndexNow', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('serves the key at the site root, as the protocol requires', () => {
    expect(readFileSync(new URL(`../../public/${INDEXNOW_KEY}.txt`, import.meta.url), 'utf8').trim()).toBe(INDEXNOW_KEY);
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

  it('posts the list with the key and its location', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await submitIndexNow('https://halcyonweather.com', ['https://halcyonweather.com/hi']);
    expect(result).toEqual({ sent: 1, failed: 0, statuses: [202] });
    const body = JSON.parse(String((fetchMock.mock.calls as unknown as [string, RequestInit][])[0]?.[1].body));
    expect(body).toEqual({ host: 'halcyonweather.com', key: INDEXNOW_KEY, keyLocation: `https://halcyonweather.com/${INDEXNOW_KEY}.txt`, urlList: ['https://halcyonweather.com/hi'] });
  });
});
