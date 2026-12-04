import type { AlertPrefs, PushPayload } from '../../shared/notify-contract.ts';
import { appLocale, fill, inSentence, joinSentences, t } from '../../src/i18n/active.ts';
import { resolveAqi, scaleForCountry, type AqiReading, type AqiScale, type OfficialAir } from '../../src/core/insights/aqi.ts';
import { conditionLabel } from '../../src/core/weather/codes.ts';
import type { AirQuality } from '../../src/core/weather/model.ts';

/**
 * Decides which alerts a subscriber should receive right now. Pure and
 * deterministic, so every rule is unit-tested.
 *
 * Calm by design:
 *  - Briefs: at most two a day (7 AM today, 6 PM tomorrow), local time.
 *  - Urgent alerts (storm, rain, poor air) only when something is about to
 *    happen, with per-kind cooldowns, a daily ceiling of four and quiet
 *    hours from 10 PM to 7 AM in which only storms may break through.
 */

export type AlertKind = 'morning' | 'evening' | 'rain' | 'severe' | 'air';

export interface AlertState {
  /** Local date (YYYY-MM-DD) the counters below belong to. */
  day: string;
  urgentToday: number;
  lastSent: Partial<Record<AlertKind, number>>;
  /** Local date each brief was last sent. */
  briefDays: { morning?: string; evening?: string };
  /** 0 normal, 1 poor, 2 very poor or worse, as last notified. */
  airLevel: number;
}

export const emptyAlertState = (): AlertState => ({ day: '', urgentToday: 0, lastSent: {}, briefDays: {}, airLevel: 0 });

export interface AlertData {
  timezone: string;
  utcOffsetSeconds: number;
  current: { temperature: number; precipitation: number; weatherCode: number };
  /** 15-minute rain amounts (mm) for the next two hours. */
  minutely: { time: number[]; precipitation: (number | null)[] };
  hourly: {
    time: number[];
    temperature: (number | null)[];
    apparent: (number | null)[];
    precipProbability: (number | null)[];
    precipitation: (number | null)[];
    weatherCode: (number | null)[];
    gusts: (number | null)[];
  };
  daily: {
    time: number[];
    max: (number | null)[];
    min: (number | null)[];
    precipProbabilityMax: (number | null)[];
    weatherCode: (number | null)[];
  };
  air: AirQuality | null;
  official: OfficialAir | null;
}

export interface PlannedAlert extends PushPayload {
  kind: AlertKind;
  urgency: 'normal' | 'high';
  /** Seconds the push service may hold the message before it is pointless. */
  ttl: number;
}

export interface PlanInput {
  placeName: string;
  countryCode?: string | undefined;
  prefs: AlertPrefs;
  temperatureUnit: 'c' | 'f';
  aqiScale: 'auto' | AqiScale;
  state: AlertState;
  data: AlertData;
  /** Unix seconds. */
  now: number;
}

const HOUR = 3600;
const COOLDOWN: Record<'rain' | 'severe' | 'air', number> = { rain: 3 * HOUR, severe: 4 * HOUR, air: 12 * HOUR };
const MAX_URGENT_PER_DAY = 4;
const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);
const STORM_CODES = new Set([95, 96, 99]);

function localParts(now: number, offset: number): { day: string; hour: number } {
  const local = new Date((now + offset) * 1000);
  return { day: local.toISOString().slice(0, 10), hour: local.getUTCHours() };
}

/** Clock times in the subscriber's language, with the 12- or 24-hour clock it uses. */
function clock(timeZone: string) {
  const locale = appLocale();
  const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone });
  const hour = new Intl.DateTimeFormat(locale, { hour: 'numeric', timeZone });
  return { time: (t: number) => time.format(t * 1000), hour: (t: number) => hour.format(t * 1000) };
}

const temp = (c: number, unit: 'c' | 'f') => `${Math.round(unit === 'f' ? c * 1.8 + 32 : c)}°`;
const speed = (kmh: number, unit: 'c' | 'f') => (unit === 'f' ? `${Math.round(kmh / 1.609)} ${t().units.mph}` : `${Math.round(kmh)} ${t().units.kmh}`);

/** The push words of the active language (the subscriber's, see dictionaries.ts). */
const words = () => t().push;

/** Index of the daily entry for the local day containing `t`. */
function dayIndex(daily: AlertData['daily'], t: number): number {
  let index = -1;
  for (let i = 0; i < daily.time.length; i++) if ((daily.time[i] ?? Infinity) <= t) index = i;
  return index;
}

function airLevel(aqi: AqiReading | null): number {
  if (!aqi) return 0;
  const [poor, veryPoor] = aqi.scale === 'in' ? [200, 300] : aqi.scale === 'eu' ? [60, 80] : [150, 200];
  return aqi.value > veryPoor ? 2 : aqi.value > poor ? 1 : 0;
}

function rainLine(data: AlertData, from: number, to: number, fmt: ReturnType<typeof clock>): string {
  const { time, precipProbability } = data.hourly;
  let peak = 0;
  let first: number | null = null;
  for (let i = 0; i < time.length; i++) {
    const t = time[i] ?? 0;
    if (t < from || t >= to) continue;
    const p = precipProbability[i] ?? 0;
    peak = Math.max(peak, p);
    if (first === null && p >= 50) first = t;
  }
  const w = t().push;
  if (first !== null) return fill(w.rainFrom, { time: fmt.hour(first), percent: Math.round(peak) });
  if (peak >= 25) return fill(w.showers, { percent: Math.round(peak) });
  return w.noRain;
}

function briefFor(kind: 'morning' | 'evening', input: PlanInput, aqi: AqiReading | null, fmt: ReturnType<typeof clock>): PlannedAlert | null {
  const { data, now, temperatureUnit: unit, placeName } = input;
  const target = kind === 'morning' ? dayIndex(data.daily, now) : dayIndex(data.daily, now) + 1;
  const start = data.daily.time[target];
  const max = data.daily.max[target];
  const min = data.daily.min[target];
  if (start === undefined || max == null || min == null) return null;
  const end = start + 24 * HOUR;
  const w = t().push;
  const condition = conditionLabel(data.daily.weatherCode[target] ?? 0, true);
  const parts = [fill(w.brief, { cond: condition, high: temp(max, unit), low: temp(min, unit) }), rainLine(data, kind === 'morning' ? now : start, end, fmt)];

  let hottest = -Infinity;
  data.hourly.time.forEach((t, i) => {
    if (t >= start && t < end) hottest = Math.max(hottest, data.hourly.apparent[i] ?? -Infinity);
  });
  if (hottest >= 40) parts.push(fill(w.hot, { temp: temp(hottest, unit) }));
  if (kind === 'morning' && aqi) parts.push(fill(w.air, { label: inSentence(aqi.label), scale: t().aqi.scaleShort[aqi.scale], value: aqi.value }));

  return {
    kind,
    title: fill(kind === 'morning' ? w.todayIn : w.tomorrowIn, { place: placeName }),
    body: joinSentences(parts).slice(0, 240),
    tag: kind === 'morning' ? 'brief-morning' : 'brief-evening',
    url: kind === 'morning' ? '/?tab=today' : '/?tab=forecast',
    urgency: 'normal',
    ttl: 2 * HOUR,
  };
}

function stormAlert(input: PlanInput, fmt: ReturnType<typeof clock>): PlannedAlert | null {
  const { data, now, placeName, temperatureUnit: unit } = input;
  for (let i = 0; i < data.hourly.time.length; i++) {
    const t = data.hourly.time[i] ?? 0;
    if (t + HOUR <= now || t > now + 2 * HOUR) continue;
    if (STORM_CODES.has(data.hourly.weatherCode[i] ?? 0)) {
      return {
        kind: 'severe',
        title: fill(words().stormTitle, { place: placeName }),
        body: t <= now ? words().stormNow : fill(words().stormAt, { time: fmt.hour(t) }),
        tag: 'severe',
        url: '/?tab=today',
        urgency: 'high',
        ttl: HOUR,
      };
    }
  }
  for (let i = 0; i < data.hourly.time.length; i++) {
    const t = data.hourly.time[i] ?? 0;
    if (t + HOUR <= now || t > now + 3 * HOUR) continue;
    const gust = data.hourly.gusts[i] ?? 0;
    if (gust >= 70) {
      return {
        kind: 'severe',
        title: fill(words().windTitle, { place: placeName }),
        body: fill(words().windBody, { wind: speed(gust, unit), time: fmt.hour(Math.max(t, now)) }),
        tag: 'severe',
        url: '/?tab=today',
        urgency: 'high',
        ttl: HOUR,
      };
    }
  }
  return null;
}

function rainAlert(input: PlanInput, fmt: ReturnType<typeof clock>): PlannedAlert | null {
  const { data, now, placeName } = input;
  const raining = data.current.precipitation >= 0.1 || RAIN_CODES.has(data.current.weatherCode);
  if (raining) return null;

  let start: number | null = null;
  let heavy = false;
  data.minutely.time.forEach((t, i) => {
    const mm = data.minutely.precipitation[i] ?? 0;
    if (start === null && t > now && t <= now + 75 * 60 && mm >= 0.2) {
      start = t;
      heavy = mm >= 2;
    }
  });
  if (start === null) {
    // No 15-minute data: fall back to a confident hourly signal for the next hour.
    for (let i = 0; i < data.hourly.time.length; i++) {
      const t = data.hourly.time[i] ?? 0;
      if (t <= now || t > now + HOUR) continue;
      if ((data.hourly.precipProbability[i] ?? 0) >= 70 && (data.hourly.precipitation[i] ?? 0) >= 0.5) {
        start = t;
        heavy = (data.hourly.precipitation[i] ?? 0) >= 7.5;
      }
    }
  }
  if (start === null) return null;
  const minutes = Math.max(5, Math.round((start - now) / 300) * 5);
  return {
    kind: 'rain',
    title: fill(heavy ? words().heavyTitle : words().rainTitle, { place: placeName }),
    body: fill(heavy ? words().heavyBody : words().rainBody, { minutes, time: fmt.time(start) }),
    tag: 'rain',
    url: '/?tab=today',
    urgency: 'high',
    ttl: 45 * 60,
  };
}

function airAlert(input: PlanInput, aqi: AqiReading | null, level: number): PlannedAlert | null {
  if (!aqi || level === 0) return null;
  return {
    kind: 'air',
    title: fill(words().airTitle, { label: inSentence(aqi.label), place: input.placeName }),
    body: (aqi.dominant
      ? fill(words().airBodyDominant, { scale: aqi.scaleName, value: aqi.value, pollutant: aqi.dominant, advice: aqi.advice })
      : fill(words().airBody, { scale: aqi.scaleName, value: aqi.value, advice: aqi.advice })
    ).slice(0, 240),
    tag: 'air',
    url: '/?tab=today',
    urgency: 'normal',
    ttl: 3 * HOUR,
  };
}

export function planAlerts(input: PlanInput): { notifications: PlannedAlert[]; state: AlertState } {
  const { data, now, prefs } = input;
  const { day, hour } = localParts(now, data.utcOffsetSeconds);
  const fmt = clock(data.timezone);
  const state: AlertState =
    input.state.day === day
      ? { ...input.state, lastSent: { ...input.state.lastSent }, briefDays: { ...input.state.briefDays } }
      : { ...input.state, day, urgentToday: 0, lastSent: { ...input.state.lastSent }, briefDays: { ...input.state.briefDays } };
  const scale = input.aqiScale === 'auto' ? scaleForCountry(input.countryCode) : input.aqiScale;
  const aqi = resolveAqi(data.air, scale, now, null, scale === 'in' ? data.official : null);
  const notifications: PlannedAlert[] = [];

  // Briefs: the two scheduled moments of the day.
  if (prefs.briefs && hour === 7 && state.briefDays.morning !== day) {
    const brief = briefFor('morning', input, aqi, fmt);
    if (brief) notifications.push(brief);
    state.briefDays.morning = day;
  }
  if (prefs.briefs && hour === 18 && state.briefDays.evening !== day) {
    const brief = briefFor('evening', input, aqi, fmt);
    if (brief) notifications.push(brief);
    state.briefDays.evening = day;
  }

  // Urgent alerts: at most one per run, most important first.
  const quiet = hour >= 22 || hour < 7;
  const ready = (kind: 'rain' | 'severe' | 'air') => now - (state.lastSent[kind] ?? 0) >= COOLDOWN[kind] && state.urgentToday < MAX_URGENT_PER_DAY;
  const level = airLevel(aqi);
  const candidates: (PlannedAlert | null)[] = [
    prefs.severe && ready('severe') ? stormAlert(input, fmt) : null,
    prefs.rain && !quiet && ready('rain') ? rainAlert(input, fmt) : null,
    prefs.air && !quiet && ready('air') && level > state.airLevel ? airAlert(input, aqi, level) : null,
  ];
  const urgent = candidates.find((c): c is PlannedAlert => c !== null);
  if (urgent) {
    notifications.push(urgent);
    state.urgentToday += 1;
    state.lastSent[urgent.kind] = now;
    if (urgent.kind === 'air') state.airLevel = level;
  }
  // Clean air again: re-arm the air alert for the next bad spell.
  if (level === 0) state.airLevel = 0;
  for (const n of notifications) if (n.kind === 'morning' || n.kind === 'evening') state.lastSent[n.kind] = now;

  return { notifications, state };
}

/* ---------------- Data ---------------- */

async function getJson(url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

type Series = (number | null)[];
const series = (v: unknown): Series => (Array.isArray(v) ? v.map((x) => (typeof x === 'number' && Number.isFinite(x) ? x : null)) : []);
const times = (v: unknown): number[] => (Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number') : []);

/** Forecast and air quality for one location, as the planner needs them. */
export async function loadAlertData(latitude: number, longitude: number, official: OfficialAir | null): Promise<AlertData | null> {
  const lat = latitude.toFixed(2);
  const lon = longitude.toFixed(2);
  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    '&current=temperature_2m,precipitation,weather_code' +
    '&minutely_15=precipitation&forecast_minutely_15=8' +
    '&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_gusts_10m' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
    '&timezone=auto&timeformat=unixtime&forecast_days=2';
  const airUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
    '&current=us_aqi,european_aqi&hourly=us_aqi,pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide' +
    '&timezone=auto&timeformat=unixtime&past_days=1&forecast_days=1';

  const [f, a] = (await Promise.all([getJson(forecastUrl, 8000), getJson(airUrl, 8000)])) as [Record<string, Record<string, unknown>> | null, Record<string, Record<string, unknown>> | null];
  if (!f?.current || !f.hourly || !f.daily) return null;

  let air: AirQuality | null = null;
  if (a?.hourly) {
    const h = a.hourly;
    const time = times(h.time);
    const s = (k: string) => series(h[k]).slice(0, time.length);
    air = {
      fetchedAt: Date.now(),
      usAqi: typeof a.current?.us_aqi === 'number' ? a.current.us_aqi : null,
      europeanAqi: typeof a.current?.european_aqi === 'number' ? a.current.european_aqi : null,
      pollutants: { pm2_5: null, pm10: null, ozone: null, nitrogenDioxide: null, sulphurDioxide: null, carbonMonoxide: null, dust: null },
      pollen: null,
      hourly: { time, usAqi: s('us_aqi'), pm2_5: s('pm2_5'), pm10: s('pm10'), no2: s('nitrogen_dioxide'), so2: s('sulphur_dioxide'), o3: s('ozone'), co: s('carbon_monoxide') },
    };
  }

  const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  const root = f as unknown as Record<string, unknown>;
  return {
    timezone: typeof root.timezone === 'string' ? root.timezone : 'UTC',
    utcOffsetSeconds: num(root.utc_offset_seconds),
    current: { temperature: num(f.current.temperature_2m), precipitation: num(f.current.precipitation), weatherCode: num(f.current.weather_code) },
    minutely: { time: times(f.minutely_15?.time), precipitation: series(f.minutely_15?.precipitation) },
    hourly: {
      time: times(f.hourly.time),
      temperature: series(f.hourly.temperature_2m),
      apparent: series(f.hourly.apparent_temperature),
      precipProbability: series(f.hourly.precipitation_probability),
      precipitation: series(f.hourly.precipitation),
      weatherCode: series(f.hourly.weather_code),
      gusts: series(f.hourly.wind_gusts_10m),
    },
    daily: {
      time: times(f.daily.time),
      max: series(f.daily.temperature_2m_max),
      min: series(f.daily.temperature_2m_min),
      precipProbabilityMax: series(f.daily.precipitation_probability_max),
      weatherCode: series(f.daily.weather_code),
    },
    air,
    official,
  };
}
