import { moonAltitude, moonState } from '../astro/moon.ts';
import { sunAltitude } from '../astro/sun.ts';
import { isSnow, isStorm, isWet } from '../weather/codes.ts';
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

export const ACTIVITY_NAMES: Record<ActivityId, string> = {
  walk: 'Walking',
  run: 'Running',
  cycle: 'Cycling',
  hike: 'Hiking',
  photo: 'Photography',
  stargaze: 'Stargazing',
  laundry: 'Drying laundry',
  dine: 'Dining outdoors',
  beach: 'Beach & pool',
};

/** What each plan weighs, in plain words. */
export const ACTIVITY_BASIS: Record<ActivityId, string> = {
  walk: 'Feels-like temperature, rain, air quality, UV and wind, between 5 AM and 10 PM.',
  run: 'Feels-like temperature, dew point, rain, air quality, UV and wind. Running in the dark counts a little against.',
  cycle: 'Wind and gusts, rain on the roads, feels-like temperature, air quality and daylight.',
  hike: 'At least three daylight hours with comfortable temperatures, no storms, steady wind and clear views.',
  photo: 'Golden and blue hour from the sun’s position, cloud for drama, rain and haze.',
  stargaze: 'Cloud cover, how dark the sky gets, the moon’s height and brightness, and haze.',
  laundry: 'Three dry hours ahead, humidity, sunshine and a drying breeze.',
  dine: 'Feels-like temperature, rain, wind and air quality between 11 AM and 10 PM.',
  beach: 'Warmth, sunshine, rain, wind and UV while the sun is high.',
};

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

export interface ActivitySpan extends ActivityWindow {
  /** "Today", "Tomorrow", "Tonight", "Tomorrow night" or a weekday. */
  day: string;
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
  /** Said when no hour ahead is open for the plan. */
  closedText: string;
  factors: (h: Ctx, f: ActivityFormat) => (Factor | null)[];
}

/* ---------------- Readings ---------------- */

function feels(h: Ctx, f: ActivityFormat, low: number, high: number, coldRate: number, heatRate: number): Factor {
  const value = h.feelsLike;
  const fact = `feels ${f.temp(value)}`;
  if (value > high) return { limiter: 'heat', penalty: (value - high) * heatRate, fact };
  if (value < low) return { limiter: 'cold', penalty: (low - value) * coldRate, fact };
  return { limiter: 'heat', penalty: 0, fact };
}

function wet(h: Ctx, weight: number): Factor {
  if (isStorm(h.weatherCode)) return { limiter: 'storm', penalty: 8 + weight * 2, fact: 'thunderstorms' };
  const chance = Math.round(h.precipProbability);
  const snow = isSnow(h.weatherCode);
  const penalty = weight * ((chance / 100) * 5 + Math.min(h.precipitation, 5) * 1.2);
  const fact = chance >= 15 || h.precipitation >= 0.2 ? `${snow ? 'snow' : 'rain'} ${chance}%` : 'dry';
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
const airText = (air: AirHour) => (air.tone === 'calm' ? `air ${air.value}` : `air ${air.value} (${air.label.toLowerCase()})`);

function air(h: Ctx, weight: number): Factor | null {
  if (!h.air) return null;
  return { limiter: 'air', penalty: airPenalty(h.air) * weight, fact: airText(h.air) };
}

function wind(h: Ctx, f: ActivityFormat, from: number, rate: number, always = false, gustFrom = Infinity, gustRate = 0): Factor {
  const penalty = Math.max(0, h.windSpeed - from) * rate + Math.max(0, h.windGusts - gustFrom) * gustRate;
  const gusty = h.windGusts >= Math.min(gustFrom, 45) && h.windGusts - h.windSpeed >= 15;
  const fact = always || penalty > 0 || h.windSpeed >= 20 ? `wind ${f.wind(h.windSpeed)}${gusty ? ` gusting ${f.wind(h.windGusts)}` : ''}` : null;
  return { limiter: 'wind', penalty, fact };
}

function uv(h: Ctx, from: number, rate: number): Factor | null {
  if (h.sunAlt <= 0 || h.uvIndex < 3) return null;
  return { limiter: 'uv', penalty: Math.max(0, h.uvIndex - from) * rate, fact: `UV ${Math.round(h.uvIndex)}` };
}

function dark(h: Ctx, penalty: number): Factor | null {
  return h.sunAlt < -6 ? { limiter: 'dark', penalty, fact: 'after dark' } : null;
}

function dewPoint(h: Ctx, f: ActivityFormat, from: number, rate: number): Factor | null {
  if (h.dewPoint < from - 2) return null;
  return { limiter: 'humidity', penalty: Math.max(0, h.dewPoint - from) * rate, fact: `dew point ${f.temp(h.dewPoint)}` };
}

function fog(h: Ctx, f: ActivityFormat, below: number, penalty: number): Factor | null {
  if (h.visibility >= below) return null;
  return { limiter: 'fog', penalty, fact: h.visibility < 1000 ? 'fog' : `visibility ${f.distance(h.visibility)}` };
}

const HAZE_AIR: Record<Level['tone'], number> = { calm: 0, fair: 0.4, notable: 1.8, high: 2.8, severe: 3.8 };

/** Smog or haze dulling the view: the worse of the air reading and the visibility. */
function haze(h: Ctx, f: ActivityFormat, weight: number): Factor | null {
  const fromAir = h.air ? HAZE_AIR[h.air.tone] : 0;
  const km = h.visibility / 1000;
  const fromView = km < 10 && !isWet(h.weatherCode) ? Math.min(3, (10 - km) * 0.3) : 0;
  const penalty = Math.max(fromAir, fromView) * weight;
  if (penalty < 0.3) return null;
  return { limiter: 'haze', penalty, fact: fromView >= fromAir || !h.air ? `visibility ${f.distance(h.visibility)}` : airText(h.air) };
}

function light(h: Ctx): Factor {
  const a = h.sunAlt;
  if (a < -4) return { limiter: 'light', penalty: 1, fact: 'blue hour' };
  if (a <= 6) return { limiter: 'light', penalty: 0, fact: 'golden hour' };
  if (a <= 15) return { limiter: 'light', penalty: 2.5, fact: 'soft low sun' };
  return { limiter: 'light', penalty: 4.5, fact: 'hard daylight' };
}

function photoCloud(h: Ctx): Factor {
  const cover = Math.round(h.cloudCover);
  const lowSun = h.sunAlt <= 6;
  if (cover >= 90) return { limiter: 'cloud', penalty: lowSun ? 3.5 : 0.5, fact: 'overcast' };
  if (cover >= 70) return { limiter: 'cloud', penalty: lowSun ? 2 : 0, fact: `cloud ${cover}%` };
  if (cover >= 15) return { limiter: 'cloud', penalty: 0, fact: lowSun ? `broken cloud ${cover}%` : `cloud ${cover}%` };
  return { limiter: 'cloud', penalty: lowSun ? 0.5 : 0, fact: 'clear sky' };
}

function skyCloud(h: Ctx): Factor {
  const cover = Math.round(h.cloudCover);
  return { limiter: 'cloud', penalty: cover <= 10 ? 0 : ((cover - 10) / 90) * 8.5, fact: cover <= 10 ? 'clear sky' : `cloud ${cover}%` };
}

function darkness(h: Ctx): Factor {
  return h.sunAlt > -18 ? { limiter: 'twilight', penalty: 1.5, fact: 'twilight' } : { limiter: 'twilight', penalty: 0, fact: 'fully dark' };
}

function moon(h: Ctx): Factor {
  const lit = Math.round(h.moonLit * 100);
  if (h.moonAlt <= 0) return { limiter: 'moon', penalty: 0, fact: 'moon down' };
  if (lit < 5) return { limiter: 'moon', penalty: 0, fact: 'new moon' };
  const height = Math.min(1, (h.moonAlt + 2) / 22);
  return { limiter: 'moon', penalty: h.moonLit * 4.5 * height, fact: lit >= 60 ? `bright moon up (${lit}%)` : `moon up (${lit}% lit)` };
}

function rainAhead(h: Ctx, f: ActivityFormat): Factor {
  const chance = Math.round(h.rainAhead);
  const storm = isStorm(h.weatherCode) ? 6 : 0;
  const penalty = (chance >= 15 ? ((chance - 15) / 85) * 7 : 0) + Math.min(h.precipitation, 4) * 1.5 + storm;
  let fact: string;
  if (!h.wetAt) fact = 'no rain due';
  else if (h.wetAt.time - h.time >= 4 * 3600) fact = `dry until ${f.hour(h.wetAt.time)}`;
  else if (h.wetAt.time <= h.time) fact = `rain ${h.wetAt.chance}% now`;
  else fact = `rain ${h.wetAt.chance}% at ${f.hour(h.wetAt.time)}`;
  return { limiter: 'rain', penalty, fact };
}

function humidity(h: Ctx): Factor {
  const rh = Math.round(h.humidity);
  return { limiter: 'humidity', penalty: Math.max(0, rh - 55) * 0.1, fact: `humidity ${rh}%` };
}

function sunshine(h: Ctx, weight: number): Factor {
  const cover = Math.round(h.cloudCover);
  return { limiter: 'cloud', penalty: (cover / 100) * weight, fact: cover < 25 ? 'sunny' : `cloud ${cover}%` };
}

function breeze(h: Ctx, f: ActivityFormat): Factor {
  if (h.windSpeed > 40) return { limiter: 'wind', penalty: (h.windSpeed - 40) * 0.1, fact: `wind ${f.wind(h.windSpeed)}` };
  if (h.windSpeed < 5) return { limiter: 'drying', penalty: 0.6, fact: 'still air' };
  return { limiter: 'drying', penalty: 0, fact: `breeze ${f.wind(h.windSpeed)}` };
}

function chill(h: Ctx, f: ActivityFormat): Factor | null {
  return h.feelsLike < 8 ? { limiter: 'drying', penalty: (8 - h.feelsLike) * 0.15, fact: `cold ${f.temp(h.temperature)}` } : null;
}

const between = (h: Ctx, from: number, to: number) => h.local >= from && h.local <= to;

const SPECS: Record<ActivityId, Spec> = {
  walk: {
    closed: (h) => !between(h, 5, 22),
    needs: 1,
    longest: 3,
    closedText: 'No good hours for a walk in the next day and a half.',
    factors: (h, f) => [feels(h, f, 10, 27, 0.25, 0.45), wet(h, 1), air(h, 0.8), uv(h, 8, 0.35), wind(h, f, 30, 0.1), dark(h, 0.5), fog(h, f, 500, 0.5)],
  },
  run: {
    closed: (h) => !between(h, 4, 22),
    needs: 1,
    longest: 3,
    closedText: 'No good hours for a run in the next day and a half.',
    factors: (h, f) => [feels(h, f, 5, 20, 0.25, 0.42), wet(h, 1), air(h, 1.2), dewPoint(h, f, 20, 0.3), uv(h, 7, 0.5), wind(h, f, 25, 0.12), dark(h, 1)],
  },
  cycle: {
    closed: (h) => !between(h, 5, 21),
    needs: 1,
    longest: 4,
    closedText: 'No good hours for a ride in the next day and a half.',
    factors: (h, f) => [wind(h, f, 18, 0.15, true, 40, 0.06), wet(h, 1.3), feels(h, f, 12, 26, 0.35, 0.4), air(h, 1), uv(h, 8, 0.3), dark(h, 1.5), fog(h, f, 1000, 1.5)],
  },
  hike: {
    closed: (h) => h.sunAlt < 3,
    needs: 3,
    longest: 6,
    closedText: 'Not enough daylight for a hike in the next day and a half.',
    factors: (h, f) => [feels(h, f, 8, 24, 0.3, 0.42), wet(h, 1.2), wind(h, f, 35, 0.08, false, 50, 0.06), fog(h, f, 2000, 2), uv(h, 7, 0.4), air(h, 1)],
  },
  photo: {
    closed: (h) => h.sunAlt < -8,
    needs: 1,
    longest: 2,
    closedText: 'No usable daylight in the next day and a half.',
    factors: (h, f) => [light(h), photoCloud(h), wet(h, 0.8), haze(h, f, 0.5)],
  },
  stargaze: {
    closed: (h) => h.sunAlt > -12,
    needs: 1,
    longest: 4,
    night: true,
    closedText: 'The sky doesn’t get dark enough in the next day and a half.',
    factors: (h, f) => [skyCloud(h), moon(h), darkness(h), haze(h, f, 1.2), wet(h, 1)],
  },
  laundry: {
    closed: (h) => h.sunAlt < 8,
    needs: 3,
    longest: 6,
    closedText: 'The sun stays too low for drying in the next day and a half.',
    factors: (h, f) => [rainAhead(h, f), humidity(h), sunshine(h, 2), breeze(h, f), chill(h, f)],
  },
  dine: {
    closed: (h) => !between(h, 11, 22),
    needs: 1,
    longest: 3,
    closedText: 'No good hours to eat outdoors in the next day and a half.',
    factors: (h, f) => [feels(h, f, 18, 28, 0.4, 0.45), wet(h, 1.3), wind(h, f, 18, 0.15), air(h, 0.6), uv(h, 6, 0.35)],
  },
  beach: {
    closed: (h) => h.sunAlt < 15,
    needs: 2,
    longest: 5,
    closedText: 'The sun stays too low for the beach in the next day and a half.',
    factors: (h, f) => [feels(h, f, 24, 34, 0.5, 0.4), sunshine(h, 3), wet(h, 1.3), wind(h, f, 28, 0.15), uv(h, 9, 0.35)],
  },
};

const LIMITER_TEXT: Record<Limiter, string> = {
  rain: 'Rain gets in the way',
  storm: 'Thunderstorms get in the way',
  snow: 'Snow gets in the way',
  heat: 'Too hot',
  cold: 'Too cold',
  humidity: 'Too humid',
  wind: 'Too windy',
  air: 'The air is too polluted',
  uv: 'The sun is too strong',
  cloud: 'Too cloudy',
  moon: 'The moon is too bright',
  twilight: 'The sky stays too bright',
  haze: 'Too hazy',
  fog: 'Fog gets in the way',
  light: 'The light stays flat',
  dark: 'Too dark',
  drying: 'Drying would be slow',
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

function scoreHour(spec: Spec, h: Ctx, f: ActivityFormat): Scored {
  if (spec.closed(h)) return { score: null, factors: [] };
  const factors = spec.factors(h, f).filter((x): x is Factor => x !== null);
  const penalty = factors.reduce((total, x) => total + Math.max(0, x.penalty), 0);
  return { score: Math.max(0, Math.min(10, 10 - penalty)), factors };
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

function dayWord(day: string): string {
  return day === 'Today' || day === 'Tonight' || day === 'Tomorrow' || day === 'Tomorrow night' ? day.toLowerCase() : day;
}

/** "today 6–8 PM", "tonight 10 PM–1 AM" or "now until 8 PM". */
export function spanTiming(span: ActivitySpan, hour: (t: number) => string): string {
  if (span.startsNow) return `now until ${hour(span.end)}`;
  return `${dayWord(span.day)} ${hour(span.start)}–${hour(span.end)}`;
}

/** "Feels 21°, dry, air 64" */
export function factLine(facts: ActivityFact[], count = 3): string {
  const line = facts
    .slice(0, count)
    .map((x) => x.text)
    .join(', ');
  return line.charAt(0).toUpperCase() + line.slice(1);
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
    const name = ACTIVITY_NAMES[id];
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
    const labelOf = (key: string, index: number, t: number) => {
      const nowIndex = groups.findIndex((g) => g.key === nowKey);
      if (key === nowKey) return spec.night ? 'Tonight' : 'Today';
      if (nowIndex !== -1 && index === nowIndex + 1) return spec.night ? 'Tomorrow night' : 'Tomorrow';
      const weekday = input.clock.weekday(t);
      return spec.night ? `${weekday} night` : weekday;
    };

    const days: ActivitySpan[] = [];
    groups.forEach((group, index) => {
      const run = bestRun(group.indices, scored, spec);
      if (!run) return;
      const firstHour = hours[run.first] as HourPoint;
      const lastHour = hours[run.last] as HourPoint;
      const { facts, limiter } = describe(scored[run.anchor]?.factors ?? [], run.score >= 8);
      days.push({
        day: labelOf(group.key, index, (hours[group.indices[0] as number] as HourPoint).time),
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
      return { id, name, score: 0, verdict: 'Poor', best: null, later: false, reason: spec.closedText, headline: spec.closedText, days, hours: chart };
    }

    const top = Math.max(...days.map((d) => d.score));
    const best = days.find((d) => d.score >= top - 0.75) as ActivitySpan;
    const later = best.day !== 'Today' && best.day !== 'Tonight';
    const timing = spanTiming(best, input.fmt.hour);
    const readings = best.facts
      .slice(0, 3)
      .map((x) => x.text)
      .join(', ');
    const held = `${best.limiter ? LIMITER_TEXT[best.limiter] : 'Several things get in the way'} for the next day and a half`;
    const poor = best.verdict === 'Poor';
    const reason = poor ? `${held}. Least bad: ${timing}${readings ? `, ${readings}` : ''}.` : `Best ${timing}${readings ? `: ${readings}` : ''}.`;
    const headline = poor ? held : timing.charAt(0).toUpperCase() + timing.slice(1);
    return { id, name, score: best.score, verdict: best.verdict, best, later, reason, headline, days, hours: chart };
  });
}
