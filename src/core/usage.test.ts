import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserOptsOut, detectPlatform, detectSurface, firstFrame, isNoise } from './usage.ts';

describe('anonymous usage helpers', () => {
  it('names the platform from the browser string', () => {
    expect(detectPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile Safari/537.36')).toBe('android');
    expect(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1')).toBe('ios');
    expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 5)).toBe('ios');
    expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 0)).toBe('mac');
    expect(detectPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0')).toBe('windows');
    expect(detectPlatform('Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/131.0')).toBe('chromeos');
    expect(detectPlatform('Mozilla/5.0 (X11; Linux x86_64) Firefox/133.0')).toBe('linux');
  });

  it('tells the Play Store app, the installed app and a browser tab apart', () => {
    expect(detectSurface('android-app://com.halcyonweather.app/', true)).toBe('play');
    expect(detectSurface('', true)).toBe('installed');
    expect(detectSurface('https://www.google.com/', false)).toBe('browser');
  });

  it('respects Global Privacy Control and Do Not Track', () => {
    expect(browserOptsOut({ globalPrivacyControl: true })).toBe(true);
    expect(browserOptsOut({ doNotTrack: '1' })).toBe(true);
    expect(browserOptsOut({ doNotTrack: '0' })).toBe(false);
    expect(browserOptsOut({})).toBe(false);
  });

  it('ignores errors that are not Halcyon’s to fix', () => {
    expect(isNoise('Script error.')).toBe(true);
    expect(isNoise('TypeError: Failed to fetch')).toBe(true);
    expect(isNoise('ResizeObserver loop completed with undelivered notifications.')).toBe(true);
    expect(isNoise('TypeError: x is undefined', 'chrome-extension://abc/content.js')).toBe(true);
    expect(isNoise('TypeError: Cannot read properties of undefined (reading "temperature")')).toBe(false);
  });

  it('keeps only the first frame inside Halcyon’s own code', () => {
    const stack = 'TypeError: boom\n    at f (https://halcyonweather.com/assets/index-Ab12Cd34.js:12:345)\n    at g (https://halcyonweather.com/assets/react-XyZ.js:1:2)';
    expect(firstFrame(stack)).toBe('index-Ab12Cd34.js:12:345');
    expect(firstFrame('Error: x\n    at <anonymous>:1:1')).toBeUndefined();
  });
});

describe('the daily signal', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.resetModules();
  });

  /** One launch of the app: a fresh copy of the module on a device with this storage. */
  async function launch(storage: Map<string, string>, ok = true) {
    const fetch = vi.fn(async () => new Response(null, { status: ok ? 204 : 503 }));
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Linux; Android 14)', language: 'hi-IN', maxTouchPoints: 5 });
    vi.stubGlobal('document', { referrer: '' });
    vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => void storage.set(key, value) });
    vi.stubGlobal('__APP_VERSION__', '2.0.0');
    vi.stubGlobal('fetch', fetch);
    vi.resetModules();
    const { sendPulse } = await import('./usage.ts');
    sendPulse('open');
    sendPulse('open');
    await new Promise((resolve) => setTimeout(resolve, 0));
    return { sent: fetch.mock.calls.length, sendPulse };
  }

  it('is sent once a day per device, however often the app is opened', async () => {
    const storage = new Map<string, string>();
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 31, 6), toFake: ['Date'] });
    expect((await launch(storage)).sent).toBe(1);
    for (let i = 0; i < 4; i++) expect((await launch(storage)).sent).toBe(0);
    vi.setSystemTime(Date.UTC(2026, 11, 31, 18, 31)); // past midnight in India
    expect((await launch(storage)).sent).toBe(1);
  });

  it('is sent again at the next launch when the server did not take it', async () => {
    const storage = new Map<string, string>();
    expect((await launch(storage, false)).sent).toBe(1);
    expect(storage.size).toBe(0);
    expect((await launch(storage)).sent).toBe(1);
  });
});
