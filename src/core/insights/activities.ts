import { capitalise, fill, inSentence, shortList, t } from '../../i18n/active.ts';
import { moonAltitude, moonState } from '../astro/moon.ts';
import { sunAltitude } from '../astro/sun.ts';
import { isSnow, isStorm, isWet, conditionLabel } from '../weather/codes.ts';
import type { HourPoint } from '../weather/derive.ts';
import type { Level } from './comfort.ts';
import type { AirHour } from './outfit.ts';

/**
 * The activity planner. Every hour of the next day and a half is scored for
 * each plan from that hour's forecast, the sun and the moon, and the air
 * quality forecast on the place's own scale. Each score keeps the readings
 * behind it, so the app can say why ("feels 31°, dew point 24°") instead of
 * showing a bare number, and every plan gets its best time today, tonight or
 * tomorrow.
 */

export type ActivityId = 'walk' | 'run' | 'cycle' | 'hike' | 'photo' | 'stargaze' | 'laundry' | 'dine' | 'beach';

export const ACTIVITY_IDS: readonly ActivityId[] = ['walk', 'run', 'cycle', 'hike', 'photo', 'stargaze', 'laundry', 'dine', 'beach'];

/** The plans shown until someone picks their own. */
export const DEFAULT_ACTIVITIES: readonly ActivityId[] = ['walk', 'run', 'cycle', 'photo', 'stargaze', 'laundry'];

/** A plan's name in the active language. */
export const activityName = (id: ActivityId): string => t().activities.names[id];

/** What each plan weighs, in plain words. */
export const activityBasis = (id: ActivityId): string => t().activities.basis[id];

export type Verdict = 'Great' | 'Good' | 'Fair' | 'Poor';

export type Limiter =
  | 'rain'
  | 'storm'
  | 'snow'
  | 'heat'
  | 'cold'
  | 'humidity'
  | 'wind'
  | 'air'
  | 'uv'
  | 'cloud'
  | 'moon'
  | 'twilight'
  | 'haze'
  | 'fog'
  | 'light'
  | 'dark'
  | 'drying';

export interface ActivityFact {
  /** A short reading, lower case unless it starts with an acronym: "feels 17°", "UV 9", "moon down". */
  text: string;
  /** How the reading affects the plan. */
  effect: 'good' | 'fine' | 'bad';
}

export interface ActivityWindow {
  start: number;
  end: number;
}

/** Which day (or night) a span falls on. */
export type DayKind = 'today' | 'tonight' | 'tomorrow' | 'tomorrowNight' | 'weekday' | 'weekdayNight';

export interface ActivitySpan extends ActivityWindow {
  /** "Today", "Tomorrow", "Tonight", "Tomorrow night" or a weekday, in the active language. */
  day: string;
  dayKind: DayKind;
  /** The weekday's name, for spans further ahead. */
  weekday?: string;
  score: number;
  verdict: Verdict;
  /** Readings that decide the span, the ones holding it back first. */
  facts: ActivityFact[];
  /** What holds the span back most, when anything does. */
  limiter: Limiter | null;
  /** True when the span starts in the current hour. */
  startsNow: boolean;
}

export interface ActivityHour {
  time: number;
  /** 0–10, or null when the plan doesn't apply then (no daylight for a hike, daylight for the stars). */
  score: number | null;
}

export interface ActivityResult {
  id: ActivityId;
  name: string;
  /** The recommended span's score, 0–10. */
  score: number;
  verdict: Verdict;
  /** The recommended span: the soonest one that is nearly as good as the best. */
  best: ActivitySpan | null;
  /** True when the recommended span falls on a later day (or night) than the current one. */
  later: boolean;
  /** One sentence with the time and the readings behind it. */
  reason: string;
  /** A short line for a list: "Today 6–9 AM", "Too hot for the next day and a half". */
  headline: string;
  /** The best span of each day (or night) ahead. */
  days: ActivitySpan[];
  /** Every hour ahead, for a chart. */
  hours: ActivityHour[];
}

export interface ActivityFormat {
  temp: (celsius: number) => string;
  wind: (kmh: number) => string;
  distance: (metres: number) => string;
  hour: (t: number) => string;
}

export interface ActivityInput {
  /** Hourly forecast starting with the current hour. */
  hours: HourPoint[];
  now: number;
  latitude: number;
  longitude: number;
  /** Air quality on the local scale for the hour containing `t`. */
  airAt: (t: number) => AirHour | null;
  clock: { hourOfDay(t: number): number; dayKey(t: number): string; weekday(t: number): string };
  fmt: ActivityFormat;
}

/** Hours looked at: the rest of today, tonight and all of tomorrow. */
export const HORIZON_HOURS = 36;

interface Ctx extends HourPoint {
  sunAlt: number;
  moonAlt: number;
  moonLit: number;
  air: AirHour | null;
  local: number;
  /** Highest rain chance from this hour through the next three. */
  rainAhead: number;
  /** The first hour from this one with a real chance of rain, if any ahead. */
  wetAt: { time: number; chance: number } | null;
}

interface Factor {
  limiter: Limiter;
  penalty: number;
  /** The reading, or null when it isn't worth mentioning. */
  fact: string | null;
}

interface Spec {
  /** True when the plan doesn't apply in this hour. */
  closed: (h: Ctx) => boolean;
  /** Hours in a row the plan needs. */
  needs: number;
  /** The longest window worth suggesting. */
  longest: number;
  /** Night plans are grouped by the evening they start on. */
  night?: boolean;
  factors: (h: Ctx, f: ActivityFormat) => (Factor | null)[];
}

/* ---------------- Readings ---------------- */

function feels(h: Ctx, f: ActivityFormat, low: number, high: number, coldRate: number, heatRate: number): Factor {
  const value = h.feelsLike;
  const fact = fill(t().activities.facts.feels, { temp: f.temp(value) });
  if (value > high) return { limiter: 'heat', penalty: (value - high) * heatRate, fact };
  if (value < low) return { limiter: 'cold', penalty: (low - value) * coldRate, fact };
  return { limiter: 'heat', penalty: 0, fact };
}

function wet(h: Ctx, weight: number): Factor {
  const w = t().activities.facts;
  if (isStorm(h.weatherCode)) return { limiter: 'storm', penalty: 8 + weight * 2, fact: w.storms };
  const chance = Math.round(h.precipProbability);
  const snow = isSnow(h.weatherCode);
  // Without a chance, rain in the forecast itself counts as likely.
  const likely = chance < 0 ? (h.precipitation >= 0.2 ? 0.6 : 0) : chance / 100;
  const penalty = weight * (likely * 5 + Math.min(h.precipitation, 5) * 1.2);
  if (chance < 0) return { limiter: snow ? 'snow' : 'rain', penalty, fact: h.precipitation >= 0.2 ? conditionLabel(h.weatherCode, true) : w.dry };
  const fact = chance >= 15 || h.precipitation >= 0.2 ? fill(snow ? w.snow : w.rain, { percent: chance }) : w.dry;
  return { limiter: snow ? 'snow' : 'rain', penalty, fact };
}

const AIR_PENALTY: Record<Level['tone'], [number, number]> = {
  calm: [0, 0.3],
  fair: [0.6, 2],
  notable: [2, 4.5],
  high: [4.5, 7],
  severe: [7, 8.5],
};
/** Penalty for an air reading, rising through its band: 162 is worse than 105 though both are "moderate". */
const airPenalty = (air: AirHour) => {
  const [low, high] = AIR_PENALTY[air.tone];
  return low + (high - low) * (air.position ?? 0);
};
const airText = (air: AirHour) =>
  air.tone === 'calm' ? fill(t().activities.facts.air, { value: air.value }) : fill(t().activities.facts.airLabel, { value: air.value, label: inSentence(air.label) });

function air(h: Ctx, weight: number): Factor | null {
  if (!h.air) return null;
  return { limiter: 'air', penalty: airPenalty(h.air) * weight, fact: airText(h.air) };
}

function wind(h: Ctx, f: ActivityFormat, from: number, rate: number, always = false, gustFrom = Infinity, gustRate = 0): Factor {
  const penalty = Math.max(0, h.windSpeed - from) * rate + Math.max(0, h.windGusts - gustFrom) * gustRate;
  const gusty = h.windGusts >= Math.min(gustFrom, 45) && h.windGusts - h.windSpeed >= 15;
  const w = t().activities.facts;
  const fact = always || penalty > 0 || h.windSpeed >= 20 ? (gusty ? fill(w.windGusting, { wind: f.wind(h.windSpeed), gusts: f.wind(h.windGusts) }) : fill(w.wind, { wind: f.wind(h.windSpeed) })) : null;
  return { limiter: 'wind', penalty, fact };
}

function uv(h: Ctx, from: number, rate: number): Factor | null {
  if (h.sunAlt <= 0 || h.uvIndex < 3) return null;
  return { limiter: 'uv', penalty: Math.max(0, h.uvIndex - from) * rate, fact: fill(t().activities.facts.uv, { uv: Math.round(h.uvIndex) }) };
}

function dark(h: Ctx, penalty: number): Factor | null {
  return h.sunAlt < -6 ? { limiter: 'dark', penalty, fact: t().activities.facts.afterDark } : null;
}

function dewPoint(h: Ctx, f: ActivityFormat, from: number, rate: number): Factor | null {
  if (h.dewPoint < from - 2) return null;
  return { limiter: 'humidity', penalty: Math.max(0, h.dewPoint - from) * rate, fact: fill(t().activities.facts.dewPoint, { temp: f.temp(h.dewPoint) }) };
}

function fog(h: Ctx, f: ActivityFormat, below: number, penalty: number): Factor | null {
  if (h.visibility < 0 || h.visibility >= below) return null;
  const w = t().activities.facts;
  return { limiter: 'fog', penalty, fact: h.visibility < 1000 ? w.fog : fill(w.visibility, { distance: f.distance(h.visibility) }) };
}

const HAZE_AIR: Record<Level['tone'], number> = { calm: 0, fair: 0.4, notable: 1.8, high: 2.8, severe: 3.8 };

/** Smog or haze dulling the view: the worse of the air reading and the visibility. */
function haze(h: Ctx, f: ActivityFormat, weight: number): Factor | null {
  const fromAir = h.air ? HAZE_AIR[h.air.tone] : 0;
  // An unknown view counts as a clear one here: the air alone then speaks.
  const km = h.visibility < 0 ? 100 : h.visibility / 1000;
  const fromView = km < 10 && !isWet(h.weatherCode) ? Math.min(3, (10 - km) * 0.3) : 0;
  const penalty = Math.max(fromAir, fromView) * weight;
  if (penalty < 0.3) return null;
  return { limiter: 'haze', penalty, fact: fromView >= fromAir || !h.air ? fill(t().activities.facts.visibility, { distance: f.distance(h.visibility) }) : airText(h.air) };
}

function light(h: Ctx): Factor {
  const a = h.sunAlt;
  const w = t().activities.facts;
  if (a < -4) return { limiter: 'light', penalty: 1, fact: w.blueHour };
  if (a <= 6) return { limiter: 'light', penalty: 0, fact: w.goldenHour };
  if (a <= 15) return { limiter: 'light', penalty: 2.5, fact: w.softSun };
  return { limiter: 'light', penalty: 4.5, fact: w.hardLight };
}

function photoCloud(h: Ctx): Factor {
  const cover = Math.round(h.cloudCover);
  const lowSun = h.sunAlt <= 6;
  const w = t().activities.facts;
  if (cover >= 90) return { limiter: 'cloud', penalty: lowSun ? 3.5 : 0.5, fact: w.overcast };
  if (cover >= 70) return { limiter: 'cloud', penalty: lowSun ? 2 : 0, fact: fill(w.cloud, { percent: cover }) };
  if (cover >= 15) return { limiter: 'cloud', penalty: 0, fact: fill(lowSun ? w.brokenCloud : w.cloud, { percent: cover }) };
  return { limiter: 'cloud', penalty: lowSun ? 0.5 : 0, fact: w.clearSky };
}

function skyCloud(h: Ctx): Factor {
  const cover = Math.round(h.cloudCover);
  const w = t().activities.facts;
  return { limiter: 'cloud', penalty: cover <= 10 ? 0 : ((cover - 10) / 90) * 8.5, fact: cover <= 10 ? w.clearSky : fill(w.cloud, { percent: cover }) };
}

function darkness(h: Ctx): Factor {
  const w = t().activities.facts;
  return h.sunAlt > -18 ? { limiter: 'twilight', penalty: 1.5, fact: w.twilight } : { limiter: 'twilight', penalty: 0, fact: w.fullyDark };
}

function moon(h: Ctx): Factor {
  const lit = Math.round(h.moonLit * 100);
  const w = t().activities.facts;
  if (h.moonAlt <= 0) return { limiter: 'moon', penalty: 0, fact: w.moonDown };
  if (lit < 5) return { limiter: 'moon', penalty: 0, fact: w.newMoon };
  const height = Math.min(1, (h.moonAlt + 2) / 22);
  return { limiter: 'moon', penalty: h.moonLit * 4.5 * height, fact: fill(lit >= 60 ? w.brightMoon : w.moonUp, { percent: lit }) };
}

function rainAhead(h: Ctx, f: ActivityFormat): Factor {
  const chance = Math.round(h.rainAhead);
  const storm = isStorm(h.weatherCode) ? 6 : 0;
  const penalty = (chance >= 15 ? ((chance - 15) / 85) * 7 : 0) + Math.min(h.precipitation, 4) * 1.5 + storm;
  const w = t().activities.facts;
  let fact: string;
  if (!h.wetAt) fact = w.noRainDue;
  else if (h.wetAt.time - h.time >= 4 * 3600) fact = fill(w.dryUntil, { time: f.hour(h.wetAt.time) });
  else if (h.wetAt.chance < 0) fact = h.wetAt.time <= h.time ? conditionLabel(h.weatherCode, true) : fill(w.dryUntil, { time: f.hour(h.wetAt.time) });
  else if (h.wetAt.time <= h.time) fact = fill(w.rainNow, { percent: h.wetAt.chance });
  else fact = fill(w.rainAt, { percent: h.wetAt.chance, time: f.hour(h.wetAt.time) });
  return { limiter: 'rain', penalty, fact };
}

function humidity(h: Ctx): Factor {
  const rh = Math.round(h.humidity);
  return { limiter: 'humidity', penalty: Math.max(0, rh - 55) * 0.1, fact: fill(t().activities.facts.humidity, { percent: rh }) };
}

function sunshine(h: Ctx, weight: number): Factor {
  const cover = Math.round(h.cloudCover);
  const w = t().activities.facts;
  return { limiter: 'cloud', penalty: (cover / 100) * weight, fact: cover < 25 ? w.sunny : fill(w.cloud, { percent: cover }) };
}

function breeze(h: Ctx, f: ActivityFormat): Factor {
  const w = t().activities.facts;
  if (h.windSpeed > 40) return { limiter: 'wind', penalty: (h.windSpeed - 40) * 0.1, fact: fill(w.wind, { wind: f.wind(h.windSpeed) }) };
  if (h.windSpeed < 5) return { limiter: 'drying', penalty: 0.6, fact: w.stillAir };
  return { limiter: 'drying', penalty: 0, fact: fill(w.breeze, { wind: f.wind(h.windSpeed) }) };
}

function chill(h: Ctx, f: ActivityFormat): Factor | null {
  return h.feelsLike < 8 ? { limiter: 'drying', penalty: (8 - h.feelsLike) * 0.15, fact: fill(t().activities.facts.cold, { temp: f.temp(h.temperature) }) } : null;
}

const between = (h: Ctx, from: number, to: number) => h.local >= from && h.local <= to;

const SPECS: Record<ActivityId, Spec> = {
  walk: {
    closed: (h) => !between(h, 5, 22),
    needs: 1,
    longest: 3,
    factors: (h, f) => [feels(h, f, 10, 27, 0.25, 0.45), wet(h, 1), air(h, 0.8), uv(h, 8, 0.35), wind(h, f, 30, 0.1), dark(h, 0.5), fog(h, f, 500, 0.5)],
  },
  run: {
    closed: (h) => !between(h, 4, 22),
    needs: 1,
    longest: 3,
    factors: (h, f) => [feels(h, f, 5, 20, 0.25, 0.42), wet(h, 1), air(h, 1.2), dewPoint(h, f, 20, 0.3), uv(h, 7, 0.5), wind(h, f, 25, 0.12), dark(h, 1)],
  },
  cycle: {
    closed: (h) => !between(h, 5, 21),
    needs: 1,
    longest: 4,
    factors: (h, f) => [wind(h, f, 18, 0.15, true, 40, 0.06), wet(h, 1.3), feels(h, f, 12, 26, 0.35, 0.4), air(h, 1), uv(h, 8, 0.3), dark(h, 1.5), fog(h, f, 1000, 1.5)],
  },
  hike: {
    closed: (h) => h.sunAlt < 3,
    needs: 3,
    longest: 6,
    factors: (h, f) => [feels(h, f, 8, 24, 0.3, 0.42), wet(h, 1.2), wind(h, f, 35, 0.08, false, 50, 0.06), fog(h, f, 2000, 2), uv(h, 7, 0.4), air(h, 1)],
  },
  photo: {
    closed: (h) => h.sunAlt < -8,
    needs: 1,
    longest: 2,
    factors: (h, f) => [light(h), photoCloud(h), wet(h, 0.8), haze(h, f, 0.5)],
  },
  stargaze: {
    closed: (h) => h.sunAlt > -12,
    needs: 1,
    longest: 4,
    night: true,
    factors: (h, f) => [skyCloud(h), moon(h), darkness(h), haze(h, f, 1.2), wet(h, 1)],
  },
  laundry: {
    closed: (h) => h.sunAlt < 8,
    needs: 3,
    longest: 6,
    factors: (h, f) => [rainAhead(h, f), humidity(h), sunshine(h, 2), breeze(h, f), chill(h, f)],
  },
  dine: {
    closed: (h) => !between(h, 11, 22),
    needs: 1,
    longest: 3,
    factors: (h, f) => [feels(h, f, 18, 28, 0.4, 0.45), wet(h, 1.3), wind(h, f, 18, 0.15), air(h, 0.6), uv(h, 6, 0.35)],
  },
  beach: {
    closed: (h) => h.sunAlt < 15,
    needs: 2,
    longest: 5,
    factors: (h, f) => [feels(h, f, 24, 34, 0.5, 0.4), sunshine(h, 3), wet(h, 1.3), wind(h, f, 28, 0.15), uv(h, 9, 0.35)],
  },
};

/* ---------------- Scoring ---------------- */

export function verdictFor(score: number): Verdict {
  if (score >= 8) return 'Great';
  if (score >= 6) return 'Good';
  if (score >= 4) return 'Fair';
  return 'Poor';
}

interface Scored {
  score: number | null;
  factors: Factor[];
}

/**
 * However fine the weather, nobody should be told that breathing hard in bad air
 * is a good idea: from "poor" air on, plans that depend on the air are "fair" at
 * best, and from "very poor" on they are "poor".
 */
const AIR_CEILING: Partial<Record<Level['tone'], number>> = { notable: 5.5, high: 3.5, severe: 2 };

function scoreHour(spec: Spec, h: Ctx, f: ActivityFormat): Scored {
  if (spec.closed(h)) return { score: null, factors: [] };
  const factors = spec.factors(h, f).filter((x): x is Factor => x !== null);
  const penalty = factors.reduce((total, x) => total + Math.max(0, x.penalty), 0);
  const ceiling = h.air && factors.some((x) => x.limiter === 'air') ? (AIR_CEILING[h.air.tone] ?? 10) : 10;
  return { score: Math.max(0, Math.min(ceiling, 10 - penalty)), factors };
}

function describe(factors: Factor[], great: boolean): { facts: ActivityFact[]; limiter: Limiter | null } {
  const shown = factors.filter((x) => x.fact);
  // A great plan reads best in its natural order, with anything serious first;
  // otherwise whatever costs it points leads, the costliest first.
  const cut = great ? 2 : 0.5;
  const holding = shown.filter((x) => x.penalty >= cut).sort((a, b) => b.penalty - a.penalty);
  const rest = shown.filter((x) => x.penalty < cut);
  const facts = [...holding, ...rest].map((x): ActivityFact => ({ text: x.fact as string, effect: x.penalty < 0.5 ? 'good' : x.penalty < 2 ? 'fine' : 'bad' }));
  const worst = factors.reduce<Factor | null>((w, x) => (!w || x.penalty > w.penalty ? x : w), null);
  return { facts, limiter: worst && worst.penalty >= 1 ? worst.limiter : null };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** The best run of hours inside one day (or night), as indices into the hour list. */
function bestRun(group: number[], scored: Scored[], spec: Spec): { first: number; last: number; anchor: number; score: number } | null {
  const inGroup = new Set(group);
  const windowScore = (i: number): number | null => {
    let total = 0;
    for (let k = 0; k < spec.needs; k++) {
      const s = scored[i + k]?.score;
      if (!inGroup.has(i + k) || s === null || s === undefined) return null;
      total += s;
    }
    return total / spec.needs;
  };

  let top = -1;
  for (const i of group) top = Math.max(top, windowScore(i) ?? -1);
  if (top < 0) return null;
  const floor = top >= 4 ? Math.max(4, top - 1.2) : top - 1.2;
  const open = (i: number) => (inGroup.has(i) ? (scored[i]?.score ?? null) : null);

  const grow = (start: number) => {
    let first = start;
    let last = start + spec.needs - 1;
    // A poor plan isn't stretched into a long "least bad" window.
    while (top >= 4 && last - first + 1 < spec.longest) {
      const after = open(last + 1);
      const before = open(first - 1);
      const okAfter = after !== null && after >= floor;
      const okBefore = before !== null && before >= floor;
      if (!okAfter && !okBefore) break;
      if (okAfter && (!okBefore || (after as number) >= (before as number))) last++;
      else first--;
    }
    return { first, last };
  };

  // Of the starts practically as good as the best, take the longest stretch; the earliest on a tie.
  let pick: { start: number; first: number; last: number } | null = null;
  for (const i of group) {
    if ((windowScore(i) ?? -1) < top - 0.3) continue;
    const run = grow(i);
    if (!pick || run.last - run.first > pick.last - pick.first) pick = { start: i, ...run };
  }
  const { start, first, last } = pick as { start: number; first: number; last: number };
  let score = -1;
  for (let i = first; i + spec.needs - 1 <= last; i++) score = Math.max(score, windowScore(i) ?? -1);

  // Readings come from the hour that decides the window: the best hour for a short plan,
  // the weakest hour for a plan that needs several hours in a row.
  let anchor = start;
  for (let i = first; i <= last; i++) {
    const s = scored[i]?.score ?? -1;
    const a = scored[anchor]?.score ?? -1;
    if (spec.needs === 1 ? s > a : s < a) anchor = i;
  }
  return { first, last, anchor, score: Math.max(score, 0) };
}

/** A span's day as it reads inside a sentence: "today", "tomorrow night", "Friday". */
function dayWord(span: Pick<ActivitySpan, 'day' | 'dayKind' | 'weekday'>): string {
  const words = t().activities.daysInSentence;
  if (span.dayKind === 'weekday') return span.weekday ?? span.day;
  if (span.dayKind === 'weekdayNight') return fill(words.weekdayNight, { weekday: span.weekday ?? '' });
  return words[span.dayKind];
}

/** "today 6–8 PM", "tonight 10 PM–1 AM" or "now until 8 PM". */
export function spanTiming(span: ActivitySpan, hour: (t: number) => string): string {
  const w = t().activities;
  if (span.startsNow) return fill(w.nowUntil, { time: hour(span.end) });
  return fill(w.span, { day: dayWord(span), from: hour(span.start), to: hour(span.end) });
}

const heldBack = (span: ActivitySpan) => fill(t().activities.held, { limiter: t().activities.limiters[span.limiter ?? 'several'] });

/** One sentence with a span's time and the readings behind it. */
export function spanReason(span: ActivitySpan, hour: (t: number) => string): string {
  const w = t().activities;
  const timing = spanTiming(span, hour);
  const facts = shortList(span.facts.slice(0, 3).map((x) => x.text));
  if (span.verdict === 'Poor') return fill(facts ? w.leastBadWith : w.leastBad, { held: heldBack(span), timing, facts });
  return fill(facts ? w.bestWith : w.best, { timing, facts });
}

/** "Feels 21°, dry, air 64" */
export function factLine(facts: ActivityFact[], count = 3): string {
  return capitalise(shortList(facts.slice(0, count).map((x) => x.text)));
}

export function scoreActivities(input: ActivityInput, ids: readonly ActivityId[] = ACTIVITY_IDS): ActivityResult[] {
  const hours = input.hours.slice(0, HORIZON_HOURS);
  const ctx: Ctx[] = hours.map((h, i) => {
    const mid = h.time + 1800;
    const ahead = hours.slice(i, i + 4);
    const wet = hours.slice(i).find((x) => x.precipProbability >= 35 || x.precipitation >= 0.3);
    return {
      ...h,
      sunAlt: sunAltitude(mid, input.latitude, input.longitude),
      moonAlt: moonAltitude(mid, input.latitude, input.longitude),
      moonLit: moonState(mid).illumination,
      air: input.airAt(h.time),
      local: input.clock.hourOfDay(h.time),
      rainAhead: Math.max(0, ...ahead.map((x) => x.precipProbability)),
      wetAt: wet ? { time: wet.time, chance: Math.round(wet.precipProbability) } : null,
    };
  });
  // Most of the current hour gone: start from the next one.
  const skipFirst = hours.length > 0 && input.now - (hours[0] as HourPoint).time > 1800;

  return ids.map((id) => {
    const spec = SPECS[id];
    const name = activityName(id);
    const w = t().activities;
    const scored = ctx.map((h, i) => (i === 0 && skipFirst ? { score: null, factors: [] } : scoreHour(spec, h, input.fmt)));
    const chart = hours.map((h, i): ActivityHour => {
      const s = scored[i]?.score ?? null;
      return { time: h.time, score: s === null ? null : round1(s) };
    });

    // Group the hours by local day, or by the evening a night starts on.
    const keyOf = (t: number) => input.clock.dayKey(spec.night ? t - 12 * 3600 : t);
    const groups: { key: string; indices: number[] }[] = [];
    hours.forEach((h, i) => {
      const key = keyOf(h.time);
      const last = groups[groups.length - 1];
      if (last?.key === key) last.indices.push(i);
      else groups.push({ key, indices: [i] });
    });
    const nowKey = keyOf(input.now);
    const dayOf = (key: string, index: number, time: number): Pick<ActivitySpan, 'day' | 'dayKind' | 'weekday'> => {
      const nowIndex = groups.findIndex((g) => g.key === nowKey);
      if (key === nowKey) return spec.night ? { day: w.days.tonight, dayKind: 'tonight' } : { day: w.days.today, dayKind: 'today' };
      if (nowIndex !== -1 && index === nowIndex + 1) return spec.night ? { day: w.days.tomorrowNight, dayKind: 'tomorrowNight' } : { day: w.days.tomorrow, dayKind: 'tomorrow' };
      const weekday = input.clock.weekday(time);
      return spec.night ? { day: fill(w.days.weekdayNight, { weekday }), dayKind: 'weekdayNight', weekday } : { day: weekday, dayKind: 'weekday', weekday };
    };

    const days: ActivitySpan[] = [];
    groups.forEach((group, index) => {
      const run = bestRun(group.indices, scored, spec);
      if (!run) return;
      const firstHour = hours[run.first] as HourPoint;
      const lastHour = hours[run.last] as HourPoint;
      const { facts, limiter } = describe(scored[run.anchor]?.factors ?? [], run.score >= 8);
      days.push({
        ...dayOf(group.key, index, (hours[group.indices[0] as number] as HourPoint).time),
        start: firstHour.time,
        end: lastHour.time + 3600,
        score: round1(run.score),
        verdict: verdictFor(run.score),
        facts,
        limiter,
        startsNow: run.first === 0,
      });
    });

    if (days.length === 0) {
      const closed = w.closed[id];
      return { id, name, score: 0, verdict: 'Poor', best: null, later: false, reason: closed, headline: closed, days, hours: chart };
    }

    const top = Math.max(...days.map((d) => d.score));
    const best = days.find((d) => d.score >= top - 0.75) as ActivitySpan;
    const later = best.dayKind !== 'today' && best.dayKind !== 'tonight';
    const timing = spanTiming(best, input.fmt.hour);
    const held = heldBack(best);
    const poor = best.verdict === 'Poor';
    const reason = spanReason(best, input.fmt.hour);
    const headline = poor ? held : capitalise(timing);
    return { id, name, score: best.score, verdict: best.verdict, best, later, reason, headline, days, hours: chart };
  });
}
