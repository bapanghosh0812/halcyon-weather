import { AI_ENDPOINT, AI_LIMITS, type AiErrorBody, type AiMessage, type AiRequest, type AiStatus } from '@shared/ai-contract.ts';

export class CloudAiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'CloudAiError';
    this.status = status;
    this.code = code;
  }
}

export async function fetchAiStatus(signal?: AbortSignal): Promise<AiStatus> {
  try {
    const response = await fetch(AI_ENDPOINT, { method: 'GET', credentials: 'same-origin', headers: { accept: 'application/json' }, ...(signal ? { signal } : {}) });
    if (!response.ok) return { enabled: false };
    const type = response.headers.get('content-type') ?? '';
    if (!type.includes('application/json')) return { enabled: false };
    const body = (await response.json()) as Partial<AiStatus>;
    return { enabled: body.enabled === true };
  } catch {
    return { enabled: false };
  }
}

/** Keeps the conversation within the gateway's limits, newest turns first. */
export function trimHistory(messages: AiMessage[]): AiMessage[] {
  const trimmed = messages
    .filter((m) => m.content.trim().length > 0)
    .map((m) => ({ role: m.role, content: m.content.slice(0, AI_LIMITS.maxMessageChars) }))
    .slice(-AI_LIMITS.maxMessages);
  while (trimmed.length && trimmed[0]?.role !== 'user') trimmed.shift();
  return trimmed;
}

/**
 * Streams an answer from the AI gateway, calling `onText` with the full text
 * so far after every chunk. Resolves with the final text.
 */
export async function streamCloudAnswer(request: AiRequest, onText: (text: string) => void, signal?: AbortSignal): Promise<string> {
  const response = await fetch(AI_ENDPOINT, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', accept: 'text/plain' },
    body: JSON.stringify(request),
    ...(signal ? { signal } : {}),
  });

  if (!response.ok || !response.body) {
    let code = 'upstream_error';
    let message = 'Halcyon AI is unavailable right now.';
    try {
      const body = (await response.json()) as AiErrorBody;
      code = body.error.code;
      message = body.error.message;
    } catch {
      /* non-JSON error */
    }
    throw new CloudAiError(response.status, code, message);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    if (text.length > 8000) {
      await reader.cancel();
      break;
    }
    onText(text);
  }
  text += decoder.decode();
  onText(text);
  return text.trim();
}
