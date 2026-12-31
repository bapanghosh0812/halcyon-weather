import type { AlertPrefs, PushPayload } from '../shared/notify-contract.ts';
import { activeLang, appLocale, fill, inSentence, joinSentences, t } from '../src/i18n/active.ts';
import { resolveAqi, scaleForCountry, type AqiReading, type AqiScale, type OfficialAir } from '../src/core/insights/aqi.ts';
import { alignHourly } from '../src/core/weather/align.ts';
import { conditionLabel } from '../src/core/weather/codes.ts';
import { fromMetno, METNO_AGENT, metnoUrl, zoneFor } from '../src/core/weather/metno.ts';
import type { AirQuality } from '../src/core/weather/model.ts';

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
  /** Runs in a row in which the push service refused this subscriber (see push.ts). */
  fails?: number;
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

interface Clock {
  time: Intl.DateTimeFormat;
  hour: Intl.DateTimeFormat;
}

/** Making a formatter is slow and a run has 10 ms of CPU, so each is made once, when an alert first needs it. */
const clocks = new Map<string, Clock>();

function clockFor(locale: string, timeZone: string): Clock {
  const id = `${locale}|${timeZone}`;
  const known = clocks.get(id);
  if (known) return known;
  const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone });
  const short = new Intl.DateTimeFormat(locale, { hour: 'numeric', timeZone });
  // "6 PM" reads as a time; a bare "18" does not, so 24-hour languages get "18:00".
  const cycle = short.resolvedOptions().hourCycle;
  const hour = cycle === 'h23' || cycle === 'h24' ? new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone }) : short;
  const made = { time, hour };
  if (clocks.size > 500) clocks.clear();
  clocks.set(id, made);
  return made;
}

/** Clock times in the subscriber's language, with the 12- or 24-hour clock it uses. */
function clock(timeZone: string) {
  const locale = appLocale();
  return { time: (t: number) => clockFor(locale, timeZone).time.format(t * 1000), hour: (t: number) => clockFor(locale, timeZone).hour.format(t * 1000) };
}

const RIGHT_TO_LEFT = new Set(['ar', 'fa', 'ur']);

/** "-3°", kept together left to right inside right-to-left text, where the sign and the degree would change sides. */
function temp(c: number, unit: 'c' | 'f'): string {
  const text = `${Math.round(unit === 'f' ? c * 1.8 + 32 : c)}°`;
  return RIGHT_TO_LEFT.has(activeLang()) ? `\u2066${text}\u2069` : text;
}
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
  // The backup source gives no chance of rain outside the Nordic area: then the line says nothing of rain rather than guess.
  if (precipProbability.every((p, i) => p === null || (time[i] ?? 0) < from)) {
    const wet = data.hourly.precipitation.findIndex((mm, i) => (time[i] ?? 0) >= from && (time[i] ?? 0) < to && (mm ?? 0) >= 0.5);
    if (wet >= 0) return conditionLabel(data.hourly.weatherCode[wet] ?? 61, true);
  }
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
      if ((data.hourly.precipProbability[i] ?? 100) >= 70 && (data.hourly.precipitation[i] ?? 0) >= 0.5) {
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

  // Briefs start at 7 AM and 6 PM. One run can only send so many messages, so the
  // next runs go on until everybody has theirs.
  if (prefs.briefs && hour >= 7 && hour < 10 && state.briefDays.morning !== day) {
    const brief = briefFor('morning', input, aqi, fmt);
    if (brief) {
      notifications.push(brief);
      state.briefDays.morning = day;
    }
  }
  if (prefs.briefs && hour >= 18 && hour < 21 && state.briefDays.evening !== day) {
    const brief = briefFor('evening', input, aqi, fmt);
    if (brief) {
      notifications.push(brief);
      state.briefDays.evening = day;
    }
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

/** The planner's new state without the alerts that were not delivered, so the next run plans them again. */
export function withoutUndelivered(before: AlertState, after: AlertState, missed: readonly AlertKind[]): AlertState {
  if (!missed.length) return after;
  const state: AlertState = { ...after, lastSent: { ...after.lastSent }, briefDays: { ...after.briefDays } };
  for (const kind of missed) {
    const last = before.lastSent[kind];
    if (last === undefined) delete state.lastSent[kind];
    else state.lastSent[kind] = last;
    if (kind === 'morning' || kind === 'evening') {
      const brief = before.briefDays[kind];
      if (brief === undefined) delete state.briefDays[kind];
      else state.briefDays[kind] = brief;
    } else {
      // At most one urgent alert is planned per run.
      state.urgentToday = Math.max(0, after.urgentToday - 1);
      if (kind === 'air') state.airLevel = before.airLevel;
    }
  }
  return state;
}

/** False when nothing but the date moved on: the planner starts a new day's count by itself, so that needs no write. */
export function stateChanged(before: AlertState | undefined, after: AlertState): boolean {
  if (!before) return true;
  const { day: _before, urgentToday: _was, ...old } = before;
  const { day: _after, urgentToday: _is, ...next } = after;
  return JSON.stringify(old) !== JSON.stringify(next);
}

/* ---------------- Data ---------------- */

async function getJson(url: string, timeoutMs: number, agent?: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json', ...(agent ? { 'user-agent': agent } : {}) } });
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

export interface AlertSpot {
  latitude: number;
  longitude: number;
  /** The place's time zone, where the subscription knows it. */
  timezone?: string;
  /** The nearest official monitor's reading, where there is one. */
  official: OfficialAir | null;
}

/** Places per request to Open-Meteo, which answers many at once. */
export const PLACES_PER_CALL = 50;

type Block = Record<string, Record<string, unknown>>;

/** MET Norway answers one place at a time, and a Worker run has 10 ms of CPU: this many places per run. */
const BACKUP_PLACES = 4;
/** Alerts look two days ahead, so the rest of MET's ten days is not converted. */
const BACKUP_STEPS = 54;

/** Fills in what Open-Meteo could not give, in the same shape. Zones come from the longitude where the server knows no better. */
async function backupForecasts(spots: AlertSpot[], list: (Block | null)[]): Promise<void> {
  await Promise.all(
    spots.slice(0, BACKUP_PLACES).map(async (spot, i) => {
      const json = await getJson(metnoUrl(spot.latitude, spot.longitude), 8000, METNO_AGENT);
      const steps = (json as { properties?: { timeseries?: unknown[] } } | null)?.properties;
      if (steps?.timeseries) steps.timeseries = steps.timeseries.slice(0, BACKUP_STEPS);
      const zone = zoneFor(spot.longitude, spot.timezone);
      list[i] = json ? (fromMetno(json, spot.latitude, spot.longitude, zone) as unknown as Block | null) : null;
    }),
  );
}

/** One answer per place, in order; Open-Meteo sends a single place without the list around it. */
const answers = (json: unknown, count: number): (Block | null)[] => {
  const list = Array.isArray(json) ? json : [json];
  return Array.from({ length: count }, (_, i) => (list.length === count ? ((list[i] as Block | null | undefined) ?? null) : null));
};

/** Forecast and air quality for up to PLACES_PER_CALL places with two requests; null where the forecast is missing. */
export async function loadAlertData(spots: AlertSpot[]): Promise<(AlertData | null)[]> {
  const lat = spots.map((s) => s.latitude.toFixed(2)).join(',');
  const lon = spots.map((s) => s.longitude.toFixed(2)).join(',');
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

  const [forecasts, airs] = await Promise.all([getJson(forecastUrl, 6000), getJson(airUrl, 10_000)]);
  const air = answers(airs, spots.length);
  const list = answers(forecasts, spots.length);
  if (list.every((forecast) => !forecast)) await backupForecasts(spots, list);
  return list.map((forecast, i) => readAlertData(forecast, air[i] ?? null, spots[i]?.official ?? null));
}

function readAlertData(f: Block | null, a: Block | null, official: OfficialAir | null): AlertData | null {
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
  const utcOffsetSeconds = num(root.utc_offset_seconds);
  const raw = f.hourly;
  // Open-Meteo files an hour's rain under its end; aligned, "from 5" means the hour from 5 to 6.
  const hourly = alignHourly(
    Object.fromEntries(['temperature_2m', 'apparent_temperature', 'precipitation_probability', 'precipitation', 'weather_code', 'wind_gusts_10m'].map((key) => [key, series(raw[key])])),
    utcOffsetSeconds,
  );
  return {
    timezone: typeof root.timezone === 'string' ? root.timezone : 'UTC',
    utcOffsetSeconds,
    current: { temperature: num(f.current.temperature_2m), precipitation: num(f.current.precipitation), weatherCode: num(f.current.weather_code) },
    minutely: { time: times(f.minutely_15?.time), precipitation: series(f.minutely_15?.precipitation) },
    hourly: {
      time: times(raw.time),
      temperature: hourly.temperature_2m ?? [],
      apparent: hourly.apparent_temperature ?? [],
      precipProbability: hourly.precipitation_probability ?? [],
      precipitation: hourly.precipitation ?? [],
      weatherCode: hourly.weather_code ?? [],
      gusts: hourly.wind_gusts_10m ?? [],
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
