import type { ConditionKind } from '@/core/weather/codes.ts';
import { PLATES, type PlateId } from './plates.ts';

/** What kind of sky it is, as a photographer would say it. */
export type Cover = 'clear' | 'few' | 'broken' | 'overcast' | 'rain' | 'storm' | 'fog' | 'haze' | 'snow';

export interface SkyFacts {
  kind: ConditionKind;
  /** The share of the sky covered, 0 to 100. */
  cloudCover: number;
  /** A sky reported without any cloud. */
  spotless: boolean;
  /** Metres. */
  visibility: number;
  /** Fine dust in µg/m³, where it is known. */
  pm25: number | null;
}

/** Two photographs of the same sky at neighbouring hours, and how far the second has come up over the first. */
export interface PlateMix {
  a: PlateId;
  b: PlateId;
  mix: number;
}

/** From here on the air itself hides the blue: less than five kilometres to see, or more dust than any clean day has. */
const HAZY_VISIBILITY = 5000;
const HAZY_PM25 = 110;

export function coverOf({ kind, cloudCover, spotless, visibility, pm25 }: SkyFacts): Cover {
  if (kind === 'storm' || kind === 'heavy-rain') return 'storm';
  if (kind === 'rain' || kind === 'drizzle') return 'rain';
  if (kind === 'snow' || kind === 'sleet') return 'snow';
  if (kind === 'fog') return 'fog';
  if (cloudCover < 85 && ((visibility > 0 && visibility < HAZY_VISIBILITY) || (pm25 ?? 0) > HAZY_PM25)) return 'haze';
  // What the words say decides between these, the measured cover only within them.
  if (kind === 'clear') return spotless || cloudCover < 12 ? 'clear' : 'few';
  if (kind === 'partly') return cloudCover <= 60 ? 'few' : 'broken';
  return cloudCover < 85 ? 'broken' : 'overcast';
}

/** Which photograph belongs to which height of the sun, in degrees. Without a word for the side of the day it serves both. */
type Course = readonly (readonly [altitude: number, plate: PlateId, side?: 'rising' | 'setting'])[];

const COURSES: Record<Cover, Course> = {
  clear: [
    [-11, 'clear-night'],
    [-6, 'clear-dawn', 'rising'],
    [-5.5, 'clear-dusk', 'setting'],
    [0, 'clear-set', 'setting'],
    [1, 'clear-rise', 'rising'],
    [7, 'clear-gold', 'setting'],
    [14, 'clear-morning', 'rising'],
    [24, 'clear-afternoon', 'setting'],
    [42, 'clear-noon'],
  ],
  few: [
    [-10, 'few-night'],
    [-3.5, 'few-dusk', 'setting'],
    [0, 'few-dawn', 'rising'],
    [5, 'few-gold', 'setting'],
    [15, 'few-morning', 'rising'],
    [24, 'few-afternoon', 'setting'],
    [42, 'few-noon'],
  ],
  broken: [
    [-9, 'broken-night'],
    [-2, 'broken-dusk', 'setting'],
    [0, 'broken-dawn', 'rising'],
    [5, 'broken-gold', 'setting'],
    [16, 'broken-day', 'rising'],
    [20, 'broken-late', 'setting'],
    [42, 'broken-day'],
  ],
  overcast: [
    [-8, 'overcast-night'],
    [0, 'overcast-low'],
    [14, 'overcast-day'],
  ],
  rain: [
    [-8, 'overcast-night'],
    [4, 'rain-day'],
  ],
  storm: [
    [-8, 'storm-night'],
    [4, 'storm-day'],
  ],
  fog: [
    [-8, 'fog-night'],
    [3, 'fog-low'],
    [16, 'fog-day'],
  ],
  haze: [
    [-10, 'clear-night'],
    [2, 'haze-low'],
    [20, 'haze-day'],
  ],
  snow: [
    [-8, 'snow-night'],
    [1, 'snow-low'],
    [14, 'snow-day'],
  ],
};

/** From this shape of the screen on, width over height, the wide pictures serve. */
export const WIDE_FROM = 0.8;

/** Between two photographs each has its own time, and in the middle one slowly becomes the other. */
function comeUp(t: number): number {
  const s = Math.min(1, Math.max(0, (t - 0.25) / 0.5));
  return Math.round(s * s * (3 - 2 * s) * 25) / 25;
}

export function pickPlates(cover: Cover, sunAltitude: number, rising: boolean): PlateMix {
  const course = COURSES[cover].filter(([, , side]) => !side || (side === 'rising') === rising);
  const first = course[0]!;
  const last = course[course.length - 1]!;
  if (sunAltitude <= first[0]) return { a: first[1], b: course[1]![1], mix: 0 };
  if (sunAltitude >= last[0]) return { a: last[1], b: last[1], mix: 0 };
  const next = course.findIndex(([altitude]) => altitude > sunAltitude);
  const [from, a] = course[next - 1]!;
  const [to, b] = course[next]!;
  return { a, b, mix: a === b ? 0 : comeUp((sunAltitude - from) / (to - from)) };
}

/**
 * How the words stand on the sky: light or dark letters; how far the whole
 * picture is dimmed, and how much further just behind the words. Both are
 * filters before the lens, 1 for none: they deepen a blue sky as a
 * photographer's filter does, instead of greying it. Behind dark letters the
 * shade is a veil of white instead, 0 for none.
 */
export interface Reading {
  ink: 'light' | 'dark';
  dim: number;
  shade: number;
  /** One more for the sentence under the big number, which runs on below the sun. */
  band: number;
}

const toScreen = (light: number) => (light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055);
const filterFor = (now: number, wanted: number) => Math.min(1, wanted / now);

/** Light letters need a ground no brighter than this, dark ones no darker, for 4.5 to 1 (their own soft shadow does the rest). */
const LIGHT_INK_LIMIT = toScreen(0.17);
const DARK_INK_LIMIT = toScreen(0.42);
/** The brightest light behind the words in the Night theme: the same photograph, exposed for the evening. */
const EVENING = toScreen(0.18);

export function readingFor({ a, b, mix }: PlateMix, wide: boolean, theme: 'day' | 'night'): Reading {
  const from = wide ? PLATES[a].wide : PLATES[a].tall;
  const to = wide ? PLATES[b].wide : PLATES[b].tall;
  const [low, number, sentence] = from.map((light, i) => toScreen(light + (to[i]! - light) * mix)) as [number, number, number];
  if (theme === 'day' && low > 0.55) return { ink: 'dark', dim: 1, shade: Math.max(0, (DARK_INK_LIMIT - low) / (1 - low)), band: 1 };
  const dim = theme === 'night' ? filterFor(Math.max(number, sentence), EVENING) : 1;
  const shade = Math.max(0.54, filterFor(number * dim, LIGHT_INK_LIMIT));
  return { ink: 'light', dim, shade, band: Math.max(0.46 / shade, filterFor(sentence * dim * shade, LIGHT_INK_LIMIT)) };
}

/** The filter's own colour: a little bluer than grey, so shadows on clouds stay the colour of the sky. */
export function filterColour(strength: number): string {
  const part = (tint: number) => Math.round(255 * Math.min(1, strength + (1 - strength) * tint));
  return `rgb(${part(-0.14)}, ${part(-0.02)}, ${part(0.16)})`;
}
