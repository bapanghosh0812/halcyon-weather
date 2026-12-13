// Cloudflare's deploy step (Workers Builds runs `npm run deploy` after `npm run build`).
//
// 1. Deploys the full app (wrangler.jsonc): app, APIs, scheduled jobs and the
//    64,725 weather pages. That needs the Workers Paid plan.
// 2. If Cloudflare refuses it because of the plan (the Free plan allows a
//    3 MB Worker; the city catalogue alone is ~3 MB), deploys the Free-plan
//    build (wrangler.free.jsonc) instead: everything except the weather pages.
// 3. Copies the keys from the build settings (Settings → Builds → Variables and
//    secrets) into the Worker's own secrets, so they are entered in one place.
//    Only their names are ever printed.
// 4. After a full deploy, tells search engines about the main pages (IndexNow).
//
// So after upgrading to Workers Paid, one redeploy turns the weather pages on,
// with no code change.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeConfigs } from './worker-config.mjs';

writeConfigs();

function wrangler(args) {
  const result = spawnSync('npx', ['--yes', 'wrangler@4', ...args], { encoding: 'utf8', shell: process.platform === 'win32', env: process.env });
  process.stdout.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  return { ok: result.status === 0, output: `${result.stdout ?? ''}\n${result.stderr ?? ''}` };
}

/** Every key the Worker reads (see .env.example). */
const KEYS = [
  'GROQ_API_KEY',
  'GEMINI_API_KEY',
  'ANTHROPIC_API_KEY',
  'AI_API_KEY',
  'AI_PROVIDER',
  'AI_MODEL',
  'ALLOWED_ORIGINS',
  'WAQI_TOKEN',
  'CPCB_API_KEY',
  'CPCB_RELAY_URL',
  'VAPID_PUBLIC_KEY',
  'VAPID_PRIVATE_KEY',
  'VAPID_SUBJECT',
  'SMTP_USER',
  'SMTP_PASS',
  'SMTP_HOST',
  'SMTP_PORT',
  'REPORT_TO',
];

function copyKeys(config) {
  const secrets = Object.fromEntries(KEYS.map((name) => [name, process.env[name]?.trim()]).filter(([, value]) => value));
  const names = Object.keys(secrets);
  if (!names.length) {
    console.log('[deploy] No keys in the build settings to copy; the Worker keeps the secrets it has.');
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'halcyon-keys-'));
  const file = join(dir, 'secrets.json');
  try {
    writeFileSync(file, JSON.stringify(secrets), { mode: 0o600 });
    const result = wrangler(['secret', 'bulk', file, '--config', config]);
    console.log(result.ok ? `[deploy] Keys copied into the Worker's secrets: ${names.join(', ')}` : '[deploy] Could not copy the keys into the Worker; see the log above.');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// What Cloudflare says when the plan, not the code, is the problem.
const PLAN_LIMIT = /size limit|exceeds? the .*limit|too large|10027|startup|cpu time limit|10021|paid plan|workers paid/i;

function deployFree(reason) {
  console.log(`\n[deploy] ${reason} Deploying the Free-plan build: app, AI, live data, alerts and reports; weather pages open in the app instead.\n`);
  const free = wrangler(['deploy', '--config', 'wrangler.free.jsonc']);
  if (free.ok) copyKeys('wrangler.free.jsonc');
  process.exit(free.ok ? 0 : 1);
}

// Cloudflare accepts the full build's size on the Free plan, but its city pages then run past the
// Free plan's 10 ms of CPU per request whenever crawlers visit them. So the full build is opt-in:
// set HALCYON_BUILD=full under Settings → Builds → Variables and secrets after moving to Workers Paid.
if (process.env.HALCYON_BUILD?.trim().toLowerCase() !== 'full') deployFree('HALCYON_BUILD is not "full".');

console.log('\n[deploy] Trying the full app (needs the Workers Paid plan)…\n');
const full = wrangler(['deploy', '--config', 'wrangler.jsonc']);
if (full.ok) {
  console.log('\n[deploy] Full app is live, weather pages included.');
  copyKeys('wrangler.jsonc');
  const indexnow = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', 'scripts/indexnow.mts'], { encoding: 'utf8', env: process.env });
  process.stdout.write(indexnow.stdout ?? '');
  process.exit(0);
}

if (!PLAN_LIMIT.test(full.output)) {
  console.error('\n[deploy] The full deploy failed for a reason other than the plan; nothing was changed. See the log above.');
  process.exit(1);
}

deployFree('The plan cannot take the full app (Workers Free).');
