import { beforeEach, describe, expect, it } from 'vitest';
import type { ReportRequest } from '../../shared/report-contract.ts';
import { jsonStore, resetMemoryStores } from './blobs.ts';
import { handleReportRequest, makeTicket, smtpConfig, type Mailer, type OutgoingMail } from './report.ts';
import { confirmationEmail, displayName, escapeHtml, teamEmail } from './reportEmails.ts';

const ORIGIN = 'https://halcyon.example';
const ENV = { SMTP_USER: 'team@halcyon.example', SMTP_PASS: 'abcd efgh ijkl mnop', SITE_URL: ORIGIN, URL: ORIGIN };
const NOW = Date.UTC(2026, 10, 29, 6, 0); // 29 Nov 2026, 11:30 in Kolkata

const valid: ReportRequest = {
  topic: 'air',
  message: 'The air quality for Durgapur looks much higher than the CPCB station.',
  email: 'Reporter@Example.com',
  name: 'Asha Roy',
  context: { version: '1.3.0', place: 'Durgapur, West Bengal', screen: 'Halcyon AI', online: true, installed: false },
  elapsedMs: 12_000,
};

const request = (payload: unknown, { origin = ORIGIN, method = 'POST', type = 'application/json' } = {}) =>
  new Request(`${ORIGIN}/api/report`, {
    method,
    headers: { origin, 'content-type': type },
    ...(method === 'POST' ? { body: typeof payload === 'string' ? payload : JSON.stringify(payload) } : {}),
  });

interface FakeMailer {
  sent: OutgoingMail[];
  factory: () => Mailer;
}

/** Records every email; `results` decides, call by call, whether delivery succeeds. */
function fakeMailer(results: boolean[] = []): FakeMailer {
  const sent: OutgoingMail[] = [];
  return {
    sent,
    factory: () => ({
      send: async (mail) => {
        sent.push(mail);
        return results[sent.length - 1] ?? true;
      },
      close: () => undefined,
    }),
  };
}

const store = () => jsonStore('report-tests');
const noLogo = async () => null;
const run = (req: Request, mailer: FakeMailer, env: Record<string, string> = ENV, logo: (site: string) => Promise<Uint8Array | null> = noLogo) =>
  handleReportRequest(req, { env, store: store(), mailer: mailer.factory, logo, now: NOW });

beforeEach(() => resetMemoryStores());

describe('report endpoint', () => {
  it('says whether email delivery is configured', async () => {
    const mailer = fakeMailer();
    const on = await run(request(null, { method: 'GET' }), mailer);
    expect(await on.json()).toEqual({ enabled: true });
    const off = await run(request(null, { method: 'GET' }), mailer, { URL: ORIGIN });
    expect(await off.json()).toEqual({ enabled: false });
  });

  it('emails the team, then confirms to the reporter', async () => {
    const mailer = fakeMailer();
    const response = await run(request(valid), mailer);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok: boolean; ticket: string; confirmationSent: boolean };
    expect(body.ok).toBe(true);
    expect(body.confirmationSent).toBe(true);
    expect(body.ticket).toMatch(/^HAL-261129-[A-HJ-NP-Z2-9]{4}$/);

    expect(mailer.sent).toHaveLength(2);
    const [team, confirmation] = mailer.sent;
    expect(team?.to.address).toBe('team@halcyon.example');
    expect(team?.replyTo).toEqual({ name: 'Asha Roy', address: 'reporter@example.com' });
    expect(team?.subject).toContain(body.ticket);
    expect(team?.text).toContain(valid.message);
    expect(team?.text).toContain('Place: Durgapur, West Bengal');
    expect(confirmation?.to).toEqual({ name: 'Asha Roy', address: 'reporter@example.com' });
    expect(confirmation?.subject).toContain(body.ticket);
    expect(confirmation?.html).toContain(`${ORIGIN}/logo-mark.png`);
    expect(confirmation?.html).toContain(`href="${ORIGIN}/"`);
    expect(confirmation?.headers).toEqual({ 'Auto-Submitted': 'auto-replied', 'X-Auto-Response-Suppress': 'All' });
    expect(team?.headers).toBeUndefined();
  });

  it('keeps the confirmation free of phishing-style wording', async () => {
    const mailer = fakeMailer();
    await run(request(valid), mailer);
    const confirmation = mailer.sent[1];
    for (const part of [confirmation?.html ?? '', confirmation?.text ?? '']) {
      expect(part).not.toMatch(/if (that|this) (was|wasn.t) not you|ignore this email|verify|password|account/i);
      expect(part).toContain('reply to this email');
    }
    expect((confirmation?.html.match(/<a /g) ?? []).length).toBe(1);
  });

  it('carries the logo inside both emails when it can be fetched', async () => {
    const mailer = fakeMailer();
    const png = new Uint8Array([137, 80, 78, 71]);
    let askedFor = '';
    await run(request(valid), mailer, ENV, async (site) => {
      askedFor = site;
      return png;
    });
    expect(askedFor).toBe(ORIGIN);
    for (const mail of mailer.sent) {
      expect(mail.inlineImages).toEqual([{ cid: 'logo@halcyonweather.com', filename: 'halcyon.png', contentType: 'image/png', content: png }]);
      expect(mail.html).toContain('src="cid:logo@halcyonweather.com"');
      expect(mail.html).not.toContain('/logo-mark.png');
    }
  });

  it('links to the site logo when it cannot be fetched', async () => {
    const mailer = fakeMailer();
    await run(request(valid), mailer, ENV, async () => {
      throw new Error('offline');
    });
    expect(mailer.sent).toHaveLength(2);
    expect(mailer.sent[0]?.inlineImages).toEqual([]);
    expect(mailer.sent[1]?.html).toContain(`src="${ORIGIN}/logo-mark.png"`);
  });

  it('sends reports to REPORT_TO when it is set', async () => {
    const mailer = fakeMailer();
    await run(request(valid), mailer, { ...ENV, REPORT_TO: 'inbox@halcyon.example' });
    expect(mailer.sent[0]?.to.address).toBe('inbox@halcyon.example');
  });

  it('never repeats the message to the reporter', async () => {
    const mailer = fakeMailer();
    await run(request({ ...valid, message: 'Visit http://spam.example now for a prize!' }), mailer);
    const confirmation = mailer.sent[1];
    expect(confirmation?.html).not.toContain('spam.example');
    expect(confirmation?.text).not.toContain('spam.example');
  });

  it('drops a name that is really a message', async () => {
    const mailer = fakeMailer();
    await run(request({ ...valid, name: 'Win cash at spam.example' }), mailer);
    const [team, confirmation] = mailer.sent;
    expect(confirmation?.to).toEqual({ address: 'reporter@example.com' });
    expect(confirmation?.html).not.toContain('spam.example');
    expect(confirmation?.html).toContain('Hello,');
    expect(team?.text).toContain('Win cash at spam.example'); // the team still sees what was typed
  });

  it('escapes everything a reporter types', async () => {
    const mailer = fakeMailer();
    await run(request({ ...valid, message: '<script>alert(1)</script> and <img src=x onerror=alert(2)>' }), mailer);
    const team = mailer.sent[0];
    expect(team?.html).not.toContain('<script>');
    expect(team?.html).not.toContain('<img src=x');
    expect(team?.html).toContain('&lt;script&gt;');
  });

  it('rejects other origins and non-JSON bodies', async () => {
    const mailer = fakeMailer();
    expect((await run(request(valid, { origin: 'https://evil.example' }), mailer)).status).toBe(403);
    expect((await run(request(valid, { type: 'text/plain' }), mailer)).status).toBe(415);
    expect((await run(request('{not json'), mailer)).status).toBe(400);
    expect((await run(request(valid, { method: 'PUT' }), mailer)).status).toBe(405);
    expect(mailer.sent).toHaveLength(0);
  });

  it('rejects incomplete reports and invalid addresses', async () => {
    const mailer = fakeMailer();
    expect((await run(request({ ...valid, topic: 'spam' }), mailer)).status).toBe(400);
    expect((await run(request({ ...valid, message: 'short' }), mailer)).status).toBe(400);
    expect((await run(request({ ...valid, email: 'not-an-email' }), mailer)).status).toBe(400);
    expect((await run(request({ ...valid, email: 'a@b' }), mailer)).status).toBe(400);
    expect(mailer.sent).toHaveLength(0);
  });

  it('answers bots normally but sends nothing', async () => {
    const mailer = fakeMailer();
    const honeypot = await run(request({ ...valid, website: 'https://bot.example' }), mailer);
    expect(honeypot.status).toBe(200);
    const instant = await run(request({ ...valid, elapsedMs: 400 }), mailer);
    expect(instant.status).toBe(200);
    expect(mailer.sent).toHaveLength(0);
  });

  it('reports 503 when email is not configured', async () => {
    const mailer = fakeMailer();
    const response = await run(request(valid), mailer, { URL: ORIGIN });
    expect(response.status).toBe(503);
    expect(mailer.sent).toHaveLength(0);
  });

  it('fails clearly when the team email cannot be sent, and skips the confirmation', async () => {
    const mailer = fakeMailer([false]);
    const response = await run(request(valid), mailer);
    expect(response.status).toBe(502);
    expect(mailer.sent).toHaveLength(1);
  });

  it('still succeeds when only the confirmation fails', async () => {
    const mailer = fakeMailer([true, false]);
    const response = await run(request(valid), mailer);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, confirmationSent: false });
  });

  it('limits each address to three reports a day', async () => {
    const mailer = fakeMailer();
    for (let i = 0; i < 3; i += 1) expect((await run(request(valid), mailer)).status).toBe(200);
    const fourth = await run(request({ ...valid, email: 'reporter@example.com' }), mailer);
    expect(fourth.status).toBe(429);
    expect(mailer.sent).toHaveLength(6);
    expect((await run(request({ ...valid, email: 'someone@example.com' }), mailer)).status).toBe(200);
  });
});

describe('report helpers', () => {
  it('reads SMTP settings from the environment', () => {
    expect(smtpConfig({})).toBeNull();
    expect(smtpConfig({ SMTP_USER: 'a@b.example' })).toBeNull();
    expect(smtpConfig(ENV)).toEqual({ host: 'smtp.gmail.com', port: 465, user: 'team@halcyon.example', pass: 'abcdefghijklmnop', to: 'team@halcyon.example' });
    expect(smtpConfig({ ...ENV, SMTP_HOST: 'smtp.example', SMTP_PORT: '587' })).toMatchObject({ host: 'smtp.example', port: 587 });
  });

  it('makes readable tickets dated in India time', () => {
    expect(makeTicket(Date.UTC(2026, 10, 29, 20, 0))).toMatch(/^HAL-261130-[A-HJ-NP-Z2-9]{4}$/);
  });

  it('keeps only names that read like names', () => {
    expect(displayName('  Asha   Roy ')).toBe('Asha Roy');
    expect(displayName('J. R. Tolkien')).toBe('J. R. Tolkien');
    expect(displayName('बापन घोष')).toBe('बापन घोष');
    expect(displayName('O’Neil-Smith')).toBe('O’Neil-Smith');
    expect(displayName('spam.example')).toBeUndefined();
    expect(displayName('Call 9876543210')).toBeUndefined();
    expect(displayName('')).toBeUndefined();
    expect(displayName(undefined)).toBeUndefined();
  });

  it('escapes HTML', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });

  it('builds both emails with plain-text versions', () => {
    const report = { ...valid, email: 'reporter@example.com' };
    const confirmation = confirmationEmail(report, 'HAL-261129-ABCD', ORIGIN);
    expect(confirmation.text).toContain('Reference: HAL-261129-ABCD');
    expect(confirmation.text).toContain(`Open Halcyon: ${ORIGIN}/`);
    const team = teamEmail(report, 'HAL-261129-ABCD', ORIGIN, new Date(NOW));
    expect(team.subject.startsWith('[HAL-261129-ABCD] Air quality: ')).toBe(true);
    expect(team.subject.length).toBeLessThan(110);
    expect(team.text).toContain('Received: 29 Nov 2026, 11:30 am IST');
  });
});
