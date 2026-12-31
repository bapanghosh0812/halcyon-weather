import { afterEach, describe, expect, it, vi } from 'vitest';

/** The browser's session history: a list of entries, with Back answered a moment later, as in a real browser. */
async function openApp(entries: unknown[] = [null]) {
  const listeners: ((event: { state: unknown }) => void)[] = [];
  const history = {
    entries: [...entries],
    index: entries.length - 1,
    left: false,
    get state() {
      return this.entries[this.index];
    },
    pushState(state: unknown) {
      this.entries = [...this.entries.slice(0, this.index + 1), state];
      this.index += 1;
    },
    replaceState(state: unknown) {
      this.entries[this.index] = state;
    },
    go(steps: number) {
      const to = this.index + steps;
      if (to < 0) this.left = true;
      if (to < 0 || to >= this.entries.length) return;
      queueMicrotask(() => {
        this.index = to;
        listeners.forEach((listener) => listener({ state: this.state }));
      });
    },
  };
  vi.stubGlobal('window', { history, location: { pathname: '/' } });
  vi.resetModules();
  const { startHistory, useNav } = await import('./nav.ts');
  listeners.push((event) => useNav.getState().syncWithHistory(event.state));
  startHistory();
  const settle = () => new Promise((resolve) => setTimeout(resolve, 2));
  return {
    history,
    nav: () => useNav.getState(),
    settle,
    /** The phone's Back button. */
    back: async () => {
      history.go(-1);
      await settle();
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Back and the X button', () => {
  it('work on the first tap after a reload on another tab', async () => {
    const { nav, settle, back } = await openApp([null, { halcyon: true, depth: 1 }]);
    nav().openSheet({ kind: 'help' });
    nav().closeSheet();
    await settle();
    expect(nav().sheets).toEqual([]);
    nav().setTab('settings');
    await back();
    expect(nav().tab).toBe('today');
  });

  it('close the top sheet first, then return to Today', async () => {
    const { nav, back } = await openApp();
    nav().setTab('settings');
    nav().openSheet({ kind: 'help' });
    nav().openSheet({ kind: 'glossary' });
    await back();
    expect(nav().sheets).toEqual([{ kind: 'help' }]);
    await back();
    expect([nav().sheets.length, nav().tab]).toEqual([0, 'settings']);
    await back();
    expect(nav().tab).toBe('today');
  });

  it('never leave the app when X is tapped twice quickly', async () => {
    const { nav, settle, history } = await openApp();
    nav().openSheet({ kind: 'help' });
    nav().closeSheet();
    nav().closeSheet();
    await settle();
    expect([nav().sheets.length, history.index, history.left]).toEqual([0, 0, false]);
  });

  it('keep working after the browser’s Forward button', async () => {
    const { nav, settle, back, history } = await openApp();
    nav().setTab('settings');
    await back();
    history.go(1);
    await settle();
    await settle();
    expect([nav().tab, history.index]).toEqual(['today', 0]);
    nav().openSheet({ kind: 'help' });
    nav().closeSheet();
    await settle();
    expect(nav().sheets).toEqual([]);
  });

  it('do not lock the screen when the browser never answers', async () => {
    const { nav, history } = await openApp();
    vi.useFakeTimers();
    nav().openSheet({ kind: 'help' });
    history.go = () => undefined;
    nav().closeSheet();
    vi.advanceTimersByTime(1000);
    expect(nav().sheets).toEqual([]);
    nav().setTab('places');
    expect(nav().tab).toBe('places');
  });
});

describe('quick taps', () => {
  it('open the tab tapped last', async () => {
    const { nav, settle } = await openApp();
    nav().setTab('places');
    nav().setTab('today');
    nav().setTab('forecast');
    await settle();
    expect(nav().tab).toBe('forecast');
  });

  it('open one sheet for two taps on the same card', async () => {
    const { nav } = await openApp();
    nav().openSheet({ kind: 'metric', metric: 'uv' });
    nav().openSheet({ kind: 'metric', metric: 'uv' });
    expect(nav().sheets).toHaveLength(1);
    nav().openSheet({ kind: 'metric', metric: 'wind' });
    expect(nav().sheets).toHaveLength(2);
  });

  it('leave a sheet for another tab in one go', async () => {
    const { nav, settle, history } = await openApp();
    nav().openSheet({ kind: 'metric', metric: 'uv' });
    nav().ask('How strong is the UV?');
    await settle();
    expect([nav().tab, nav().sheets.length, history.index]).toEqual(['assistant', 0, 1]);
  });
});

describe('the welcome', () => {
  it('goes one step back with Back, and stays in the app', async () => {
    const { nav, back, history } = await openApp();
    nav().nextWelcomeStep();
    nav().nextWelcomeStep();
    expect(nav().welcomeStep).toBe(2);
    await back();
    expect(nav().welcomeStep).toBe(1);
    await back();
    expect([nav().welcomeStep, history.left]).toEqual([0, false]);
  });

  it('leaves nothing behind when it is finished, even straight to another tab', async () => {
    const { nav, settle, history } = await openApp();
    nav().nextWelcomeStep();
    nav().nextWelcomeStep();
    nav().leaveWelcome();
    nav().setTab('places');
    await settle();
    expect([nav().welcomeStep, nav().tab, history.index, history.left]).toEqual([0, 'places', 1, false]);
  });

  it('closes a replay from Settings with Back, and returns to Settings', async () => {
    const { nav, back } = await openApp();
    nav().setTab('settings');
    nav().startTour();
    nav().nextWelcomeStep();
    await back();
    expect([nav().tour, nav().welcomeStep]).toEqual([true, 0]);
    await back();
    expect([nav().tour, nav().tab]).toEqual([false, 'settings']);
  });
});
