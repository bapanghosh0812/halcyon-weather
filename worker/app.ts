/* eslint-disable no-console -- the Worker log gets one summary line per scheduled job */
import { connectCloudflareStores, type D1Database, type KvNamespace } from '../server/blobs.ts';
import { cpcbDueForRetry, readCpcb, refreshCpcb } from '../server/cpcb.ts';
import { runDailyReport, triggerRebuild } from '../server/dailyReport.ts';
import { handleAiRequest } from '../server/gateway.ts';
import { clientKey, type Env } from '../server/guard.ts';
import type { SocketOpener } from '../server/smtp.ts';
import { refreshMetarSnapshot } from '../server/metar.ts';
import { handleNotifyRequest, runAlerts } from '../server/push.ts';
import { handleRainRequest } from '../server/rain.ts';
import { handleReportRequest, setAssets, setMailSocket } from '../server/report.ts';
import { handleStationRequest } from '../server/station.ts';
import { handleForecastRequest } from '../server/forecast.ts';
import { handleCrash, handlePulse, recordServerError } from '../server/usage.ts';
import { handleWhere, type ConnectionPlace } from '../server/where.ts';
import { refreshSachet } from '../server/warnings.ts';
import { withSecurityHeaders } from './headers.ts';

/**
 * Halcyon on Cloudflare Workers. The app and every weather page are static
 * files, which Cloudflare serves free of charge and without a daily limit;
 * this Worker only answers /api/* and runs the scheduled jobs. (The Free plan
 * counts each time the Worker starts, 100,000 a day for the whole account, so
 * nothing a crawler reads may start it: see run_worker_first in
 * scripts/worker-config.mjs.)
 */

export interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

/** Cloudflare's rate-limiting binding: approximate, counted per Cloudflare location, and free of storage writes. */
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface WorkerEnv {
  STORE?: KvNamespace;
  /** The database for counts, alert subscriptions and report limits; without it they use STORE. */
  DB?: D1Database;
  RL_READ?: RateLimiter;
  RL_WRITE?: RateLimiter;
  RL_REPORT?: RateLimiter;
  RL_AI?: RateLimiter;
  ASSETS: Fetcher;
  [key: string]: unknown;
}

export interface WorkerContext {
  waitUntil(promise: Promise<unknown>): void;
}

export interface ScheduledEvent {
  cron: string;
  scheduledTime: number;
}

/** Every schedule, each its own run (the Free plan gives each run 10 ms of CPU). Keep in step with wrangler.jsonc. */
export const CRONS = { warnings: '*/10 * * * *', cpcb: '*/15 * * * *', alerts: '*/5 * * * *', /** Midnight in India. */ daily: '30 18 * * *' } as const;

/** Only the string settings and secrets: the shape the handlers read. */
export function stringEnv(env: WorkerEnv): Env {
  const out: Env = {};
  for (const [key, value] of Object.entries(env)) if (typeof value === 'string') out[key] = value;
  return out;
}

const edgeCache = (): Cache | null => (typeof caches === 'undefined' ? null : caches.default);

function setUp(env: WorkerEnv, socket: SocketOpener | null): void {
  if (env.STORE || env.DB) connectCloudflareStores(env.STORE ?? null, env.DB ?? null);
  setMailSocket(socket);
  setAssets(env.ASSETS);
}

/** Carries the browser's own Cache-Control through the edge cache, whose copy has a longer one. */
const BROWSER_CACHE = 'x-browser-cache';

/**
 * Responses that carry a CDN-Cache-Control header (station and rain data) are kept in the edge cache that long, so one answer serves many
 * readers; browsers only ever see the shorter Cache-Control.
 */
async function edgeCached(keyUrl: string, ctx: WorkerContext, produce: () => Promise<Response>): Promise<Response> {
  const key = new Request(keyUrl);
  const cache = edgeCache();
  const hit = await cache?.match(key);
  if (hit) {
    const out = new Response(hit.body, hit);
    const browser = out.headers.get(BROWSER_CACHE);
    if (browser) out.headers.set('cache-control', browser);
    out.headers.delete(BROWSER_CACHE);
    out.headers.delete('age'); // the time at the edge does not count against the browser's few minutes
    return out;
  }
  const response = await produce();
  const seconds = Number(/s-maxage=(\d+)/.exec(response.headers.get('cdn-cache-control') ?? '')?.[1] ?? 0);
  if (cache && response.status === 200 && seconds > 0) {
    const stored = new Response(response.clone().body, response);
    stored.headers.set(BROWSER_CACHE, response.headers.get('cache-control') ?? 'no-store');
    stored.headers.set('cache-control', `public, max-age=${seconds}`);
    stored.headers.delete('cdn-cache-control');
    ctx.waitUntil(cache.put(key, stored));
  }
  const out = new Response(response.body, response);
  out.headers.delete('cdn-cache-control');
  return out;
}

/* ---------------- Requests ---------------- */

/** The one address a place is cached under: rounded coordinates, and nothing else from the query string but `extra`. Null without valid coordinates. */
export function placeKey(url: URL, perDegree: number, extra: Record<string, string> = {}): string | null {
  const lat = Number(url.searchParams.get('lat') || Number.NaN);
  const lon = Number(url.searchParams.get('lon') || Number.NaN);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const snap = (value: number) => (Math.round(value * perDegree) / perDegree).toFixed(2);
  return `${url.origin}${url.pathname}?${new URLSearchParams({ lat: snap(lat), lon: snap(lon), ...extra })}`;
}

const problem = (status: number, code: string, message: string, headers: Record<string, string> = {}) =>
  Response.json({ error: { code, message } }, { status, headers: { 'cache-control': 'no-store', ...headers } });

const API_PATHS = new Set(['/api/ai', '/api/station', '/api/rain', '/api/forecast', '/api/notify', '/api/report', '/api/pulse', '/api/crash', '/api/where']);

/** Whether this connection has used up its minute on one API address. */
async function overLimit(request: Request, path: string, ip: string, env: WorkerEnv): Promise<boolean> {
  const limiter = request.method === 'GET' ? env.RL_READ : path === '/api/ai' ? env.RL_AI : path === '/api/report' ? env.RL_REPORT : env.RL_WRITE;
  if (!limiter) return false;
  // A limiter that fails must not take the site down with it.
  const { success } = await limiter.limit({ key: `${path}|${clientKey(ip)}` }).catch(() => ({ success: true }));
  return !success;
}

/** Station and rain answers: from the edge cache under the place's one address, which is also all the handler gets to see. */
async function placeAnswer(request: Request, key: string | null, ctx: WorkerContext, answer: (asked: Request) => Promise<Response>): Promise<Response> {
  if (request.method !== 'GET') return answer(request);
  if (!key) return problem(400, 'bad_request', 'Provide valid lat and lon.');
  return edgeCached(key, ctx, () => answer(new Request(key, { headers: request.headers })));
}

async function route(request: Request, env: WorkerEnv, ctx: WorkerContext): Promise<Response> {
  const vars = stringEnv(env);
  const url = new URL(request.url);
  const path = url.pathname;
  const ip = request.headers.get('cf-connecting-ip') ?? '';
  const cf = (request as Request & { cf?: ConnectionPlace & { country?: string } }).cf;
  const country = cf?.country;

  if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
  if (!API_PATHS.has(path)) return problem(404, 'not_found', 'No such API.');
  if (await overLimit(request, path, ip, env)) return problem(429, 'rate_limited', 'Too many requests. Please try again in a minute.', { 'retry-after': '60' });

  if (path === '/api/ai') return handleAiRequest(request, { env: vars, clientIp: ip });
  if (path === '/api/station') {
    const answer = (asked: Request) => handleStationRequest(asked, { env: vars, waitUntil: (p) => ctx.waitUntil(p) });
    const extra = Object.fromEntries(['monitors', 'all'].filter((name) => url.searchParams.get(name) === '1').map((name) => [name, '1']));
    return placeAnswer(request, placeKey(url, 100, extra), ctx, answer);
  }
  if (path === '/api/rain') return placeAnswer(request, placeKey(url, 4), ctx, handleRainRequest);
  if (path === '/api/forecast') return handleForecastRequest(request, { cache: edgeCache(), waitUntil: (p) => ctx.waitUntil(p) });
  if (path === '/api/where') return request.method === 'GET' ? handleWhere(cf) : problem(405, 'method_not_allowed', 'Use GET.', { allow: 'GET' });
  if (path === '/api/notify') return handleNotifyRequest(request, { env: vars });
  if (path === '/api/report') return handleReportRequest(request, { env: vars, clientIp: ip });
  // What is left: /api/pulse and /api/crash.
  if (request.method !== 'POST') return problem(405, 'method_not_allowed', 'Use POST.', { allow: 'POST' });
  const deps = { env: vars, ip, country };
  return path === '/api/crash' ? handleCrash(request, deps) : handlePulse(request, deps);
}

/* ---------------- Scheduled jobs ---------------- */

async function runJob(cron: string, env: WorkerEnv, scheduledAt: number): Promise<void> {
  const vars = stringEnv(env);
  const relayUrl = vars.CPCB_RELAY_URL?.trim() || undefined;
  const relayKey = vars.CPCB_API_KEY?.trim() || undefined;
  switch (cron) {
    case CRONS.warnings: {
      // The Mumbai relay first: SACHET does not always serve its alert files to Cloudflare's network,
      // and the relay sends polygons already thinned, which keeps a Free-plan run within its CPU time.
      const index = await refreshSachet({ relayUrl, relayKey, relayFirst: true });
      console.log(`[warnings] ${index.problem ?? `ok: ${index.alerts.length} alerts via ${index.via}`}`);
      return;
    }
    case CRONS.cpcb: {
      if (!relayKey) return;
      const status = await refreshCpcb(relayKey, { relayUrl });
      console.log(`[cpcb] ${status.ok ? `ok: ${status.count} stations via ${status.via}` : status.problem}`);
      return;
    }
    case CRONS.alerts: {
      // The CPCB table is replaced every hour; a missed hour is fetched again here, except in the
      // minutes where the CPCB job itself runs, so data.gov.in is asked at most every 5 minutes.
      if (relayKey && new Date(scheduledAt).getUTCMinutes() % 15 !== 0 && cpcbDueForRetry(await readCpcb())) {
        const status = await refreshCpcb(relayKey, { relayUrl });
        console.log(`[cpcb retry] ${status.ok ? `ok: ${status.count} stations` : status.problem}`);
      }
      // Every ten minutes, in the runs between the warnings job: reading the world's airport reports takes
      // most of the processor time a Free-plan run may use, so the two never share one.
      if (new Date(scheduledAt).getUTCMinutes() % 10 === 5) console.log(`[airports] ${(await refreshMetarSnapshot()) ? 'stored' : 'unavailable'}`);
      const summary = await runAlerts(vars);
      console.log(
        `[alerts] ${summary.subscribers} subscribers, ${summary.sent} sent, ${summary.removed} removed, ${summary.failed} refused, ${summary.waiting} left for the next run, ${summary.placesSkipped} places not reached`,
      );
      return;
    }
    case CRONS.daily: {
      const { summary, emailed } = await runDailyReport({ env: vars });
      console.log(`[daily-report] ${summary.day}: ${summary.visitors} visitors, ${summary.crashEvents} crashes, emailed ${emailed}`);
      // A new build puts the new day's forecast into the pages (see README).
      console.log(`[daily-rebuild] ${await triggerRebuild(vars)}`);
      return;
    }
    default:
      console.log(`[cron] no job for "${cron}"`);
  }
}

/** The Worker; `socket` opens mail connections. */
export function createWorker(socket: SocketOpener | null = null) {
  return {
    async fetch(request: Request, env: WorkerEnv, ctx: WorkerContext): Promise<Response> {
      setUp(env, socket);
      try {
        return withSecurityHeaders(await route(request, env, ctx));
      } catch (error) {
        ctx.waitUntil(recordServerError('worker', error));
        return withSecurityHeaders(Response.json({ error: { code: 'server_error', message: 'Something went wrong. Please try again.' } }, { status: 500 }));
      }
    },
    async scheduled(event: ScheduledEvent, env: WorkerEnv, ctx: WorkerContext): Promise<void> {
      setUp(env, socket);
      ctx.waitUntil(runJob(event.cron, env, event.scheduledTime).catch((error: unknown) => recordServerError(`cron ${event.cron}`, error)));
    },
  };
}
