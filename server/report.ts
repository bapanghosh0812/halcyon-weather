import { randomInt } from 'node:crypto';
import { EMAIL_PATTERN, REPORT_MAX_BYTES, reportRequestSchema, type ReportResponse } from '../shared/report-contract.ts';
import { safeParse } from '../shared/schema.ts';
import { SITE_URL } from '../shared/site.ts';
import { jsonStore, type JsonStore } from './blobs.ts';
import { GatewayError, errorResponse, json } from './errors.ts';
import { assertAllowedOrigin, assertJsonRequest, readBodyWithLimit, type Env, clientKey } from './guard.ts';
import { LOGO_CID, confirmationEmail, displayName, logoSource, teamEmail, type MailContent } from './reportEmails.ts';
import { buildMessage, SmtpSession, type SocketOpener } from './smtp.ts';
import { daySalt, istDay, KEEP, recordServerError, sha256 } from './usage.ts';

/**
 * /api/report: issue reports from the app, delivered by email through the
 * Halcyon mailbox (Gmail SMTP with an app password). The team receives the
 * full report; the reporter receives a branded confirmation with a reference.
 *
 * Nothing is stored except per-day counters that keep the form from being
 * used to flood a mailbox. The one for an address sits under a hash mixed with
 * that day's random salt, which is deleted right after the day has ended.
 */

export const REPORT_STORE = 'halcyon-reports';
const PER_ADDRESS_PER_DAY = 3;
/** Many people can share one connection (an office, a mobile network), so this is higher. */
const PER_CONNECTION_PER_DAY = 10;
/** Each report sends two emails, so this also protects the mailbox's own daily limit. */
export const PER_SITE_PER_DAY = 100;
const MIN_FILL_MS = 3000;

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  to: string;
}

export function smtpConfig(env: Env): SmtpConfig | null {
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS?.replace(/\s+/g, '');
  if (!user || !pass) return null;
  const port = Number(env.SMTP_PORT) || 465;
  return { host: env.SMTP_HOST?.trim() || 'smtp.gmail.com', port, user, pass, to: env.REPORT_TO?.trim() || user };
}

export interface InlineImage {
  cid: string;
  filename: string;
  contentType: string;
  content: Uint8Array;
}

export interface OutgoingMail extends MailContent {
  to: { name?: string; address: string };
  replyTo?: { name?: string; address: string };
  inlineImages?: InlineImage[];
  headers?: Record<string, string>;
}

/** Marks the confirmation as an automatic reply (RFC 3834), so out-of-office responders never answer it. */
export const AUTO_REPLY_HEADERS: Record<string, string> = { 'Auto-Submitted': 'auto-replied', 'X-Auto-Response-Suppress': 'All' };

export interface Mailer {
  send(mail: OutgoingMail): Promise<boolean>;
  close(): void;
}

let openSocket: SocketOpener | null = null;

/** Set once by the host: Cloudflare's `connect()` in the Worker, Node's TLS in local development. */
export function setMailSocket(open: SocketOpener | null): void {
  openSocket = open;
}

/** One SMTP connection (opened on the first email) reused for every email of a run. */
export function smtpMailer(config: SmtpConfig): Mailer {
  let session: Promise<SmtpSession> | null = null;
  const from = { name: 'Halcyon Weather', address: config.user };
  return {
    async send(mail) {
      if (!openSocket) {
        console.error('[report] email not sent: no socket on this host');
        return false;
      }
      try {
        session ??= SmtpSession.open(config, openSocket);
        await (await session).send(config.user, mail.to.address, buildMessage(from, mail));
        return true;
      } catch (error) {
        // The SMTP code says why (535: wrong app password) without exposing addresses or content.
        console.error(`[report] email not sent: ${error instanceof Error ? error.message : 'error'}`);
        const failed = session;
        session = null;
        void failed?.then((s) => s.quit()).catch(() => undefined);
        return false;
      }
    },
    close() {
      const open = session;
      session = null;
      void open?.then((s) => s.quit()).catch(() => undefined);
    },
  };
}

export function makeTicket(now: number): string {
  const d = new Date(now + 19_800_000); // India Standard Time, so the date matches the team's day
  const stamp = `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join('');
  return `HAL-${stamp}-${code}`;
}

export const siteUrl = (env: Env) => (env.SITE_URL || SITE_URL).replace(/\/$/, '');

let cachedLogo: Uint8Array | undefined;

/**
 * The logo, fetched once from the site and then kept for this instance. It is
 * attached to each email, so it shows in every client, including those that
 * block remote images. Without it the emails simply link to the site's copy.
 */
/** On Cloudflare the Worker reads its own static files directly (a fetch to its own address would loop). */
let assets: { fetch(request: Request): Promise<Response> } | null = null;
export function setAssets(fetcher: { fetch(request: Request): Promise<Response> } | null): void {
  assets = fetcher;
}

export async function siteLogo(site: string): Promise<Uint8Array | null> {
  if (cachedLogo) return cachedLogo;
  try {
    const url = `${site}/logo-mark.png`;
    const response = assets ? await assets.fetch(new Request(url)) : await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!response.ok || !(response.headers.get('content-type') ?? '').startsWith('image/png')) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > 150_000) return null;
    cachedLogo = bytes;
    return bytes;
  } catch {
    return null;
  }
}

/** One mailbox under all its spellings: without a +tag, and without the dots Gmail ignores. */
export function canonicalAddress(email: string): string {
  const at = email.lastIndexOf('@');
  const local = email.slice(0, at).toLowerCase().replace(/(?<=.)\+.*$/, '');
  const domain = email.slice(at + 1).toLowerCase();
  return domain === 'gmail.com' || domain === 'googlemail.com' ? `${local.replace(/\./g, '')}@gmail.com` : `${local}@${domain}`;
}

/**
 * Counts the report before anything is sent, so reports arriving side by side
 * cannot slip past the limit. When the count cannot be saved this throws, and
 * nothing is sent.
 */
async function countReport(store: JsonStore, email: string, day: string, clientIp: string): Promise<void> {
  // Invented addresses from one connection must not use up everybody's day.
  if (clientIp) {
    const from = (await sha256(`${await daySalt(store, day)}|${clientKey(clientIp)}`)).slice(0, 32);
    if ((await store.bump(`limit/${day}/ip-${from}`, KEEP.reportLimit)) > PER_CONNECTION_PER_DAY) {
      throw new GatewayError(429, 'rate_limited', 'You have already sent a few reports today. We will reply to those first.');
    }
  }
  const hash = (await sha256(`${await daySalt(store, day)}|${canonicalAddress(email)}`)).slice(0, 32);
  if ((await store.bump(`limit/${day}/${hash}`, KEEP.reportLimit)) > PER_ADDRESS_PER_DAY) {
    throw new GatewayError(429, 'rate_limited', 'You have already sent a few reports today. We will reply to those first.');
  }
  if ((await store.bump(`limit/${day}/all`, KEEP.reportLimit)) > PER_SITE_PER_DAY) {
    throw new GatewayError(429, 'rate_limited', 'We are receiving a lot of reports today. Please try again tomorrow.');
  }
}

export interface ReportDeps {
  env: Env;
  store?: JsonStore;
  mailer?: (config: SmtpConfig) => Mailer;
  logo?: (site: string) => Promise<Uint8Array | null>;
  now?: number;
  clientIp?: string;
}

export async function handleReportRequest(
  request: Request,
  { env, store = jsonStore(REPORT_STORE), mailer = smtpMailer, logo = siteLogo, now = Date.now(), clientIp = '' }: ReportDeps,
): Promise<Response> {
  try {
    const smtp = smtpConfig(env);
    if (request.method === 'GET') return json(200, { enabled: smtp !== null });
    if (request.method !== 'POST') throw new GatewayError(405, 'method_not_allowed', 'Use GET or POST.');

    assertAllowedOrigin(request, env);
    assertJsonRequest(request, REPORT_MAX_BYTES);
    let body: unknown;
    try {
      body = JSON.parse(await readBodyWithLimit(request, REPORT_MAX_BYTES));
    } catch (error) {
      if (error instanceof GatewayError) throw error;
      throw new GatewayError(400, 'bad_request', 'The report could not be read. Please try again.');
    }
    const parsed = safeParse(reportRequestSchema, body);
    if (!parsed.ok) throw new GatewayError(400, 'bad_request', 'Please check the form: choose a topic and write at least a short sentence.');
    const report = { ...parsed.value, email: parsed.value.email.trim().toLowerCase() };
    if (!EMAIL_PATTERN.test(report.email)) throw new GatewayError(400, 'bad_request', 'Please enter a valid email address.');

    const ticket = makeTicket(now);
    // Bots fill the hidden field or submit instantly: answer as usual, send nothing.
    if (report.website?.trim() || report.elapsedMs < MIN_FILL_MS) {
      return json(200, { ok: true, ticket, confirmationSent: true } satisfies ReportResponse);
    }
    if (!smtp) throw new GatewayError(503, 'not_configured', 'Reporting is not available right now. Please try again later.');

    // India time, the same day the nightly report covers.
    await countReport(store, report.email, istDay(now), clientIp);

    const site = siteUrl(env);
    const name = displayName(report.name);
    const reporter = { ...(name ? { name } : {}), address: report.email };
    const logoBytes = await logo(site).catch(() => null);
    const logoSrc = logoSource(site, logoBytes !== null);
    const inlineImages = logoBytes ? [{ cid: LOGO_CID, filename: 'halcyon.png', contentType: 'image/png', content: logoBytes }] : [];
    const connection = mailer(smtp);
    let confirmationSent = false;
    try {
      const delivered = await connection.send({
        ...teamEmail(report, ticket, site, new Date(now), logoSrc),
        to: { name: 'Halcyon team', address: smtp.to },
        replyTo: reporter,
        inlineImages,
      });
      if (!delivered) throw new GatewayError(502, 'upstream_error', 'Your report could not be sent right now. Please try again in a minute.');
      confirmationSent = await connection.send({ ...confirmationEmail(report, ticket, site, logoSrc), to: reporter, inlineImages, headers: AUTO_REPLY_HEADERS });
    } finally {
      connection.close();
    }

    return json(200, { ok: true, ticket, confirmationSent } satisfies ReportResponse);
  } catch (error) {
    if (error instanceof GatewayError) return errorResponse(error);
    await recordServerError('report', error);
    return errorResponse(new GatewayError(502, 'upstream_error', 'Your report could not be sent right now. Please try again in a minute.'));
  }
}
