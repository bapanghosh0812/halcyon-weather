import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

/** The small scripts in public/ that the weather, contact and other pages load as they are. */
const source = (name: string) => readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf8');
const PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

describe('page-pulse.js', () => {
  /** Opens a page and scrolls it; answers the requests it sent. */
  async function open(nav: Record<string, unknown> = {}, saved: Record<string, string> = {}) {
    const storage = new Map(Object.entries(saved));
    const listeners: Record<string, () => void> = {};
    const fetch = vi.fn(async (_url: string, _init: { body: string }) => ({ ok: true }));
    runInNewContext(source('page-pulse.js'), {
      navigator: { userAgent: PHONE, maxTouchPoints: 5, ...nav },
      localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => void storage.set(key, value) },
      document: { visibilityState: 'visible', documentElement: { lang: 'hi' }, addEventListener: () => undefined, removeEventListener: () => undefined },
      addEventListener: (type: string, listener: () => void) => void (listeners[type] = listener),
      removeEventListener: () => undefined,
      setInterval: () => 0,
      clearInterval: () => undefined,
      Date,
      JSON,
      fetch,
    });
    listeners.scroll?.();
    await Promise.resolve();
    await Promise.resolve();
    return { fetch, storage };
  }

  it('counts a person once a day', async () => {
    const { fetch, storage } = await open();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0]?.[1].body ?? '')).toMatchObject({ kind: 'open', surface: 'page', platform: 'android', lang: 'hi' });
    expect((await open({}, Object.fromEntries(storage))).fetch).not.toHaveBeenCalled();
  });

  it('sends nothing for anyone who asked not to be counted', async () => {
    expect((await open({ globalPrivacyControl: true })).fetch).not.toHaveBeenCalled();
    expect((await open({ doNotTrack: '1' })).fetch).not.toHaveBeenCalled();
    expect((await open({}, { 'halcyon.prefs': JSON.stringify({ state: { usageStats: false } }) })).fetch).not.toHaveBeenCalled();
    expect((await open({}, { 'halcyon.prefs': JSON.stringify({ state: { usageStats: true } }) })).fetch).toHaveBeenCalledTimes(1);
    expect((await open({}, { 'halcyon.prefs': '{broken' })).fetch).toHaveBeenCalledTimes(1);
  });
});

describe('contact.js', () => {
  async function submit(status: number, answer: unknown) {
    let onSubmit: (event: { preventDefault(): void }) => void = () => undefined;
    const field = (value: string) => ({ value, focus: () => undefined });
    const button = { disabled: false };
    const form = {
      topic: field('bug'),
      message: field('The map does not load.'),
      email: field('someone@example.com'),
      name: field(''),
      website: field(''),
      reset: () => undefined,
      querySelector: () => button,
      addEventListener: (_type: string, listener: typeof onSubmit) => void (onSubmit = listener),
    };
    const line = { textContent: '', className: '' };
    const fetch = async () => ({ ok: status < 400, status, json: async () => answer });
    runInNewContext(source('contact.js'), { document: { getElementById: (id: string) => (id === 'contact' ? form : line) }, window: { fetch }, navigator: { language: 'en' }, fetch, Date, JSON, Math });
    onSubmit({ preventDefault: () => undefined });
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    return line.textContent;
  }

  it('says why when the daily limit is reached', async () => {
    const text = await submit(429, { error: { code: 'rate_limited', message: 'You have already sent a few reports today. We will reply to those first.' } });
    expect(text).toContain('already sent a few reports today');
    expect(text).not.toContain('in a minute');
  });

  it('keeps the general message for other failures', async () => {
    expect(await submit(502, { error: { message: 'Internal wording.' } })).toContain('try again in a minute');
    expect(await submit(200, { ok: true, ticket: 'HAL-1' })).toContain('reference HAL-1');
  });
});
