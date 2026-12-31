import { afterEach, describe, expect, it, vi } from 'vitest';
import { readStatus, StatusUnavailable, STATUS_QUERY } from './serverStatus.ts';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('server status checks', () => {
  it('returns real answers, including "switched off"', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ enabled: false })));
    expect(await readStatus('/api/notify')).toEqual({ enabled: false });
    vi.stubGlobal('fetch', vi.fn(async () => json({ enabled: true, publicKey: 'B123' })));
    expect(await readStatus('/api/notify')).toEqual({ enabled: true, publicKey: 'B123' });
  });

  it('never mistakes an unreachable server for a feature that is off', async () => {
    const cases: (() => Promise<Response>)[] = [
      async () => {
        throw new TypeError('Failed to fetch'); // offline, or redirected to another address
      },
      async () => json({ error: 'boom' }, 502),
      async () => new Response('<!doctype html><title>Halcyon</title>', { status: 200, headers: { 'content-type': 'text/html' } }),
      async () => new Response('{not json', { status: 200, headers: { 'content-type': 'application/json' } }),
      async () => json({ something: 'else' }),
    ];
    for (const reply of cases) {
      vi.stubGlobal('fetch', vi.fn(reply));
      await expect(readStatus('/api/ai')).rejects.toBeInstanceOf(StatusUnavailable);
    }
  });

  it('reads what the deploy wrote, without starting the server', async () => {
    const asked: string[] = [];
    const file = { ai: true, report: false, notify: true, vapidPublicKey: 'B123' };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (asked.push(url), json(file))));
    expect(await Promise.all([readStatus('/api/ai'), readStatus('/api/report'), readStatus('/api/notify')])).toEqual([{ enabled: true }, { enabled: false }, { enabled: true, publicKey: 'B123' }]);
    expect(asked).toEqual(['/status.json']);
    vi.stubGlobal('fetch', vi.fn(async () => json({ ai: false, report: false, notify: false })));
    expect(await readStatus('/api/notify')).toEqual({ enabled: false });
  });

  it('asks the API where the file is missing or is not the file', async () => {
    const missing: (() => Response)[] = [
      () => new Response('<!doctype html><title>Not found</title>', { status: 404, headers: { 'content-type': 'text/html' } }),
      () => new Response('<!doctype html><title>Halcyon</title>', { headers: { 'content-type': 'text/html' } }),
      () => new Response('{broken', { headers: { 'content-type': 'application/json' } }),
      () => json({ something: 'else' }),
      () => json({ ai: true, report: true, notify: true }), // no key to subscribe with
    ];
    for (const file of missing) {
      vi.stubGlobal('fetch', vi.fn(async (url: string) => (url === '/status.json' ? file() : json({ enabled: true, publicKey: 'FromApi' }))));
      expect(await readStatus('/api/notify')).toEqual({ enabled: true, publicKey: 'FromApi' });
    }
  });

  it('does not ask twice while offline', async () => {
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    vi.stubGlobal('fetch', offline);
    await expect(readStatus('/api/ai')).rejects.toBeInstanceOf(StatusUnavailable);
    expect(offline).toHaveBeenCalledTimes(1);
  });

  it('lets a cancelled check stay cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('aborted', 'AbortError');
      }),
    );
    await expect(readStatus('/api/ai', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('re-checks "off" within a minute but trusts "on" for an hour', () => {
    expect(STATUS_QUERY.staleTime({ state: { data: { enabled: true } } })).toBe(60 * 60_000);
    expect(STATUS_QUERY.staleTime({ state: { data: { enabled: false } } })).toBe(60_000);
    expect(STATUS_QUERY.staleTime({ state: { data: undefined } })).toBe(60_000);
    expect(STATUS_QUERY.refetchInterval({ state: { status: 'success', errorUpdateCount: 3 } })).toBe(false);
  });

  it('asks less and less often while the server cannot be reached', () => {
    const minutes = [1, 2, 3, 4, 5, 50].map((errorUpdateCount) => Number(STATUS_QUERY.refetchInterval({ state: { status: 'error', errorUpdateCount } })) / 60_000);
    expect(minutes).toEqual([2, 4, 8, 16, 30, 30]);
    expect(STATUS_QUERY.retry).toBe(1);
  });
});
