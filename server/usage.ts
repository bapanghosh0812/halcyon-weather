import {
  CRASH_MAX_BYTES,
  LANG_PATTERN,
  PULSE_MAX_BYTES,
  VERSION_PATTERN,
  crashSchema,
  pulseSchema,
  scrubMessage,
  type CrashRequest,
} from '../shared/usage-contract.ts';
import { safeParse } from '../shared/schema.ts';
import { jsonStore, type JsonStore } from './blobs.ts';
import { GatewayError, errorResponse } from './errors.ts';
import { assertAllowedOrigin, assertJsonRequest, clientKey, readBodyWithLimit, type Env } from './guard.ts';

/**
 * Anonymous usage counts and crash reports.
 *
 * A visit is stored under a one-way hash, with a few coarse facts as its value
 * (surface, platform, country, language, alerts on, version). The hash mixes
 * the visitor's connection (IPv4 address, or the /64 network of an IPv6 one)
 * and browser family with a random salt that belongs to one day only, so the
 * same device is counted once per day however often it asks, nobody can be
 * recognised from one day to the next, and nothing can be traced back to a
 * person. The IP address itself is never stored.
 *
 * There is no endpoint that reads these numbers: they reach the owner only in
 * the daily email (see dailyReport.ts).
 */

export const USAGE_STORE = 'halcyon-usage';

/** How long each kind of entry is kept, in seconds. The daily report reads yesterday's. */
export const KEEP = {
  salt: { ttl: 26 * 3600 },
  visit: { ttl: 3 * 86_400 },
  /** Cleared away within 30 days of the last time the error happened. */
  crash: { ttl: 29 * 86_400 },
  reportLimit: { ttl: 2 * 86_400 },
} as const;

/** At most this many crash fingerprints are kept per day. */
const MAX_FINGERPRINTS = 300;

/** Calendar day in India Standard Time, the day the owner reads the report in. */
export const istDay = (ms: number) => new Date(ms + 19_800_000).toISOString().slice(0, 10);

const BOT = /bot\b|bot\/|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|python|curl|wget|httpclient|java\/|go-http|node-fetch|axios|okhttp/i;

export const isBot = (userAgent: string) => userAgent.trim() === '' || BOT.test(userAgent);

/**
 * The browser family and operating system only. Using this instead of the full
 * user agent means one connection can be counted as a handful of visitors at
 * most, however the user agent is varied.
 */
export function browserFamily(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  const os = /android/.test(ua)
    ? 'android'
    : /iphone|ipad|ipod/.test(ua)
      ? 'ios'
      : /cros/.test(ua)
        ? 'cros'
        : /windows/.test(ua)
          ? 'windows'
          : /mac os x|macintosh/.test(ua)
            ? 'mac'
            : /linux/.test(ua)
              ? 'linux'
              : 'other';
  const browser = /edg\//.test(ua)
    ? 'edge'
    : /samsungbrowser/.test(ua)
      ? 'samsung'
      : /opr\/|opera/.test(ua)
        ? 'opera'
        : /firefox|fxios/.test(ua)
          ? 'firefox'
          : /chrome|crios|chromium/.test(ua)
            ? 'chrome'
            : /safari/.test(ua)
              ? 'safari'
              : 'other';
  return `${os}-${browser}`;
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** SHA-256 as hex, with the Web Crypto API that both Node and browsers provide. */
export const sha256 = async (text: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));

/** The day's random salt, created on its first use. The morning job deletes it once the day is over. */
export async function daySalt(store: JsonStore, day: string): Promise<string> {
  const key = `salt/${day}`;
  const existing = await store.get<string>(key);
  if (typeof existing === 'string' && existing.length >= 32) return existing;
  const fresh = hex(crypto.getRandomValues(new Uint8Array(32)));
  if (await store.setIfNew(key, fresh, KEEP.salt)) return fresh;
  const winner = await store.get<string>(key);
  return typeof winner === 'string' ? winner : fresh;
}

const visitorHash = async (salt: string, ip: string, family: string) => (await sha256(`${salt}|${clientKey(ip)}|${family}`)).slice(0, 20);

export interface UsageDeps {
  env: Env;
  store?: JsonStore;
  now?: number;
  /** The caller's IP address, used only inside the one-way hash. */
  ip?: string;
  /** Two-letter country from the CDN's geolocation, when known. */
  country?: string;
}

const noContent = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });

async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  assertJsonRequest(request, maxBytes);
  try {
    return JSON.parse(await readBodyWithLimit(request, maxBytes));
  } catch (error) {
    if (error instanceof GatewayError) throw error;
    throw new GatewayError(400, 'bad_request', 'The request could not be read.');
  }
}

/** POST /api/pulse: one anonymous "Halcyon was opened" (or "installed") signal. */
export async function handlePulse(request: Request, { env, store = jsonStore(USAGE_STORE), now = Date.now(), ip = '', country }: UsageDeps): Promise<Response> {
  try {
    if (request.method !== 'POST') throw new GatewayError(405, 'method_not_allowed', 'Use POST.');
    assertAllowedOrigin(request, env);
    const parsed = safeParse(pulseSchema, await readJson(request, PULSE_MAX_BYTES));
    if (!parsed.ok) throw new GatewayError(400, 'bad_request', 'The usage signal was not understood.');
    const pulse = parsed.value;
    if (!VERSION_PATTERN.test(pulse.version)) throw new GatewayError(400, 'bad_request', 'Unknown version.');
    const userAgent = request.headers.get('user-agent') ?? '';
    if (isBot(userAgent)) return noContent();

    const day = istDay(now);
    const salt = await daySalt(store, day);
    const hash = await visitorHash(salt, ip, browserFamily(userAgent));
    if (pulse.kind === 'install') {
      await store.setIfNew(`i/${day}/${hash}`, 1, KEEP.visit);
      return noContent();
    }
    const cc = country && /^[A-Z]{2}$/.test(country) ? country : 'XX';
    const lang = LANG_PATTERN.test(pulse.lang) ? pulse.lang : 'xx';
    // Every attribute is from a fixed list or a strict pattern, so the entry cannot carry anything else.
    const facts = [pulse.surface, pulse.platform, cc, lang, pulse.alerts ? '1' : '0', pulse.version].join('_');
    // The key is the visitor alone: a repeat with other facts is still the same visit and writes nothing.
    await store.setIfNew(`v/${day}/${hash}`, facts, KEEP.visit);
    return noContent();
  } catch (error) {
    if (error instanceof GatewayError) return errorResponse(error);
    return noContent();
  }
}

export interface CrashRecord {
  /** How many times it happened today. */
  n: number;
  message: string;
  frame: string | null;
  where: string;
  versions: string[];
  surfaces: string[];
  screens: string[];
  first: number;
  last: number;
}

const fingerprint = async (where: string, message: string, frame: string | null) =>
  (await sha256(`${where}|${message.replace(/\d+/g, '#')}|${(frame ?? '').replace(/-[A-Za-z0-9_]{6,}(?=\.js)/, '').replace(/:\d+:\d+$/, '')}`)).slice(0, 16);

const addUnique = (list: string[], value: string | undefined, max = 6) => (value && !list.includes(value) && list.length < max ? [...list, value] : list);

/** Stores one crash (or server error), grouped with identical ones of the same day. */
export async function recordCrash(store: JsonStore, crash: Omit<CrashRequest, 'surface' | 'platform'> & { surface?: string; platform?: string }, now = Date.now()): Promise<void> {
  const message = scrubMessage(crash.message);
  if (!message || message === 'Script error.') return;
  const frame = crash.frame ? crash.frame.replace(/[^\w.:/-]/g, '').slice(0, 120) || null : null;
  const day = istDay(now);
  const key = `x/${day}/${await fingerprint(crash.where, message, frame)}`;
  const existing = await store.get<CrashRecord>(key);
  if (!existing) {
    const today = await store.list(`x/${day}/`);
    if (today.length >= MAX_FINGERPRINTS) return;
  }
  const record: CrashRecord = existing
    ? {
        ...existing,
        n: Math.min(existing.n + 1, 1_000_000),
        versions: addUnique(existing.versions, crash.version),
        surfaces: addUnique(existing.surfaces, crash.surface),
        screens: addUnique(existing.screens, crash.screen),
        last: now,
      }
    : {
        n: 1,
        message,
        frame,
        where: crash.where,
        versions: crash.version ? [crash.version] : [],
        surfaces: crash.surface ? [crash.surface] : [],
        screens: crash.screen ? [crash.screen] : [],
        first: now,
        last: now,
      };
  await store.set(key, record, KEEP.crash);
}

/** POST /api/crash: an error that happened in someone's copy of Halcyon. */
export async function handleCrash(request: Request, { env, store = jsonStore(USAGE_STORE), now = Date.now() }: UsageDeps): Promise<Response> {
  try {
    if (request.method !== 'POST') throw new GatewayError(405, 'method_not_allowed', 'Use POST.');
    assertAllowedOrigin(request, env);
    const parsed = safeParse(crashSchema, await readJson(request, CRASH_MAX_BYTES));
    if (!parsed.ok) throw new GatewayError(400, 'bad_request', 'The crash report was not understood.');
    if (!VERSION_PATTERN.test(parsed.value.version)) throw new GatewayError(400, 'bad_request', 'Unknown version.');
    if (isBot(request.headers.get('user-agent') ?? '')) return noContent();
    await recordCrash(store, parsed.value, now);
    return noContent();
  } catch (error) {
    if (error instanceof GatewayError) return errorResponse(error);
    return noContent();
  }
}

/**
 * Notes an unexpected error inside a server function, so it appears in the
 * daily report next to app crashes. Never throws and never delays a reply for long.
 */
export async function recordServerError(source: string, error: unknown, store: JsonStore = jsonStore(USAGE_STORE)): Promise<void> {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  try {
    await Promise.race([
      recordCrash(store, { version: '0.0.0', where: 'error', message: message.slice(0, 280), frame: `server:${source.slice(0, 40)}`, surface: 'server' }),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  } catch {
    /* a failed note must never break the request that hit the error */
  }
}
