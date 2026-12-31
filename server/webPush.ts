/**
 * Web Push with nothing but the Web Crypto API, so it runs the same on
 * Cloudflare Workers and in Node: the message is encrypted for the browser
 * (RFC 8291, "aes128gcm") and signed for the push service with the
 * application server's VAPID key (RFC 8292).
 */

export interface PushTarget {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface VapidKeys {
  /** Uncompressed P-256 public key, base64url (65 bytes). */
  publicKey: string;
  /** P-256 private scalar, base64url (32 bytes). */
  privateKey: string;
  /** "mailto:…" or an https URL the push service can contact. */
  subject: string;
}

export interface PushOptions {
  /** Seconds the push service keeps the message for an offline device. */
  ttl: number;
  urgency: 'very-low' | 'low' | 'normal' | 'high';
  /** Replaces an undelivered message with the same topic (at most 32 URL-safe characters). */
  topic?: string;
  timeoutMs?: number;
}

const enc = new TextEncoder();

export function base64UrlDecode(value: string): Uint8Array<ArrayBuffer> {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

async function hmac(key: Uint8Array<ArrayBuffer>, data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

/** The browser's key as an ECDH public key. */
const importPublic = (raw: Uint8Array<ArrayBuffer>) => crypto.subtle.importKey('raw', raw, { name: 'ECDH', namedCurve: 'P-256' }, false, []);

/** A P-256 private key from its 32-byte scalar and 65-byte public point. */
function privateJwk(privateKey: Uint8Array, publicKey: Uint8Array): JsonWebKey {
  return { kty: 'EC', crv: 'P-256', d: base64UrlEncode(privateKey), x: base64UrlEncode(publicKey.slice(1, 33)), y: base64UrlEncode(publicKey.slice(33, 65)), ext: true };
}

export interface ServerKeys {
  /** 65-byte uncompressed public point. */
  publicKey: Uint8Array<ArrayBuffer>;
  privateKey: CryptoKey;
}

async function freshServerKeys(): Promise<ServerKeys> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  return { publicKey: new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)), privateKey: pair.privateKey };
}

/** Test hook: a fixed key pair, as RFC 8291's worked example uses. */
export async function serverKeysFrom(privateKey: string, publicKey: string): Promise<ServerKeys> {
  const pub = base64UrlDecode(publicKey);
  const key = await crypto.subtle.importKey('jwk', privateJwk(base64UrlDecode(privateKey), pub), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  return { publicKey: pub, privateKey: key };
}

const RECORD_SIZE = 4096;

/** RFC 8291: the encrypted body for one browser, as a single aes128gcm record. */
export async function encryptPayload(
  payload: string | Uint8Array,
  target: Pick<PushTarget, 'keys'>,
  { salt = crypto.getRandomValues(new Uint8Array(16)), serverKeys }: { salt?: Uint8Array<ArrayBuffer>; serverKeys?: ServerKeys } = {},
): Promise<Uint8Array<ArrayBuffer>> {
  const uaPublic = base64UrlDecode(target.keys.p256dh);
  const authSecret = base64UrlDecode(target.keys.auth);
  if (uaPublic.length !== 65 || authSecret.length < 16) throw new Error('bad subscription keys');
  const server = serverKeys ?? (await freshServerKeys());

  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await importPublic(uaPublic) }, server.privateKey, 256));
  // HKDF with the auth secret, then with the salt (RFC 8291 section 3.4).
  const prkKey = await hmac(authSecret, shared);
  const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, server.publicKey, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);

  const body = typeof payload === 'string' ? enc.encode(payload) : new Uint8Array(payload);
  // One record: the content, then the delimiter of the last record.
  const plain = concat(body, new Uint8Array([2]));
  if (plain.length + 16 > RECORD_SIZE) throw new Error('payload too large');
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, plain));

  const header = new Uint8Array(16 + 4 + 1 + server.publicKey.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = server.publicKey.length;
  header.set(server.publicKey, 21);
  return concat(header, cipher);
}

/** RFC 8292: the Authorization header proving the message comes from this server. */
export async function vapidAuthorization(endpoint: string, vapid: VapidKeys, nowSec = Math.floor(Date.now() / 1000)): Promise<string> {
  const publicKey = base64UrlDecode(vapid.publicKey);
  const key = await crypto.subtle.importKey('jwk', privateJwk(base64UrlDecode(vapid.privateKey), publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const header = base64UrlEncode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = base64UrlEncode(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: nowSec + 12 * 60 * 60, sub: vapid.subject })));
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${header}.${claims}`)));
  return `vapid t=${header}.${claims}.${base64UrlEncode(signature)}, k=${vapid.publicKey}`;
}

const TOKEN_REUSE_S = 3600;
const tokens = new Map<string, { until: number; header: string }>();

/** One signed header per push service, used for an hour (it is valid for twelve): signing is the slowest part of a push. */
async function reusedAuthorization(endpoint: string, vapid: VapidKeys): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const id = `${new URL(endpoint).origin}|${vapid.publicKey}|${vapid.subject}`;
  const known = tokens.get(id);
  if (known && known.until > now) return known.header;
  const header = await vapidAuthorization(endpoint, vapid, now);
  if (tokens.size > 100) tokens.clear();
  tokens.set(id, { until: now + TOKEN_REUSE_S, header });
  return header;
}

/** Sends one message; answers the push service's HTTP status (201 means accepted, 404 or 410 means the subscription is gone). */
export async function sendWebPush(target: PushTarget, payload: string, options: PushOptions, vapid: VapidKeys): Promise<number> {
  const body = await encryptPayload(payload, target);
  const headers: Record<string, string> = {
    'content-encoding': 'aes128gcm',
    'content-type': 'application/octet-stream',
    ttl: String(Math.max(0, Math.round(options.ttl))),
    urgency: options.urgency,
    authorization: await reusedAuthorization(target.endpoint, vapid),
  };
  if (options.topic) headers['topic'] = options.topic.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000);
  try {
    const response = await fetch(target.endpoint, { method: 'POST', headers, body, signal: controller.signal });
    await response.body?.cancel().catch(() => undefined);
    return response.status;
  } finally {
    clearTimeout(timer);
  }
}

/** A fresh VAPID key pair (base64url), for setting up a new server. */
export async function generateVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign'])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const publicKey = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  return { publicKey: base64UrlEncode(publicKey), privateKey: jwk.d ?? '' };
}
