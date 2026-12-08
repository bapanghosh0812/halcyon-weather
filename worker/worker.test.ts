import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectCloudflareStores, jsonStore, resetMemoryStores, type KvNamespace } from '../server/blobs.ts';
import { handleWeatherPage } from '../server/weatherPages/handler.ts';
import { CRONS as CONFIG_CRONS, workerConfig } from '../scripts/worker-config.mjs';
import { CRONS, createWorker, isPagePath, type WorkerEnv } from './app.ts';
import { SECURITY_HEADERS } from './headers.ts';
import { PAGE_LANGS } from '../shared/langs.ts';

const SITE = 'https://halcyonweather.com';

/** Workers KV in memory, with the same list() paging. */
function fakeKv(): KvNamespace & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: async (key) => data.get(key) ?? null,
    put: async (key, value) => {
      data.set(key, value);
    },
    delete: async (key) => {
      data.delete(key);
    },
    list: async ({ prefix = '', cursor, limit = 2 }) => {
      const keys = [...data.keys()].filter((k) => k.startsWith(prefix)).sort();
      const start = cursor ? Number(cursor) : 0;
      const page = keys.slice(start, start + limit);
      const done = start + limit >= keys.length;
      return { keys: page.map((name) => ({ name })), list_complete: done, ...(done ? {} : { cursor: String(start + limit) }) };
    },
  };
}

const assets = { fetch: vi.fn(async (request: Request) => new Response(`asset ${new URL(request.url).pathname}`, { status: 200 })) };
const env = (): WorkerEnv => ({ ASSETS: assets, STORE: fakeKv(), SITE_URL: SITE });
const ctx = { waitUntil: () => undefined };
const original = globalThis.fetch;

beforeEach(() => {
  resetMemoryStores();
  assets.fetch.mockClear();
});

afterEach(() => {
  globalThis.fetch = original;
  resetMemoryStores();
});

describe('worker routing', () => {
  it('knows which addresses are weather pages', () => {
    for (const path of ['/weather', '/weather/kolkata', '/aqi/delhi', '/hi', '/hi/weather/kolkata', '/bn/aqi/kolkata', '/weather/heatwave/india']) expect(isPagePath(path), path).toBe(true);
    for (const path of ['/', '/about/', '/assets/index.js', '/api/station', '/xx/weather', '/en', '/history']) expect(isPagePath(path), path).toBe(false);
  });

  it('leaves the app’s own files to the static assets, with the security headers on everything it answers', async () => {
    const worker = createWorker(null);
    const res = await worker.fetch(new Request(`${SITE}/about/`), env(), ctx);
    expect(await res.text()).toBe('asset /about/');
    const missing = await worker.fetch(new Request(`${SITE}/api/nothing`), env(), ctx);
    expect(missing.status).toBe(404);
    for (const name of Object.keys(SECURITY_HEADERS)) expect(missing.headers.get(name), name).toBe(SECURITY_HEADERS[name]);
  });

  it('on the Free plan opens a city page’s place in the app', async () => {
    globalThis.fetch = vi.fn(async () =>
      Response.json({ results: [{ name: 'Kolkata', latitude: 22.5726, longitude: 88.3639, admin1: 'West Bengal', country: 'India', country_code: 'IN' }] }),
    ) as typeof fetch;
    const worker = createWorker(null);
    const res = await worker.fetch(new Request(`${SITE}/bn/weather/kolkata`), env(), ctx);
    expect(res.status).toBe(302);
    const target = new URL(res.headers.get('location')!, SITE);
    expect(target.pathname).toBe('/');
    expect(Object.fromEntries(target.searchParams)).toEqual({ lat: '22.5726', lon: '88.3639', name: 'Kolkata', region: 'West Bengal', country: 'India', cc: 'IN', lang: 'bn' });
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    const landing = await worker.fetch(new Request(`${SITE}/hi`), env(), ctx);
    expect(landing.headers.get('location')).toBe('/?lang=hi');
  });

  it('on the Free plan keeps search engines to the pages that exist', async () => {
    const worker = createWorker(null);
    const robots = await (await worker.fetch(new Request(`${SITE}/robots.txt`), env(), ctx)).text();
    expect(robots).toContain('Disallow: /weather');
    expect(robots).toContain('Disallow: /*/aqi');
    expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    const sitemap = await (await worker.fetch(new Request(`${SITE}/sitemap.xml`), env(), ctx)).text();
    expect(sitemap).toContain(`<loc>${SITE}/</loc>`);
    expect(sitemap).not.toContain('/weather');
  });

  it('with the full build renders the weather pages and leaves robots.txt to the static file', async () => {
    const worker = createWorker(handleWeatherPage);
    const res = await worker.fetch(new Request(`${SITE}/weather?utm=x`), env(), ctx);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('<h1>');
    expect(res.headers.has('cdn-cache-control')).toBe(false);
    // The pages bring their own Content-Security-Policy; the rest of the policy is added.
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    await worker.fetch(new Request(`${SITE}/robots.txt`), env(), ctx);
    expect(assets.fetch).toHaveBeenCalledTimes(1);
  });

  it('accepts usage counts only by POST', async () => {
    const worker = createWorker(null);
    const res = await worker.fetch(new Request(`${SITE}/api/pulse`), env(), ctx);
    expect(res.status).toBe(405);
  });
});

describe('cloudflare stores', () => {
  it('keeps each store’s keys apart in KV and lists them page by page', async () => {
    const kv = fakeKv();
    connectCloudflareStores(kv);
    const usage = jsonStore('usage');
    const push = jsonStore('push');
    await usage.set('day/1', { n: 1 });
    await usage.set('day/2', { n: 2 });
    await usage.set('day/3', { n: 3 });
    await push.set('sub/a', { ok: true });
    expect(await usage.get('day/2')).toEqual({ n: 2 });
    expect((await usage.list('day/')).sort()).toEqual(['day/1', 'day/2', 'day/3']);
    expect(await push.list()).toEqual(['sub/a']);
    expect(await usage.setIfNew('day/1', { n: 9 })).toBe(false);
    expect(await usage.setIfNew('day/4', { n: 4 })).toBe(true);
    await usage.delete('day/1');
    expect(await usage.get('day/1')).toBeNull();
    expect([...kv.data.keys()].every((k) => k.startsWith('usage/') || k.startsWith('push/'))).toBe(true);
  });
});

describe('deploy configuration', () => {
  it('schedules exactly the jobs the Worker runs', () => {
    expect(CONFIG_CRONS).toEqual(Object.values(CRONS));
    expect(CONFIG_CRONS.length).toBeLessThanOrEqual(5); // the Free plan's limit per account
  });

  it('sends every API and page address to the Worker first, in both builds', () => {
    for (const build of ['full', 'free'] as const) {
      const config = workerConfig(build) as { main: string; assets: { run_worker_first: string[] } };
      expect(config.main).toBe(`worker/${build}.ts`);
      for (const pattern of ['/api/*', '/weather/*', '/aqi/*', '/sitemap.xml', ...PAGE_LANGS.flatMap((l) => [`/${l}`, `/${l}/*`])]) expect(config.assets.run_worker_first, pattern).toContain(pattern);
    }
  });

  it('gives the static files the same security headers as the Worker’s answers', () => {
    const file = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(file).toContain(`  ${name}: ${value}`);
  });
});
