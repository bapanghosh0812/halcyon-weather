/* eslint-disable no-console -- the Worker log gets one summary line per scheduled job */
import { isPageLang, type Lang } from '../shared/langs.ts';
import { SITE_URL } from '../shared/site.ts';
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
 * Halcyon on Cloudflare Workers. The app itself is static files served by
 * Cloudflare; this Worker answers the /api/* routes and the weather pages, and
 * runs the scheduled jobs. It comes in two builds:
 * - full (worker/full.ts): everything, including the 64,725 city pages, which
 *   needs the Workers Paid plan (the city catalogue alone is ~3 MB);
 * - free (worker/free.ts): everything except the city pages, which send
 *   visitors into the app at that city instead, within the Free plan's limits.
 * scripts/deploy.mjs deploys the full build and falls back to the free one
 * when the account's plan cannot take it.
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

export type PageHandler = (request: Request, site: string, keys: { waqi?: string | undefined; cpcb?: string | undefined }) => Promise<Response>;

/** Every schedule, each its own run (the Free plan gives each run 10 ms of CPU). Keep in step with wrangler.jsonc. */
export const CRONS = { warnings: '*/10 * * * *', cpcb: '*/15 * * * *', alerts: '5,20,35,50 * * * *', daily: '30 3 * * *' } as const;

/** The edge-cache stores: page data that only needs to live a few hours, kept out of KV's write limits. */
const CACHED_STORES = ['weather-pages', 'weather-watch'];

/** Only the string settings and secrets: the shape the handlers read. */
export function stringEnv(env: WorkerEnv): Env {
  const out: Env = {};
  for (const [key, value] of Object.entries(env)) if (typeof value === 'string') out[key] = value;
  return out;
}

const edgeCache = (): Cache | null => (typeof caches === 'undefined' ? null : caches.default);

function setUp(env: WorkerEnv, socket: SocketOpener | null): void {
  if (env.STORE) connectCloudflareStores(env.STORE, edgeCache(), CACHED_STORES);
  setMailSocket(socket);
  setAssets(env.ASSETS);
}

const site = (env: Env) => (env.SITE_URL || SITE_URL).replace(/\/$/, '');

/* ---------------- Weather pages ---------------- */

/** /weather…, /aqi… and each language's front page (/hi), in any language prefix. */
export function isPagePath(path: string): boolean {
  const parts = path.toLowerCase().split('/').filter(Boolean);
  const first = parts[0];
  if (first && first !== 'weather' && first !== 'aqi' && isPageLang(first)) {
    if (parts.length === 1) return true;
    parts.shift();
  }
  return parts[0] === 'weather' || parts[0] === 'aqi';
}

/**
 * Responses that carry a CDN-Cache-Control header (weather pages, station and
 * rain data) are kept in the edge cache that long, so one answer serves many
 * readers; browsers only ever see the shorter Cache-Control.
 */
async function edgeCached(keyUrl: string, ctx: WorkerContext, produce: () => Promise<Response>): Promise<Response> {
  const key = new Request(keyUrl);
  const cache = edgeCache();
  const hit = await cache?.match(key);
  if (hit) return hit;
  const response = await produce();
  const seconds = Number(/s-maxage=(\d+)/.exec(response.headers.get('cdn-cache-control') ?? '')?.[1] ?? 0);
  if (cache && (response.status === 200 || response.status === 302) && seconds > 0) {
    const stored = new Response(response.clone().body, response);
    stored.headers.set('cache-control', `public, max-age=${seconds}`);
    stored.headers.delete('cdn-cache-control');
    ctx.waitUntil(cache.put(key, stored));
  }
  const out = new Response(response.body, response);
  out.headers.delete('cdn-cache-control');
  return out;
}

function cachedPage(request: Request, env: Env, ctx: WorkerContext, pages: PageHandler): Promise<Response> | Response {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Use GET.', { status: 405, headers: { allow: 'GET, HEAD' } });
  const url = new URL(request.url);
  // Query strings never change a page, so they never split the cache either.
  const clean = `${url.origin}${url.pathname}`;
  return edgeCached(clean, ctx, () => pages(new Request(clean, { headers: request.headers }), site(env), { waqi: env.WAQI_TOKEN, cpcb: env.CPCB_API_KEY }));
}

/** Free plan: no city catalogue, so a page address opens the app at that place instead. */
async function pageInApp(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const parts = url.pathname.toLowerCase().split('/').filter(Boolean);
  let lang: Lang = 'en';
  const first = parts[0];
  if (first && first !== 'weather' && first !== 'aqi' && isPageLang(first)) {
    lang = first;
    parts.shift();
  }
  const target = new URLSearchParams();
  const slug = (parts[0] === 'weather' || parts[0] === 'aqi') && parts.length === 2 && parts[1] !== 'country' ? parts[1] : null;
  const place = slug ? await findPlace(slug, lang) : null;
  if (place) {
    target.set('lat', place.latitude.toFixed(4));
    target.set('lon', place.longitude.toFixed(4));
    target.set('name', place.name);
    if (place.admin1) target.set('region', place.admin1);
    if (place.country) target.set('country', place.country);
    if (place.country_code) target.set('cc', place.country_code);
  }
  if (lang !== 'en') target.set('lang', lang);
  const location = `/${target.size ? `?${target.toString()}` : ''}`;
  const headers: Record<string, string> = { location, 'cache-control': 'public, max-age=3600', 'x-robots-tag': 'noindex' };
  // A place that was found is kept at the edge for a day; a failed lookup is tried again next time.
  if (place) headers['cdn-cache-control'] = 'public, s-maxage=86400';
  return new Response(null, { status: 302, headers });
}

interface GeoPlace {
  name: string;
  latitude: number;
  longitude: number;
  admin1?: string;
  country?: string;
  country_code?: string;
}

/** A page's place from its address ("kolkata", "aurangabad-bihar"): the name, then the name without its last word. */
async function findPlace(slug: string, lang: Lang): Promise<GeoPlace | null> {
  const words = slug.split('-').filter(Boolean).slice(0, 6);
  for (const count of [words.length, words.length - 1]) {
    if (count < 1) continue;
    try {
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(words.slice(0, count).join(' '))}&count=1&language=${lang}&format=json`, {
        signal: AbortSignal.timeout(4000),
      });
      const body = (await response.json()) as { results?: GeoPlace[] };
      const hit = body.results?.[0];
      if (hit && Number.isFinite(hit.latitude) && Number.isFinite(hit.longitude)) return hit;
    } catch {
      /* the app's own search still works */
    }
  }
  return null;
}

/** Free plan: search engines are told only about the pages that exist. */
function freeRobots(base: string): Response {
  const body = ['User-agent: *', 'Allow: /', 'Disallow: /api/', 'Disallow: /weather', 'Disallow: /aqi', 'Disallow: /*/weather', 'Disallow: /*/aqi', '', `Sitemap: ${base}/sitemap.xml`, ''].join('\n');
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}

function freeSitemap(base: string): Response {
  const day = new Date().toISOString().slice(0, 10);
  const urls = ['/', '/about/', '/privacy/', '/terms/', '/contact/'].map((p) => `<url><loc>${base}${p}</loc><lastmod>${day}</lastmod></url>`).join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(body, { headers: { 'content-type': 'application/xml', 'cache-control': 'public, max-age=3600' } });
}

/* ---------------- Requests ---------------- */

async function route(request: Request, env: WorkerEnv, ctx: WorkerContext, pages: PageHandler | null): Promise<Response> {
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

  if (!pages && path === '/robots.txt') return freeRobots(site(vars));
  if (!pages && path === '/sitemap.xml') return freeSitemap(site(vars));
  if (isPagePath(path)) {
    if (pages) return cachedPage(request, vars, ctx, pages);
    // One place lookup per address and edge location, not one per visit.
    return request.method === 'GET' ? edgeCached(`${url.origin}${url.pathname}`, ctx, () => pageInApp(request)) : pageInApp(request);
  }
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

/** The Worker: `pages` is the city page renderer in the full build, null in the free one; `socket` opens mail connections. */
export function createWorker(pages: PageHandler | null, socket: SocketOpener | null = null) {
  return {
    async fetch(request: Request, env: WorkerEnv, ctx: WorkerContext): Promise<Response> {
      setUp(env, socket);
      try {
        return withSecurityHeaders(await route(request, env, ctx, pages));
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
