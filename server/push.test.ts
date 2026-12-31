import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyAlertState, type AlertData, type AlertState } from './alerts.ts';
import { connectCloudflareStores, jsonStore, resetMemoryStores } from './blobs.ts';
import { fakeD1, fakeKv } from './fakes.ts';
import { PUSH_STORE, handleNotifyRequest, isPushEndpoint, runAlerts, subscriptionKey, validKeys, type StoredSubscription } from './push.ts';
import { sendWebPush } from './webPush.ts';
import type * as WebPush from './webPush.ts';

vi.mock('./webPush.ts', async (original) => ({ ...(await original<typeof WebPush>()), sendWebPush: vi.fn(async () => 201) }));

const ORIGIN = 'https://halcyon.example';
const ENV = { VAPID_PUBLIC_KEY: 'BPublicKeyForTests', VAPID_PRIVATE_KEY: 'private-key-for-tests', URL: ORIGIN };
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc123';
// The browser's keys from RFC 8291's worked example.
const KEYS = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
const body = {
  subscription: { endpoint: ENDPOINT, keys: KEYS },
  place: { name: 'Durgapur', latitude: 23.5312, longitude: 87.3614, countryCode: 'IN' },
  prefs: { briefs: true, rain: true, severe: true, air: true },
  temperatureUnit: 'c' as const,
  aqiScale: 'auto' as const,
};

const request = (method: string, payload?: unknown, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/notify`, {
    method,
    headers: { origin, 'content-type': 'application/json' },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });

const send = vi.mocked(sendWebPush);

beforeEach(() => {
  resetMemoryStores();
  send.mockReset();
  send.mockResolvedValue(201);
});
afterEach(() => resetMemoryStores());

describe('push endpoints', () => {
  it('accepts only real browser push services', () => {
    expect(isPushEndpoint(ENDPOINT)).toBe(true);
    expect(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    expect(isPushEndpoint('https://web.push.apple.com/QAbc')).toBe(true);
    expect(isPushEndpoint('http://fcm.googleapis.com/fcm/send/x')).toBe(false);
    expect(isPushEndpoint('https://fcm.googleapis.com.evil.example/x')).toBe(false);
    expect(isPushEndpoint('https://169.254.169.254/latest/meta-data')).toBe(false);
  });

  it('accepts only keys a message can be encrypted for', () => {
    expect(validKeys(KEYS)).toBe(true);
    expect(validKeys({ ...KEYS, p256dh: 'A'.repeat(40) })).toBe(false);
    expect(validKeys({ ...KEYS, p256dh: `A${KEYS.p256dh.slice(1)}` })).toBe(false); // not an uncompressed point
    expect(validKeys({ ...KEYS, auth: 'b'.repeat(16) })).toBe(false);
    expect(validKeys({ ...KEYS, auth: '***not base64***' })).toBe(false);
  });
});

describe('/api/notify', () => {
  it('reports whether alerts are configured', async () => {
    expect(await (await handleNotifyRequest(new Request(`${ORIGIN}/api/notify`), { env: {} })).json()).toEqual({ enabled: false });
    expect(await (await handleNotifyRequest(new Request(`${ORIGIN}/api/notify`), { env: ENV })).json()).toEqual({ enabled: true, publicKey: 'BPublicKeyForTests' });
  });

  it('rejects other sites, non-push addresses and invented keys', async () => {
    expect((await handleNotifyRequest(request('POST', body, 'https://evil.example'), { env: ENV })).status).toBe(403);
    const bad = { ...body, subscription: { ...body.subscription, endpoint: 'https://attacker.example/collect' } };
    expect((await handleNotifyRequest(request('POST', bad), { env: ENV })).status).toBe(400);
    const junk = { ...body, subscription: { ...body.subscription, keys: { p256dh: 'A'.repeat(40), auth: 'b'.repeat(16) } } };
    expect((await handleNotifyRequest(request('POST', junk), { env: ENV })).status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it('stores a subscription with a rounded location and confirms it once', async () => {
    const store = jsonStore(PUSH_STORE);
    expect((await handleNotifyRequest(request('POST', body), { env: ENV, store })).status).toBe(200);
    const saved = await store.get<StoredSubscription>(subscriptionKey(ENDPOINT));
    expect(saved?.place).toMatchObject({ latitude: 23.53, longitude: 87.36 });
    expect(send).toHaveBeenCalledTimes(1);
    await handleNotifyRequest(request('POST', { ...body, temperatureUnit: 'f' }), { env: ENV, store });
    expect(send).toHaveBeenCalledTimes(1);
    expect((await store.get<StoredSubscription>(subscriptionKey(ENDPOINT)))?.temperatureUnit).toBe('f');
  });

  it('stores nothing the push service did not accept', async () => {
    const store = jsonStore(PUSH_STORE);
    send.mockRejectedValue(new TypeError('no such host'));
    expect((await handleNotifyRequest(request('POST', body), { env: ENV, store })).status).toBe(503);
    send.mockResolvedValue(410);
    expect((await handleNotifyRequest(request('POST', body), { env: ENV, store })).status).toBe(400);
    expect(await store.list()).toEqual([]);
  });

  it('writes only when something changed, and deletes only what is there', async () => {
    const kv = fakeKv();
    connectCloudflareStores(kv);
    await handleNotifyRequest(request('POST', body), { env: ENV });
    expect(kv.ops.put).toBe(1);
    expect((await handleNotifyRequest(request('POST', body), { env: ENV })).status).toBe(200);
    expect(kv.ops.put).toBe(1);
    for (let i = 0; i < 10; i++) expect((await handleNotifyRequest(request('DELETE', { endpoint: `https://example.com/${i}` }), { env: ENV })).status).toBe(200);
    expect(kv.ops.delete).toBe(0);
  });

  it('forgets a subscription when alerts are turned off', async () => {
    const store = jsonStore(PUSH_STORE);
    await handleNotifyRequest(request('POST', body), { env: ENV, store });
    expect((await handleNotifyRequest(request('DELETE', { endpoint: ENDPOINT }), { env: ENV, store })).status).toBe(200);
    expect(await store.get(subscriptionKey(ENDPOINT))).toBeNull();
  });
});

const midnight = Date.UTC(2026, 10, 27, 18, 30) / 1000;
const seven = midnight + 7 * 3600 + 300; // 7:05 AM in Kolkata: morning brief time
const hours = Array.from({ length: 48 }, (_, i) => midnight + i * 3600);
const quiet = (): AlertData => ({
  timezone: 'Asia/Kolkata',
  utcOffsetSeconds: 19_800,
  current: { temperature: 20, precipitation: 0, weatherCode: 0 },
  minutely: { time: [], precipitation: [] },
  hourly: { time: hours, temperature: hours.map(() => 22), apparent: hours.map(() => 22), precipProbability: hours.map(() => 0), precipitation: hours.map(() => 0), weatherCode: hours.map(() => 0), gusts: hours.map(() => 10) },
  daily: { time: [midnight, midnight + 86_400], max: [27, 28], min: [17, 18], precipProbabilityMax: [0, 0], weatherCode: [0, 0] },
  air: null,
  official: null,
});
const everywhere = (data: () => AlertData) => async (spots: unknown[]) => spots.map(data);

const subscriber = (i: number, state: Partial<AlertState> = {}): StoredSubscription => ({
  ...body,
  subscription: { endpoint: `https://fcm.googleapis.com/fcm/send/${i}`, keys: KEYS },
  place: { name: `Town ${i}`, latitude: 10 + i / 100, longitude: 77, countryCode: 'IN' },
  createdAt: 0,
  updatedAt: 0,
  state: { ...emptyAlertState(), ...state },
});

describe('scheduled run', () => {
  it('sends what the planner decides and removes expired subscriptions', async () => {
    const store = jsonStore(PUSH_STORE);
    await handleNotifyRequest(request('POST', body), { env: ENV, store });
    send.mockClear();
    const sent = await runAlerts(ENV, { store, now: seven, load: everywhere(quiet) });
    expect(sent).toMatchObject({ subscribers: 1, sent: 1, removed: 0 });
    expect(JSON.parse(String(send.mock.calls[0]?.[1]))).toMatchObject({ title: 'Today in Durgapur', tag: 'brief-morning' });

    send.mockResolvedValue(410);
    const nextDay = { ...quiet(), daily: { ...quiet().daily, time: [midnight + 86_400, midnight + 172_800] } };
    const gone = await runAlerts(ENV, { store, now: seven + 86_400, load: everywhere(() => nextDay) });
    expect(gone.removed).toBe(1);
    expect(await store.get(subscriptionKey(ENDPOINT))).toBeNull();
  });

  it('reaches everyone within the brief hour under the Free plan’s limits, each once', async () => {
    const db = fakeD1();
    connectCloudflareStores(fakeKv(), db);
    const store = jsonStore(PUSH_STORE);
    for (let i = 0; i < 120; i++) await store.set(`sub/${i}`, subscriber(i));
    const reached: string[] = [];
    let requests = 0;
    send.mockImplementation(async (target) => {
      if (++requests > 50) throw new Error('Too many subrequests.');
      reached.push(target.endpoint);
      return 201;
    });
    const load = async (spots: unknown[]) => {
      requests += 2;
      return spots.map(quiet);
    };
    for (let run = 0; run < 4; run++) {
      requests = 0;
      db.queries.length = 0;
      const summary = await runAlerts(ENV, { now: seven + run * 900, load });
      expect(requests).toBeLessThanOrEqual(45);
      expect(db.queries.length).toBeLessThanOrEqual(40);
      expect(summary.placesSkipped).toBe(20);
    }
    expect(reached).toHaveLength(120);
    expect(new Set(reached).size).toBe(120);
  });

  it('sends warnings before briefs when there is not enough room for all', async () => {
    const store = jsonStore(PUSH_STORE);
    for (let i = 0; i < 60; i++) await store.set(`sub/${i}`, subscriber(i));
    const storm = () => ({ ...quiet(), hourly: { ...quiet().hourly, weatherCode: hours.map(() => 95) } });
    // The last town in line has a storm coming.
    const summary = await runAlerts(ENV, { store, now: seven, load: async (spots) => spots.map((s) => (s.latitude > 10.585 ? storm() : quiet())) });
    expect(send.mock.calls.slice(0, 7).map(([target]) => target.endpoint)).toContain('https://fcm.googleapis.com/fcm/send/59');
    expect(send.mock.calls.filter(([, payload]) => JSON.parse(String(payload)).tag === 'severe')).toHaveLength(1);
    expect(summary.sent + summary.waiting).toBe(61);
    expect(summary.waiting).toBeGreaterThan(0);
  });

  it('never records an alert the push service refused, and gives up on a subscriber after 20 runs', async () => {
    const store = jsonStore(PUSH_STORE);
    await store.set('sub/ok', subscriber(1));
    await store.set('sub/bad', subscriber(2, { fails: 18 }));
    send.mockImplementation(async (target) => (target.endpoint.endsWith('/2') ? 500 : 201));
    expect(await runAlerts(ENV, { store, now: seven, load: everywhere(quiet) })).toMatchObject({ sent: 1, failed: 1, removed: 0 });
    expect((await store.get<StoredSubscription>('sub/bad'))?.state).toMatchObject({ briefDays: {}, fails: 19 });

    // Nothing got through at all: that is not this subscriber's fault.
    expect(await runAlerts(ENV, { store, now: seven + 900, load: everywhere(quiet) })).toMatchObject({ sent: 0, failed: 1, removed: 0 });
    expect((await store.get<StoredSubscription>('sub/bad'))?.state.fails).toBe(19);

    await store.set('sub/ok2', subscriber(3));
    expect(await runAlerts(ENV, { store, now: seven + 1800, load: everywhere(quiet) })).toMatchObject({ sent: 1, failed: 1, removed: 1 });
    expect(await store.get('sub/bad')).toBeNull();

    // One success starts the count again.
    await store.set('sub/back', subscriber(4, { fails: 7 }));
    await runAlerts(ENV, { store, now: seven + 2700, load: everywhere(quiet) });
    expect((await store.get<StoredSubscription>('sub/back'))?.state.fails).toBeUndefined();
  });

  it('respects a change made while it is running', async () => {
    const store = jsonStore(PUSH_STORE);
    await store.set('sub/off', subscriber(1));
    await store.set('sub/moved', subscriber(2));
    await runAlerts(ENV, {
      store,
      now: seven,
      load: async (spots) => {
        await store.delete('sub/off');
        await store.set('sub/moved', { ...subscriber(2), place: { name: 'New town', latitude: 1, longitude: 1 } });
        return spots.map(quiet);
      },
    });
    expect(await store.get('sub/off')).toBeNull();
    expect(await store.get('sub/moved')).toMatchObject({ place: { name: 'New town' }, state: { briefDays: { morning: '2026-11-28' } } });
  });

  it('skips places without a forecast and says how many', async () => {
    const store = jsonStore(PUSH_STORE);
    await store.set('sub/1', subscriber(1));
    await store.set('sub/2', subscriber(2));
    expect(await runAlerts(ENV, { store, now: seven, load: async (spots) => spots.map((_, i) => (i ? quiet() : null)) })).toMatchObject({ sent: 1, placesSkipped: 1 });
  });
});

describe('after the move from Workers KV to the database', () => {
  it('keeps every subscriber, and turning alerts off removes both copies', async () => {
    const kv = fakeKv();
    connectCloudflareStores(kv);
    await handleNotifyRequest(request('POST', body), { env: ENV });
    await jsonStore(PUSH_STORE).set('sub/other', subscriber(5));
    send.mockClear();

    connectCloudflareStores(kv, fakeD1());
    // Not copied yet: known all the same, so no second welcome message.
    await handleNotifyRequest(request('POST', { ...body, temperatureUnit: 'f' }), { env: ENV });
    expect(send).not.toHaveBeenCalled();
    expect(await runAlerts(ENV, { now: seven, load: everywhere(quiet) })).toMatchObject({ subscribers: 2, sent: 2 });

    await handleNotifyRequest(request('DELETE', { endpoint: ENDPOINT }), { env: ENV });
    expect(await jsonStore(PUSH_STORE).get(subscriptionKey(ENDPOINT))).toBeNull();
    expect([...kv.data.keys()]).toEqual([`${PUSH_STORE}/sub/other`]);
  });

  it('turning alerts off before the copy leaves nothing to copy', async () => {
    const kv = fakeKv();
    connectCloudflareStores(kv);
    await handleNotifyRequest(request('POST', body), { env: ENV });
    connectCloudflareStores(kv, fakeD1());
    await handleNotifyRequest(request('DELETE', { endpoint: ENDPOINT }), { env: ENV });
    expect(await runAlerts(ENV, { now: seven, load: everywhere(quiet) })).toMatchObject({ subscribers: 0 });
  });
});
