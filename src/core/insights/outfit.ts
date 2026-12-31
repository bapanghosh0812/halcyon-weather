import { capitalise, fill, inSentence, t } from '../../i18n/active.ts';
import { conditionLabel, isSnow, isStorm } from '../weather/codes.ts';
import type { HourPoint } from '../weather/derive.ts';
import type { Level } from './comfort.ts';
import type { Dict } from '../../i18n/en.ts';

export type OutfitItemId =
  | 'linen'
  | 'tee'
  | 'overshirt'
  | 'knit'
  | 'light-jacket'
  | 'coat'
  | 'insulated'
  | 'thermal'
  | 'scarf'
  | 'gloves'
  | 'beanie'
  | 'umbrella'
  | 'shell'
  | 'windbreaker'
  | 'sunscreen'
  | 'sunglasses'
  | 'hat'
  | 'boots'
  | 'water'
  | 'mask';

export interface OutfitItem {
  id: OutfitItemId;
  label: string;
  /** Why it is suggested, with the number behind it, e.g. "UV 8 at 1 PM". */
  why?: string;
}

/** How the air feels to wear clothes in, from very hot to freezing. */
export type OutfitMood = 'very-hot' | 'hot' | 'warm' | 'mild' | 'cool' | 'chilly' | 'cold' | 'very-cold' | 'freezing';

/** One stretch of the day: now, this afternoon, tonight… */
export interface OutfitSegment {
  key: string;
  label: string;
  start: number;
  end: number;
  feelsMin: number;
  feelsMax: number;
  mood: OutfitMood;
  /** "Light jacket over a tee" */
  headline: string;
  items: OutfitItem[];
  /** The numbers behind the advice: feels-like range, rain, wind, UV, air. */
  facts: string[];
}

export interface Outfit {
  headline: string;
  items: OutfitItem[];
  segments?: OutfitSegment[];
}

const ITEM_KEY: Record<OutfitItemId, keyof Dict['outfit']['items']> = {
  linen: 'linen',
  tee: 'tee',
  overshirt: 'overshirt',
  knit: 'knit',
  'light-jacket': 'lightJacket',
  coat: 'coat',
  insulated: 'insulated',
  thermal: 'thermal',
  scarf: 'scarf',
  gloves: 'gloves',
  beanie: 'beanie',
  umbrella: 'umbrella',
  shell: 'shell',
  windbreaker: 'windbreaker',
  sunscreen: 'sunscreen',
  sunglasses: 'sunglasses',
  hat: 'hat',
  boots: 'boots',
  water: 'water',
  mask: 'mask',
};

/** An item's name in the active language. */
export const itemLabel = (id: OutfitItemId): string => t().outfit.items[ITEM_KEY[id]];

const LAYERS: { from: number; ids: OutfitItemId[]; moodId: OutfitMood; key: keyof Dict['outfit']['layers'] }[] = [
  { from: 32, ids: ['linen', 'water'], moodId: 'very-hot', key: 'veryHot' },
  { from: 27, ids: ['tee', 'water'], moodId: 'hot', key: 'hot' },
  { from: 22, ids: ['tee'], moodId: 'warm', key: 'warm' },
  { from: 17, ids: ['tee', 'overshirt'], moodId: 'mild', key: 'mild' },
  { from: 12, ids: ['knit', 'light-jacket'], moodId: 'cool', key: 'cool' },
  { from: 6, ids: ['knit', 'coat'], moodId: 'chilly', key: 'chilly' },
  { from: 0, ids: ['coat', 'scarf', 'gloves'], moodId: 'cold', key: 'cold' },
  { from: -8, ids: ['insulated', 'scarf', 'gloves', 'beanie'], moodId: 'very-cold', key: 'veryCold' },
  { from: -Infinity, ids: ['thermal', 'insulated', 'gloves', 'scarf', 'beanie'], moodId: 'freezing', key: 'freezing' },
];

/** Clothing for a feels-like temperature (°C): what to wear, and how it feels. */
function layers(feels: number): { ids: OutfitItemId[]; wear: string; mood: string; moodId: OutfitMood } {
  const layer = LAYERS.find((l) => feels >= l.from) ?? (LAYERS[LAYERS.length - 1] as (typeof LAYERS)[number]);
  const [mood, wear] = t().outfit.layers[layer.key];
  return { ids: layer.ids, wear, mood, moodId: layer.moodId };
}

export interface OutfitFormat {
  temp: (celsius: number) => string;
  wind: (kmh: number) => string;
  hour: (t: number) => string;
}

export interface AirHour {
  value: number;
  label: string;
  tone: Level['tone'];
  /** How far the reading sits through its band, 0–1, when known. */
  position?: number;
}

const plainFormat: OutfitFormat = {
  temp: (c) => `${Math.round(c)}°`,
  wind: (k) => `${Math.round(k)} km/h`,
  hour: (t) => `${new Date(t * 1000).getUTCHours()}:00`,
};

/** Advice for one window of hours. */
function adviseWindow(hours: HourPoint[], fmt: OutfitFormat, airAt?: (t: number) => AirHour | null) {
  const feels = hours.map((h) => h.feelsLike);
  const feelsMin = Math.min(...feels);
  const feelsMax = Math.max(...feels);
  const typical = feels.reduce((total, f) => total + f, 0) / feels.length;
  const base = layers(typical);
  const w = t().outfit;
  const items: OutfitItem[] = base.ids.map((id) => ({ id, label: itemLabel(id) }));
  const add = (id: OutfitItemId, why: string) => {
    if (!items.some((i) => i.id === id)) items.push({ id, label: itemLabel(id), why });
  };
  const facts: string[] = [feelsMax - feelsMin >= 1 ? fill(w.feelsRange, { min: fmt.temp(feelsMin), max: fmt.temp(feelsMax) }) : fill(w.feels, { temp: fmt.temp(feelsMax) })];

  // A cooler stretch inside a warm window: carry the next layer up.
  if (typical - feelsMin >= 5 && typical < 27) {
    const extra = layers(feelsMin).ids.find((id) => !items.some((i) => i.id === id) && id !== 'water');
    if (extra) add(extra, fill(w.dropsTo, { temp: fmt.temp(feelsMin) }));
  }

  const rainiest = hours.reduce((best, h) => (h.precipProbability > best.precipProbability ? h : best), hours[0]!);
  const rainTotal = hours.reduce((total, h) => total + h.precipitation, 0);
  const storm = hours.find((h) => isStorm(h.weatherCode));
  const snow = hours.some((h) => isSnow(h.weatherCode));
  if (storm) {
    add('shell', fill(w.stormAt, { time: fmt.hour(storm.time) }));
    facts.push(w.stormsLikely);
  } else if (rainiest.precipProbability < 0 && rainTotal >= 1) {
    // The backup forecast gives no chance of rain: name the wettest hour's weather instead.
    const wettest = hours.reduce((best, h) => (h.precipitation > best.precipitation ? h : best), hours[0]!);
    add(rainTotal >= 4 ? 'shell' : 'umbrella', `${conditionLabel(wettest.weatherCode, wettest.isDay)} · ${fmt.hour(wettest.time)}`);
  } else if (rainiest.precipProbability >= 40 || rainTotal >= 1) {
    add(rainTotal >= 4 ? 'shell' : 'umbrella', fill(w.rainAt, { percent: Math.round(rainiest.precipProbability), time: fmt.hour(rainiest.time) }));
    facts.push(fill(w.rainFact, { percent: Math.round(rainiest.precipProbability) }));
  } else if (rainiest.precipProbability >= 25) {
    add('umbrella', fill(w.showerChance, { percent: Math.round(rainiest.precipProbability) }));
    facts.push(fill(w.rainFact, { percent: Math.round(rainiest.precipProbability) }));
  }
  if (snow) add('boots', w.snowExpected);
  else if (rainTotal >= 6) add('boots', w.heavyRainExpected);

  const windiest = hours.reduce((best, h) => (Math.max(h.windSpeed, h.windGusts * 0.65) > Math.max(best.windSpeed, best.windGusts * 0.65) ? h : best), hours[0]!);
  if ((windiest.windSpeed >= 30 || windiest.windGusts >= 50) && typical < 27) {
    add('windbreaker', windiest.windGusts < 0 ? fill(t().activities.facts.wind, { wind: fmt.wind(windiest.windSpeed) }) : fill(w.gustsUpTo, { wind: fmt.wind(windiest.windGusts) }));
    if (windiest.windGusts >= 0) facts.push(fill(w.gustsFact, { wind: fmt.wind(windiest.windGusts) }));
  }

  // Sun protection only counts daylight hours.
  const sunny = hours.filter((h) => h.isDay);
  const brightest = sunny.reduce<HourPoint | null>((best, h) => (!best || h.uvIndex > best.uvIndex ? h : best), null);
  if (brightest && brightest.uvIndex >= 3) {
    const uv = Math.round(brightest.uvIndex);
    const uvAt = fill(w.uvAt, { uv, time: fmt.hour(brightest.time) });
    add('sunglasses', uvAt);
    if (uv >= 6) add('sunscreen', uvAt);
    if (uv >= 8 && typical >= 22) add('hat', fill(w.uvVeryHigh, { uv }));
    facts.push(fill(w.uvFact, { uv }));
  }

  if (airAt) {
    const worst = hours.map((h) => airAt(h.time)).reduce<AirHour | null>((w, a) => (a && (!w || a.value > w.value) ? a : w), null);
    if (worst && (worst.tone === 'high' || worst.tone === 'severe')) {
      add('mask', fill(w.airWhy, { value: worst.value, label: inSentence(worst.label) }));
      facts.push(fill(w.airFact, { value: worst.value }));
    }
  }

  return { feelsMin, feelsMax, mood: base.moodId, headline: fill(w.moodLine, { mood: base.mood, wear: base.wear }), wear: base.wear, items, facts };
}

/**
 * A wardrobe suggestion for a window of hours, as one list (used by the
 * assistant for questions like "what should I wear tomorrow").
 */
export function outfitFor(hours: HourPoint[], maskAdvised = false, fmt: OutfitFormat = plainFormat): Outfit {
  if (hours.length === 0) return { headline: t().outfit.comfort, items: [] };
  const advice = adviseWindow(hours, fmt, maskAdvised ? () => ({ value: 0, label: '', tone: 'high' }) : undefined);
  if (maskAdvised) {
    const mask = advice.items.find((i) => i.id === 'mask');
    if (mask) mask.why = t().outfit.poorAir;
  }
  return { headline: `${advice.headline}${t().meta.fullStop}`, items: advice.items };
}

export interface OutfitPlanInput {
  /** Upcoming hours, starting with the current one. */
  hours: HourPoint[];
  fmt: OutfitFormat;
  clock: { hourOfDay: (t: number) => number; dayKey: (t: number) => string };
  now: number;
  airAt?: (t: number) => AirHour | null;
}

type Part = 'morning' | 'afternoon' | 'evening' | 'night';

const partOf = (hour: number): Part => (hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 17 ? 'afternoon' : hour >= 17 && hour < 21 ? 'evening' : 'night');

type PartKey = keyof Dict['outfit']['parts'];

const PART_KEY: Record<Part, [today: PartKey, tomorrow: PartKey]> = {
  morning: ['morning', 'tomorrowMorning'],
  afternoon: ['afternoon', 'tomorrowAfternoon'],
  evening: ['evening', 'tomorrowEvening'],
  night: ['night', 'tomorrowNight'],
};

const sameItems = (a: OutfitItem[], b: OutfitItem[]) => a.length === b.length && a.every((item) => b.some((other) => other.id === item.id));

/**
 * What to wear now and through the rest of the day, part by part, each with
 * the numbers behind it. Recomputed whenever the forecast refreshes.
 */
export function planOutfit({ hours, fmt, clock, now, airAt }: OutfitPlanInput): Outfit {
  const upcoming = hours.filter((h) => h.time + 3600 > now).slice(0, 18);
  const w = t().outfit;
  if (upcoming.length === 0) return { headline: w.comfort, items: [], segments: [] };

  const segments: (OutfitSegment & { wear: string })[] = [];
  const nowHours = upcoming.slice(0, 3);
  const nowAdvice = adviseWindow(nowHours, fmt, airAt);
  const segment = (key: string, label: string, window: HourPoint[], advice: ReturnType<typeof adviseWindow>): OutfitSegment & { wear: string } => ({
    key,
    label,
    start: window[0]!.time,
    end: window[window.length - 1]!.time + 3600,
    ...advice,
  });
  segments.push(segment('now', w.now, nowHours, nowAdvice));

  // The rest of the window, grouped into parts of the day.
  const today = clock.dayKey(now);
  const groups: { part: Part; tomorrow: boolean; hours: HourPoint[] }[] = [];
  for (const h of upcoming.slice(3)) {
    const part = partOf(clock.hourOfDay(h.time));
    // The small hours after midnight still belong to "tonight".
    const tomorrow = clock.dayKey(h.time) !== today && !(part === 'night' && clock.hourOfDay(h.time) < 5);
    const last = groups[groups.length - 1];
    if (last && last.part === part && last.tomorrow === tomorrow) last.hours.push(h);
    else groups.push({ part, tomorrow, hours: [h] });
  }
  for (const group of groups) {
    if (group.hours.length < 2) continue;
    segments.push(segment(`${group.tomorrow ? 'tomorrow' : 'today'}-${group.part}`, w.parts[PART_KEY[group.part][group.tomorrow ? 1 : 0]], group.hours, adviseWindow(group.hours, fmt, airAt)));
  }

  // Keep the parts that change something, at most three in all.
  const shown: (OutfitSegment & { wear: string })[] = [segments[0]!];
  for (const segment of segments.slice(1)) {
    if (shown.length >= 3) break;
    if (!sameItems(segment.items, shown[shown.length - 1]!.items)) shown.push(segment);
  }

  const first = shown[0]!;
  const next = shown[1];
  // "Now" is this hour, the same number the top of the screen shows.
  const feelsNow = fmt.temp(upcoming[0]!.feelsLike);
  const headline = next
    ? capitalise(fill(w.planChange, { wear: first.wear, feels: feelsNow, later: next.label, laterWear: next.wear, laterFeels: fmt.temp(next.feelsMax) }))
    : capitalise(fill(w.planHolds, { wear: first.wear, feels: feelsNow }));

  const items: OutfitItem[] = [];
  for (const segment of shown) for (const item of segment.items) if (!items.some((i) => i.id === item.id)) items.push(item);
  return { headline, items, segments: shown.map(({ wear: _wear, ...rest }) => rest) };
}
