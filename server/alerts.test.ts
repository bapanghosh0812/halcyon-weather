import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AlertPrefs } from '../shared/notify-contract.ts';
import { emptyAlertState, loadAlertData, planAlerts, stateChanged, withoutUndelivered, type AlertData, type AlertState, type PlanInput } from './alerts.ts';
import { inUserLanguage } from './dictionaries.ts';

const IST = 19_800;
const MIDNIGHT = Date.UTC(2026, 10, 27, 18, 30) / 1000; // 28 Nov 2026, 00:00 in Kolkata
const at = (hour: number, minute = 5) => MIDNIGHT + hour * 3600 + minute * 60;
const ALL: AlertPrefs = { briefs: true, rain: true, severe: true, air: true };

function data(patch: (d: AlertData) => void = () => undefined): AlertData {
  const hours = Array.from({ length: 48 }, (_, i) => MIDNIGHT + i * 3600);
  const d: AlertData = {
    timezone: 'Asia/Kolkata',
    utcOffsetSeconds: IST,
    current: { temperature: 24, precipitation: 0, weatherCode: 1 },
    minutely: { time: [], precipitation: [] },
    hourly: {
      time: hours,
      temperature: hours.map(() => 24),
      apparent: hours.map(() => 25),
      precipProbability: hours.map(() => 0),
      precipitation: hours.map(() => 0),
      weatherCode: hours.map(() => 1),
      gusts: hours.map(() => 15),
    },
    daily: { time: [MIDNIGHT, MIDNIGHT + 86_400], max: [28, 29], min: [18, 19], precipProbabilityMax: [0, 10], weatherCode: [1, 3] },
    air: null,
    official: null,
  };
  patch(d);
  return d;
}

function plan(now: number, d: AlertData, state: AlertState = emptyAlertState(), prefs: AlertPrefs = ALL) {
  const input: PlanInput = { placeName: 'Durgapur', countryCode: 'IN', prefs, temperatureUnit: 'c', aqiScale: 'auto', state, data: d, now };
  return planAlerts(input);
}

const rainIn30 = (now: number) => (d: AlertData) => {
  d.minutely = { time: [now + 900, now + 1800, now + 2700], precipitation: [0, 0.6, 1.2] };
};

describe('alert planner', () => {
  it('sends the morning brief once, from 7 AM local time', () => {
    const first = plan(at(7), data());
    expect(first.notifications).toHaveLength(1);
    expect(first.notifications[0]).toMatchObject({ kind: 'morning', title: 'Today in Durgapur', urgency: 'normal' });
    expect(first.notifications[0]?.body).toContain('28° / 18°');
    expect(plan(at(7, 20), data(), first.state).notifications).toHaveLength(0);
    // With many subscribers one run cannot reach everybody: the next ones go on, but never into the late morning.
    expect(plan(at(9, 55), data()).notifications).toHaveLength(1);
    expect(plan(at(9, 55), data(), first.state).notifications).toHaveLength(0);
    expect(plan(at(10), data()).notifications).toHaveLength(0);
    expect(plan(at(6, 55), data()).notifications).toHaveLength(0);
  });

  it('sends tomorrow’s outlook at 6 PM and nothing when briefs are off', () => {
    expect(plan(at(18), data()).notifications[0]).toMatchObject({ kind: 'evening', title: 'Tomorrow in Durgapur' });
    expect(plan(at(7), data(), emptyAlertState(), { ...ALL, briefs: false }).notifications).toHaveLength(0);
  });

  it('warns about rain starting within the hour, then waits out the cooldown', () => {
    const now = at(14);
    const first = plan(now, data(rainIn30(now)));
    expect(first.notifications[0]).toMatchObject({ kind: 'rain', title: 'Rain soon in Durgapur', urgency: 'high' });
    expect(first.notifications[0]?.body).toContain('about 30 minutes');
    const later = now + 15 * 60;
    expect(plan(later, data(rainIn30(later)), first.state).notifications).toHaveLength(0);
  });

  it('stays quiet when it is already raining or during quiet hours', () => {
    const now = at(14);
    expect(plan(now, data((d) => { rainIn30(now)(d); d.current.precipitation = 0.4; })).notifications).toHaveLength(0);
    const night = at(23);
    expect(plan(night, data(rainIn30(night))).notifications).toHaveLength(0);
  });

  it('lets an approaching thunderstorm through, even at night', () => {
    const night = at(23);
    const result = plan(night, data((d) => { d.hourly.weatherCode[24] = 95; }));
    expect(result.notifications[0]).toMatchObject({ kind: 'severe', title: 'Thunderstorm near Durgapur' });
  });

  it('alerts when air turns poor, once, and re-arms after it clears', () => {
    const poor = (d: AlertData) => { d.official = { name: 'X', distanceKm: 2, observedAt: at(13), aqi: 250, dominant: 'PM2.5' }; };
    const first = plan(at(14), data(poor));
    expect(first.notifications[0]).toMatchObject({ kind: 'air', title: 'Air quality is poor in Durgapur' });
    expect(first.state.airLevel).toBe(1);
    const again = plan(at(15), data(poor), { ...first.state, lastSent: {} });
    expect(again.notifications).toHaveLength(0);
    const clean = plan(at(16), data((d) => { d.official = { name: 'X', distanceKm: 2, observedAt: at(15), aqi: 80, dominant: 'PM2.5' }; }), again.state);
    expect(clean.state.airLevel).toBe(0);
  });

  it('never sends more than four urgent alerts in a day', () => {
    const now = at(14);
    const capped: AlertState = { ...emptyAlertState(), day: '2026-11-28', urgentToday: 4 };
    expect(plan(now, data(rainIn30(now)), capped).notifications).toHaveLength(0);
  });
});

describe('alert wording', () => {
  const rainAt18 = (d: AlertData) => {
    d.hourly.precipProbability = d.hourly.time.map((_, i) => (i >= 18 && i < 21 ? 80 : 0));
    d.daily.max[0] = -3;
  };

  it('writes a full time in languages with a 24-hour clock', () => {
    const body = (lang: string) => inUserLanguage(lang, () => plan(at(7), data(rainAt18))).notifications[0]?.body ?? '';
    expect(body('de')).toContain('18:00');
    expect(body('fr')).toContain('18:00');
    expect(body('hi')).toContain('6 pm');
  });

  it('keeps the sign and degree with the number in right-to-left text', () => {
    for (const lang of ['ar', 'fa', 'ur']) {
      const body = inUserLanguage(lang, () => plan(at(7), data(rainAt18))).notifications[0]?.body ?? '';
      expect(body, lang).toMatch(/\u2066-3°\u2069/);
      expect(body.match(/\u2066/g)?.length, lang).toBe(body.match(/\u2069/g)?.length);
    }
    expect(plan(at(7), data(rainAt18)).notifications[0]?.body).toMatch(/-3° /);
  });
});

describe('undelivered alerts', () => {
  it('are planned again by the next run', () => {
    const now = at(14);
    const before: AlertState = { ...emptyAlertState(), day: '2026-11-28', urgentToday: 2, lastSent: { rain: at(9) } };
    const first = plan(now, data(rainIn30(now)), before);
    expect(first.state).toMatchObject({ urgentToday: 3, lastSent: { rain: now } });
    expect(withoutUndelivered(before, first.state, ['rain'])).toEqual(before);
    expect(withoutUndelivered(before, first.state, [])).toBe(first.state);

    const brief = plan(at(7), data());
    const undone = withoutUndelivered(emptyAlertState(), brief.state, ['morning']);
    expect(undone).toMatchObject({ briefDays: {}, lastSent: {} });
    expect(plan(at(7, 20), data(), undone).notifications).toHaveLength(1);
  });

  it('include a brief that could not be written', () => {
    const noDay = data((d) => { d.daily.max[0] = null; });
    const first = plan(at(7), noDay);
    expect(first.notifications).toHaveLength(0);
    expect(plan(at(7, 20), data(), first.state).notifications).toHaveLength(1);
  });

  it('need no write when only the date moved on', () => {
    const old: AlertState = { ...emptyAlertState(), day: '2026-11-27', urgentToday: 3, lastSent: { rain: 5 } };
    expect(stateChanged(old, plan(at(12), data(), old).state)).toBe(false);
    expect(stateChanged(old, plan(at(7), data(), old).state)).toBe(true);
    expect(stateChanged(undefined, old)).toBe(true);
  });
});

describe('forecasts for many places', () => {
  afterEach(() => vi.unstubAllGlobals());

  const forecast = (offset: number, max: number) => ({
    timezone: 'X/Y',
    utc_offset_seconds: offset,
    current: { temperature_2m: 20, precipitation: 0, weather_code: 0 },
    minutely_15: { time: [1, 2], precipitation: [0, 0.4] },
    hourly: { time: [0, 3600, 7200, 10_800], precipitation: [0, 0, 6, 0], precipitation_probability: [0, 0, 90, 0], weather_code: [1, 1, 95, 1], wind_gusts_10m: [5, 5, 80, 5], temperature_2m: [10, 12, 14, 16], apparent_temperature: [10, 12, 14, 16] },
    daily: { time: [0], temperature_2m_max: [max], temperature_2m_min: [1], precipitation_probability_max: [0], weather_code: [0] },
  });
  const spots = [
    { latitude: 51.5, longitude: -0.12, official: null },
    { latitude: 22.57, longitude: 88.36, official: null },
  ];

  it('asks for all of them with two requests and keeps the order', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (urls.push(url), Response.json(url.includes('air-quality') ? { error: true } : [forecast(0, 11), forecast(19_800, 22)]))));
    const loaded = await loadAlertData(spots);
    expect(urls).toHaveLength(2);
    expect(urls[0]).toContain('latitude=51.50,22.57&longitude=-0.12,88.36');
    expect(loaded.map((d) => d?.daily.max[0])).toEqual([11, 22]);
    expect(loaded.map((d) => d?.air)).toEqual([null, null]);
  });

  it('files rain, gusts and storms under the hour they begin in', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(url.includes('air-quality') ? null : [forecast(0, 11), forecast(19_800, 22)])));
    const [london, kolkata] = await loadAlertData(spots);
    // Stored under 02:00, the storm is the one from 1 to 2.
    expect(london?.hourly).toMatchObject({ precipitation: [0, 6, 0, 0], precipProbability: [0, 90, 0, 0], weatherCode: [1, 95, 1, 1], gusts: [5, 80, 5, 5], temperature: [10, 12, 14, 16] });
    // In India the stored hours lie half an hour later, so this one covers parts of two.
    expect(kolkata?.hourly).toMatchObject({ precipitation: [0, 3, 3, 0], weatherCode: [1, 95, 95, 1], temperature: [10, 11, 13, 15] });
    expect(kolkata?.minutely.precipitation).toEqual([0, 0.4]);
  });

  it('gives up on an answer that does not match the places', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json([forecast(0, 11)])));
    expect(await loadAlertData(spots)).toEqual([null, null]);
    expect((await loadAlertData(spots.slice(0, 1)))[0]?.daily.max).toEqual([11]);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 503 })));
    expect(await loadAlertData(spots)).toEqual([null, null]);
  });
});
