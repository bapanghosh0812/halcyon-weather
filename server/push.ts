import { createHash } from 'node:crypto';
import { NOTIFY_MAX_BYTES, subscribeSchema, unsubscribeSchema, type PushPayload, type SubscribeRequest } from '../shared/notify-contract.ts';
import { safeParse } from '../shared/schema.ts';
import { SITE_URL } from '../shared/site.ts';
import { emptyAlertState, loadAlertData, PLACES_PER_CALL, planAlerts, stateChanged, withoutUndelivered, type AlertKind, type AlertSpot, type AlertState, type PlannedAlert } from './alerts.ts';
import { zoneOfCountry } from '../src/core/weather/metno.ts';
import { copyFromKv, jsonStore, oldKvStore, type JsonStore } from './blobs.ts';
import { nearestCpcb, readCpcb, withBudget, type CpcbStation } from './cpcb.ts';
import { GatewayError, errorResponse, json } from './errors.ts';
import { assertAllowedOrigin, assertJsonRequest, readBodyWithLimit, type Env } from './guard.ts';
import { recordServerError } from './usage.ts';
import { base64UrlDecode, sendWebPush } from './webPush.ts';
import { fill, t } from '../src/i18n/active.ts';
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

/** Keys a message can be encrypted for: an uncompressed P-256 point and a 16-byte secret. */
export function validKeys({ p256dh, auth }: { p256dh: string; auth: string }): boolean {
  try {
    const point = base64UrlDecode(p256dh);
    return point.length === 65 && point[0] === 4 && base64UrlDecode(auth).length === 16;
  } catch {
    return false;
  }
}

/** Deletes subscriptions, and the copies Workers KV keeps for a week after the move to the database. */
async function forget(keys: string[], store: JsonStore, old: JsonStore | null): Promise<void> {
  await store.delete(keys);
  if (!old) return;
  for (const key of keys) if ((await old.get(key)) !== null) await old.delete(key);
}

/** Whether saving would change more than the time of the last sync (the app syncs at every launch). */
const sameSubscription = (a: StoredSubscription, b: StoredSubscription) => JSON.stringify({ ...a, updatedAt: 0 }) === JSON.stringify({ ...b, updatedAt: 0 });

export async function sendPush(
  record: Pick<StoredSubscription, 'subscription'>,
  payload: PushPayload,
  options: { ttl: number; urgency: 'normal' | 'high'; topic: string },
  vapid: Vapid,
): Promise<'sent' | 'gone' | 'failed'> {
  try {
    const status = await sendWebPush(
      { endpoint: record.subscription.endpoint, keys: record.subscription.keys },
      JSON.stringify(payload),
      { ttl: options.ttl, urgency: options.urgency, topic: options.topic, timeoutMs: 8000 },
      vapid,
    );
    if (status >= 200 && status < 300) return 'sent';
    return status === 404 || status === 410 ? 'gone' : 'failed';
  } catch {
    return 'failed';
  }
}

/* ---------------- /api/notify ---------------- */

export async function handleNotifyRequest(request: Request, { env, store = jsonStore(PUSH_STORE), old = oldKvStore(PUSH_STORE) }: { env: Env; store?: JsonStore; old?: JsonStore | null }): Promise<Response> {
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
      const key = subscriptionKey(parsed.value.endpoint);
      // Looked up first: an unknown address must not cost one of the day's deletes.
      if ((await store.get(key)) !== null || (await old?.get(key))) await forget([key], store, old);
      return json(200, { ok: true });
    }

    if (!vapid) throw new GatewayError(503, 'not_configured', 'Alerts are not configured on this deployment.');
    const parsed = safeParse(subscribeSchema, body);
    if (!parsed.ok) throw new GatewayError(400, 'bad_request', 'The alert settings are not valid.');
    const request_ = parsed.value;
    if (!isPushEndpoint(request_.subscription.endpoint)) throw new GatewayError(400, 'bad_request', 'This browser’s push service is not supported.');
    if (!validKeys(request_.subscription.keys)) throw new GatewayError(400, 'bad_request', 'The push subscription is not valid.');

    const key = subscriptionKey(request_.subscription.endpoint);
    // The second look finds a subscription that has not been copied into the database yet.
    const existing = (await store.get<StoredSubscription>(key)) ?? (await old?.get<StoredSubscription>(key)) ?? null;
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
      // Confirms delivery end to end: only a subscription that really receives is stored.
      const result = await sendPush(
        record,
        inUserLanguage(record.language, () => ({ title: t().push.welcomeTitle, body: fill(t().push.welcomeBody, { place: record.place.name }), tag: 'welcome', url: '/?tab=today' })),
        { ttl: 600, urgency: 'normal', topic: 'welcome' },
        vapid,
      );
      if (result === 'gone') throw new GatewayError(400, 'bad_request', 'This browser’s push subscription has expired. Turn alerts off and on again.');
      // The app tries again at its next launch.
      if (result === 'failed') throw new GatewayError(503, 'upstream_error', 'The push service did not accept the subscription. Please try again in a minute.');
    }
    if (!existing || !sameSubscription(existing, record)) await store.set(key, record);
    return json(200, { ok: true });
  } catch (error) {
    if (error instanceof GatewayError) return errorResponse(error);
    await recordServerError('notify', error);
    return errorResponse(new GatewayError(502, 'upstream_error', 'Alerts are unavailable right now.'));
  }
}

/* ---------------- Scheduled run ---------------- */

const RUN_BUDGET_MS = 22_000;
/** The Free plan refuses the 51st request a run makes to other services; a few are left unused. */
const FETCH_BUDGET = 45;
/** Places looked up per run. With more, runs take turns, so nobody is always last in line. */
const PLACES_PER_RUN = 100;
/** Messages sent side by side; what was delivered is saved after each group. */
const WAVE = 6;
/** Runs in a row a push service may refuse a subscriber before the subscription is deleted. */
const MAX_FAILS = 20;

export interface RunSummary {
  subscribers: number;
  sent: number;
  removed: number;
  /** Messages the push service did not take; planned again by the next run. */
  failed: number;
  /** Messages left for the next run because this one had no requests or time left. */
  waiting: number;
  /** Places without a forecast this time, or left for the next run. */
  placesSkipped: number;
}

interface Due {
  key: string;
  record: StoredSubscription;
  before: AlertState;
  state: AlertState;
  notifications: PlannedAlert[];
}

const isBrief = (n: PlannedAlert) => n.kind === 'morning' || n.kind === 'evening';
const newRun = (): RunSummary => ({ subscribers: 0, sent: 0, removed: 0, failed: 0, waiting: 0, placesSkipped: 0 });

/** Subscribers by place, and the places this run looks up. */
function placesForRun(records: [string, StoredSubscription][], now: number) {
  const byPlace = new Map<string, [string, StoredSubscription][]>();
  for (const entry of records) {
    const { latitude, longitude } = entry[1].place;
    const id = `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
    byPlace.set(id, [...(byPlace.get(id) ?? []), entry]);
  }
  const all = [...byPlace.keys()].sort().map((id) => byPlace.get(id) ?? []);
  if (all.length <= PLACES_PER_RUN) return { places: all, left: 0 };
  const start = (Math.floor(now / 300) * PLACES_PER_RUN) % all.length;
  return { places: [...all.slice(start), ...all.slice(0, start)].slice(0, PLACES_PER_RUN), left: all.length - PLACES_PER_RUN };
}

/**
 * Every 5 minutes: checks each subscriber's place (looked up once and shared,
 * many places per request) and sends what the planner decides, warnings before
 * briefs. An alert that was not delivered is never recorded as sent, so the
 * next run plans it again.
 */
export async function runAlerts(
  env: Env,
  { store, now = Date.now() / 1000, load = loadAlertData }: { store?: JsonStore; now?: number; load?: typeof loadAlertData } = {},
): Promise<RunSummary> {
  const deadline = Date.now() + RUN_BUDGET_MS;
  const summary = newRun();
  const vapid = vapidFrom(env);
  if (!vapid) return summary;

  const old = store ? null : oldKvStore(PUSH_STORE);
  if (!store) await copyFromKv(PUSH_STORE, 'sub/').catch((error: unknown) => recordServerError('push-copy', error));
  const subscriptions = store ?? jsonStore(PUSH_STORE);

  const cpcbKey = env.CPCB_API_KEY?.trim();
  // The cpcb-refresh job keeps the shared snapshot fresh; alerts only read it.
  const stations: CpcbStation[] | null = cpcbKey ? ((await withBudget(readCpcb(), 4000))?.snapshot?.stations ?? null) : null;

  const records = await subscriptions.entries<StoredSubscription>('sub/');
  summary.subscribers = records.length;
  const { places, left } = placesForRun(records, now);
  summary.placesSkipped = left;

  const groups: (typeof places)[] = [];
  for (let i = 0; i < places.length; i += PLACES_PER_CALL) groups.push(places.slice(i, i + PLACES_PER_CALL));
  let fetches = groups.length * 2;
  const loaded = await Promise.all(
    groups.map((group) =>
      load(
        group.map((members): AlertSpot => {
          const { latitude, longitude, countryCode } = (members[0] as [string, StoredSubscription])[1].place;
          return { latitude, longitude, timezone: zoneOfCountry(countryCode), official: countryCode?.toUpperCase() === 'IN' ? nearestCpcb(latitude, longitude, stations, now) : null };
        }),
      ),
    ),
  );

  const due: Due[] = [];
  /** State that changed without a message, such as clean air again. */
  const quiet: [string, AlertState][] = [];
  groups.forEach((group, g) => {
    group.forEach((members, at) => {
      const data = loaded[g]?.[at];
      if (!data) {
        summary.placesSkipped += 1;
        return;
      }
      for (const [key, record] of members) {
        const before = record.state ?? emptyAlertState();
        // Written in the language the subscriber reads Halcyon in.
        const { notifications, state } = inUserLanguage(record.language, () => planAlerts({
          placeName: record.place.name,
          countryCode: record.place.countryCode,
          prefs: record.prefs,
          temperatureUnit: record.temperatureUnit,
          aqiScale: record.aqiScale,
          state: before,
          data,
          now,
        }));
        if (notifications.length) due.push({ key, record, before, state, notifications });
        else if (stateChanged(before, state)) quiet.push([key, state]);
      }
    });
  });

  // Warnings first, then briefs; subscribers who refused the last pushes come after everyone else.
  const rank = (d: Due) => (d.notifications.every(isBrief) ? 1 : 0) + ((d.before.fails ?? 0) > 0 ? 2 : 0);
  due.sort((a, b) => rank(a) - rank(b));

  const refused: Due[] = [];
  for (let i = 0; i < due.length; i += WAVE) {
    const delivered: [string, AlertState][] = [];
    const gone: string[] = [];
    await Promise.all(
      due.slice(i, i + WAVE).map(async (d) => {
        if (fetches + d.notifications.length > FETCH_BUDGET || Date.now() > deadline) {
          summary.waiting += d.notifications.length;
          return;
        }
        fetches += d.notifications.length;
        const missed: AlertKind[] = [];
        for (const n of d.notifications) {
          const result = await sendPush(d.record, { title: n.title, body: n.body, tag: n.tag, url: n.url }, { ttl: n.ttl, urgency: n.urgency, topic: n.tag }, vapid);
          if (result === 'gone') {
            gone.push(d.key);
            return;
          }
          if (result === 'sent') summary.sent += 1;
          else missed.push(n.kind);
        }
        summary.failed += missed.length;
        if (missed.length === d.notifications.length) {
          refused.push(d);
          return;
        }
        const { fails: _fails, ...state } = withoutUndelivered(d.before, d.state, missed);
        delivered.push([d.key, state]);
      }),
    );
    // Only the counters are saved: a place or choice changed meanwhile stays, and a subscription deleted meanwhile is not brought back.
    await subscriptions.setField('state', delivered);
    if (gone.length) await forget(gone, subscriptions, old);
    summary.removed += gone.length;
  }

  // When nothing at all got through, the fault is not with one subscriber.
  if (summary.sent > 0 && refused.length) {
    const lost = refused.filter((d) => (d.before.fails ?? 0) + 1 >= MAX_FAILS).map((d) => d.key);
    if (lost.length) await forget(lost, subscriptions, old);
    summary.removed += lost.length;
    for (const d of refused) if (!lost.includes(d.key)) quiet.push([d.key, { ...d.before, fails: (d.before.fails ?? 0) + 1 }]);
  }
  await subscriptions.setField('state', quiet);
  return summary;
}
