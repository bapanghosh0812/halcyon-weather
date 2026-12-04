import { createHash } from 'node:crypto';
import webpush from 'web-push';
import { NOTIFY_MAX_BYTES, subscribeSchema, unsubscribeSchema, type PushPayload, type SubscribeRequest } from '../../shared/notify-contract.ts';
import { safeParse } from '../../shared/schema.ts';
import { SITE_URL } from '../../shared/site.ts';
import { emptyAlertState, loadAlertData, planAlerts, type AlertData, type AlertState } from './alerts.ts';
import { jsonStore, type JsonStore } from './blobs.ts';
import { nearestCpcb, readCpcb, withBudget, type CpcbStation } from './cpcb.ts';
import { GatewayError, errorResponse, json } from './errors.ts';
import { assertAllowedOrigin, assertJsonRequest, readBodyWithLimit, type Env } from './guard.ts';
import { recordServerError } from './usage.ts';
import { fill, t } from '../../src/i18n/active.ts';
import { inUserLanguage } from './dictionaries.ts';

/**
 * Opt-in weather alerts over Web Push.
 *
 * Stored per subscriber (and deleted when alerts are turned off or the push
 * service reports the subscription gone): the browser's push address and
 * keys, the alert place rounded to about 1 km, alert preferences, the
 * temperature unit and the counters that keep alerts calm. Nothing else.
 */

export const PUSH_STORE = 'halcyon-push';

export interface StoredSubscription extends SubscribeRequest {
  createdAt: number;
  updatedAt: number;
  state: AlertState;
}

export interface Vapid {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export function vapidFrom(env: Env): Vapid | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  const site = env.SITE_URL || SITE_URL;
  return { publicKey, privateKey, subject: env.VAPID_SUBJECT?.trim() || site };
}

export const subscriptionKey = (endpoint: string) => `sub/${createHash('sha256').update(endpoint).digest('hex').slice(0, 40)}`;

// Only real browser push services: the server never posts to an arbitrary URL.
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/i;

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && PUSH_HOSTS.test(url.hostname) && !url.username && !url.password && (url.port === '' || url.port === '443');
  } catch {
    return false;
  }
}

export async function sendPush(
  record: Pick<StoredSubscription, 'subscription'>,
  payload: PushPayload,
  options: { ttl: number; urgency: 'normal' | 'high'; topic: string },
  vapid: Vapid,
): Promise<'sent' | 'gone' | 'failed'> {
  try {
    await webpush.sendNotification(
      { endpoint: record.subscription.endpoint, keys: record.subscription.keys },
      JSON.stringify(payload),
      { TTL: options.ttl, urgency: options.urgency, topic: options.topic, timeout: 8000, vapidDetails: vapid },
    );
    return 'sent';
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    return status === 404 || status === 410 ? 'gone' : 'failed';
  }
}

/* ---------------- /api/notify ---------------- */

export async function handleNotifyRequest(request: Request, { env, store = jsonStore(PUSH_STORE) }: { env: Env; store?: JsonStore }): Promise<Response> {
  try {
    const vapid = vapidFrom(env);
    if (request.method === 'GET') return json(200, vapid ? { enabled: true, publicKey: vapid.publicKey } : { enabled: false });
    if (request.method !== 'POST' && request.method !== 'DELETE') throw new GatewayError(405, 'method_not_allowed', 'Use GET, POST or DELETE.');

    assertAllowedOrigin(request, env);
    assertJsonRequest(request, NOTIFY_MAX_BYTES);
    let body: unknown;
    try {
      body = JSON.parse(await readBodyWithLimit(request, NOTIFY_MAX_BYTES));
    } catch (error) {
      if (error instanceof GatewayError) throw error;
      throw new GatewayError(400, 'bad_request', 'The request body is not valid JSON.');
    }

    if (request.method === 'DELETE') {
      const parsed = safeParse(unsubscribeSchema, body);
      if (!parsed.ok) throw new GatewayError(400, 'bad_request', 'Provide the subscription endpoint.');
      await store.delete(subscriptionKey(parsed.value.endpoint));
      return json(200, { ok: true });
    }

    if (!vapid) throw new GatewayError(503, 'not_configured', 'Alerts are not configured on this deployment.');
    const parsed = safeParse(subscribeSchema, body);
    if (!parsed.ok) throw new GatewayError(400, 'bad_request', 'The alert settings are not valid.');
    const request_ = parsed.value;
    if (!isPushEndpoint(request_.subscription.endpoint)) throw new GatewayError(400, 'bad_request', 'This browser’s push service is not supported.');

    const key = subscriptionKey(request_.subscription.endpoint);
    const existing = await store.get<StoredSubscription>(key);
    const now = Date.now();
    const record: StoredSubscription = {
      ...request_,
      place: {
        ...request_.place,
        latitude: Math.round(request_.place.latitude * 100) / 100,
        longitude: Math.round(request_.place.longitude * 100) / 100,
      },
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      state: existing?.state ?? emptyAlertState(),
    };

    if (!existing) {
      // Confirms delivery end to end, and drops a subscription that cannot receive.
      const result = await sendPush(
        record,
        inUserLanguage(record.language, () => ({ title: t().push.welcomeTitle, body: fill(t().push.welcomeBody, { place: record.place.name }), tag: 'welcome', url: '/?tab=today' })),
        { ttl: 600, urgency: 'normal', topic: 'welcome' },
        vapid,
      );
      if (result === 'gone') throw new GatewayError(400, 'bad_request', 'This browser’s push subscription has expired. Turn alerts off and on again.');
    }
    await store.set(key, record);
    return json(200, { ok: true });
  } catch (error) {
    if (error instanceof GatewayError) return errorResponse(error);
    await recordServerError('notify', error);
    return errorResponse(new GatewayError(502, 'upstream_error', 'Alerts are unavailable right now.'));
  }
}

/* ---------------- Scheduled run ---------------- */

const RUN_BUDGET_MS = 22_000;

async function mapLimit<T>(items: T[], limit: number, work: (item: T) => Promise<void>, deadline: number): Promise<void> {
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length && Date.now() < deadline) {
      const item = items[next++] as T;
      await work(item);
    }
  });
  await Promise.all(runners);
}

export interface RunSummary {
  subscribers: number;
  sent: number;
  removed: number;
}

/**
 * Every 15 minutes: checks each subscriber's place (locations are fetched
 * once and shared) and sends what the planner decides.
 */
export async function runAlerts(
  env: Env,
  { store = jsonStore(PUSH_STORE), now = Date.now() / 1000, load = loadAlertData }: { store?: JsonStore; now?: number; load?: typeof loadAlertData } = {},
): Promise<RunSummary> {
  const deadline = Date.now() + RUN_BUDGET_MS;
  const cpcbKey = env.CPCB_API_KEY?.trim();
  // The cpcb-refresh job keeps the shared snapshot fresh; alerts only read it.
  const stations: CpcbStation[] | null = cpcbKey ? ((await withBudget(readCpcb(), 4000))?.snapshot?.stations ?? null) : null;

  const vapid = vapidFrom(env);
  const summary: RunSummary = { subscribers: 0, sent: 0, removed: 0 };
  if (!vapid) return summary;

  const keys = await store.list('sub/');
  const records = (await Promise.all(keys.map(async (key) => [key, await store.get<StoredSubscription>(key)] as const))).filter(
    (entry): entry is readonly [string, StoredSubscription] => entry[1] !== null,
  );
  summary.subscribers = records.length;

  const groups = new Map<string, (readonly [string, StoredSubscription])[]>();
  for (const entry of records) {
    const id = `${entry[1].place.latitude.toFixed(2)},${entry[1].place.longitude.toFixed(2)}`;
    groups.set(id, [...(groups.get(id) ?? []), entry]);
  }

  await mapLimit(
    [...groups.values()],
    4,
    async (members) => {
      const first = members[0]?.[1];
      if (!first) return;
      const { latitude, longitude, countryCode } = first.place;
      const official = countryCode?.toUpperCase() === 'IN' ? nearestCpcb(latitude, longitude, stations, now) : null;
      const data: AlertData | null = await load(latitude, longitude, official);
      if (!data) return;
      for (const [key, record] of members) {
        // Written in the language the subscriber reads Halcyon in.
        const { notifications, state } = inUserLanguage(record.language, () => planAlerts({
          placeName: record.place.name,
          countryCode: record.place.countryCode,
          prefs: record.prefs,
          temperatureUnit: record.temperatureUnit,
          aqiScale: record.aqiScale,
          state: record.state ?? emptyAlertState(),
          data,
          now,
        }));
        let gone = false;
        for (const n of notifications) {
          const result = await sendPush(record, { title: n.title, body: n.body, tag: n.tag, url: n.url }, { ttl: n.ttl, urgency: n.urgency, topic: n.tag }, vapid);
          if (result === 'sent') summary.sent++;
          if (result === 'gone') {
            gone = true;
            break;
          }
        }
        if (gone) {
          await store.delete(key);
          summary.removed++;
        } else if (JSON.stringify(state) !== JSON.stringify(record.state)) {
          await store.set(key, { ...record, state });
        }
      }
    },
    deadline,
  );
  return summary;
}
