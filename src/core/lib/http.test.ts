import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getJson, RequestFailure, withTimeLimit } from './http.ts';

/** A connection that delivers the headers, or half the answer, and then nothing more, until the request is given up. */
const answers: Record<string, (signal: AbortSignal) => Promise<Response>> = {
  '/ok': async () => new Response('{"temperature":21}'),
  '/broken': async () => new Response('{"temperature":'),
  '/busy': async () => new Response('', { status: 503 }),
  '/silent': (signal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason as Error))),
  '/stalls': async (signal) =>
    new Response(
      new ReadableStream({
        start(body) {
          body.enqueue(new TextEncoder().encode('{"temperature":'));
          signal.addEventListener('abort', () => body.error(signal.reason));
        },
      }),
    ),
};
beforeEach(() => void vi.stubGlobal('fetch', (path: string, { signal }: { signal: AbortSignal }) => answers[path]?.(signal)));
afterEach(() => void vi.unstubAllGlobals());

const kindOf = (promise: Promise<unknown>) =>
  promise.then(
    () => 'answered',
    (error: unknown) => (error instanceof RequestFailure ? error.kind : String(error)),
  );

describe('getJson', () => {
  it('returns the answer', async () => {
    await expect(getJson('/ok')).resolves.toEqual({ temperature: 21 });
  });

  it('times out when no answer comes, and when the answer stops half-way', async () => {
    expect(await kindOf(getJson('/silent', { timeoutMs: 40 }))).toBe('timeout');
    expect(await kindOf(getJson('/stalls', { timeoutMs: 40 }))).toBe('timeout');
  });

  it('tells a cancelled request, a bad answer and a busy server apart', async () => {
    const controller = new AbortController();
    const cancelled = kindOf(getJson('/stalls', { signal: controller.signal, timeoutMs: 5000 }));
    setTimeout(() => controller.abort(), 20);
    expect(await cancelled).toBe('aborted');
    expect(await kindOf(getJson('/broken'))).toBe('invalid');
    expect(await kindOf(getJson('/busy'))).toBe('http');
  });
});

describe('withTimeLimit', () => {
  it('stops the work when the time is up, and leaves finished work alone', async () => {
    const never = (signal: AbortSignal) => new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason as Error)));
    await expect(withTimeLimit(30, never)).rejects.toThrow('Timed out');
    await expect(withTimeLimit(30, async () => 'done')).resolves.toBe('done');
  });
});
