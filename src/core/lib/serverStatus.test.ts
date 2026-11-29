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
    expect(STATUS_QUERY.refetchInterval({ state: { status: 'error' } })).toBe(60_000);
    expect(STATUS_QUERY.refetchInterval({ state: { status: 'success' } })).toBe(false);
  });
});
