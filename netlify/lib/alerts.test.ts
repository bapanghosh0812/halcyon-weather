import { describe, expect, it } from 'vitest';
import type { AlertPrefs } from '../../shared/notify-contract.ts';
import { emptyAlertState, planAlerts, type AlertData, type AlertState, type PlanInput } from './alerts.ts';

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
  it('sends the morning brief once, at 7 AM local time', () => {
    const first = plan(at(7), data());
    expect(first.notifications).toHaveLength(1);
    expect(first.notifications[0]).toMatchObject({ kind: 'morning', title: 'Today in Durgapur', urgency: 'normal' });
    expect(first.notifications[0]?.body).toContain('28° / 18°');
    expect(plan(at(7, 20), data(), first.state).notifications).toHaveLength(0);
    expect(plan(at(9), data()).notifications).toHaveLength(0);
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
