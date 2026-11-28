import { sunAltitude } from '../astro/sun.ts';
import { conditionLabel, isStorm } from '../weather/codes.ts';
import type { HourPoint } from '../weather/derive.ts';

export type ActivityId = 'run' | 'cycle' | 'hike' | 'photo' | 'stargaze' | 'beach' | 'laundry' | 'dine';

export interface ActivityWindow {
  start: number;
  end: number;
}

export interface ActivityResult {
  id: ActivityId;
  name: string;
  score: number;
  verdict: 'Excellent' | 'Good' | 'Fair' | 'Poor';
  best: ActivityWindow | null;
  /** True when the best window falls on a later local day (e.g. tomorrow morning). */
  later: boolean;
  reason: string;
}

export interface ActivityInput {
  hours: HourPoint[];
  latitude: number;
  longitude: number;
  moonIllumination: number;
  aqiAt: (t: number) => number | null;
  /** Local hour of day (0–23) at the forecast location. */
  localHour: (t: number) => number;
  /** Whether a timestamp falls on a later local day than now. */
  isLater: (t: number) => boolean;
  fmt: { temp: (c: number) => string; hour: (t: number) => string };
}

type Limiter = 'rain' | 'heat' | 'cold' | 'wind' | 'air' | 'uv' | 'cloud' | 'moon' | 'humidity' | 'darkness' | 'visibility' | 'timing';

interface Scored {
  score: number | null;
  limiter: Limiter | null;
}

interface HourCtx extends HourPoint {
  sunAlt: number;
  aqi: number | null;
  localHour: number;
}

const NAMES: Record<ActivityId, string> = {
  run: 'Running',
  cycle: 'Cycling',
  hike: 'Hiking',
  photo: 'Photography',
  stargaze: 'Stargazing',
  beach: 'Beach & pool',
  laundry: 'Drying laundry',
  dine: 'Dining outdoors',
};

const LIMITER_TEXT: Record<Limiter, string> = {
  rain: 'Rain gets in the way',
  heat: 'Too hot for comfort',
  cold: 'Too cold for comfort',
  wind: 'Wind is the spoiler',
  air: 'Air quality is the concern',
  uv: 'Strong UV limits the window',
  cloud: 'Cloud cover is the spoiler',
  moon: 'A bright moon washes out the stars',
  humidity: 'Humid air slows things down',
  darkness: 'Not enough daylight ahead',
  visibility: 'Visibility is poor',
  timing: 'Best saved for lunch or the evening',
};

/** 10 inside the ideal band, falling away linearly outside it. */
function comfort(value: number, low: number, high: number, falloff: number): { score: number; limiter: Limiter | null } {
  if (value < low) return { score: 10 - (low - value) * falloff, limiter: 'cold' };
  if (value > high) return { score: 10 - (value - high) * falloff, limiter: 'heat' };
  return { score: 10, limiter: null };
}

function combine(base: { score: number; limiter: Limiter | null }, penalties: [Limiter, number][]): Scored {
  let score = base.score;
  let worst: [Limiter | null, number] = [base.limiter, 10 - base.score];
  for (const [limiter, amount] of penalties) {
    if (amount <= 0) continue;
    score -= amount;
    if (amount > worst[1]) worst = [limiter, amount];
  }
  return { score: Math.max(0, Math.min(10, score)), limiter: worst[1] > 1 ? worst[0] : null };
}

const rain = (h: HourCtx) => (h.precipProbability / 100) * 6 + Math.min(h.precipitation, 4) * 1.5 + (isStorm(h.weatherCode) ? 10 : 0);
const air = (h: HourCtx) => (h.aqi === null ? 0 : h.aqi > 200 ? 8 : h.aqi > 150 ? 5 : h.aqi > 100 ? 2.5 : 0);

const SCORERS: Record<ActivityId, (h: HourCtx, next: HourCtx[], moon: number) => Scored> = {
  run: (h) =>
    combine(comfort(h.feelsLike, 6, 18, 0.45), [
      ['rain', rain(h)],
      ['air', air(h) * 1.2],
      ['wind', Math.max(0, h.windSpeed - 25) * 0.15],
      ['uv', Math.max(0, h.uvIndex - 6) * 0.6],
      ['darkness', h.sunAlt < -6 ? 1.5 : 0],
    ]),
  cycle: (h) =>
    h.sunAlt < -6
      ? { score: null, limiter: 'darkness' }
      : combine(comfort(h.feelsLike, 12, 24, 0.45), [
          ['rain', rain(h) * 1.3],
          ['wind', Math.max(0, h.windSpeed - 15) * 0.25],
          ['air', air(h)],
        ]),
  hike: (h) =>
    h.sunAlt < 2
      ? { score: null, limiter: 'darkness' }
      : combine(comfort(h.feelsLike, 10, 22, 0.4), [
          ['rain', rain(h) * 1.2],
          ['visibility', h.visibility < 5000 ? 2 : 0],
          ['wind', Math.max(0, h.windSpeed - 30) * 0.2],
          ['uv', h.uvIndex > 7 ? 1.5 : 0],
          ['air', air(h)],
        ]),
  photo: (h) => {
    if (h.sunAlt < -8) return { score: null, limiter: 'darkness' };
    const light = h.sunAlt >= -4 && h.sunAlt <= 8 ? 9.5 : h.sunAlt <= 20 ? 6 : 4;
    const drama = h.cloudCover >= 20 && h.cloudCover <= 65 ? 0.8 : h.cloudCover > 90 ? -1.5 : 0;
    return combine({ score: Math.min(10, light + drama), limiter: null }, [['rain', rain(h) * 0.6]]);
  },
  stargaze: (h, _next, moon) => {
    if (h.sunAlt > -12) return { score: null, limiter: 'darkness' };
    const clear = 10 * (1 - h.cloudCover / 100) ** 1.5;
    return combine({ score: clear, limiter: h.cloudCover > 40 ? 'cloud' : null }, [
      ['moon', moon * 3.5],
      ['visibility', h.visibility < 10_000 ? 2 : 0],
      ['rain', rain(h)],
    ]);
  },
  beach: (h) =>
    h.sunAlt < 12
      ? { score: null, limiter: 'darkness' }
      : combine(comfort(h.feelsLike, 26, 33, 0.5), [
          ['cloud', (h.cloudCover / 100) * 3],
          ['rain', rain(h) * 1.2],
          ['wind', Math.max(0, h.windSpeed - 25) * 0.2],
          ['uv', h.uvIndex >= 11 ? 1 : 0],
          ['air', air(h)],
        ]),
  laundry: (h, next) => {
    if (h.sunAlt < 5) return { score: null, limiter: 'darkness' };
    const rainSoon = Math.max(0, ...next.slice(0, 3).map((n) => n.precipProbability)) / 100;
    const breeze = h.windSpeed >= 5 && h.windSpeed <= 30 ? 1 : 0;
    return combine({ score: Math.min(10, 9 + breeze), limiter: null }, [
      ['humidity', Math.max(0, h.humidity - 55) * 0.12],
      ['rain', rain(h) * 1.4 + rainSoon * 4],
      ['cloud', (h.cloudCover / 100) * 2.5],
    ]);
  },
  dine: (h) =>
    h.localHour < 11 || h.localHour > 22
      ? { score: null, limiter: 'timing' }
      : combine(comfort(h.feelsLike, 18, 27, 0.5), [
          ['rain', rain(h) * 1.3],
          ['wind', Math.max(0, h.windSpeed - 20) * 0.2],
          ['air', air(h)],
        ]),
};

function verdict(score: number): ActivityResult['verdict'] {
  if (score >= 8) return 'Excellent';
  if (score >= 6) return 'Good';
  if (score >= 4) return 'Fair';
  return 'Poor';
}

export function scoreActivities(input: ActivityInput, ids: ActivityId[] = Object.keys(NAMES) as ActivityId[]): ActivityResult[] {
  const ctx: HourCtx[] = input.hours.map((h) => ({
    ...h,
    sunAlt: sunAltitude(h.time + 1800, input.latitude, input.longitude),
    aqi: input.aqiAt(h.time),
    localHour: input.localHour(h.time),
  }));

  return ids.map((id) => {
    const scorer = SCORERS[id];
    const scored = ctx.map((h, i) => scorer(h, ctx.slice(i + 1), input.moonIllumination));
    let bestIndex = -1;
    let bestScore = -1;
    scored.forEach((s, i) => {
      if (s.score !== null && s.score > bestScore) {
        bestScore = s.score;
        bestIndex = i;
      }
    });

    if (bestIndex === -1) {
      const limiter = scored.find((s) => s.limiter)?.limiter ?? 'darkness';
      return { id, name: NAMES[id], score: 0, verdict: 'Poor', best: null, later: false, reason: `${LIMITER_TEXT[limiter]}.` };
    }

    let first = bestIndex;
    let last = bestIndex;
    const threshold = Math.max(bestScore - 1, 0);
    // Grow the window around the best hour while it stays close to the best score (max 4 hours).
    while (last - first < 3) {
      const before = first > 0 ? (scored[first - 1]?.score ?? -1) : -1;
      const after = last < scored.length - 1 ? (scored[last + 1]?.score ?? -1) : -1;
      if (before < threshold && after < threshold) break;
      if (after >= before) last++;
      else first--;
    }

    const bestHour = ctx[bestIndex] as HourCtx;
    const window = { start: ctx[first]?.time ?? bestHour.time, end: (ctx[last]?.time ?? bestHour.time) + 3600 };
    const score = Math.round(bestScore * 10) / 10;
    const limiter = scored[bestIndex]?.limiter ?? null;
    const later = input.isLater(window.start);

    let reason: string;
    if (score < 4) {
      reason = `${LIMITER_TEXT[limiter ?? 'rain']} for most of the day.`;
    } else {
      const sky = conditionLabel(bestHour.weatherCode, bestHour.isDay).toLowerCase();
      const range = last > first ? `${input.fmt.hour(window.start)}–${input.fmt.hour(window.end)}` : `around ${input.fmt.hour(bestHour.time)}`;
      reason = `Best ${later ? 'tomorrow ' : ''}${range}: ${sky}, feels ${input.fmt.temp(bestHour.feelsLike)}.`;
    }

    return { id, name: NAMES[id], score, verdict: verdict(score), best: window, later, reason };
  });
}

export const ACTIVITY_IDS = Object.keys(NAMES) as ActivityId[];
