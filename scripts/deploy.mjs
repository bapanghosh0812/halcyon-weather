// Cloudflare's deploy step (Workers Builds runs `npm run deploy` after `npm run build`).
//
// 1. Writes dist/status.json, which tells the app which server features are switched on, so opening
//    the app does not start the Worker just to ask.
// 2. Deploys the pages of some languages to a second, files-only Worker (see worker-config.mjs). If
//    that fails, nothing else is deployed: the live site keeps all its pages.
// 3. Deploys the Worker with the app and the other weather pages as its files. If Cloudflare refuses,
//    the build fails and the live site stays as it is.
// 4. Copies the keys from the build settings (Settings → Builds → Variables and secrets) into the
//    Worker's own secrets, so they are entered in one place. Only their names are ever printed.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PAGES_CONFIG, PAGES_WORKER, statusFile, writeConfig } from './worker-config.mjs';

/** Every key the Worker reads (see .env.example). */
const KEYS = [
  'GROQ_API_KEY',
  'GEMINI_API_KEY',
  'ANTHROPIC_API_KEY',
  'AI_API_KEY',
  'AI_PROVIDER',
  'AI_MODEL',
  'AI_DAILY_LIMIT',
  'ALLOWED_ORIGINS',
  'WAQI_TOKEN',
  'CPCB_API_KEY',
  'CPCB_RELAY_URL',
  'DEPLOY_HOOK_URL',
  'VAPID_PUBLIC_KEY',
  'VAPID_PRIVATE_KEY',
  'VAPID_SUBJECT',
  'SMTP_USER',
  'SMTP_PASS',
  'SMTP_HOST',
  'SMTP_PORT',
  'REPORT_TO',
];

/** Wrangler gets the environment without the keys: it has no use for them. */
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !KEYS.includes(name)));

/**
 * Workers Builds tells wrangler which Worker the build belongs to, and wrangler then deploys any
 * config under that name: the pages Worker would overwrite the app's. It must not see these.
 */
const CI_NAMING = ['WRANGLER_CI_OVERRIDE_NAME', 'WRANGLER_CI_MATCH_TAG', 'WRANGLER_OUTPUT_FILE_PATH', 'WRANGLER_OUTPUT_FILE_DIRECTORY'];

function wrangler(args, environment = env) {
  // The version in package-lock.json, never whatever is newest.
  const result = spawnSync('npx', ['--no-install', 'wrangler', ...args], { stdio: 'inherit', shell: process.platform === 'win32', env: environment });
  return result.status === 0;
}

const status = statusFile(process.env);
if (status) writeFileSync('dist/status.json', `${JSON.stringify(status)}\n`);
else rmSync('dist/status.json', { force: true });

writeConfig();
if (PAGES_WORKER.on && !wrangler(['deploy', '--config', PAGES_CONFIG], Object.fromEntries(Object.entries(env).filter(([name]) => !CI_NAMING.includes(name))))) {
  console.error(`\n[deploy] The pages Worker "${PAGES_WORKER.name}" failed to deploy, so nothing else was deployed. See the log above.`);
  process.exit(1);
}
if (!wrangler(['deploy'])) {
  console.error('\n[deploy] The deploy failed; the live site is unchanged. See the log above.');
  process.exit(1);
}

const secrets = Object.fromEntries(KEYS.map((name) => [name, process.env[name]?.trim()]).filter(([, value]) => value));
const names = Object.keys(secrets);
if (!names.length) {
  console.log('[deploy] No keys in the build settings to copy; the Worker keeps the secrets it has.');
  process.exit(0);
}
const dir = mkdtempSync(join(tmpdir(), 'halcyon-keys-'));
let copied = false;
try {
  const file = join(dir, 'secrets.json');
  writeFileSync(file, JSON.stringify(secrets), { mode: 0o600 });
  copied = wrangler(['secret', 'bulk', file]);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(copied ? `[deploy] Keys copied into the Worker's secrets: ${names.join(', ')}` : '[deploy] Live, but the keys could not be copied into the Worker; see the log above.');
process.exit(copied ? 0 : 1);
