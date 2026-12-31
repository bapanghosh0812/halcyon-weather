import { describe, expect, it } from 'vitest';
import { findElsewhere } from './elsewhere.ts';
import { answerLocally } from './local.ts';
import { detectIntent, placesAsked, whenAsked } from './understand.ts';
import { analyze } from '../insights/analyze.ts';
import { FIXTURE_NOW, makeForecast, METRIC_UNITS, PLACE } from '../../test/fixtures.ts';

/** A Saturday, 1 PM. */
const calendar = { weekdays: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], today: 6, hour: 13 };

describe('what a question is about', () => {
  it.each([
    ['Is it safe to go out in this AQI?', 'air'],
    ['Should I wear a mask today?', 'air'],
    ['Is there a chance of thunderstorm?', 'storm'],
    ['bijli giregi kya', 'storm'],
    ['aandhi aayegi kya', 'storm'],
    ['Will there be hail?', 'storm'],
    ['Will it be foggy tomorrow morning?', 'fog'],
    ['kohra hoga kya subah', 'fog'],
    ['Will there be a cyclone this week?', 'risks'],
    ['Good morning, will it rain?', 'umbrella'],
    ['Hi, do I need a jacket?', 'outfit'],
    ['Good morning', 'greeting'],
    ['thanks!', 'thanks'],
    ['thanks, and tomorrow?', 'tomorrow'],
    ['Is it a good day to ride the bus?', 'travel'],
    ['Is it good weather for a wedding outside?', 'dine'],
    ['Should I water my plants today?', 'umbrella'],
    ['mausam kaisa hai', 'now'],
    ['pani girega kya', 'umbrella'],
    ['aj ki brishti hobe', 'umbrella'],
    ['kemon achhe abohawa', 'now'],
    ['loo chalegi kya', 'heat'],
    ['wind tomorrow', 'wind'],
    ['What is the temperature in Celsius?', 'heat'],
    ['temperature in fahrenheit please', 'heat'],
    ['How do I switch to Fahrenheit?', 'appUnits'],
    ['How fast is the wind in knots?', 'wind'],
    ['What is the alert for my area?', 'risks'],
    ['What is the best activity today?', 'besttime'],
    ['Can I walk around the city this evening?', 'walk'],
    ['Any suggestion for what to wear?', 'outfit'],
    ['Can I contact my doctor about heat?', 'heat'],
    ['why is the forecast wrong', 'appSources'],
    ['It costs how much?', 'appCost'],
    // Hindi and Bengali letters, with the app in English.
    ['कल क्या पहनूं?', 'outfit'],
    ['আজ কী পরব?', 'outfit'],
    ['अभी हवा कैसी है?', 'wind'],
    ['कल बारिश होगी?', 'umbrella'],
  ])('“%s” is about %s', (question, intent) => {
    expect(detectIntent(question)).toBe(intent);
  });
});

describe('which day and hour a question means', () => {
  it.each([
    ['Will it rain today?', null, null],
    ['Will it rain tomorrow evening?', 1, null],
    ['parso barish hogi', 2, null],
    ['What will the weather be on Monday?', 2, null],
    ['rain next saturday', 7, null],
    ['somvar ko kaisa rahega', 2, null],
    ['kal barish hui thi kya', -1, null],
    ['kal barish hogi kya', 1, null],
    ['Will it rain at 5 pm?', null, 17],
    ['कल बारिश होगी?', 1, null],
    ['কাল বৃষ্টি হবে?', 1, null],
    ['कल बारिश हुई थी?', -1, null],
    ['shaam 6 baje barish hogi', null, 18],
    ['raat 2 baje kaisa rahega', 1, 2],
    ['Will it rain at 6 am?', 1, 6],
    ['tomorrow at 7:30 am', 1, 7],
    ['Do you have a 14-day forecast?', null, null],
  ])('“%s”', (question, day, hour) => {
    expect(whenAsked(question, calendar)).toEqual({ day, hour });
  });
});

describe('answers for another day', () => {
  // 28 November 2026 is a Saturday; the fixture starts a day earlier.
  const a = analyze(PLACE, makeForecast((i) => (i >= 98 && i <= 100 ? { precipProbability: 90, precipitation: 6, weatherCode: 95 } : {}), 9), null, METRIC_UNITS, FIXTURE_NOW);

  it('name that day, not today', () => {
    expect(answerLocally('How is the weather on Monday?', a).text).toMatch(/^Monday: /);
    expect(answerLocally('Will it rain on Tuesday?', a).text).toMatch(/^Tuesday: /);
    expect(answerLocally('Will it rain at 5 pm?', a).text).toMatch(/^17:00: .*Rain chance \d+%/);
    expect(answerLocally('Any thunderstorms on Tuesday?', a).text).toMatch(/Thunderstorms are possible from about/);
    expect(answerLocally('Any thunderstorms on Monday?', a).text).toMatch(/No thunderstorms/);
    expect(answerLocally('kal barish hui thi kya', a).text).toMatch(/^Yesterday: /);
  });

  it('follow the place’s own weekend', () => {
    const at = (place: object, zone: string) => answerLocally('weekend plans', analyze({ ...PLACE, ...place }, { ...makeForecast(() => ({}), 9), timezone: zone }, null, METRIC_UNITS, FIXTURE_NOW)).text;
    expect(at({ countryCode: 'IN' }, 'Asia/Kolkata')).toMatch(/^Saturday: .*Sunday: /);
    // On Saturday, the second day of Egypt's weekend, only that day is left.
    expect(at({ countryCode: 'EG' }, 'Asia/Kolkata')).toMatch(/^Saturday: (?!.*Sunday)/);
  });
});

describe('questions about another place', () => {
  it.each([
    ['weather in Delhi', ['delhi']],
    ['Is it raining in Mumbai right now?', ['mumbai']],
    ['What is the AQI in New Delhi today?', ['new delhi']],
    ['mumbai me barish hogi kya', ['mumbai']],
    ['दिल्ली का मौसम', ['दिल्ली']],
    ['Pune weather', ['pune']],
    ['Will it rain in the evening?', []],
    ['kal ka mausam kaisa rahega', []],
    ['Is it safe to go out in this AQI?', []],
    ['aaj raat me barish hogi', []],
    ['best time for a run', []],
    ['temperature in celsius', []],
    ['Can my kids play in the park?', []],
  ])('“%s” names %j', (question, names) => {
    expect(placesAsked(question)).toEqual(names);
  });

  const delhi = { id: 'om:1', name: 'Delhi', country: 'India', latitude: 28.65, longitude: 77.23 };
  const search = (hits: Record<string, object[]>) => (name: string) => Promise.resolve((hits[name] ?? []) as never);

  it('are answered for the place of exactly that name', async () => {
    expect(await findElsewhere('weather in delhi', PLACE, [], search({ delhi: [delhi] }))).toEqual({ place: delhi, name: 'delhi' });
    expect(await findElsewhere('weather in shorts', PLACE, [], search({ shorts: [{ ...delhi, name: 'Shortsville' }] }))).toBeNull();
    expect(await findElsewhere('weather in Kolkata', PLACE, [], search({ kolkata: [delhi] }))).toBeNull();
    expect(await findElsewhere('weather in delhi', PLACE, [delhi], () => Promise.reject(new Error('offline')))).toEqual({ place: delhi, name: 'delhi' });
    expect(await findElsewhere('weather in delhi', PLACE, [], () => Promise.reject(new Error('offline')))).toEqual({ place: null, name: 'delhi' });
  });
});
