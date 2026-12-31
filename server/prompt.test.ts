import { afterEach, describe, expect, it, vi } from 'vitest';
import { asksAboutApp, buildInstructions, neededData } from './prompt.ts';
import { createGroqProvider, GROQ_DEFAULT_MODELS, resetGroqLimits } from './providers/groq.ts';

describe('what a question is sent with', () => {
  it('has the app guide only when it may be about the app', () => {
    for (const question of ['How do I change the language?', 'alerts kaise chalu karu', 'ऐप में थीम कैसे बदलें', 'where is the rain map']) expect(asksAboutApp(question), question).toBe(true);
    expect(buildInstructions('warm', 'en', 'Will it rain today?')).not.toContain('HALCYON APP GUIDE (for');
    expect(buildInstructions('warm', 'en', 'and on iPhone?', 'How do I install it? and on iPhone?')).toContain('HALCYON APP GUIDE (for');
  });

  it('has only the days and hours the question can need, and everything when it is not understood', () => {
    expect(neededData('Will it rain today?')).toEqual({ days: 3, allHours: false, plans: false });
    expect(neededData('How is the weekend?').days).toBe(7);
    expect(neededData('When should I go for a run tomorrow?')).toMatchObject({ allHours: true, plans: true });
    for (const question of ['¿Lloverá el sábado?', 'क्या बारिश होगी', 'Regnet es?']) expect(neededData(question), question).toEqual({ days: 7, allHours: true, plans: true });
  });
});

describe('a busy model', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetGroqLimits();
  });

  const answer = () => new Response('data: {"choices":[{"delta":{"content":"Dry."}}]}\n\ndata: [DONE]\n\n');
  const run = async () => {
    let text = '';
    for await (const part of createGroqProvider('gsk_test').stream({ instructions: '', context: '', messages: [], signal: new AbortController().signal })) text += part;
    return text;
  };

  it('is passed over for the next one, and asked last for a while', async () => {
    for (const status of [429, 413]) {
      resetGroqLimits();
      const asked: string[] = [];
      vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
        const { model } = JSON.parse(init.body as string) as { model: string };
        asked.push(model);
        return model === GROQ_DEFAULT_MODELS[0] ? new Response('busy', { status }) : answer();
      }));
      expect(await run()).toBe('Dry.');
      expect(asked).toEqual(GROQ_DEFAULT_MODELS.slice(0, 2));
      if (status === 429) {
        asked.length = 0;
        await run();
        expect(asked).toEqual([GROQ_DEFAULT_MODELS[1]]);
      }
    }
  });

  it('says "rate limited" when every model is', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('busy', { status: 429 })));
    await expect(run()).rejects.toMatchObject({ status: 429 });
  });
});
