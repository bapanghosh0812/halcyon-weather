import type { Env } from '../guard.ts';
import { createAnthropicProvider } from './anthropic.ts';
import { createGeminiProvider } from './gemini.ts';
import { createGroqProvider } from './groq.ts';
import type { AiProvider } from './types.ts';

type ProviderId = AiProvider['id'];

/** Every provider issues keys with a recognisable prefix. */
export function detectProvider(key: string): ProviderId | null {
  if (key.startsWith('gsk_')) return 'groq';
  if (key.startsWith('sk-ant-')) return 'anthropic';
  if (key.startsWith('AIza')) return 'gemini';
  return null;
}

const FACTORIES: Record<ProviderId, (key: string, model?: string) => AiProvider> = {
  groq: createGroqProvider,
  gemini: createGeminiProvider,
  anthropic: createAnthropicProvider,
};

/**
 * Picks the provider from server-side environment variables only.
 *
 * Keys can be supplied as `GROQ_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`
 * or a single generic `AI_API_KEY`. Each key's prefix identifies its provider,
 * so a key stored under the wrong name still reaches the right service.
 * `AI_PROVIDER` forces a choice when several keys are present; otherwise the
 * order of preference is Groq, Gemini, then Anthropic.
 */
export function resolveProvider(env: Env): AiProvider | null {
  const keys = new Map<ProviderId, string>();
  const candidates: [ProviderId | null, string | undefined][] = [
    ['groq', env.GROQ_API_KEY],
    ['gemini', env.GEMINI_API_KEY],
    ['anthropic', env.ANTHROPIC_API_KEY],
    [null, env.AI_API_KEY],
  ];
  for (const [named, raw] of candidates) {
    const key = raw?.trim();
    if (!key) continue;
    const provider = detectProvider(key) ?? named;
    if (provider && !keys.has(provider)) keys.set(provider, key);
  }

  const forced = env.AI_PROVIDER?.trim().toLowerCase() as ProviderId | undefined;
  const model = env.AI_MODEL?.trim() || undefined;

  if (forced && keys.has(forced)) return FACTORIES[forced](keys.get(forced)!, model);
  for (const id of ['groq', 'gemini', 'anthropic'] as const) {
    const key = keys.get(id);
    // A model name only applies to the provider it was chosen for.
    if (key) return FACTORIES[id](key, forced ? undefined : model);
  }
  return null;
}

export type { AiProvider } from './types.ts';
