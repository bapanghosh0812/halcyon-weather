/* eslint-disable no-console -- the Worker log gets one summary line per scheduled job */
import { connectCloudflareStores, type KvNamespace } from '../server/blobs.ts';
import { refreshCpcb } from '../server/cpcb.ts';
import { runDailyReport } from '../server/dailyReport.ts';
import { handleAiRequest } from '../server/gateway.ts';
import type { Env } from '../server/guard.ts';
import type { SocketOpener } from '../server/smtp.ts';
import { handleNotifyRequest, runAlerts } from '../server/push.ts';
import { handleRainRequest } from '../server/rain.ts';
import { handleReportRequest, setAssets, setMailSocket } from '../server/report.ts';
import { handleStationRequest } from '../server/station.ts';
import { handleCrash, handlePulse, recordServerError } from '../server/usage.ts';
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

export interface WorkerEnv {
  STORE?: KvNamespace;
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
export const CRONS = { warnings: '*/10 * * * *', cpcb: '*/15 * * * *', alerts: '5,20,35,50 * * * *', daily: '30 3 * * *' } as const;

/** Only the string settings and secrets: the shape the handlers read. */
export function stringEnv(env: WorkerEnv): Env {
  const out: Env = {};
  for (const [key, value] of Object.entries(env)) if (typeof value === 'string') out[key] = value;
  return out;
}

const edgeCache = (): Cache | null => (typeof caches === 'undefined' ? null : caches.default);

function setUp(env: WorkerEnv, socket: SocketOpener | null): void {
  if (env.STORE) connectCloudflareStores(env.STORE);
  setMailSocket(socket);
  setAssets(env.ASSETS);
}

/**
 * Responses that carry a CDN-Cache-Control header (station and rain data) are kept in the edge cache that long, so one answer serves many
 * readers; browsers only ever see the shorter Cache-Control.
 */
async function edgeCached(keyUrl: string, ctx: WorkerContext, produce: () => Promise<Response>): Promise<Response> {
  const key = new Request(keyUrl);
  const cache = edgeCache();
  const hit = await cache?.match(key);
  if (hit) return hit;
  const response = await produce();
  const seconds = Number(/s-maxage=(\d+)/.exec(response.headers.get('cdn-cache-control') ?? '')?.[1] ?? 0);
  if (cache && response.status === 200 && seconds > 0) {
    const stored = new Response(response.clone().body, response);
    stored.headers.set('cache-control', `public, max-age=${seconds}`);
    stored.headers.delete('cdn-cache-control');
    ctx.waitUntil(cache.put(key, stored));
  }
  const out = new Response(response.body, response);
  out.headers.delete('cdn-cache-control');
  return out;
}

/* ---------------- Requests ---------------- */

async function route(request: Request, env: WorkerEnv, ctx: WorkerContext): Promise<Response> {
  const vars = stringEnv(env);
  const url = new URL(request.url);
  const path = url.pathname;
  const ip = request.headers.get('cf-connecting-ip') ?? '';
  const country = (request as Request & { cf?: { country?: string } }).cf?.country;

  if (path === '/api/ai') return handleAiRequest(request, { env: vars, clientIp: ip });
  if (path === '/api/station') {
    const answer = () => handleStationRequest(request, { env: vars, waitUntil: (p) => ctx.waitUntil(p) });
    return request.method === 'GET' ? edgeCached(url.toString(), ctx, answer) : answer();
  }
  if (path === '/api/rain') return request.method === 'GET' ? edgeCached(url.toString(), ctx, () => handleRainRequest(request)) : handleRainRequest(request);
  if (path === '/api/notify') return handleNotifyRequest(request, { env: vars });
  if (path === '/api/report') return handleReportRequest(request, { env: vars });
  if (path === '/api/pulse' || path === '/api/crash') {
    if (request.method !== 'POST') return new Response('Use POST.', { status: 405, headers: { allow: 'POST' } });
    const deps = { env: vars, ip, country };
    return path === '/api/crash' ? handleCrash(request, deps) : handlePulse(request, deps);
  }
  if (path.startsWith('/api/')) return Response.json({ error: { code: 'not_found', message: 'No such API.' } }, { status: 404 });

  return env.ASSETS.fetch(request);
}

/* ---------------- Scheduled jobs ---------------- */

async function runJob(cron: string, env: WorkerEnv): Promise<void> {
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
      const summary = await runAlerts(vars);
      console.log(`[alerts] ${summary.subscribers} subscribers, ${summary.sent} sent, ${summary.removed} removed`);
      return;
    }
    case CRONS.daily: {
      const { summary, emailed } = await runDailyReport({ env: vars });
      console.log(`[daily-report] ${summary.day}: ${summary.visitors} visitors, ${summary.crashEvents} crashes, emailed ${emailed}`);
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
      ctx.waitUntil(runJob(event.cron, env).catch((error: unknown) => recordServerError(`cron ${event.cron}`, error)));
    },
  };
}
