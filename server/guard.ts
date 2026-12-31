import { GatewayError } from './errors.ts';

export type Env = Record<string, string | undefined>;

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/;

function normaliseOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

/**
 * Only the site itself (and explicitly configured origins) may call the
 * gateway. Browsers always attach `Origin` to cross-origin and POST requests,
 * so a missing or foreign origin is rejected outright.
 */
export function assertAllowedOrigin(request: Request, env: Env): void {
  const origin = request.headers.get('origin');
  if (!origin) throw new GatewayError(403, 'forbidden', 'Requests must come from the Halcyon app.');

  const allowed = new Set<string>();
  const self = normaliseOrigin(request.url);
  if (self) allowed.add(self);
  for (const candidate of [env.SITE_URL, env.URL]) {
    const normalised = normaliseOrigin(candidate);
    if (normalised) allowed.add(normalised);
  }
  for (const extra of (env.ALLOWED_ORIGINS ?? '').split(',')) {
    const normalised = normaliseOrigin(extra.trim());
    if (normalised) allowed.add(normalised);
  }

  const isLocalDev = env.HALCYON_LOCAL_DEV === 'true';
  if (allowed.has(origin) || (isLocalDev && LOCAL_ORIGIN.test(origin))) return;

  throw new GatewayError(403, 'forbidden', 'This origin is not allowed to use the AI gateway.');
}

export function assertJsonRequest(request: Request, maxBytes: number): void {
  const type = request.headers.get('content-type') ?? '';
  if (!type.toLowerCase().startsWith('application/json')) {
    throw new GatewayError(415, 'unsupported_media_type', 'Send the request as application/json.');
  }
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new GatewayError(413, 'payload_too_large', 'The request is too large.');
  }
}

/** Reads the body while enforcing a hard byte ceiling, even without Content-Length. */
export async function readBodyWithLimit(request: Request, maxBytes: number): Promise<string> {
  if (!request.body) throw new GatewayError(400, 'bad_request', 'The request body is empty.');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new GatewayError(413, 'payload_too_large', 'The request is too large.');
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(merged);
  } catch {
    throw new GatewayError(400, 'bad_request', 'The request body is not valid text.');
  }
}

/**
 * What counts as one connection: an IPv4 address, or the first half (/64) of
 * an IPv6 address, because a single home line has billions of those.
 */
export function clientKey(ip: string): string {
  const address = ip.trim().toLowerCase().split('%')[0] ?? '';
  const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/.exec(address)?.[1];
  if (v4) return v4;
  if (!address.includes(':')) return address || 'unknown';
  const [head = '', tail] = address.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const zeros = tail === undefined ? [] : Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0');
  const groups = [...left, ...zeros, ...right].slice(0, 4).map((group) => (Number.parseInt(group, 16) || 0).toString(16));
  return `${groups.join(':')}::/64`;
}

/**
 * Best-effort sliding-window limiter held in the memory of one Worker
 * instance, which forgets it on a restart. The rate-limit bindings in
 * worker/app.ts are the first control; this one also covers local development.
 */
export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly windows: { limit: number; windowMs: number }[];
  private readonly maxKeys: number;

  constructor(windows: { limit: number; windowMs: number }[], maxKeys = 5_000) {
    this.windows = windows;
    this.maxKeys = maxKeys;
  }

  check(key: string, now = Date.now()): void {
    const longest = Math.max(...this.windows.map((w) => w.windowMs));
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < longest);

    for (const { limit, windowMs } of this.windows) {
      const inWindow = recent.filter((t) => now - t < windowMs);
      if (inWindow.length >= limit) {
        const oldest = inWindow[0] ?? now;
        throw new GatewayError(429, 'rate_limited', 'You are asking a little too quickly. Try again shortly.', (windowMs - (now - oldest)) / 1000);
      }
    }

    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > this.maxKeys) {
      const firstKey = this.hits.keys().next().value;
      if (firstKey !== undefined) this.hits.delete(firstKey);
    }
  }
}
