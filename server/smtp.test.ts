import { describe, expect, it, vi } from 'vitest';
import { buildMessage, encodeHeader, SmtpSession, type MailSocket } from './smtp.ts';

/** A pretend mail server that answers each command the way Gmail does and records what it was sent. */
function fakeServer(replies: Record<string, string> = {}) {
  const sent: string[] = [];
  const queue: string[] = ['220 smtp.example ESMTP ready\r\n'];
  let closed = false;
  const answer = (line: string) => {
    if (line.startsWith('EHLO')) return '250-smtp.example\r\n250-AUTH LOGIN PLAIN\r\n250 SMTPUTF8\r\n';
    if (line.startsWith('AUTH PLAIN')) return replies['AUTH'] ?? '235 2.7.0 Accepted\r\n';
    if (line.startsWith('MAIL FROM')) return '250 2.1.0 OK\r\n';
    if (line.startsWith('RCPT TO')) return '250 2.1.5 OK\r\n';
    if (line === 'DATA') return '354 Go ahead\r\n';
    if (line === 'QUIT') return '221 2.0.0 Bye\r\n';
    return '250 2.0.0 OK queued\r\n';
  };
  let pending = '';
  let inData = false;
  const socket: MailSocket = {
    read: async () => {
      const next = queue.shift();
      return next === undefined ? null : new TextEncoder().encode(next);
    },
    write: async (data) => {
      pending += new TextDecoder().decode(data);
      for (;;) {
        if (inData) {
          const end = pending.indexOf('\r\n.\r\n');
          if (end < 0) return;
          sent.push(pending.slice(0, end + 2));
          pending = pending.slice(end + 5);
          inData = false;
          queue.push('250 2.0.0 OK queued\r\n');
          continue;
        }
        const nl = pending.indexOf('\r\n');
        if (nl < 0) return;
        const line = pending.slice(0, nl);
        pending = pending.slice(nl + 2);
        sent.push(line);
        if (line === 'DATA') inData = true;
        queue.push(answer(line));
      }
    },
    close: () => {
      closed = true;
    },
  };
  return { socket, sent, isClosed: () => closed };
}

const server = { host: 'smtp.example', port: 465, user: 'team@example.com', pass: 'app password' };
const mail = { to: { name: 'Bapan', address: 'reader@example.com' }, subject: 'Report HAL-261208-AB12 received', text: 'Thanks.\n.hidden line', html: '<p>Thanks.</p>' };

describe('smtp', () => {
  it('logs in once and sends each message', async () => {
    const fake = fakeServer();
    const session = await SmtpSession.open(server, async () => fake.socket);
    await session.send(server.user, mail.to.address, buildMessage({ name: 'Halcyon Weather', address: server.user }, mail));
    await session.quit();
    expect(fake.sent[0]).toBe('EHLO halcyonweather.com');
    expect(fake.sent[1]).toBe(`AUTH PLAIN ${btoa('\0team@example.com\0app password')}`);
    expect(fake.sent).toContain('MAIL FROM:<team@example.com>');
    expect(fake.sent).toContain('RCPT TO:<reader@example.com>');
    const message = fake.sent.find((s) => s.includes('Subject:'))!;
    expect(message).toContain('Subject: Report HAL-261208-AB12 received');
    expect(message).toContain('From: "Halcyon Weather" <team@example.com>');
    expect(message).toContain('Content-Type: multipart/alternative');
    expect(fake.sent.at(-1)).toBe('QUIT');
    expect(fake.isClosed()).toBe(true);
  });

  it('says why a login was refused, without the password', async () => {
    const fake = fakeServer({ AUTH: '535 5.7.8 Username and Password not accepted\r\n' });
    const failure = await SmtpSession.open(server, async () => fake.socket).catch((e: Error) => e.message);
    expect(failure).toBe('smtp 535');
    expect(fake.isClosed()).toBe(true);
  });

  it('gives up on a mail server that goes quiet, and closes the connection', async () => {
    vi.useFakeTimers();
    try {
      let closed = 0;
      const silent: MailSocket = { read: () => new Promise(() => undefined), write: async () => undefined, close: () => void closed++ };
      const quiet = SmtpSession.open(server, async () => silent).catch((e: Error) => e.message);
      await vi.advanceTimersByTimeAsync(12_000);
      expect(await quiet).toBe('smtp timeout');
      expect(closed).toBe(1);

      // The connection itself takes too long: closed as soon as it does open.
      let open: (socket: MailSocket) => void = () => undefined;
      const slow = SmtpSession.open(server, () => new Promise((resolve) => (open = resolve))).catch((e: Error) => e.message);
      await vi.advanceTimersByTimeAsync(12_000);
      expect(await slow).toBe('smtp timeout');
      open(silent);
      await vi.advanceTimersByTimeAsync(0);
      expect(closed).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('builds a message with an inline logo and non-English text', () => {
    const message = buildMessage(
      { name: 'Halcyon Weather', address: 'team@example.com' },
      { ...mail, subject: 'রিপোর্ট পাওয়া গেছে', inlineImages: [{ cid: 'logo', filename: 'logo.png', contentType: 'image/png', content: new Uint8Array([137, 80, 78, 71]) }] },
      { date: new Date(Date.UTC(2026, 11, 8)), token: 'abc' },
    );
    expect(message).toContain('Content-Type: multipart/related; boundary="rel-abc"');
    expect(message).toContain('Content-ID: <logo>');
    expect(message).toMatch(/Subject: =\?UTF-8\?B\?/);
    expect(message.split('\r\n').every((line) => line.length <= 998)).toBe(true);
    const decoded = encodeHeader('রিপোর্ট পাওয়া গেছে')
      .split('\r\n ')
      .map((w) => new TextDecoder().decode(Uint8Array.from(atob(w.slice(10, -2)), (c) => c.charCodeAt(0))))
      .join('');
    expect(decoded).toBe('রিপোর্ট পাওয়া গেছে');
  });
});
