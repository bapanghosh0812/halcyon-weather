import { AI_LIMITS, aiRequestSchema, type AiStatus } from '../shared/ai-contract.ts';
import { safeParse } from '../shared/schema.ts';
import { hasDatabase, jsonStore } from './blobs.ts';
import { GatewayError, SECURITY_HEADERS, errorResponse, json } from './errors.ts';
import { assertAllowedOrigin, assertJsonRequest, clientKey, readBodyWithLimit, SlidingWindowLimiter, type Env } from './guard.ts';
import { buildInstructions, renderContext } from './prompt.ts';
import { recordServerError, USAGE_STORE } from './usage.ts';
import { resolveProvider } from './providers/index.ts';

const UPSTREAM_TIMEOUT_MS = 50_000;

// Second line of defence behind the Worker's rate-limit binding: short burst + daily ceiling, per instance.
const limiter = new SlidingWindowLimiter([
  { limit: 8, windowMs: 60_000 },
  { limit: 120, windowMs: 24 * 60 * 60_000 },
]);

/**
 * Questions answered per day for the whole site, so that one script cannot use
 * up the provider's own daily quota. AI_DAILY_LIMIT changes it.
 */
const DEFAULT_DAILY_LIMIT = 900;

async function assertDailyCeiling(env: Env): Promise<void> {
  if (!hasDatabase()) return;
  const limit = Number(env.AI_DAILY_LIMIT) || DEFAULT_DAILY_LIMIT;
  const day = new Date().toISOString().slice(0, 10);
  // A count that cannot be saved never stops an answer; the per-visitor limits still hold.
  const used = await jsonStore(USAGE_STORE)
    .bump(`ai/${day}`, { ttl: 2 * 86_400 })
    .catch(() => 0);
  if (used > limit) throw new GatewayError(429, 'rate_limited', 'Halcyon AI has reached its limit for today. Please try again tomorrow.', 3600);
}

export interface GatewayOptions {
  env: Env;
  clientIp?: string | undefined;
}

export async function handleAiRequest(request: Request, { env, clientIp }: GatewayOptions): Promise<Response> {
  try {
    if (request.method === 'GET') {
      const status: AiStatus = { enabled: resolveProvider(env) !== null };
      return json(200, status);
    }
    if (request.method !== 'POST') {
      throw new GatewayError(405, 'method_not_allowed', 'Use POST to talk to Halcyon AI.');
    }

    assertAllowedOrigin(request, env);
    assertJsonRequest(request, AI_LIMITS.maxBodyBytes);

    const provider = resolveProvider(env);
    if (!provider) {
      throw new GatewayError(503, 'not_configured', 'Cloud AI is not configured on this deployment.');
    }

    limiter.check(clientKey(clientIp ?? ''));

    const raw = await readBodyWithLimit(request, AI_LIMITS.maxBodyBytes);
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      throw new GatewayError(400, 'bad_request', 'The request body is not valid JSON.');
    }

    const parsed = safeParse(aiRequestSchema, payload);
    if (!parsed.ok) throw new GatewayError(400, 'bad_request', `Invalid request — ${parsed.error}`);
    const { messages, context, prefs } = parsed.value;
    if (messages.at(-1)?.role !== 'user') {
      throw new GatewayError(400, 'bad_request', 'The conversation must end with a user message.');
    }
    await assertDailyCeiling(env);

    // Abort the upstream call on timeout or when the visitor closes the app.
    const upstream = new AbortController();
    const timer = setTimeout(() => upstream.abort(), UPSTREAM_TIMEOUT_MS);
    request.signal?.addEventListener('abort', () => upstream.abort(), { once: true });

    // The free tier counts tokens per minute: send what this question can need, and only the latest exchange.
    const question = messages.at(-1)?.content ?? '';
    const asked = messages.filter((m) => m.role === 'user').slice(-2).map((m) => m.content).join(' ');
    const iterator = provider.stream({
      instructions: buildInstructions(prefs.tone, prefs.language, question, asked),
      context: renderContext(context, asked),
      messages: messages.slice(-5).map((m) => (m.role === 'assistant' && m.content.length > 400 ? { ...m, content: `${m.content.slice(0, 400)}…` } : m)),
      signal: upstream.signal,
    });

    // Pull the first fragment before committing to a 200 so early failures
    // become proper JSON errors instead of a broken stream.
    let first: IteratorResult<string>;
    try {
      first = await iterator.next();
    } catch (error) {
      clearTimeout(timer);
      if (upstream.signal.aborted) throw new GatewayError(504, 'timeout', 'The AI service took too long to answer.');
      throw error;
    }

    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        if (!first.done && first.value) controller.enqueue(encoder.encode(first.value));
      },
      async pull(controller) {
        try {
          const next = await iterator.next();
          if (next.done) {
            clearTimeout(timer);
            controller.close();
          } else {
            controller.enqueue(encoder.encode(next.value));
          }
        } catch {
          clearTimeout(timer);
          controller.error(new Error('stream interrupted'));
        }
      },
      async cancel() {
        clearTimeout(timer);
        upstream.abort();
        await iterator.return(undefined);
      },
    });

    return new Response(body, {
      status: 200,
      headers: { 'content-type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS },
    });
  } catch (error) {
    if (error instanceof GatewayError) return errorResponse(error);
    console.error('[ai-gateway] unexpected failure', error instanceof Error ? error.name : 'unknown');
    await recordServerError('ai', error);
    return errorResponse(new GatewayError(502, 'upstream_error', 'Halcyon AI is unavailable right now.'));
  }
}
