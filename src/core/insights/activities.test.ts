import { describe, expect, it } from 'vitest';
import type { HourPoint } from '../weather/derive.ts';
import { createClock } from '../weather/time.ts';
import { scoreActivities, type ActivityInput } from './activities.ts';

// 2 Dec 2026, 00:00 in Kolkata. A last-quarter moon rises around 1 AM.
const MIDNIGHT = Date.UTC(2026, 11, 1, 18, 30) / 1000;
const clock = createClock('Asia/Kolkata', '12h');
const fmt = {
  temp: (c: number) => `${Math.round(c)}°`,
  wind: (k: number) => `${Math.round(k)} km/h`,
  distance: (m: number) => `${(m / 1000).toFixed(1)} km`,
  hour: clock.hour,
};

/** An hour `h` hours after midnight; daytime between 6 AM and 6 PM with a midday UV peak. */
function hour(h: number, patch: Partial<HourPoint> = {}): HourPoint {
  const local = h % 24;
  const isDay = local >= 6 && local < 18;
  return {
    index: h,
    time: MIDNIGHT + h * 3600,
    temperature: 20,
    feelsLike: 20,
    precipProbability: 0,
    precipitation: 0,
    weatherCode: 1,
    uvIndex: isDay ? Math.max(0, 9 - Math.abs(local - 12) * 1.5) : 0,
    isDay,
    windSpeed: 8,
    windGusts: 14,
    windDirection: 180,
    humidity: 60,
    dewPoint: 12,
    visibility: 24_000,
    pressure: 1012,
    cloudCover: 20,
    ...patch,
  };
}

const series = (from: number, patch: (h: number) => Partial<HourPoint> = () => ({}), count = 36) =>
  Array.from({ length: count }, (_, i) => hour(from + i, patch(from + i)));

const input = (hours: HourPoint[], now: number, patch: Partial<ActivityInput> = {}): ActivityInput => ({
  hours,
  now,
  latitude: 22.57,
  longitude: 88.36,
  airAt: () => null,
  clock,
  fmt,
  ...patch,
});

const local = (h: number) => h % 24;

describe('activity planner', () => {
  it('scores running hour by hour and explains the best time with its readings', () => {
    const hours = series(5, (h) => ({ feelsLike: local(h) >= 11 && local(h) <= 16 ? 32 : local(h) <= 9 ? 16 : 24 }));
    const [run] = scoreActivities(input(hours, MIDNIGHT + 5 * 3600, { airAt: () => ({ value: 60, label: 'Satisfactory', tone: 'calm' }) }), ['run']);
    expect(run!.verdict).toBe('Great');
    expect(run!.best!.day).toBe('Today');
    expect(clock.hourOfDay(run!.best!.start)).toBe(6);
    expect(run!.best!.end - run!.best!.start).toBe(3 * 3600);
    expect(run!.reason).toMatch(/^Best today 6 AM–9 AM: feels 16°, dry, air 60\.$/i);
    expect(run!.hours).toHaveLength(36);
    expect(run!.hours.find((h) => clock.hourOfDay(h.time) === 14)!.score).toBeLessThan(6);
  });

  it('waits for tomorrow when this evening is much worse, and says so', () => {
    const hours = series(15, (h) => ({ feelsLike: h < 24 ? 34 : local(h) <= 10 ? 21 : 30 }));
    const [walk] = scoreActivities(input(hours, MIDNIGHT + 15 * 3600), ['walk']);
    expect(walk!.best!.day).toBe('Tomorrow');
    expect(walk!.later).toBe(true);
    expect(walk!.days[0]!.day).toBe('Today');
    expect(walk!.days[0]!.score).toBeLessThan(walk!.best!.score - 0.75);
    expect(walk!.reason).toMatch(/^Best tomorrow 6 AM–9 AM: feels 21°/i);
  });

  it('puts stargazing in the hours the moon is down', () => {
    const hours = series(15, () => ({ cloudCover: 0 }));
    const [stars] = scoreActivities(input(hours, MIDNIGHT + 15 * 3600), ['stargaze']);
    expect(stars!.best!.day).toBe('Tonight');
    expect(clock.hourOfDay(stars!.best!.start)).toBe(18);
    expect(stars!.best!.end - stars!.best!.start).toBe(4 * 3600);
    expect(stars!.best!.facts.map((f) => f.text)).toEqual(expect.arrayContaining(['clear sky', 'moon down', 'fully dark']));
    const evening = stars!.hours.find((h) => h.time === MIDNIGHT + 20 * 3600)!.score!;
    const moonlit = stars!.hours.find((h) => h.time === MIDNIGHT + 27 * 3600)!.score!;
    expect(moonlit).toBeLessThan(evening - 1);
  });

  it('prefers a long clear stretch to a single clear hour', () => {
    const hours = series(15, (h) => ({ cloudCover: h === 19 ? 80 : 0 }));
    const [stars] = scoreActivities(input(hours, MIDNIGHT + 15 * 3600), ['stargaze']);
    expect(clock.hourOfDay(stars!.best!.start)).toBe(20);
    expect(stars!.best!.end - stars!.best!.start).toBe(4 * 3600);
  });

  it('counts a reading high in its band against a run more than one low in it', () => {
    const hours = series(5, () => ({ feelsLike: 16 }));
    const at = (value: number, position: number) =>
      scoreActivities(input(hours, MIDNIGHT + 5 * 3600, { airAt: () => ({ value, label: 'Moderate', tone: 'fair', position }) }), ['run'])[0]!;
    const low = at(105, 0.05);
    const high = at(190, 0.9);
    expect(high.score).toBeLessThan(low.score - 1);
    expect(high.verdict).toBe('Good');
    expect(high.best!.facts[0]!.text).toBe('air 190 (moderate)');
  });

  it('needs three dry hours for laundry and says when the rain arrives', () => {
    const hours = series(5, (h) => (h === 14 ? { precipProbability: 70, precipitation: 1.5 } : {}));
    const [laundry] = scoreActivities(input(hours, MIDNIGHT + 5 * 3600), ['laundry']);
    expect(laundry!.best!.day).toBe('Today');
    expect(laundry!.best!.end).toBe(MIDNIGHT + 11 * 3600);
    expect(laundry!.best!.facts[0]!.text).toMatch(/^dry until 2 PM$/i);
    const late = laundry!.hours.find((h) => h.time === MIDNIGHT + 12 * 3600)!.score!;
    expect(late).toBeLessThan(6);
  });

  it('lets poor air hold back a run, on the local scale', () => {
    const hours = series(5, () => ({ feelsLike: 16 }));
    const [run] = scoreActivities(input(hours, MIDNIGHT + 5 * 3600, { airAt: () => ({ value: 320, label: 'Very poor', tone: 'high' }) }), ['run']);
    expect(run!.verdict).toBe('Poor');
    expect(run!.best!.facts[0]).toEqual({ text: 'air 320 (very poor)', effect: 'bad' });
    expect(run!.reason).toContain('air 320 (very poor)');
  });

  it('never calls a run or a walk good in poor air, however fine the weather', () => {
    const hours = series(5, () => ({ feelsLike: 16 }));
    const airAt = () => ({ value: 229, label: 'Poor', tone: 'notable' as const, position: 0.29 });
    const [run, walk, laundry] = scoreActivities(input(hours, MIDNIGHT + 5 * 3600, { airAt }), ['run', 'walk', 'laundry']);
    expect(run!.verdict).toBe('Fair');
    expect(walk!.verdict).toBe('Fair');
    expect(run!.best!.limiter).toBe('air');
    expect(laundry!.best!.limiter).not.toBe('air');
  });

  it('finds blue and golden hour for photography', () => {
    const hours = series(4, () => ({ cloudCover: 40 }));
    const [photo] = scoreActivities(input(hours, MIDNIGHT + 4 * 3600), ['photo']);
    expect(clock.hourOfDay(photo!.best!.start)).toBe(5);
    expect(clock.hourOfDay(photo!.best!.end)).toBe(7);
    expect(photo!.best!.facts.map((f) => f.text)).toEqual(['golden hour', 'broken cloud 40%', 'dry']);
    expect(photo!.hours.find((h) => clock.hourOfDay(h.time) === 12)!.score).toBeLessThan(6);
  });

  it('starts from now when the current hour is the best, and skips an hour mostly gone', () => {
    const hours = series(6, () => ({ feelsLike: 16 }));
    const [fresh] = scoreActivities(input(hours, MIDNIGHT + 6 * 3600 + 600), ['run']);
    expect(fresh!.best!.startsNow).toBe(true);
    expect(fresh!.reason).toMatch(/^Best now until 9 AM:/i);
    const [late] = scoreActivities(input(hours, MIDNIGHT + 6 * 3600 + 2400), ['run']);
    expect(late!.hours[0]!.score).toBeNull();
    expect(late!.best!.startsNow).toBe(false);
  });

  it('names a thunderstorm as the reason a hike is off', () => {
    const hours = series(5, () => ({ weatherCode: 95, precipProbability: 80, precipitation: 3 }));
    const [hike] = scoreActivities(input(hours, MIDNIGHT + 5 * 3600), ['hike']);
    expect(hike!.verdict).toBe('Poor');
    expect(hike!.reason).toMatch(/^Thunderstorms get in the way for the next day and a half\. Least bad: today /);
    expect(hike!.best!.facts[0]).toEqual({ text: 'thunderstorms', effect: 'bad' });
    expect(hike!.best!.end - hike!.best!.start).toBe(3 * 3600);
  });

  it('says so plainly when the sky never gets dark', () => {
    // Tromsø at midsummer, under the midnight sun.
    const oslo = createClock('Europe/Oslo', '24h');
    const start = Date.UTC(2026, 5, 20, 22) / 1000;
    const hours = Array.from({ length: 36 }, (_, i) => hour(0, { index: i, time: start + i * 3600 }));
    const [stars] = scoreActivities(
      { hours, now: start, latitude: 69.65, longitude: 18.96, airAt: () => null, clock: oslo, fmt: { ...fmt, hour: oslo.hour } },
      ['stargaze'],
    );
    expect(stars!.best).toBeNull();
    expect(stars!.verdict).toBe('Poor');
    expect(stars!.reason).toBe('The sky doesn’t get dark enough in the next day and a half.');
  });
});
