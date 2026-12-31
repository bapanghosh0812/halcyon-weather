import { GatewayError } from '../errors.ts';
import { readSse } from './sse.ts';
import type { AiProvider, CompletionRequest } from './types.ts';

const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

/** Strongest model first; the others absorb per-model rate limits or retirements. */
export const GROQ_DEFAULT_MODELS = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'];

interface GroqChunk {
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
  error?: { message?: string };
}

function upstreamError(status: number): GatewayError {
  if (status === 429 || status === 413) return new GatewayError(429, 'rate_limited', 'The AI service is busy right now. Try again in a minute.', 60);
  if (status === 401 || status === 403) return new GatewayError(502, 'upstream_error', 'The AI service rejected the server credentials.');
  return new GatewayError(502, 'upstream_error', 'The AI service could not answer this time.');
}

/** Reasoning models think quietly at low effort, or not at all; their reasoning is never returned. */
function modelOptions(model: string): Record<string, unknown> {
  if (model.startsWith('openai/gpt-oss')) return { reasoning_effort: 'low', include_reasoning: false };
  if (model.startsWith('qwen/')) return { reasoning_effort: 'none', reasoning_format: 'hidden' };
  return {};
}

/** Models that refused a request for being over their limit, and until when they are asked last. */
const busyUntil = new Map<string, number>();

/** Test hook. */
export const resetGroqLimits = () => busyUntil.clear();

/** Without its options, Qwen writes its thinking into the answer, so it is never asked that way. */
const plainRetry = (model: string) => !model.startsWith('qwen/');

export function createGroqProvider(apiKey: string, preferredModel?: string): AiProvider {
  const models = preferredModel ? [preferredModel, ...GROQ_DEFAULT_MODELS.filter((m) => m !== preferredModel)] : GROQ_DEFAULT_MODELS;

  return {
    id: 'groq',
    async *stream({ instructions, context, messages, signal }: CompletionRequest) {
      let lastError: GatewayError = upstreamError(502);

      // Models known to be busy go to the back of the line.
      const busy = (model: string) => (busyUntil.get(model) ?? 0) > Date.now();
      for (const model of [...models].sort((a, b) => Number(busy(a)) - Number(busy(b)))) {
        for (const withOptions of [true, false]) {
          const options = withOptions ? modelOptions(model) : {};

          const response = await fetch(ENDPOINT, {
            method: 'POST',
            signal,
            headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
            body: JSON.stringify({
              model,
              stream: true,
              // Counted against the per-minute token limit, so no more than an answer and its thinking need.
              max_completion_tokens: 1024,
              // Steady wording: at the default, a Hindi answer now and then slips into another language.
              temperature: 0.4,
              messages: [{ role: 'system', content: `${instructions}\n\n${context}` }, ...messages],
              ...options,
            }),
          });

          if (response.ok && response.body) {
            let produced = false;
            for await (const data of readSse(response.body)) {
              if (data === '[DONE]') break;
              let chunk: GroqChunk;
              try {
                chunk = JSON.parse(data) as GroqChunk;
              } catch {
                continue;
              }
              if (chunk.error) {
                // Nothing said yet: the next model can still answer.
                if (!produced) break;
                throw new GatewayError(502, 'upstream_error', 'The AI service stopped while answering.');
              }
              const text = chunk.choices?.[0]?.delta?.content;
              if (text) {
                produced = true;
                yield text;
              }
            }
            if (produced) return;
            lastError = new GatewayError(502, 'upstream_error', 'The AI service returned an empty answer.');
            break;
          }

          // A 400 may mean this model rejects the reasoning options: retry once without them.
          if (response.status === 400 && Object.keys(options).length > 0 && plainRetry(model)) continue;
          lastError = upstreamError(response.status);
          if (response.status === 429) busyUntil.set(model, Date.now() + Math.min(120, Number(response.headers.get('retry-after')) || 30) * 1000);
          // Rate limit, too large for this model's limit, retired model or outage: move on to the next model.
          if ([400, 404, 413, 429].includes(response.status) || response.status >= 500) break;
          throw lastError;
        }
      }
      throw lastError;
    },
  };
}
