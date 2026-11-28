import type { Env } from '../guard.ts';
import { createAnthropicProvider } from './anthropic.ts';
import { createGeminiProvider } from './gemini.ts';
import type { AiProvider } from './types.ts';

/**
 * Picks the provider from server-side environment variables only.
 * `AI_PROVIDER` forces a choice; otherwise the first configured key wins.
 */
export function resolveProvider(env: Env): AiProvider | null {
  const gemini = env.GEMINI_API_KEY?.trim();
  const anthropic = env.ANTHROPIC_API_KEY?.trim();
  const forced = env.AI_PROVIDER?.trim().toLowerCase();
  const model = env.AI_MODEL?.trim() || undefined;

  if (forced === 'anthropic' && anthropic) return createAnthropicProvider(anthropic, model);
  if (forced === 'gemini' && gemini) return createGeminiProvider(gemini, model);
  // When the forced provider has no key, fall back without applying its model name.
  if (gemini) return createGeminiProvider(gemini, forced ? undefined : model);
  if (anthropic) return createAnthropicProvider(anthropic, forced ? undefined : model);
  return null;
}

export type { AiProvider } from './types.ts';
