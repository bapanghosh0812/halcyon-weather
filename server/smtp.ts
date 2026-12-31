/**
 * Just enough SMTP to send Halcyon's emails (issue reports, confirmations
 * and the morning report) without a Node-only mail library: a MIME message
 * builder and a client that talks to the mail server over a TLS socket. The
 * socket comes from the host — Cloudflare's `connect()` in the Worker, Node's
 * `tls` in local development — so this file runs anywhere.
 */

export interface MailAddress {
  name?: string;
  address: string;
}

export interface MailImage {
  cid: string;
  filename: string;
  contentType: string;
  content: Uint8Array;
}

export interface MailMessage {
  to: MailAddress;
  replyTo?: MailAddress;
  subject: string;
  text: string;
  html: string;
  inlineImages?: MailImage[];
  headers?: Record<string, string>;
}

/** A connected TLS socket. */
export interface MailSocket {
  read(): Promise<Uint8Array | null>;
  write(data: Uint8Array): Promise<void>;
  close(): void;
}

/** Opens a TLS connection (implicit TLS, as on port 465). */
export type SocketOpener = (host: string, port: number) => Promise<MailSocket>;

export interface SmtpServer {
  host: string;
  port: number;
  user: string;
  pass: string;
}

const encoder = new TextEncoder();

function base64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

/** Base64 in lines of 76 characters, as MIME requires. */
const wrapped = (bytes: Uint8Array) => (base64(bytes).match(/.{1,76}/g) ?? []).join('\r\n');

const plainAscii = (value: string) => /^[\x20-\x7e]*$/.test(value);

/** A header value with non-ASCII text as RFC 2047 encoded words of whole characters. */
export function encodeHeader(value: string): string {
  if (plainAscii(value)) return value;
  const words: string[] = [];
  let chunk = '';
  for (const char of value) {
    if (encoder.encode(chunk + char).length > 45) {
      words.push(chunk);
      chunk = '';
    }
    chunk += char;
  }
  if (chunk) words.push(chunk);
  return words.map((w) => `=?UTF-8?B?${base64(encoder.encode(w))}?=`).join('\r\n ');
}

const cleanHeader = (value: string) => value.replace(/[\r\n]+/g, ' ').trim();

export function formatAddress({ name, address }: MailAddress): string {
  const addr = cleanHeader(address);
  if (!name) return `<${addr}>`;
  const display = cleanHeader(name);
  return plainAscii(display) ? `"${display.replace(/["\\]/g, '')}" <${addr}>` : `${encodeHeader(display)} <${addr}>`;
}

const randomToken = () => base64(crypto.getRandomValues(new Uint8Array(12))).replace(/[^A-Za-z0-9]/g, '');

/** The whole message, CRLF line endings, ready for DATA. */
export function buildMessage(from: MailAddress, mail: MailMessage, { date = new Date(), domain = 'halcyonweather.com', token = randomToken() }: { date?: Date; domain?: string; token?: string } = {}): string {
  const alt = `alt-${token}`;
  const related = `rel-${token}`;
  const images = mail.inlineImages ?? [];
  const headers = [
    `From: ${formatAddress(from)}`,
    `To: ${formatAddress(mail.to)}`,
    ...(mail.replyTo ? [`Reply-To: ${formatAddress(mail.replyTo)}`] : []),
    `Subject: ${encodeHeader(cleanHeader(mail.subject))}`,
    `Date: ${date.toUTCString()}`,
    `Message-ID: <${token}.${date.getTime()}@${domain}>`,
    'MIME-Version: 1.0',
    ...Object.entries(mail.headers ?? {}).map(([k, v]) => `${k.replace(/[^A-Za-z0-9-]/g, '')}: ${encodeHeader(cleanHeader(v))}`),
  ];
  const part = (type: string, body: string) => [`Content-Type: ${type}; charset=utf-8`, 'Content-Transfer-Encoding: base64', '', wrapped(encoder.encode(body))].join('\r\n');
  const alternative = [`--${alt}`, part('text/plain', mail.text), `--${alt}`, part('text/html', mail.html), `--${alt}--`].join('\r\n');

  if (!images.length) return [...headers, `Content-Type: multipart/alternative; boundary="${alt}"`, '', alternative, ''].join('\r\n');
  const imageParts = images.map((image) =>
    [
      `--${related}`,
      `Content-Type: ${image.contentType}; name="${image.filename}"`,
      'Content-Transfer-Encoding: base64',
      `Content-ID: <${image.cid}>`,
      `Content-Disposition: inline; filename="${image.filename}"`,
      '',
      wrapped(image.content),
    ].join('\r\n'),
  );
  return [
    ...headers,
    `Content-Type: multipart/related; boundary="${related}"; type="multipart/alternative"`,
    '',
    `--${related}`,
    `Content-Type: multipart/alternative; boundary="${alt}"`,
    '',
    alternative,
    ...imageParts,
    `--${related}--`,
    '',
  ].join('\r\n');
}

/** A mail server that goes quiet must not hold a visitor's report or the morning job. */
const STEP_TIMEOUT_MS = 12_000;

async function inTime<T>(step: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('smtp timeout')), STEP_TIMEOUT_MS);
  });
  try {
    return await Promise.race([step, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** One SMTP session: log in once, then send any number of messages. */
export class SmtpSession {
  private buffer = '';
  private readonly decoder = new TextDecoder();
  private readonly socket: MailSocket;
  private constructor(socket: MailSocket) {
    this.socket = socket;
  }

  static async open(server: SmtpServer, open: SocketOpener): Promise<SmtpSession> {
    const opening = open(server.host, server.port);
    const socket = await inTime(opening).catch((error: unknown) => {
      void opening.then((late) => late.close()).catch(() => undefined);
      throw error;
    });
    const session = new SmtpSession(socket);
    try {
      await session.expect(220);
      await session.command('EHLO halcyonweather.com', 250);
      await session.command(`AUTH PLAIN ${base64(encoder.encode(`\0${server.user}\0${server.pass}`))}`, 235);
      return session;
    } catch (error) {
      session.socket.close();
      throw error;
    }
  }

  /** Reads one complete reply (all its lines) and checks its code. */
  private async expect(code: number): Promise<string> {
    for (;;) {
      const lines = this.buffer.split('\r\n');
      const last = lines.findIndex((line) => /^\d{3} /.test(line) || /^\d{3}$/.test(line));
      if (last >= 0) {
        const reply = lines.slice(0, last + 1).join('\n');
        this.buffer = lines.slice(last + 1).join('\r\n');
        const got = Number(lines[last]?.slice(0, 3));
        if (got !== code && !(code === 250 && got === 251)) throw new Error(`smtp ${got}`);
        return reply;
      }
      const chunk = await inTime(this.socket.read());
      if (!chunk) throw new Error('smtp connection closed');
      this.buffer += this.decoder.decode(chunk, { stream: true });
    }
  }

  private async command(line: string, code: number): Promise<string> {
    await inTime(this.socket.write(encoder.encode(`${line}\r\n`)));
    return this.expect(code);
  }

  async send(from: string, to: string, message: string): Promise<void> {
    await this.command(`MAIL FROM:<${cleanHeader(from)}>`, 250);
    await this.command(`RCPT TO:<${cleanHeader(to)}>`, 250);
    await this.command('DATA', 354);
    // Dot-stuffing: a line that starts with a dot gets a second one.
    const body = message.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
    await this.command(`${body.endsWith('\r\n') ? body : `${body}\r\n`}.`, 250);
  }

  async quit(): Promise<void> {
    try {
      await this.command('QUIT', 221);
    } catch {
      /* the server may simply hang up */
    } finally {
      this.socket.close();
    }
  }
}
