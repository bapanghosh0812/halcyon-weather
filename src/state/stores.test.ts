import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** The stores are read from storage when their file is loaded, so a "restart" loads them again. */
const disk = new Map<string, string>();
const session = new Map<string, string>();
const storage = (data: Map<string, string>) => ({
  getItem: (key: string) => data.get(key) ?? null,
  setItem: vi.fn((key: string, value: string) => void data.set(key, value)),
  removeItem: (key: string) => void data.delete(key),
});

beforeEach(() => {
  disk.clear();
  session.clear();
  vi.stubGlobal('window', { localStorage: storage(disk), sessionStorage: storage(session) });
  vi.resetModules();
});
afterEach(() => void vi.unstubAllGlobals());

const city = (id: string, name = id, region = 'West Bengal') => ({ id, name, region, country: 'India', countryCode: 'IN', latitude: 22, longitude: 88 });

describe('saved places', () => {
  const load = async () => {
    vi.resetModules();
    return import('./places.ts');
  };

  it('are never pushed out by links: with a full list, the linked place is only shown', async () => {
    const { usePlaces, selectActivePlace, MAX_SAVED_PLACES } = await load();
    usePlaces.getState().add(city('om:home', 'Home'));
    for (let i = 1; i < MAX_SAVED_PLACES; i++) usePlaces.getState().add(city(`om:${i}`));
    usePlaces.getState().add(city('ll:26.9,75.8', 'Jaipur'));
    expect(selectActivePlace(usePlaces.getState())?.name).toBe('Jaipur');
    expect(usePlaces.getState().saved.map((p) => p.name)).toContain('Home');
    expect(usePlaces.getState().saved).toHaveLength(MAX_SAVED_PLACES);

    const restarted = await load();
    expect(restarted.selectActivePlace(restarted.usePlaces.getState())?.name).toBe('Home');
  });

  it('make the guessed city of a first visit give way to the first real choice', async () => {
    const guess = city('near:22.57,88.36', 'Kolkata');
    const first = (await load()).usePlaces;
    first.getState().add(guess);
    first.getState().add(city('om:7', 'Durgapur'));
    expect(first.getState().saved.map((p) => p.name)).toEqual(['Durgapur']);

    disk.clear();
    const second = await load();
    second.usePlaces.getState().add(guess);
    second.usePlaces.getState().setGps(city('x', 'Salt Lake'));
    expect(second.selectActivePlace(second.usePlaces.getState())?.name).toBe('Salt Lake');
    expect(second.usePlaces.getState().saved).toEqual([]);

    disk.clear();
    const third = (await load()).usePlaces;
    third.getState().add(guess);
    third.getState().keepGuess();
    third.getState().add(city('om:7', 'Durgapur'));
    expect(third.getState().saved.map((p) => p.id)).toEqual(['ll:22.57,88.36', 'om:7']);
  });

  it('survive one place that cannot be read', async () => {
    const { usePlaces } = await load();
    usePlaces.getState().add(city('om:1', 'Home'));
    usePlaces.getState().add(city('osm:2', 'Long', 'R'.repeat(300)));
    const stored = JSON.parse(disk.get('halcyon.places') ?? '') as { state: { saved: { latitude: unknown }[] } };
    stored.state.saved.push({ ...city('om:3'), latitude: 'north' });
    disk.set('halcyon.places', JSON.stringify(stored));
    const { saved } = (await load()).usePlaces.getState();
    expect(saved.map((p) => p.name)).toEqual(['Home', 'Long']);
    expect(saved[1]?.region).toHaveLength(120);
  });
});

describe('the conversation', () => {
  it('is saved when an answer is complete, not while it is being written', async () => {
    const { useChat } = await import('./chat.ts');
    const writes = () => vi.mocked(window.localStorage.setItem).mock.calls.length;
    useChat.getState().append({ id: 'q', role: 'user', content: 'Rain today?', status: 'done', createdAt: 1 });
    const before = writes();
    useChat.getState().append({ id: 'a', role: 'assistant', content: '', status: 'streaming', createdAt: 2 });
    for (let i = 0; i < 50; i++) useChat.getState().update('a', { content: 'No'.repeat(i) });
    expect(writes()).toBe(before);
    useChat.getState().update('a', { content: 'No rain.', status: 'done' });
    expect(writes()).toBe(before + 1);
    expect(disk.get('halcyon.chat')).toContain('No rain.');
  });
});

describe('visits and offers', () => {
  const DAY = 24 * 60 * 60_000;
  const NOW = new Date(2026, 11, 31, 10).getTime();
  const load = async (sameTab = false) => {
    if (!sameTab) session.clear();
    vi.resetModules();
    return { ...(await import('./visit.ts')), ...(await import('./prefs.ts')) };
  };

  it('a first visit stays the first one through reloads', async () => {
    let app = await load();
    app.noteVisit(NOW);
    app.usePrefs.getState().completeOnboarding();
    expect([app.isReturning(), app.knownSinceEarlierDay(NOW)]).toEqual([false, false]);
    app = await load(true);
    app.noteVisit(NOW + 60_000);
    expect(app.isReturning()).toBe(false);
  });

  it('the second visit is a returning one, and the next day counts for the install offer', async () => {
    (await load()).noteVisit(NOW);
    let app = await load();
    app.noteVisit(NOW + 60 * 60_000);
    expect([app.isReturning(), app.knownSinceEarlierDay(NOW + 60 * 60_000)]).toEqual([true, false]);
    app = await load();
    app.noteVisit(NOW + DAY);
    expect(app.knownSinceEarlierDay(NOW + DAY)).toBe(true);
  });

  it('people from before visits were counted are no newcomers', async () => {
    (await load()).usePrefs.getState().completeOnboarding();
    const app = await load();
    app.noteVisit(NOW);
    expect([app.isReturning(), app.knownSinceEarlierDay(NOW)]).toEqual([true, true]);
  });

  it('one visit brings one offer', async () => {
    const app = await load();
    expect(app.takeOffer('alerts', NOW)).toBe(true);
    expect(app.takeOffer('install', NOW)).toBe(false);
    expect(app.takeOffer('alerts', NOW + 1000)).toBe(true);
    expect(app.takeOffer('install', NOW + DAY)).toBe(true);
  });

  it('closing the alerts card twice means never again, until alerts are switched on in Settings', async () => {
    const { usePrefs } = await load();
    usePrefs.getState().dismissAlertsOffer();
    expect(usePrefs.getState().alertsOptedOut).toBe(false);
    usePrefs.getState().dismissAlertsOffer();
    expect(usePrefs.getState().alertsOptedOut).toBe(true);
    usePrefs.getState().setAlertsOptedOut(false);
    expect(usePrefs.getState().alertsDismissed).toBe(0);
  });
});
