import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectCloudflareStores, jsonStore, resetMemoryStores } from '../server/blobs.ts';
import { fakeD1, fakeKv } from '../server/fakes.ts';
import { resolveProvider } from '../server/providers/index.ts';
import { CRONS as CONFIG_CRONS, RATE_LIMITS, statusFile, workerConfig } from '../scripts/worker-config.mjs';
import { CRONS, createWorker, placeKey, type RateLimiter, type WorkerEnv } from './app.ts';
import { SECURITY_HEADERS } from './headers.ts';

const SITE = 'https://halcyonweather.com';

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
  it('leaves the app’s own files to the static assets, with the security headers on everything it answers', async () => {
    const worker = createWorker();
    const res = await worker.fetch(new Request(`${SITE}/about/`), env(), ctx);
    expect(await res.text()).toBe('asset /about/');
    const missing = await worker.fetch(new Request(`${SITE}/api/nothing`), env(), ctx);
    expect(missing.status).toBe(404);
    for (const name of Object.keys(SECURITY_HEADERS)) expect(missing.headers.get(name), name).toBe(SECURITY_HEADERS[name]);
  });

  it('accepts usage counts only by POST', async () => {
    const worker = createWorker();
    const res = await worker.fetch(new Request(`${SITE}/api/pulse`), env(), ctx);
    expect(res.status).toBe(405);
  });
});

const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const post = (path: string, body: unknown, ip = '203.0.113.7') =>
  new Request(`${SITE}${path}`, { method: 'POST', headers: { origin: SITE, 'content-type': 'application/json', 'user-agent': UA, 'cf-connecting-ip': ip }, body: JSON.stringify(body) });
const visit = { kind: 'open', version: '2.0.0', surface: 'browser', platform: 'android', lang: 'en', alerts: false };

describe('limits per connection', () => {
  /** Counts like Cloudflare's binding does. */
  function limiter(limit: number): RateLimiter & { keys: string[] } {
    const keys: string[] = [];
    return { keys, limit: async ({ key }) => ({ success: keys.push(key) <= limit }) };
  }

  it('answers 429 before any other work once a connection is over its limit', async () => {
    const kv = fakeKv();
    const all = { RL_READ: limiter(1), RL_WRITE: limiter(1), RL_REPORT: limiter(1), RL_AI: limiter(1) };
    const at = { ...env(), STORE: kv, ...all };
    const worker = createWorker();
    globalThis.fetch = vi.fn(async () => Response.json([]));
    const reads = [await worker.fetch(new Request(`${SITE}/api/notify`), at, ctx), await worker.fetch(new Request(`${SITE}/api/station?lat=1&lon=1`), at, ctx)];
    expect(reads.map((r) => r.status)).toEqual([200, 429]);
    expect(reads[1]?.headers.get('retry-after')).toBe('60');
    expect(await reads[1]?.json()).toMatchObject({ error: { code: 'rate_limited' } });
    expect(globalThis.fetch).not.toHaveBeenCalled();

    expect((await worker.fetch(post('/api/pulse', visit), at, ctx)).status).toBe(204);
    const written = kv.ops.put;
    expect((await worker.fetch(post('/api/crash', { ...visit, where: 'error', message: 'Boom' }), at, ctx)).status).toBe(429);
    expect(kv.ops.put).toBe(written);
    await worker.fetch(post('/api/ai', {}, '2001:db8:1:2::5'), at, ctx);
    await worker.fetch(post('/api/report', {}), at, ctx);
    expect([all.RL_WRITE.keys, all.RL_AI.keys, all.RL_REPORT.keys]).toEqual([['/api/pulse|203.0.113.7', '/api/crash|203.0.113.7'], ['/api/ai|2001:db8:1:2::/64'], ['/api/report|203.0.113.7']]);
    // An address that does not exist costs nothing at all.
    expect((await worker.fetch(new Request(`${SITE}/api/nothing`), at, ctx)).status).toBe(404);
  });

  it('lets requests through when the limiter itself fails', async () => {
    const broken: RateLimiter = {
      limit: async () => {
        throw new Error('unavailable');
      },
    };
    expect((await createWorker().fetch(new Request(`${SITE}/api/notify`), { ...env(), RL_READ: broken }, ctx)).status).toBe(200);
  });
});

describe('the city of a connection', () => {
  const where = async (cf?: Record<string, unknown>, method = 'GET') => {
    const request = new Request(`${SITE}/api/where`, { method });
    if (cf) Object.defineProperty(request, 'cf', { value: cf });
    return createWorker().fetch(request, env(), ctx);
  };

  it('is told to that visitor only, about as exact as a postcode', async () => {
    const response = await where({ city: 'Kolkata', region: 'West Bengal', country: 'IN', latitude: '22.56263', longitude: '88.36304' });
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ place: { name: 'Kolkata', region: 'West Bengal', countryCode: 'IN', latitude: 22.56, longitude: 88.36 } });
  });

  it('is null when Cloudflare does not know it', async () => {
    for (const cf of [undefined, {}, { country: 'T1' }, { city: 'X', latitude: 'a', longitude: '1' }]) expect(await (await where(cf)).json()).toEqual({ place: null });
    expect((await where({}, 'POST')).status).toBe(405);
  });
});

describe('the edge cache', () => {
  const key = (query: string, perDegree = 100, extra = {}) => placeKey(new URL(`${SITE}/api/station?${query}`), perDegree, extra);

  it('files a place under one address, whatever else is typed', () => {
    const one = `${SITE}/api/station?lat=22.57&lon=88.36`;
    for (const query of ['lat=22.57&lon=88.36', 'lon=88.36&lat=22.57&x=1', 'lat=22.5700&lon=88.3601', 'lat=22.57&lon=88.36&lang=hi&monitors=2']) expect(key(query), query).toBe(one);
    expect(key('lat=22.57&lon=88.36', 4, { lang: 'hi' })).toBe(`${SITE}/api/station?lat=22.50&lon=88.25&lang=hi`);
    for (const query of ['', 'lat=1', 'lat=&lon=', 'lat=x&lon=1', 'lat=91&lon=1', 'lat=1&lon=181', 'lat=Infinity&lon=0']) expect(key(query), query).toBeNull();
  });

  it('asks the weather services once per place and keeps the browser’s own cache time', async () => {
    const cache = new Map<string, Response>();
    vi.stubGlobal('caches', {
      default: {
        match: async (request: Request) => cache.get(request.url)?.clone(),
        put: async (request: Request, response: Response) => {
          const stored = new Response(response.body, response);
          stored.headers.set('age', '400');
          cache.set(request.url, stored);
        },
      },
    });
    try {
      const upstream = vi.fn(async () => Response.json([]));
      globalThis.fetch = upstream;
      const worker = createWorker();
      const at = env();
      const pending: Promise<unknown>[] = [];
      const get = async (path: string) => {
        const response = await worker.fetch(new Request(`${SITE}${path}`), at, { waitUntil: (p) => pending.push(p) });
        await Promise.all(pending);
        return response;
      };
      const first = await get('/api/station?lat=48.85&lon=2.35');
      const asked = upstream.mock.calls.length;
      const again = await get('/api/station?lat=48.85&lon=2.35');
      expect(again.headers.get('cache-control')).toBe(first.headers.get('cache-control'));
      expect(again.headers.get('cache-control')).toBe('public, max-age=300');
      expect([again.headers.get('x-browser-cache'), again.headers.get('age')]).toEqual([null, null]);
      for (let i = 0; i < 20; i++) await get(`/api/station?lat=48.85&lon=2.35&x=${i}`);
      expect(upstream).toHaveBeenCalledTimes(asked);

      // The list of monitors is another answer; the rain reports are the same in every language.
      expect(await (await get('/api/station?lat=48.85&lon=2.35&monitors=1')).json()).toHaveProperty('monitors');
      await get('/api/rain?lat=48.85&lon=2.35');
      const size = cache.size;
      await get('/api/rain?lat=48.86&lon=2.3&lang=zz');
      expect(cache.size).toBe(size);
      await get('/api/rain?lat=48.86&lon=2.3&lang=hi');
      expect(cache.size).toBe(size);

      expect((await get('/api/station')).status).toBe(400);
      expect((await get('/api/rain?lat=1')).status).toBe(400);
      expect(cache.size).toBe(size);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('visits', () => {
  it('cost one row in the database however often one connection sends them, and nothing in KV', async () => {
    const kv = fakeKv();
    const db = fakeD1();
    const worker = createWorker();
    for (let i = 0; i < 100; i++) await worker.fetch(post('/api/pulse', { ...visit, lang: `a${String.fromCharCode(97 + (i % 26))}` }), { ...env(), STORE: kv, DB: db }, ctx);
    expect(db.rows('halcyon-usage').map((row) => row.key.split('/')[0])).toEqual(['salt', 'v']);
    expect(kv.ops).toEqual({ get: 0, put: 0, delete: 0, list: 0 });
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

  it('starts the Worker for the API only, never for anything a crawler reads', () => {
    const { assets: files, workers_dev, preview_urls } = workerConfig() as { assets: { run_worker_first: string[]; not_found_handling: string }; workers_dev: boolean; preview_urls: boolean };
    expect(files.run_worker_first.filter((pattern) => !pattern.startsWith('!'))).toEqual(['/api/*']);
    for (const pattern of ['!/weather*', '!/aqi*', '!/sitemap*', '!/robots.txt']) expect(files.run_worker_first).toContain(pattern);
    expect(files.not_found_handling).toBe('404-page');
    // Requests on other addresses would get around the firewall rules of the site's own domain.
    expect([workers_dev, preview_urls]).toEqual([false, false]);
  });

  it('binds the database only once it has an id', () => {
    expect(workerConfig({ d1: '' })).not.toHaveProperty('d1_databases');
    expect(workerConfig({ d1: 'abc' })).toMatchObject({ d1_databases: [{ binding: 'DB', database_name: 'halcyon', database_id: 'abc' }] });
  });

  it('limits every API and never logs who asked about which place', () => {
    expect(RATE_LIMITS.map((l) => l.name).sort()).toEqual(['RL_AI', 'RL_READ', 'RL_REPORT', 'RL_WRITE']);
    expect(new Set(RATE_LIMITS.map((l) => l.namespace_id)).size).toBe(RATE_LIMITS.length);
    expect(workerConfig()).toMatchObject({ ratelimits: RATE_LIMITS, observability: { redact_query_string: true, logs: { enabled: true, invocation_logs: false } } });
  });

  it('writes a status file with no key but the public one', () => {
    const keys = { GROQ_API_KEY: 'gsk_secret', SMTP_USER: 'a@b.example', SMTP_PASS: 'mail-secret', VAPID_PUBLIC_KEY: ' BPublic ', VAPID_PRIVATE_KEY: 'push-secret' };
    expect(statusFile(keys)).toEqual({ ai: true, report: true, notify: true, vapidPublicKey: 'BPublic' });
    expect(JSON.stringify(statusFile(keys))).not.toMatch(/secret/);
    expect(statusFile({ SMTP_USER: 'a@b.example', SMTP_PASS: 'x', VAPID_PUBLIC_KEY: 'B' })).toEqual({ ai: false, report: true, notify: false });
    // No keys here says nothing about the Worker's own: the app asks the API instead.
    expect(statusFile({ SITE_URL: SITE, AI_PROVIDER: 'groq' })).toBeNull();
    for (const env of [{ AI_API_KEY: 'gsk_x' }, { AI_API_KEY: 'AIzax' }, { AI_API_KEY: 'unknown' }, { GEMINI_API_KEY: 'x' }, { ANTHROPIC_API_KEY: ' ' }]) {
      expect(statusFile(env)?.ai ?? false, JSON.stringify(env)).toBe(resolveProvider(env) !== null);
    }
  });

  it('gives the static files the same security headers as the Worker’s answers', () => {
    const file = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(file).toContain(`  ${name}: ${value}`);
  });
});
