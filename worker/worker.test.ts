import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectCloudflareStores, jsonStore, resetMemoryStores, type KvNamespace } from '../server/blobs.ts';
import { CRONS as CONFIG_CRONS, workerConfig } from '../scripts/worker-config.mjs';
import { CRONS, createWorker, type WorkerEnv } from './app.ts';
import { SECURITY_HEADERS } from './headers.ts';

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

  it('gives the static files the same security headers as the Worker’s answers', () => {
    const file = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(file).toContain(`  ${name}: ${value}`);
  });
});
