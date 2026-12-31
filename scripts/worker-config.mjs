// Writes wrangler.jsonc. Run by `npm run deploy` and `npm run worker:config`.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Cloudflare KV namespace "halcyon-store" (not a secret: it only names the storage inside this account). */
export const KV_ID = process.env.HALCYON_KV_ID || '7899c165566f4b28b0d66794f21200e3';

/**
 * Cloudflare D1 database "halcyon" for counts, alert subscriptions and report
 * limits (not a secret either). Without an id the Worker keeps them in KV, which
 * allows only 1,000 writes a day.
 */
export const D1_ID = process.env.HALCYON_D1_ID || '62e91937-3e82-4e9a-81e6-8cc9680820c7';

/**
 * Requests per connection and minute on each /api/ address, counted at every
 * Cloudflare location. Many mobile users in India share one address, so these
 * are not lower. The namespace ids only have to be unique in the account.
 */
export const RATE_LIMITS = [
  { name: 'RL_READ', namespace_id: '7001', simple: { limit: 120, period: 60 } },
  { name: 'RL_WRITE', namespace_id: '7002', simple: { limit: 10, period: 60 } },
  { name: 'RL_AI', namespace_id: '7003', simple: { limit: 8, period: 60 } },
  { name: 'RL_REPORT', namespace_id: '7004', simple: { limit: 3, period: 60 } },
];

/** Keep in step with CRONS in worker/app.ts. */
export const CRONS = ['*/10 * * * *', '*/15 * * * *', '*/5 * * * *', '30 18 * * *'];

/**
 * Only /api/* starts the Worker. The pages are named as exceptions as well, so
 * that a crawler asking for a town without a file gets 404.html from the file
 * server and never a Worker start.
 */
export const WORKER_ROUTES = ['/api/*', '!/weather*', '!/aqi*', '!/sitemap*', '!/robots.txt', '!/towns/*', '!/assets/*'];

/**
 * A Worker on the Free plan holds 20,000 files, so the pages of some languages
 * are served by a second Worker that is only files: nothing runs, and requests
 * to static files are free and unlimited
 * (developers.cloudflare.com/workers/static-assets/billing-and-limitations/).
 * Its routes on the site's own addresses run before the main Worker's domain
 * (developers.cloudflare.com/workers/configuration/routing/custom-domains/#interaction-with-routes),
 * and a route's path is the folder of the files
 * (developers.cloudflare.com/workers/static-assets/routing/advanced/serving-a-subdirectory/).
 * The build token of Workers Builds may edit routes
 * (developers.cloudflare.com/workers/ci-cd/builds/configuration/#api-token).
 *
 * To switch off: set `on` to false, release, then delete the Worker
 * "halcyon-pages" in the dashboard, or its routes keep serving the old files.
 * Moving a language back to the main Worker needs the same care.
 */
export const PAGES_WORKER = {
  on: true,
  name: 'halcyon-pages',
  zone: 'halcyonweather.com',
  langs: ['hi', 'mr', 'ta', 'ar', 'fa', 'fr', 'es', 'pt', 'ja', 'th', 'id', 'vi', 'tr', 'ru', 'ko', 'de', 'it', 'pl', 'nl', 'uk', 'zh'],
};

export function pagesWorkerConfig() {
  return {
    name: PAGES_WORKER.name,
    compatibility_date: '2026-12-01',
    workers_dev: false,
    preview_urls: false,
    // One route a language; the leading * covers www as well.
    routes: PAGES_WORKER.langs.map((lang) => ({ pattern: `*${PAGES_WORKER.zone}/${lang}/*`, zone_name: PAGES_WORKER.zone })),
    assets: { directory: './dist-pages', not_found_handling: '404-page', html_handling: 'drop-trailing-slash' },
  };
}

export const PAGES_CONFIG = 'wrangler.pages.jsonc';

/** @param {{ d1?: string }} [options] */
export function workerConfig({ d1 = D1_ID } = {}) {
  return {
    name: 'halcyon-weather',
    main: 'worker/index.ts',
    compatibility_date: '2026-12-01',
    compatibility_flags: ['nodejs_compat'],
    // The site answers on its own domain only, where its firewall rules are.
    workers_dev: false,
    preview_urls: false,
    assets: {
      directory: './dist',
      binding: 'ASSETS',
      // Addresses without a file get a real 404 (dist/404.html, which still opens any town live), so search engines drop them.
      not_found_handling: '404-page',
      // /about is the address of about/index.html, without a detour over /about/.
      html_handling: 'drop-trailing-slash',
      run_worker_first: WORKER_ROUTES,
    },
    kv_namespaces: [{ binding: 'STORE', id: KV_ID }],
    ...(d1 ? { d1_databases: [{ binding: 'DB', database_name: 'halcyon', database_id: d1 }] } : {}),
    ratelimits: RATE_LIMITS,
    triggers: { crons: CRONS },
    vars: { SITE_URL: 'https://halcyonweather.com' },
    // Errors and the summary line of each job only: one log entry per request would keep a visitor's
    // IP address next to the coordinates they asked about.
    observability: { enabled: true, redact_query_string: true, logs: { enabled: true, invocation_logs: false } },
  };
}

/**
 * What dist/status.json tells the app: which server features have their keys,
 * and the public key alerts subscribe with; never any other key. Null when the
 * build settings hold no keys at all (the Worker may still have its own), so
 * the app asks the API instead.
 * @param {Record<string, string | undefined>} env
 */
export function statusFile(env) {
  const has = (name) => Boolean(env[name]?.trim());
  // The same choice as server/providers/index.ts: a key under the general name counts when its provider is recognised.
  const ai = has('GROQ_API_KEY') || has('GEMINI_API_KEY') || has('ANTHROPIC_API_KEY') || /^(gsk_|sk-ant-|AIza)/.test(env.AI_API_KEY?.trim() ?? '');
  const report = has('SMTP_USER') && has('SMTP_PASS');
  const notify = has('VAPID_PUBLIC_KEY') && has('VAPID_PRIVATE_KEY');
  if (!ai && !report && !notify) return null;
  return { ai, report, notify, ...(notify ? { vapidPublicKey: env.VAPID_PUBLIC_KEY.trim() } : {}) };
}

const generated = (config) => `// Generated by scripts/worker-config.mjs; edit that file, not this one.\n${JSON.stringify(config, null, 2)}\n`;

export function writeConfig() {
  writeFileSync('wrangler.jsonc', generated(workerConfig()));
  if (PAGES_WORKER.on) writeFileSync(PAGES_CONFIG, generated(pagesWorkerConfig()));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeConfig();
