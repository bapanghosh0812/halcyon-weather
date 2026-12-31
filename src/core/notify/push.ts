import { NOTIFY_ENDPOINT, notifyStatusSchema, type AlertPrefs, type NotifyStatus, type SubscribeRequest } from '@shared/notify-contract.ts';
import { safeParse } from '@shared/schema.ts';
import { withTimeLimit } from '@/core/lib/http.ts';
import { readStatus, StatusUnavailable } from '@/core/lib/serverStatus.ts';
import { t } from '@/i18n/active.ts';

/** Browser side of opt-in alerts: permission, push subscription and sync with the server. */

export type AlertsSupport = 'supported' | 'unsupported' | 'needs-install';

export function alertsSupport(): AlertsSupport {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('Notification' in window)) return 'unsupported';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  // iPhone and iPad deliver web push only to apps added to the Home Screen.
  if (ios && !standalone) return 'needs-install';
  return 'PushManager' in window ? 'supported' : 'unsupported';
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  return typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported';
}

/** Whether alerts are set up, with the key to subscribe with. Throws StatusUnavailable when the server can't be reached. */
export async function fetchNotifyStatus(signal?: AbortSignal): Promise<NotifyStatus> {
  const parsed = safeParse(notifyStatusSchema, await readStatus(NOTIFY_ENDPOINT, signal));
  if (!parsed.ok) throw new StatusUnavailable(t().alertsOn.statusUnknown);
  return parsed.value;
}

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const ready = navigator.serviceWorker.ready;
  const timeout = new Promise<never>((_, reject) =>
    window.setTimeout(() => reject(new Error('not-ready')), 30_000),
  );
  return Promise.race([ready, timeout]);
}

export interface AlertTarget {
  place: SubscribeRequest['place'];
  prefs: AlertPrefs;
  temperatureUnit: 'c' | 'f';
  aqiScale: SubscribeRequest['aqiScale'];
  /** The app's language, so alerts arrive in it. */
  language?: SubscribeRequest['language'];
}

const TIME_LIMIT = 20_000;

/** Registers with the server. Fails with the server's own explanation, or an empty message when there is none. */
async function post(subscription: PushSubscription, target: AlertTarget): Promise<void> {
  const json = subscription.toJSON();
  const body: SubscribeRequest = {
    subscription: { endpoint: subscription.endpoint, expirationTime: subscription.expirationTime, keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' } },
    ...target,
  };
  let problem: string | null = '';
  try {
    problem = await withTimeLimit(TIME_LIMIT, async (signal) => {
      const response = await fetch(NOTIFY_ENDPOINT, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(body),
        signal,
      });
      if (response.ok) return null;
      const data = (await response.json()) as { error?: { message?: string } };
      return data.error?.message ?? '';
    });
  } catch {
    /* no answer, or one that cannot be read: the general message */
  }
  if (problem !== null) throw new Error(problem);
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a) return false;
  const bytes = new Uint8Array(a);
  return bytes.length === b.length && bytes.every((v, i) => v === b[i]);
}

/**
 * The browser's subscription for this site, created if missing. A
 * subscription made with an older server key can never receive pushes, so
 * it is replaced.
 */
async function currentSubscription(publicKey: string): Promise<PushSubscription> {
  const reg = await registration();
  const key = keyBytes(publicKey);
  const existing = await reg.pushManager.getSubscription();
  if (existing && sameKey(existing.options.applicationServerKey, key)) return existing;
  if (existing) await existing.unsubscribe().catch(() => false);
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

/** Asks for permission (from a tap), subscribes and registers with the server. */
export async function enableAlerts(target: AlertTarget, publicKey: string): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error(permission === 'denied' ? 'denied' : 'dismissed');
  await post(await currentSubscription(publicKey), target);
}

/**
 * Keeps the server in step with the app (new place, units or choices), and
 * re-creates a subscription the browser dropped. Silent on failure.
 */
export async function syncAlerts(target: AlertTarget, publicKey: string): Promise<boolean> {
  if (notificationPermission() !== 'granted') return false;
  try {
    await post(await currentSubscription(publicKey), target);
    return true;
  } catch {
    return false;
  }
}

/** Removes the subscription here and on the server. */
export async function disableAlerts(): Promise<void> {
  try {
    // Not `ready`: without a service worker there is nothing to wait for, and nothing to remove.
    const reg = await navigator.serviceWorker.getRegistration();
    const subscription = await reg?.pushManager.getSubscription();
    if (!subscription) return;
    // Both at once: on a weak connection the browser still stops receiving straight away.
    const told = withTimeLimit(TIME_LIMIT, (signal) =>
      fetch(NOTIFY_ENDPOINT, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
        // The page may reload right after this (a reset); the request still has to arrive.
        keepalive: true,
        signal,
      }),
    ).catch(() => undefined);
    await Promise.all([subscription.unsubscribe(), told]);
  } catch {
    /* nothing left to remove */
  }
}
