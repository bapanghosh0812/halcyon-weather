import { describe, expect, it, vi } from 'vitest';
import source from '../../../public/push-sw.js?raw';

/** Runs the service worker's alert code with the given windows open, and taps a notification. */
async function tapAlert(openUrls: string[]) {
  const handlers = new Map<string, (event: unknown) => void>();
  const windows = openUrls.map((url) => ({ url, focus: vi.fn(async () => undefined), postMessage: vi.fn() }));
  const openWindow = vi.fn(async () => undefined);
  const self = {
    location: { origin: 'https://halcyonweather.com' },
    clients: { matchAll: async () => windows, openWindow },
    addEventListener: (type: string, handler: (event: unknown) => void) => void handlers.set(type, handler),
  };
  new Function('self', source)(self);
  let done: Promise<unknown> = Promise.resolve();
  handlers.get('notificationclick')?.({
    notification: { close: () => undefined, data: { url: '/?tab=today' } },
    waitUntil: (work: Promise<unknown>) => void (done = work),
  });
  await done;
  return { windows, openWindow };
}

describe('tapping an alert', () => {
  it('goes to the open app, not to a city page that is open too', async () => {
    const { windows, openWindow } = await tapAlert(['https://halcyonweather.com/weather/delhi', 'https://halcyonweather.com/']);
    expect(windows[0]?.focus).not.toHaveBeenCalled();
    expect(windows[1]?.focus).toHaveBeenCalled();
    expect(windows[1]?.postMessage).toHaveBeenCalledWith({ type: 'halcyon:open', search: '?tab=today' });
    expect(openWindow).not.toHaveBeenCalled();
  });

  it('opens the app when only a city page is open', async () => {
    const { windows, openWindow } = await tapAlert(['https://halcyonweather.com/weather/delhi']);
    expect(windows[0]?.focus).not.toHaveBeenCalled();
    expect(openWindow).toHaveBeenCalledWith('https://halcyonweather.com/?tab=today');
  });
});
