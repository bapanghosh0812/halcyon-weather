import { describe, expect, it } from 'vitest';
import { analyze } from '../insights/analyze.ts';
import { FIXTURE_NOW, makeForecast, METRIC_UNITS, PLACE } from '../../test/fixtures.ts';
import { useChat } from '../../state/chat.ts';
import { cardFor } from './cards.ts';
import { openers } from './openers.ts';
import { detectIntent } from './understand.ts';

const a = analyze(PLACE, makeForecast(() => ({}), 9), null, METRIC_UNITS, FIXTURE_NOW);

describe('the card beside an answer', () => {
  it('draws what the question is about', () => {
    expect(cardFor('Do I need an umbrella?', a)?.kind).toBe('bars');
    expect(cardFor('What should I wear?', a)?.kind).toBe('strip');
    expect(cardFor('How does the week look?', a)?.items).toHaveLength(7);
  });

  it('is left out where words say it better, or nothing is known', () => {
    expect(cardFor('How do I change the language?', a)).toBeNull();
    expect(cardFor('thanks!', a)).toBeNull();
    expect(cardFor('Is the air safe today?', a)).toBeNull();
  });

  it('holds the numbers of the forecast itself', () => {
    const week = cardFor('How does the week look?', a)!;
    expect(week.items.map((item) => item.value)).toEqual(a.days.slice(0, 7).map((d) => a.fmt.temp(d.tempMax)));
    for (const item of week.items) expect(item.from!).toBeLessThanOrEqual(item.level!);
  });

  it('survives being saved with the conversation', () => {
    const card = cardFor('Do I need an umbrella?', a)!;
    useChat.getState().append({ id: 'm1', role: 'assistant', content: 'No.', status: 'done', createdAt: 1, card });
    expect(useChat.getState().messages[0]?.card).toEqual(card);
  });
});

describe('questions to begin with', () => {
  it('are four different ones the assistant knows, each with a reading of today', () => {
    const list = openers(a);
    expect(list).toHaveLength(4);
    expect(new Set(list.map((o) => o.question)).size).toBe(4);
    for (const { question, fact } of list) {
      expect(detectIntent(question)).not.toBeNull();
      expect(fact).toMatch(/\S/);
      expect(fact).not.toMatch(/undefined|NaN|\{/);
    }
  });
});
