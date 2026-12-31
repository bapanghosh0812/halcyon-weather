import { createElement, Suspense } from 'react';
import { renderToReadableStream } from 'react-dom/server.edge';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFailedParts, lazyRetry, loadWithRetry, PART_FAILED } from './lazyRetry.ts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('downloads on a weak connection', () => {
  it('are tried again after a moment', async () => {
    const load = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue('here');
    const result = loadWithRetry(load);
    await vi.advanceTimersByTimeAsync(1500);
    await expect(result).resolves.toBe('here');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('give up after the last try', async () => {
    const load = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const result = expect(loadWithRetry(load, [1500, 5000])).rejects.toThrow('Failed to fetch');
    await vi.advanceTimersByTimeAsync(6500);
    await result;
    expect(load).toHaveBeenCalledTimes(3);
  });
});

describe('a part of the app that did not download', () => {
  it('is reported under one name, and starts afresh once it may', async () => {
    vi.useRealTimers();
    let online = false;
    const load = vi.fn(async () => {
      if (!online) throw new TypeError('Failed to fetch dynamically imported module: /assets/SettingsScreen-x.js');
      return { default: ({ name }: { name: string }) => createElement('p', null, name) };
    });
    const Part = lazyRetry(load);
    const show = async () => {
      const errors: string[] = [];
      const stream = await renderToReadableStream(createElement(Suspense, { fallback: 'waiting' }, createElement(Part, { name: 'Settings' })), {
        onError: (error: unknown) => void errors.push((error as Error).message),
      });
      await stream.allReady;
      return { errors, html: await new Response(stream).text() };
    };

    expect((await show()).errors).toEqual([PART_FAILED]);
    online = true;
    // Without a fresh start it would fail for the rest of the session.
    expect((await show()).errors).toEqual([PART_FAILED]);
    forgetFailedParts();
    const { errors, html } = await show();
    expect(errors).toEqual([]);
    expect(html).toContain('<p>Settings</p>');
  }, 10_000);
});
