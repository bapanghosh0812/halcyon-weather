import { isSnow, isStorm } from '../weather/codes.ts';
import type { HourPoint } from '../weather/derive.ts';
import type { Level } from './comfort.ts';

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

const ITEM: Record<OutfitItemId, string> = {
  linen: 'Loose, light clothes',
  tee: 'T-shirt',
  overshirt: 'Light overshirt',
  knit: 'Sweater',
  'light-jacket': 'Light jacket',
  coat: 'Warm coat',
  insulated: 'Insulated coat',
  thermal: 'Thermal base layer',
  scarf: 'Scarf',
  gloves: 'Gloves',
  beanie: 'Warm hat',
  umbrella: 'Umbrella',
  shell: 'Waterproof jacket',
  windbreaker: 'Windproof layer',
  sunscreen: 'Sunscreen SPF 30+',
  sunglasses: 'Sunglasses',
  hat: 'Sun hat',
  boots: 'Waterproof shoes',
  water: 'Water bottle',
  mask: 'N95 mask',
};

/** Clothing for a feels-like temperature (°C): what to wear, and how it feels. */
function layers(feels: number): { ids: OutfitItemId[]; wear: string; mood: string; moodId: OutfitMood } {
  if (feels >= 32) return { ids: ['linen', 'water'], wear: 'loose, light-coloured clothes and water', mood: 'Very hot', moodId: 'very-hot' };
  if (feels >= 27) return { ids: ['tee', 'water'], wear: 'short sleeves and water', mood: 'Hot', moodId: 'hot' };
  if (feels >= 22) return { ids: ['tee'], wear: 'short sleeves', mood: 'Warm', moodId: 'warm' };
  if (feels >= 17) return { ids: ['tee', 'overshirt'], wear: 'a light layer over a tee', mood: 'Mild', moodId: 'mild' };
  if (feels >= 12) return { ids: ['knit', 'light-jacket'], wear: 'a light jacket', mood: 'Cool', moodId: 'cool' };
  if (feels >= 6) return { ids: ['knit', 'coat'], wear: 'a warm coat', mood: 'Chilly', moodId: 'chilly' };
  if (feels >= 0) return { ids: ['coat', 'scarf', 'gloves'], wear: 'a coat, scarf and gloves', mood: 'Cold', moodId: 'cold' };
  if (feels >= -8) return { ids: ['insulated', 'scarf', 'gloves', 'beanie'], wear: 'an insulated coat and warm accessories', mood: 'Very cold', moodId: 'very-cold' };
  return { ids: ['thermal', 'insulated', 'gloves', 'scarf', 'beanie'], wear: 'layers from the skin out', mood: 'Freezing', moodId: 'freezing' };
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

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
  const items: OutfitItem[] = base.ids.map((id) => ({ id, label: ITEM[id] }));
  const add = (id: OutfitItemId, why: string) => {
    if (!items.some((i) => i.id === id)) items.push({ id, label: ITEM[id], why });
  };
  const facts: string[] = [feelsMax - feelsMin >= 1 ? `Feels ${fmt.temp(feelsMin)} to ${fmt.temp(feelsMax)}` : `Feels ${fmt.temp(feelsMax)}`];

  // A cooler stretch inside a warm window: carry the next layer up.
  if (typical - feelsMin >= 5 && typical < 27) {
    const extra = layers(feelsMin).ids.find((id) => !items.some((i) => i.id === id) && id !== 'water');
    if (extra) add(extra, `Drops to ${fmt.temp(feelsMin)}`);
  }

  const rainiest = hours.reduce((best, h) => (h.precipProbability > best.precipProbability ? h : best), hours[0]!);
  const rainTotal = hours.reduce((total, h) => total + h.precipitation, 0);
  const storm = hours.find((h) => isStorm(h.weatherCode));
  const snow = hours.some((h) => isSnow(h.weatherCode));
  if (storm) {
    add('shell', `Thunderstorms likely around ${fmt.hour(storm.time)}`);
    facts.push('Storms likely');
  } else if (rainiest.precipProbability >= 40 || rainTotal >= 1) {
    add(rainTotal >= 4 ? 'shell' : 'umbrella', `${Math.round(rainiest.precipProbability)}% chance of rain around ${fmt.hour(rainiest.time)}`);
    facts.push(`Rain ${Math.round(rainiest.precipProbability)}%`);
  } else if (rainiest.precipProbability >= 25) {
    add('umbrella', `${Math.round(rainiest.precipProbability)}% chance of a shower`);
    facts.push(`Rain ${Math.round(rainiest.precipProbability)}%`);
  }
  if (snow) add('boots', 'Snow expected');
  else if (rainTotal >= 6) add('boots', 'Heavy rain expected');

  const windiest = hours.reduce((best, h) => (Math.max(h.windSpeed, h.windGusts * 0.65) > Math.max(best.windSpeed, best.windGusts * 0.65) ? h : best), hours[0]!);
  if ((windiest.windSpeed >= 30 || windiest.windGusts >= 50) && typical < 27) {
    add('windbreaker', `Gusts up to ${fmt.wind(windiest.windGusts)}`);
    facts.push(`Gusts ${fmt.wind(windiest.windGusts)}`);
  }

  // Sun protection only counts daylight hours.
  const sunny = hours.filter((h) => h.isDay);
  const brightest = sunny.reduce<HourPoint | null>((best, h) => (!best || h.uvIndex > best.uvIndex ? h : best), null);
  if (brightest && brightest.uvIndex >= 3) {
    const uv = Math.round(brightest.uvIndex);
    add('sunglasses', `UV ${uv} around ${fmt.hour(brightest.time)}`);
    if (uv >= 6) add('sunscreen', `UV ${uv} around ${fmt.hour(brightest.time)}`);
    if (uv >= 8 && typical >= 22) add('hat', `UV ${uv}, very high`);
    facts.push(`UV ${uv}`);
  }

  if (airAt) {
    const worst = hours.map((h) => airAt(h.time)).reduce<AirHour | null>((w, a) => (a && (!w || a.value > w.value) ? a : w), null);
    if (worst && (worst.tone === 'high' || worst.tone === 'severe')) {
      add('mask', `Air quality ${worst.value}, ${worst.label.toLowerCase()}`);
      facts.push(`Air ${worst.value}`);
    }
  }

  return { feelsMin, feelsMax, mood: base.moodId, headline: `${base.mood}: ${base.wear}`, wear: base.wear, items, facts };
}

/**
 * A wardrobe suggestion for a window of hours, as one list (used by the
 * assistant for questions like "what should I wear tomorrow").
 */
export function outfitFor(hours: HourPoint[], maskAdvised = false, fmt: OutfitFormat = plainFormat): Outfit {
  if (hours.length === 0) return { headline: 'Dress for comfort.', items: [] };
  const advice = adviseWindow(hours, fmt, maskAdvised ? () => ({ value: 0, label: 'Poor', tone: 'high' }) : undefined);
  if (maskAdvised) {
    const mask = advice.items.find((i) => i.id === 'mask');
    if (mask) mask.why = 'Poor air quality';
  }
  return { headline: `${advice.headline}.`, items: advice.items };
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

const PART_LABEL: Record<Part, [today: string, tomorrow: string]> = {
  morning: ['This morning', 'Tomorrow morning'],
  afternoon: ['This afternoon', 'Tomorrow afternoon'],
  evening: ['This evening', 'Tomorrow evening'],
  night: ['Tonight', 'Tomorrow night'],
};

const sameItems = (a: OutfitItem[], b: OutfitItem[]) => a.length === b.length && a.every((item) => b.some((other) => other.id === item.id));

/**
 * What to wear now and through the rest of the day, part by part, each with
 * the numbers behind it. Recomputed whenever the forecast refreshes.
 */
export function planOutfit({ hours, fmt, clock, now, airAt }: OutfitPlanInput): Outfit {
  const upcoming = hours.filter((h) => h.time + 3600 > now).slice(0, 18);
  if (upcoming.length === 0) return { headline: 'Dress for comfort.', items: [], segments: [] };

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
  segments.push(segment('now', 'Now', nowHours, nowAdvice));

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
    segments.push(segment(`${group.tomorrow ? 'tomorrow' : 'today'}-${group.part}`, PART_LABEL[group.part][group.tomorrow ? 1 : 0], group.hours, adviseWindow(group.hours, fmt, airAt)));
  }

  // Keep the parts that change something, at most three in all.
  const shown: (OutfitSegment & { wear: string })[] = [segments[0]!];
  for (const segment of segments.slice(1)) {
    if (shown.length >= 3) break;
    if (!sameItems(segment.items, shown[shown.length - 1]!.items)) shown.push(segment);
  }

  const first = shown[0]!;
  const next = shown[1];
  const headline = next
    ? `${capital(first.wear)} now, feels ${fmt.temp(first.feelsMax)}. ${next.label}: ${next.wear}, feels ${fmt.temp(next.feelsMax)}.`
    : `${capital(first.wear)}, feels ${fmt.temp(first.feelsMax)}, and that holds for the next hours.`;

  const items: OutfitItem[] = [];
  for (const segment of shown) for (const item of segment.items) if (!items.some((i) => i.id === item.id)) items.push(item);
  return { headline, items, segments: shown.map(({ wear: _wear, ...rest }) => rest) };
}
