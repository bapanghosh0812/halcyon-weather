import { GatewayError } from '../errors.ts';
import type { AiProvider, CompletionRequest } from './types.ts';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

/** Primary model first; the lighter model absorbs quota or availability errors. */
export const GEMINI_DEFAULT_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

interface GeminiChunk {
  candidates?: { content?: { parts?: GeminiPart[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string };
}

/** Minimal Server-Sent Events reader for `?alt=sse` responses. */
async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary = buffer.search(/\r?\n\r?\n/);
    while (boundary !== -1) {
      const rawEvent = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary).replace(/^\r?\n\r?\n/, '');
      const data = rawEvent
        .split(/\r?\n/)
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n');
      if (data) yield data;
      boundary = buffer.search(/\r?\n\r?\n/);
    }
  }
}

function upstreamError(status: number): GatewayError {
  if (status === 429) return new GatewayError(429, 'rate_limited', 'The AI service is busy right now. Try again in a minute.', 60);
  if (status === 401 || status === 403) return new GatewayError(502, 'upstream_error', 'The AI service rejected the server credentials.');
  return new GatewayError(502, 'upstream_error', 'The AI service could not answer this time.');
}

export function createGeminiProvider(apiKey: string, preferredModel?: string): AiProvider {
  const models = preferredModel ? [preferredModel, ...GEMINI_DEFAULT_MODELS.filter((m) => m !== preferredModel)] : GEMINI_DEFAULT_MODELS;

  return {
    id: 'gemini',
    async *stream({ instructions, context, messages, signal }: CompletionRequest) {
      const contents = messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

      let lastError: GatewayError = upstreamError(502);
      for (const model of models) {
        for (const withThinkingConfig of [true, false]) {
          const response = await fetch(`${API_BASE}/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
            method: 'POST',
            signal,
            headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: `${instructions}\n\n${context}` }] },
              contents,
              generationConfig: {
                maxOutputTokens: 2048,
                ...(withThinkingConfig ? { thinkingConfig: { thinkingLevel: 'LOW' } } : {}),
              },
            }),
          });

          if (response.ok && response.body) {
            let produced = false;
            for await (const data of readSse(response.body)) {
              let chunk: GeminiChunk;
              try {
                chunk = JSON.parse(data) as GeminiChunk;
              } catch {
                continue;
              }
              if (chunk.promptFeedback?.blockReason) {
                throw new GatewayError(400, 'bad_request', 'That request can’t be answered. Try rephrasing it.');
              }
              for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
                if (part.text && !part.thought) {
                  produced = true;
                  yield part.text;
                }
              }
            }
            if (!produced) throw new GatewayError(502, 'upstream_error', 'The AI service returned an empty answer.');
            return;
          }

          // A 400 on the first attempt may mean this model rejects thinkingConfig: retry once without it.
          if (response.status === 400 && withThinkingConfig) continue;
          lastError = upstreamError(response.status);
          // Quota, missing model or outage: move on to the next model.
          if (response.status === 404 || response.status === 429 || response.status >= 500) break;
          throw lastError;
        }
      }
      throw lastError;
    },
  };
}
