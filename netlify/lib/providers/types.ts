import type { AiMessage } from '../../../shared/ai-contract.ts';

export interface CompletionRequest {
  instructions: string;
  context: string;
  messages: AiMessage[];
  signal: AbortSignal;
}

export interface AiProvider {
  readonly id: 'groq' | 'gemini' | 'anthropic';
  /** Yields text fragments as soon as the model produces them. */
  stream(request: CompletionRequest): AsyncGenerator<string, void, undefined>;
}
