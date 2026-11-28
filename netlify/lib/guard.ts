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
  for (const candidate of [env.URL, env.DEPLOY_PRIME_URL, env.DEPLOY_URL]) {
    const normalised = normaliseOrigin(candidate);
    if (normalised) allowed.add(normalised);
  }
  for (const extra of (env.ALLOWED_ORIGINS ?? '').split(',')) {
    const normalised = normaliseOrigin(extra.trim());
    if (normalised) allowed.add(normalised);
  }

  const isLocalDev = env.NETLIFY_DEV === 'true' || env.CONTEXT === 'dev' || env.HALCYON_LOCAL_DEV === 'true';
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
  return new TextDecoder('utf-8', { fatal: true }).decode(merged);
}

/**
 * Best-effort sliding-window limiter held in the warm function instance.
 * Netlify's platform-level `rateLimit` (see the function config) is the
 * primary control; this second layer adds a daily ceiling per client.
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
