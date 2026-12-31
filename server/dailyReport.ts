import { COPIED_KEY, jsonStore, oldKvStore, type JsonStore } from './blobs.ts';
import type { Env } from './guard.ts';
import { PUSH_STORE } from './push.ts';
import { PER_SITE_PER_DAY, REPORT_STORE, siteLogo, siteUrl, smtpConfig, smtpMailer, type Mailer, type SmtpConfig } from './report.ts';
import { LOGO_CID, escapeHtml, logoSource, shell } from './reportEmails.ts';
import { USAGE_STORE, istDay, type CrashRecord } from './usage.ts';

/**
 * The owner's nightly email, sent at midnight in India: the day's anonymous visitors, installs, alert
 * devices, reports and crashes, compared with the day before. As soon as the
 * day is counted, and before the email, its salts are deleted, which makes
 * that day's hashes impossible to link to anyone; afterwards entries past
 * their time are cleared away.
 */

export interface CrashSummary extends CrashRecord {
  id: string;
}

export interface DaySummary {
  day: string;
  visitors: number;
  installs: number;
  surfaces: Record<string, number>;
  platforms: Record<string, number>;
  countries: Record<string, number>;
  languages: Record<string, number>;
  versions: Record<string, number>;
  /** Visitors who had alerts switched on. */
  alertsOn: number;
  /** All devices subscribed to alerts right now. */
  alertDevices: number;
  reports: number;
  crashEvents: number;
  crashes: CrashSummary[];
}

const DAY_MS = 86_400_000;
/** For entries without an expiry of their own (days). */
const OLD_KEYS_KEEP = { visit: 3, crash: 30, limit: 2 };
/** Workers KV allows 1,000 deletes a day; what is left over goes the next night. */
const MAX_DELETES = 500;
/** The Workers KV copy of the alert subscriptions stays this long after the move to the database, in case a release has to be undone. */
const KV_COPY_KEEP_MS = 7 * DAY_MS;

const bump = (record: Record<string, number>, key: string) => {
  record[key] = (record[key] ?? 0) + 1;
};

async function inBatches<T>(items: T[], size: number, work: (item: T) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map((item) => work(item).catch(() => undefined)));
}

/** Counts one day from the stored keys. */
export async function summariseDay(day: string, store: JsonStore, extra: { alertDevices: number; reports: number }): Promise<DaySummary> {
  const summary: DaySummary = {
    day,
    visitors: 0,
    installs: 0,
    surfaces: {},
    platforms: {},
    countries: {},
    languages: {},
    versions: {},
    alertsOn: 0,
    alertDevices: extra.alertDevices,
    reports: extra.reports,
    crashEvents: 0,
    crashes: [],
  };

  // v/<day>/<hash>, with <surface>_<platform>_<country>_<lang>_<alerts>_<version> as its value (once the last part of the key).
  const seen = new Set<string>();
  for (const [key, value] of await store.entries<unknown>(`v/${day}/`)) {
    const [, , hash, inKey] = key.split('/');
    const facts = inKey ?? value;
    if (!hash || typeof facts !== 'string' || seen.has(hash)) continue;
    const [surface, platform, country, lang, alerts, version] = facts.split('_');
    if (!surface || !platform || !country || !lang || !version) continue;
    seen.add(hash);
    summary.visitors += 1;
    bump(summary.surfaces, surface);
    bump(summary.platforms, platform);
    bump(summary.countries, country);
    bump(summary.languages, lang);
    bump(summary.versions, version);
    if (alerts === '1') summary.alertsOn += 1;
  }
  summary.installs = new Set((await store.list(`i/${day}/`)).map((key) => key.split('/')[2])).size;

  const crashes: CrashSummary[] = (await store.entries<CrashRecord>(`x/${day}/`)).map(([key, record]) => ({ ...record, id: key.split('/')[2] ?? key }));
  crashes.sort((a, b) => b.n - a.n);
  summary.crashEvents = crashes.reduce((total, c) => total + c.n, 0);
  summary.crashes = crashes.slice(0, 8);
  return summary;
}

/* ---------------- Email ---------------- */

const INK = '#13203f';
const MUTED = '#5a6688';
const FAINT = '#7a84a0';

const regionName = (() => {
  try {
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    return (code: string) => (code === 'XX' ? 'Unknown' : (names.of(code) ?? code));
  } catch {
    return (code: string) => code;
  }
})();

const languageName = (() => {
  try {
    const names = new Intl.DisplayNames(['en'], { type: 'language' });
    return (code: string) => (code === 'xx' ? 'Unknown' : (names.of(code) ?? code));
  } catch {
    return (code: string) => code;
  }
})();

const SURFACE_LABEL: Record<string, string> = { installed: 'Installed app', browser: 'Browser', play: 'Play Store app', page: 'City page' };
const PLATFORM_LABEL: Record<string, string> = { android: 'Android', ios: 'iPhone / iPad', windows: 'Windows', mac: 'Mac', linux: 'Linux', chromeos: 'ChromeOS', other: 'Other' };

const top = (record: Record<string, number>, limit: number) =>
  Object.entries(record)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);

const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '0%');

function change(now: number, before: number | undefined): string {
  if (before === undefined) return '';
  if (before === 0) return now > 0 ? 'new' : 'same as the day before';
  const delta = Math.round(((now - before) / before) * 100);
  return delta === 0 ? 'same as the day before' : `${delta > 0 ? '+' : ''}${delta}% vs the day before`;
}

const prettyDay = (day: string) =>
  new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

function table(rows: [string, string][]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:5px 0;font-size:14px;color:${INK};">${escapeHtml(k)}</td><td align="right" style="padding:5px 0;font-size:14px;color:${INK};font-weight:600;">${escapeHtml(v)}</td></tr>`,
    )
    .join('')}</table>`;
}

const heading = (text: string) => `<h2 style="margin:26px 0 8px;font-size:15px;color:${INK};">${escapeHtml(text)}</h2>`;

const stat = (label: string, value: string, note = '') =>
  `<td valign="top" style="padding:12px 14px;background:#f4f7fc;border-radius:12px;">` +
  `<p style="margin:0;font-size:12px;color:${FAINT};">${escapeHtml(label)}</p>` +
  `<p style="margin:4px 0 0;font-size:20px;font-weight:600;color:${INK};">${escapeHtml(value)}</p>` +
  (note ? `<p style="margin:2px 0 0;font-size:12px;color:${MUTED};">${escapeHtml(note)}</p>` : '') +
  `</td>`;

export function dailyEmail(summary: DaySummary, previous: DaySummary | null, site: string, logo = logoSource(site, false)) {
  const s = summary;
  const subject = `Halcyon daily: ${s.visitors} visitor${s.visitors === 1 ? '' : 's'}, ${s.crashEvents} crash${s.crashEvents === 1 ? '' : 'es'} (${prettyDay(s.day)})`;
  const countries = top(s.countries, 10).map(([cc, n]) => [regionName(cc), `${n} (${pct(n, s.visitors)})`] as [string, string]);
  const surfaces = top(s.surfaces, 5).map(([k, n]) => [SURFACE_LABEL[k] ?? k, `${n} (${pct(n, s.visitors)})`] as [string, string]);
  const platforms = top(s.platforms, 7).map(([k, n]) => [PLATFORM_LABEL[k] ?? k, `${n} (${pct(n, s.visitors)})`] as [string, string]);
  const languages = top(s.languages, 5).map(([k, n]) => [languageName(k), `${n}`] as [string, string]);
  const versions = top(s.versions, 4).map(([k, n]) => [k.endsWith('-page') ? 'City page' : `Version ${k}`, `${n}`] as [string, string]);

  const crashRows = s.crashes.length
    ? s.crashes
        .map(
          (c) =>
            `<div style="margin:0 0 10px;padding:12px 14px;background:#fff6f4;border-radius:12px;">` +
            `<p style="margin:0;font-size:14px;color:${INK};font-weight:600;">${escapeHtml(c.message)}</p>` +
            `<p style="margin:4px 0 0;font-size:12px;color:${MUTED};">${c.n} time${c.n === 1 ? '' : 's'} · ${escapeHtml(c.where)}${c.frame ? ` · ${escapeHtml(c.frame)}` : ''}${c.versions.length ? ` · v${escapeHtml(c.versions.join(', v'))}` : ''}${c.screens.length ? ` · ${escapeHtml(c.screens.join(', '))}` : ''}</p>` +
            `</div>`,
        )
        .join('')
    : `<p style="margin:0;font-size:14px;color:${MUTED};">No crashes. Everything ran smoothly.</p>`;

  const body = `
<h1 style="margin:0 0 4px;font-size:22px;line-height:1.3;font-weight:600;color:${INK};">Yesterday on Halcyon</h1>
<p style="margin:0 0 18px;font-size:14px;color:${MUTED};">${escapeHtml(prettyDay(s.day))}, India time</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="8" border="0" style="margin:0 -8px;"><tr>
${stat('Visitors', String(s.visitors), change(s.visitors, previous?.visitors))}
${stat('New installs', String(s.installs), change(s.installs, previous?.installs))}
</tr><tr>
${stat('Devices with alerts', String(s.alertDevices))}
${stat('Reports received', String(s.reports))}
</tr></table>
${heading('Where they opened Halcyon')}${surfaces.length ? table(surfaces) : '<p style="margin:0;font-size:14px;color:#5a6688;">No visits recorded.</p>'}
${heading('Top countries')}${countries.length ? table(countries) : ''}
${heading('Devices')}${platforms.length ? table(platforms) : ''}
${heading('Languages')}${languages.length ? table(languages) : ''}
${heading('App versions')}${versions.length ? table(versions) : ''}
${heading(`Crashes and errors: ${s.crashEvents}`)}${crashRows}`;

  const footer =
    'Counts are anonymous. Each device is counted once a day from a one-way hash that cannot be traced back and is forgotten the next day; no IP address, name or location is stored.';
  const lines = [
    `Yesterday on Halcyon (${prettyDay(s.day)}, India time)`,
    '',
    `Visitors: ${s.visitors} ${change(s.visitors, previous?.visitors)}`.trim(),
    `New installs: ${s.installs}`,
    `Devices with alerts: ${s.alertDevices}`,
    `Reports received: ${s.reports}`,
    '',
    'Where they opened Halcyon:',
    ...surfaces.map(([k, v]) => `- ${k}: ${v}`),
    '',
    'Top countries:',
    ...countries.map(([k, v]) => `- ${k}: ${v}`),
    '',
    'Devices:',
    ...platforms.map(([k, v]) => `- ${k}: ${v}`),
    '',
    `Crashes and errors: ${s.crashEvents}`,
    ...s.crashes.map((c) => `- ${c.n}× ${c.message}${c.frame ? ` (${c.frame})` : ''}`),
    '',
    footer,
  ];
  return { subject, text: lines.join('\n'), html: shell(logo, subject, `${s.visitors} visitors and ${s.crashEvents} crashes on ${prettyDay(s.day)}.`, body, escapeHtml(footer)) };
}

/* ---------------- The scheduled run ---------------- */

export interface DailyDeps {
  env: Env;
  store?: JsonStore;
  pushStore?: JsonStore;
  reportStore?: JsonStore;
  mailer?: (config: SmtpConfig) => Mailer;
  logo?: (site: string) => Promise<Uint8Array | null>;
  now?: number;
}

/** Older than `days` before `day` (both YYYY-MM-DD). */
const olderThan = (keyDay: string | undefined, day: string, days: number) =>
  Boolean(keyDay) && Date.parse(`${keyDay}T00:00:00Z`) < Date.parse(`${day}T00:00:00Z`) - days * DAY_MS;

/** Deletes the salts of finished days: their hashes can then never be linked to anyone. */
async function forgetSalts(stores: JsonStore[], today: string): Promise<void> {
  for (const store of stores) await store.delete((await store.list('salt/')).filter((key) => olderThan(key.split('/')[1], today, 0)));
}

/** Entries written before they carried an expiry of their own, or left in Workers KV after the move to the database. */
async function clearOldKeys(usage: JsonStore, reports: JsonStore, push: JsonStore | null, today: string): Promise<void> {
  const old: [JsonStore, string][] = [];
  const collect = async (store: JsonStore, prefix: string, days: number) => {
    for (const key of await store.list(prefix)) if (olderThan(key.split('/')[1], today, days)) old.push([store, key]);
  };
  await collect(usage, 'v/', OLD_KEYS_KEEP.visit);
  await collect(usage, 'i/', OLD_KEYS_KEEP.visit);
  await collect(usage, 'x/', OLD_KEYS_KEEP.crash);
  await collect(reports, 'limit/', OLD_KEYS_KEEP.limit);
  if (push) for (const key of await push.list('sub/')) old.push([push, key]);
  await inBatches(old.slice(0, MAX_DELETES), 25, ([store, key]) => store.delete(key));
}

export async function runDailyReport({
  env,
  store = jsonStore(USAGE_STORE),
  pushStore = jsonStore(PUSH_STORE),
  reportStore = jsonStore(REPORT_STORE),
  mailer = smtpMailer,
  logo = siteLogo,
  now = Date.now(),
}: DailyDeps): Promise<{ summary: DaySummary; emailed: boolean }> {
  const today = istDay(now);
  // Sent at midnight in India, for the day that has just ended; the ten minutes keep a run that starts a moment early on the right day.
  const day = istDay(now + 10 * 60_000 - DAY_MS);
  const previousDay = istDay(now + 10 * 60_000 - 2 * DAY_MS);

  const [alertDevices, reports] = await Promise.all([
    pushStore
      .list('sub/')
      .then((keys) => keys.length)
      .catch(() => 0),
    reportStore.get<number>(`limit/${day}/all`).catch(() => null),
  ]);
  const oldUsage = oldKvStore(USAGE_STORE);
  const oldReports = oldKvStore(REPORT_STORE);
  // Reports past the daily limit are counted too, but never sent.
  const summary = await summariseDay(day, store, { alertDevices, reports: Math.min(reports ?? 0, PER_SITE_PER_DAY) });
  const previous = await store
    .get<DaySummary>(`sum/${previousDay}`)
    .then((found) => found ?? oldUsage?.get<DaySummary>(`sum/${previousDay}`) ?? null)
    .catch(() => null);
  await store.set(`sum/${day}`, summary);
  // Before the email, so a mail server that does not answer cannot keep them alive.
  await forgetSalts([store, reportStore, ...(oldUsage ? [oldUsage] : [])], today);

  let emailed = false;
  const smtp = smtpConfig(env);
  if (smtp) {
    const site = siteUrl(env);
    const logoBytes = await logo(site).catch(() => null);
    const content = dailyEmail(summary, previous, site, logoSource(site, logoBytes !== null));
    const connection = mailer(smtp);
    try {
      emailed = await connection.send({
        ...content,
        to: { name: 'Halcyon team', address: smtp.to },
        inlineImages: logoBytes ? [{ cid: LOGO_CID, filename: 'halcyon.png', contentType: 'image/png', content: logoBytes }] : [],
      });
    } finally {
      connection.close();
    }
  }

  await store.purge();
  await reportStore.purge();
  const copiedAt = await pushStore.get<number>(COPIED_KEY);
  const oldPush = copiedAt !== null && now - copiedAt > KV_COPY_KEEP_MS ? oldKvStore(PUSH_STORE) : null;
  await clearOldKeys(oldUsage ?? store, oldReports ?? reportStore, oldPush, today);

  return { summary, emailed };
}

/**
 * Asks Workers Builds to build the site again, so the pages carry the new
 * day's forecast. Only a Cloudflare address is ever called, and the address,
 * which is a secret, is never logged. Returns what happened, for the log.
 */
export async function triggerRebuild(env: Record<string, string | undefined>): Promise<'off' | 'refused' | 'asked' | 'failed'> {
  const hook = env.DEPLOY_HOOK_URL?.trim();
  if (!hook) return 'off';
  if (!hook.startsWith('https://api.cloudflare.com/')) return 'refused';
  try {
    const response = await fetch(hook, { method: 'POST', signal: AbortSignal.timeout(10_000) });
    return response.ok ? 'asked' : 'failed';
  } catch {
    return 'failed';
  }
}
