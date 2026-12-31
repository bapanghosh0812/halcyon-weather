import { beforeEach, describe, expect, it } from 'vitest';
import { scrubMessage } from '../shared/usage-contract.ts';
import { connectCloudflareStores, COPIED_KEY, jsonStore, resetMemoryStores } from './blobs.ts';
import { dailyEmail, runDailyReport, summariseDay } from './dailyReport.ts';
import { fakeD1, fakeKv } from './fakes.ts';
import type { Mailer, OutgoingMail } from './report.ts';
import { browserFamily, handleCrash, handlePulse, isBot, istDay, recordServerError, USAGE_STORE } from './usage.ts';

const ORIGIN = 'https://halcyon.example';
const ENV = { URL: ORIGIN };
const NOW = Date.UTC(2026, 11, 2, 6, 0); // 2 Dec 2026, 11:30 in India
const DAY = '2026-12-02';
const CHROME_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const SAFARI_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

const pulse = { kind: 'open', version: '1.6.0', surface: 'installed', platform: 'android', lang: 'en', alerts: true };

const post = (path: string, body: unknown, { origin = ORIGIN, ua = CHROME_ANDROID } = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', 'user-agent': ua },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const store = () => jsonStore(USAGE_STORE);

beforeEach(() => resetMemoryStores());

describe('usage counts', () => {
  it('counts a device once a day, with only coarse facts', async () => {
    const s = store();
    for (let i = 0; i < 3; i++) {
      const response = await handlePulse(post('/api/pulse', pulse), { env: ENV, store: s, now: NOW + i * 60_000, ip: '203.0.113.7', country: 'FR' });
      expect(response.status).toBe(204);
    }
    const keys = (await s.list('v/')).filter((k) => k.startsWith(`v/${DAY}/`));
    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatch(new RegExp(`^v/${DAY}/[0-9a-f]{20}$`));
    expect(await s.get(keys[0] as string)).toBe('installed_android_FR_en_1_1.6.0');
  });

  it('writes one row however often one connection asks and whatever it claims', async () => {
    const db = fakeD1();
    connectCloudflareStores(null, db);
    const s = store();
    await handlePulse(post('/api/pulse', pulse), { env: ENV, store: s, now: NOW, ip: '2001:db8:1:2::1' });
    const before = db.written();
    for (let i = 0; i < 100; i++) {
      const lang = String.fromCharCode(97 + (i % 26)) + String.fromCharCode(97 + Math.floor(i / 26));
      await handlePulse(post('/api/pulse', { ...pulse, lang, alerts: i % 2 === 0 }), { env: ENV, store: s, now: NOW, ip: `2001:db8:1:2::${i.toString(16)}` });
      await handlePulse(post('/api/pulse', { ...pulse, kind: 'install' }), { env: ENV, store: s, now: NOW, ip: '2001:db8:1:2::1' });
    }
    expect(await s.list('v/')).toHaveLength(1);
    expect(await s.list('i/')).toHaveLength(1);
    expect(db.written()).toBe(before + 1); // the install
  });

  it('gives the salt, visits and crashes a time limit', async () => {
    const kv = fakeKv();
    connectCloudflareStores(kv);
    await handlePulse(post('/api/pulse', pulse), { env: ENV, now: NOW, ip: '203.0.113.7' });
    await recordServerError('station', new Error('upstream timed out'));
    const hours = Object.fromEntries([...kv.ttl].map(([key, ttl]) => [key.split('/')[1], (ttl ?? 0) / 3600]));
    expect(hours).toEqual({ salt: 26, v: 72, x: 29 * 24 });
  });

  it('keeps one connection to a handful of visitors however the browser string is varied', async () => {
    const s = store();
    for (let i = 0; i < 20; i++) {
      const ua = CHROME_ANDROID.replace('131.0', `${100 + i}.0`);
      await handlePulse(post('/api/pulse', pulse, { ua }), { env: ENV, store: s, now: NOW, ip: '198.51.100.9', country: 'US' });
    }
    expect(await s.list(`v/${DAY}/`)).toHaveLength(1);
    await handlePulse(post('/api/pulse', pulse, { ua: SAFARI_IPHONE }), { env: ENV, store: s, now: NOW, ip: '198.51.100.9', country: 'US' });
    expect(await s.list(`v/${DAY}/`)).toHaveLength(2);
  });

  it('cannot link the same device across days', async () => {
    const s = store();
    await handlePulse(post('/api/pulse', pulse), { env: ENV, store: s, now: NOW, ip: '203.0.113.7' });
    await handlePulse(post('/api/pulse', pulse), { env: ENV, store: s, now: NOW + 86_400_000, ip: '203.0.113.7' });
    const hashes = (await s.list('v/')).map((k) => k.split('/')[2]);
    expect(new Set(hashes).size).toBe(2);
  });

  it('records installs separately and ignores bots', async () => {
    const s = store();
    await handlePulse(post('/api/pulse', { ...pulse, kind: 'install' }), { env: ENV, store: s, now: NOW, ip: '203.0.113.7' });
    expect(await s.list(`i/${DAY}/`)).toHaveLength(1);
    const bot = await handlePulse(post('/api/pulse', pulse, { ua: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' }), { env: ENV, store: s, now: NOW, ip: '66.249.66.1' });
    expect(bot.status).toBe(204);
    expect(await s.list(`v/${DAY}/`)).toHaveLength(0);
  });

  it('rejects other sites, malformed signals and odd values', async () => {
    const s = store();
    expect((await handlePulse(post('/api/pulse', pulse, { origin: 'https://evil.example' }), { env: ENV, store: s, now: NOW })).status).toBe(403);
    expect((await handlePulse(post('/api/pulse', { ...pulse, surface: 'hacked' }), { env: ENV, store: s, now: NOW })).status).toBe(400);
    expect((await handlePulse(post('/api/pulse', { ...pulse, version: '1.6.0/../../x' }), { env: ENV, store: s, now: NOW })).status).toBe(400);
    expect((await handlePulse(post('/api/pulse', '{broken'), { env: ENV, store: s, now: NOW })).status).toBe(400);
    expect((await handlePulse(post('/api/pulse', { ...pulse, padding: 'x'.repeat(600) }), { env: ENV, store: s, now: NOW })).status).toBe(413);
    // A forged country or language is never stored.
    await handlePulse(post('/api/pulse', { ...pulse, lang: 'e/' }), { env: ENV, store: s, now: NOW, ip: '1.1.1.1', country: 'x/../y' });
    expect(await s.entries(`v/${DAY}/`)).toEqual([[expect.any(String), expect.stringMatching(/_XX_xx_1_1\.6\.0$/)]]);
  });

  it('recognises browser families and bots', () => {
    expect(browserFamily(CHROME_ANDROID)).toBe('android-chrome');
    expect(browserFamily(SAFARI_IPHONE)).toBe('ios-safari');
    expect(browserFamily('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0')).toBe('windows-edge');
    expect(isBot('')).toBe(true);
    expect(isBot('curl/8.4.0')).toBe(true);
    expect(isBot(CHROME_ANDROID)).toBe(false);
  });

  it('dates the day in India time', () => {
    expect(istDay(Date.UTC(2026, 11, 2, 18, 29))).toBe('2026-12-02');
    expect(istDay(Date.UTC(2026, 11, 2, 18, 31))).toBe('2026-12-03');
  });
});

describe('crash reports', () => {
  const crash = { version: '1.6.0', surface: 'browser', platform: 'windows', where: 'error', message: 'TypeError: x is undefined', frame: 'index-Ab12Cd34.js:1:2345', screen: 'today' };

  it('groups identical crashes and counts them', async () => {
    const s = store();
    for (let i = 0; i < 3; i++) await handleCrash(post('/api/crash', crash), { env: ENV, store: s, now: NOW });
    const keys = await s.list(`x/${DAY}/`);
    expect(keys).toHaveLength(1);
    expect(await s.get(keys[0] as string)).toMatchObject({ n: 3, message: 'TypeError: x is undefined', versions: ['1.6.0'], screens: ['today'] });
  });

  it('removes anything personal from the message', async () => {
    const s = store();
    await handleCrash(post('/api/crash', { ...crash, message: 'Failed for asha@example.com at https://halcyonweather.com/?lat=22.5 order 98765432 id 3f2b9c7d1e4a5b6c' }), { env: ENV, store: s, now: NOW });
    const [key] = await s.list(`x/${DAY}/`);
    const record = (await s.get<{ message: string }>(key as string))?.message ?? '';
    expect(record).not.toMatch(/asha|example\.com|halcyonweather|98765432|3f2b9c7d/);
    expect(scrubMessage('Call 9876543210 now')).toBe('Call # now');
  });

  it('rejects other sites and malformed reports', async () => {
    const s = store();
    expect((await handleCrash(post('/api/crash', crash, { origin: 'https://evil.example' }), { env: ENV, store: s, now: NOW })).status).toBe(403);
    expect((await handleCrash(post('/api/crash', { ...crash, where: 'pwned' }), { env: ENV, store: s, now: NOW })).status).toBe(400);
    expect(await s.list('x/')).toHaveLength(0);
  });

  it('notes server errors next to app crashes', async () => {
    const s = store();
    await recordServerError('station', new Error('upstream timed out'), s);
    const [key] = await s.list(`x/${istDay(Date.now())}/`);
    expect(await s.get(key as string)).toMatchObject({ frame: 'server:station', message: 'Error: upstream timed out' });
  });
});

describe('daily report', () => {
  function fakeMailer() {
    const sent: OutgoingMail[] = [];
    return { sent, factory: (): Mailer => ({ send: async (mail) => (sent.push(mail), true), close: () => undefined }) };
  }

  it('sent at midnight in India covers the day that has just ended', async () => {
    const midnight = Date.UTC(2027, 0, 1, 18, 30);
    for (const started of [midnight - 2_000, midnight, midnight + 50_000]) {
      const { summary } = await runDailyReport({ env: {}, store: jsonStore(`midnight-${started}`), pushStore: jsonStore('midnight-push'), reportStore: jsonStore('midnight-reports'), now: started });
      expect(summary.day).toBe('2027-01-01');
    }
  });

  it('summarises yesterday, emails it and forgets the old salts', async () => {
    const s = store();
    const push = jsonStore('report-test-push');
    const reports = jsonStore('report-test-reports');
    const ips = ['1.1.1.1', '2.2.2.2', '3.3.3.3'];
    const countries = ['US', 'FR', 'US'];
    for (let i = 0; i < 3; i++) {
      await handlePulse(post('/api/pulse', { ...pulse, surface: i === 1 ? 'browser' : 'installed', alerts: i !== 2 }), { env: ENV, store: s, now: NOW, ip: ips[i], country: countries[i] });
    }
    await handlePulse(post('/api/pulse', { ...pulse, kind: 'install' }), { env: ENV, store: s, now: NOW, ip: '1.1.1.1' });
    await handleCrash(post('/api/crash', { version: '1.6.0', surface: 'browser', platform: 'mac', where: 'render', message: 'Boom' }), { env: ENV, store: s, now: NOW });
    await push.set('sub/a', {});
    await push.set('sub/b', {});
    await reports.set('limit/2026-12-02/all', 4);

    const mail = fakeMailer();
    const result = await runDailyReport({
      env: { SMTP_USER: 'team@halcyon.example', SMTP_PASS: 'abcdefghijklmnop', SITE_URL: ORIGIN },
      store: s,
      pushStore: push,
      reportStore: reports,
      mailer: mail.factory,
      logo: async () => null,
      now: NOW + 86_400_000,
    });

    expect(result.emailed).toBe(true);
    expect(result.summary).toMatchObject({
      day: DAY,
      visitors: 3,
      installs: 1,
      surfaces: { installed: 2, browser: 1 },
      countries: { US: 2, FR: 1 },
      alertsOn: 2,
      alertDevices: 2,
      reports: 4,
      crashEvents: 1,
    });
    const [email] = mail.sent;
    expect(email?.subject).toContain('3 visitors, 1 crash');
    expect(email?.text).toContain('United States: 2 (67%)');
    expect(email?.html).toContain('France');
    expect(email?.html).not.toMatch(/1\.1\.1\.1|2\.2\.2\.2/);
    expect(await s.list('salt/')).toEqual([]);
    expect(await s.get(`sum/${DAY}`)).toMatchObject({ visitors: 3 });
  });

  it('still counts visits stored by the previous version, with the facts in the key', async () => {
    const s = store();
    await s.set(`v/${DAY}/aaaa/browser_android_IN_hi_0_2.0.0`, 1);
    await s.set(`v/${DAY}/aaaa/browser_android_IN_bn_0_2.0.0`, 1);
    await s.set(`v/${DAY}/bbbb`, 'page_ios_US_en_1_1.0.0-page');
    expect(await summariseDay(DAY, s, { alertDevices: 0, reports: 0 })).toMatchObject({ visitors: 2, countries: { IN: 1, US: 1 }, alertsOn: 1 });
  });

  it('deletes the salts before the email and leaves no old address hash or visit behind', async () => {
    const s = store();
    const reports = jsonStore('report-test-reports');
    await s.set(`salt/${DAY}`, 'x'.repeat(64));
    await reports.set(`salt/${DAY}`, 'y'.repeat(64));
    await reports.set('limit/2026-10-20/0123456789abcdef', 2);
    await reports.set('limit/2026-10-20/all', 2);
    await s.set('v/2026-10-20/cccc', 'browser_android_IN_hi_0_2.0.0');
    await s.set('x/2026-10-20/dddd', { n: 1 });
    let saltsAtEmail: string[] = ['not asked'];
    const mailer = (): Mailer => ({
      send: async () => {
        saltsAtEmail = [...(await s.list('salt/')), ...(await reports.list('salt/'))];
        throw new Error('the mail server broke');
      },
      close: () => undefined,
    });
    const run = { store: s, pushStore: jsonStore('p3'), reportStore: reports, logo: async () => null, now: NOW + 86_400_000 };
    await expect(runDailyReport({ ...run, env: { SMTP_USER: 'team@halcyon.example', SMTP_PASS: 'x' }, mailer })).rejects.toThrow('broke');
    expect(saltsAtEmail).toEqual([]);
    await runDailyReport({ ...run, env: {} });
    expect(await reports.list('limit/')).toEqual([]);
    expect(await s.list('v/')).toEqual([]);
    expect(await s.list('x/')).toEqual([]);
  });

  it('stays far below the 50 queries a run may make, with a thousand visitors', async () => {
    const kv = fakeKv();
    connectCloudflareStores(kv);
    // Left over from before the database: old hashes, and the copy of the subscriptions.
    await jsonStore(USAGE_STORE).set('v/2026-10-20/cccc/browser_android_IN_hi_0_2.0.0', 1);
    await jsonStore('halcyon-reports').set('limit/2026-10-20/0123456789abcdef', 2);
    await jsonStore('halcyon-push').set('sub/a', {});
    const db = fakeD1();
    connectCloudflareStores(kv, db);
    const s = store();
    for (let i = 0; i < 1000; i++) await s.set(`v/${DAY}/${i}`, 'browser_android_IN_hi_0_2.0.0');
    for (let i = 0; i < 50; i++) await s.set(`x/${DAY}/${i}`, { n: 2, message: 'Boom' });
    await jsonStore('halcyon-push').set(COPIED_KEY, NOW - 3 * 86_400_000);
    db.queries.length = 0;
    const { summary } = await runDailyReport({ env: {}, now: NOW + 86_400_000 });
    expect(summary).toMatchObject({ visitors: 1000, crashEvents: 100 });
    expect(db.queries.length).toBeLessThanOrEqual(40);
    // The copy stays a week, everything else that is old goes.
    expect([...kv.data.keys()]).toEqual(['halcyon-push/sub/a']);
    await jsonStore('halcyon-push').set(COPIED_KEY, NOW - 8 * 86_400_000);
    await runDailyReport({ env: {}, now: NOW + 86_400_000 });
    expect([...kv.data.keys()]).toEqual([]);
  });

  it('escapes whatever a crash message contains', () => {
    const email = dailyEmail(
      {
        day: DAY,
        visitors: 1,
        installs: 0,
        surfaces: {},
        platforms: {},
        countries: {},
        languages: {},
        versions: {},
        alertsOn: 0,
        alertDevices: 0,
        reports: 0,
        crashEvents: 1,
        crashes: [{ id: 'a', n: 1, message: '<img src=x onerror=alert(1)>', frame: null, where: 'error', versions: [], surfaces: [], screens: [], first: 0, last: 0 }],
      },
      null,
      ORIGIN,
    );
    expect(email.html).not.toContain('<img src=x');
    expect(email.html).toContain('&lt;img src=x');
  });

  it('works without visits or email set up', async () => {
    const s = store();
    const summary = await summariseDay(DAY, s, { alertDevices: 0, reports: 0 });
    expect(summary.visitors).toBe(0);
    const result = await runDailyReport({ env: {}, store: s, pushStore: jsonStore('p2'), reportStore: jsonStore('r2'), now: NOW });
    expect(result.emailed).toBe(false);
  });
});
