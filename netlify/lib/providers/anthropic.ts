import Anthropic from '@anthropic-ai/sdk';
import { GatewayError } from '../errors.ts';
import type { AiProvider, CompletionRequest } from './types.ts';

export const ANTHROPIC_DEFAULT_MODEL = 'claude-opus-5-5';

function mapError(error: unknown): GatewayError {
  if (error instanceof GatewayError) return error;
  if (error instanceof Anthropic.RateLimitError) {
    return new GatewayError(429, 'rate_limited', 'The AI service is busy right now. Try again in a minute.', 60);
  }
  if (error instanceof Anthropic.APIConnectionTimeoutError) {
    return new GatewayError(504, 'timeout', 'The AI service took too long to answer.');
  }
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new GatewayError(502, 'upstream_error', 'The AI service rejected the server credentials.');
  }
  if (error instanceof Anthropic.BadRequestError) {
    return new GatewayError(502, 'upstream_error', 'The AI service could not process this conversation.');
  }
  return new GatewayError(502, 'upstream_error', 'The AI service could not answer this time.');
}

export function createAnthropicProvider(apiKey: string, model = ANTHROPIC_DEFAULT_MODEL): AiProvider {
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 45_000 });

  return {
    id: 'anthropic',
    async *stream({ instructions, context, messages, signal }: CompletionRequest) {
      try {
        const stream = client.beta.messages.stream(
          {
            model,
            max_tokens: 4096,
            system: [
              { type: 'text', text: instructions },
              { type: 'text', text: context },
            ],
            messages,
            // Short conversational answers: low effort keeps latency down.
            output_config: { effort: 'low' },
            // Server-side fallback re-runs a declined request on a suitable model.
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
          },
          { signal },
        );

        let produced = false;
        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta' && event.delta.text) {
            produced = true;
            yield event.delta.text;
          }
        }

        const final = await stream.finalMessage();
        if (!produced) {
          if (final.stop_reason === 'refusal') {
            throw new GatewayError(400, 'bad_request', 'That request can’t be answered. Try rephrasing it.');
          }
          throw new GatewayError(502, 'upstream_error', 'The AI service returned an empty answer.');
        }
      } catch (error) {
        throw mapError(error);
      }
    },
  };
}
