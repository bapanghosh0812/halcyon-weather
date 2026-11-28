import { beforeEach, describe, expect, it, vi } from 'vitest';
import webpush from 'web-push';
import type { AlertData } from './alerts.ts';
import { jsonStore, resetMemoryStores } from './blobs.ts';
import { PUSH_STORE, handleNotifyRequest, isPushEndpoint, runAlerts, subscriptionKey, type StoredSubscription } from './push.ts';

vi.mock('web-push', () => ({ default: { sendNotification: vi.fn(async () => ({ statusCode: 201 })) } }));

const ORIGIN = 'https://halcyon.example';
const ENV = { VAPID_PUBLIC_KEY: 'BPublicKeyForTests', VAPID_PRIVATE_KEY: 'private-key-for-tests', URL: ORIGIN };
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc123';
const body = {
  subscription: { endpoint: ENDPOINT, keys: { p256dh: 'B'.repeat(40), auth: 'a'.repeat(16) } },
  place: { name: 'Durgapur', latitude: 23.5312, longitude: 87.3614, countryCode: 'IN' },
  prefs: { briefs: true, rain: true, severe: true, air: true },
  temperatureUnit: 'c',
  aqiScale: 'auto',
};

const request = (method: string, payload?: unknown, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/notify`, {
    method,
    headers: { origin, 'content-type': 'application/json' },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });

const send = vi.mocked(webpush.sendNotification);

beforeEach(() => {
  resetMemoryStores();
  send.mockReset();
  send.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
});

describe('push endpoints', () => {
  it('accepts only real browser push services', () => {
    expect(isPushEndpoint(ENDPOINT)).toBe(true);
    expect(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    expect(isPushEndpoint('https://web.push.apple.com/QAbc')).toBe(true);
    expect(isPushEndpoint('http://fcm.googleapis.com/fcm/send/x')).toBe(false);
    expect(isPushEndpoint('https://fcm.googleapis.com.evil.example/x')).toBe(false);
    expect(isPushEndpoint('https://169.254.169.254/latest/meta-data')).toBe(false);
  });
});

describe('/api/notify', () => {
  it('reports whether alerts are configured', async () => {
    expect(await (await handleNotifyRequest(new Request(`${ORIGIN}/api/notify`), { env: {} })).json()).toEqual({ enabled: false });
    expect(await (await handleNotifyRequest(new Request(`${ORIGIN}/api/notify`), { env: ENV })).json()).toEqual({ enabled: true, publicKey: 'BPublicKeyForTests' });
  });

  it('rejects other sites and non-push addresses', async () => {
    expect((await handleNotifyRequest(request('POST', body, 'https://evil.example'), { env: ENV })).status).toBe(403);
    const bad = { ...body, subscription: { ...body.subscription, endpoint: 'https://attacker.example/collect' } };
    expect((await handleNotifyRequest(request('POST', bad), { env: ENV })).status).toBe(400);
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

  it('forgets a subscription when alerts are turned off', async () => {
    const store = jsonStore(PUSH_STORE);
    await handleNotifyRequest(request('POST', body), { env: ENV, store });
    expect((await handleNotifyRequest(request('DELETE', { endpoint: ENDPOINT }), { env: ENV, store })).status).toBe(200);
    expect(await store.get(subscriptionKey(ENDPOINT))).toBeNull();
  });
});

describe('scheduled run', () => {
  it('sends what the planner decides and removes expired subscriptions', async () => {
    const store = jsonStore(PUSH_STORE);
    await handleNotifyRequest(request('POST', body), { env: ENV, store });
    const midnight = Date.UTC(2026, 10, 27, 18, 30) / 1000;
    const now = midnight + 7 * 3600 + 300; // 7:05 AM in Kolkata: morning brief time
    const hours = Array.from({ length: 48 }, (_, i) => midnight + i * 3600);
    const fake: AlertData = {
      timezone: 'Asia/Kolkata',
      utcOffsetSeconds: 19_800,
      current: { temperature: 20, precipitation: 0, weatherCode: 0 },
      minutely: { time: [], precipitation: [] },
      hourly: { time: hours, temperature: hours.map(() => 22), apparent: hours.map(() => 22), precipProbability: hours.map(() => 0), precipitation: hours.map(() => 0), weatherCode: hours.map(() => 0), gusts: hours.map(() => 10) },
      daily: { time: [midnight, midnight + 86_400], max: [27, 28], min: [17, 18], precipProbabilityMax: [0, 0], weatherCode: [0, 0] },
      air: null,
      official: null,
    };

    send.mockClear();
    const sent = await runAlerts(ENV, { store, now, load: async () => fake });
    expect(sent).toMatchObject({ subscribers: 1, sent: 1, removed: 0 });
    expect(JSON.parse(String(send.mock.calls[0]?.[1]))).toMatchObject({ title: 'Today in Durgapur', tag: 'brief-morning' });

    send.mockRejectedValue(Object.assign(new Error('Gone'), { statusCode: 410 }));
    const nextDay = now + 86_400;
    const gone = await runAlerts(ENV, { store, now: nextDay, load: async () => ({ ...fake, daily: { ...fake.daily, time: [midnight + 86_400, midnight + 172_800] } }) });
    expect(gone.removed).toBe(1);
    expect(await store.get(subscriptionKey(ENDPOINT))).toBeNull();
  });
});
