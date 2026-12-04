import { describe, expect, it } from 'vitest';
import { answerLocally, detectIntent } from '../assistant/local.ts';
import { buildWeatherContext } from '../assistant/context.ts';
import { aiRequestSchema } from '@shared/ai-contract.ts';
import { safeParse } from '@shared/schema.ts';
import { analyze } from './analyze.ts';
import { bandFor } from './aqi.ts';
import { beaufort, compassPoint, dewPointComfort, uvLevel } from './comfort.ts';
import { outfitFor } from './outfit.ts';
import { FIXTURE_NOW, makeForecast, METRIC_UNITS, PLACE } from '@/test/fixtures.ts';

const units = { ...METRIC_UNITS };

describe('comfort scales', () => {
  it('classifies UV, dew point, wind and air', () => {
    expect(uvLevel(2).label).toBe('Low');
    expect(uvLevel(9).label).toBe('Very high');
    expect(dewPointComfort(22).label).toBe('Very humid');
    expect(beaufort(30).label).toBe('Fresh breeze');
    expect(compassPoint(350)).toBe('N');
    expect(compassPoint(225)).toBe('SW');
    expect(bandFor('us', 165).label).toBe('Unhealthy');
    expect(bandFor('in', 165).label).toBe('Moderate');
  });
});

describe('analysis', () => {
  it('produces a calm headline and no alerts for a settled day', () => {
    const a = analyze(PLACE, makeForecast(), null, units, FIXTURE_NOW);
    expect(a.alerts).toHaveLength(0);
    expect(a.briefing.headline).toMatch(/^Sunny/);
    expect(a.activities).toHaveLength(9);
    for (const activity of a.activities) {
      expect(activity.score).toBeGreaterThanOrEqual(0);
      expect(activity.score).toBeLessThanOrEqual(10);
      expect(activity.reason.length).toBeGreaterThan(10);
    }
  });

  it('announces rain arriving later and raises a storm warning', () => {
    const forecast = makeForecast((i) => (i >= 40 && i <= 43 ? { weatherCode: 95, precipProbability: 90, precipitation: 9 } : {}));
    const a = analyze(PLACE, forecast, null, units, FIXTURE_NOW);
    expect(a.briefing.headline).toBe('Sunny until 16:00, then thunderstorms likely.');
    expect(a.alerts[0]?.topic).toBe('storm');
    expect(a.alerts[0]?.level).toBe('warning');
    expect(a.outfit.items.map((i) => i.id)).toContain('shell');
  });

  it('flags dangerous heat', () => {
    const forecast = makeForecast((i) => (i >= 37 && i <= 40 ? { feelsLike: 43 } : {}));
    const a = analyze(PLACE, forecast, null, units, FIXTURE_NOW);
    expect(a.alerts.find((alert) => alert.topic === 'heat')?.level).toBe('warning');
  });

  it('builds an AI context that passes the gateway contract', () => {
    const a = analyze(PLACE, makeForecast(), null, units, FIXTURE_NOW);
    const context = buildWeatherContext(a);
    const result = safeParse(aiRequestSchema, { messages: [{ role: 'user', content: 'hi' }], context, prefs: { tone: 'concise', language: 'en' } });
    expect(result.ok).toBe(true);
    expect(context.hours.length).toBeLessThanOrEqual(24);
  });
});

describe('outfit', () => {
  it('suggests an umbrella and layers on a wet, cool day', () => {
    const a = analyze(PLACE, makeForecast(() => ({ feelsLike: 14, precipProbability: 70 })), null, units, FIXTURE_NOW);
    const outfit = outfitFor(a.hours.slice(0, 12));
    expect(outfit.items.map((i) => i.id)).toEqual(expect.arrayContaining(['light-jacket', 'umbrella']));
  });
});

describe('on-device assistant', () => {
  it('understands English and Hinglish intents', () => {
    expect(detectIntent('Do I need an umbrella?')).toBe('umbrella');
    expect(detectIntent('kya pehnu aaj?')).toBe('outfit');
    expect(detectIntent('Is it nice for a walk with the kids?')).toBe('walk');
    expect(detectIntent('Best time for a run')).toBe('run');
    expect(detectIntent('Is the AQI bad?')).toBe('air');
  });

  it('answers about tomorrow when the question says so', () => {
    const a = analyze(PLACE, makeForecast((i) => (i >= 50 && i <= 53 ? { precipProbability: 80, precipitation: 3, weatherCode: 63 } : {})), null, units, FIXTURE_NOW);
    const answer = answerLocally('kal barish hogi kya?', a);
    expect(answer.text).toMatch(/tomorrow/i);
    expect(answer.text).toMatch(/80%/);
  });

  it('answers plans with the planner’s own time and readings, and shares them with the cloud', () => {
    const a = analyze(PLACE, makeForecast(), null, units, FIXTURE_NOW);
    const walk = a.activities.find((r) => r.id === 'walk')!;
    expect(answerLocally('Can we go for a walk this evening?', a).text).toContain(walk.reason);
    const run = a.activities.find((r) => r.id === 'run')!;
    expect(answerLocally('Best time for a run?', a).text).toContain(run.reason);
    const context = buildWeatherContext(a);
    expect(context.plans).toHaveLength(9);
    expect(context.plans![0]).toBe(`Walking: ${walk.verdict}. ${walk.reason}`);
  });

  it('grounds every answer in the data and offers follow-ups', () => {
    const a = analyze(PLACE, makeForecast(), null, units, FIXTURE_NOW);
    const answer = answerLocally('What should I wear?', a);
    expect(answer.text.length).toBeGreaterThan(20);
    expect(answer.followUps.length).toBeGreaterThan(0);
  });
});
