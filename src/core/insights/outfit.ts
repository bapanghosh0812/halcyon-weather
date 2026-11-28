import { isSnow, isStorm } from '../weather/codes.ts';
import type { HourPoint } from '../weather/derive.ts';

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
}

export interface Outfit {
  headline: string;
  items: OutfitItem[];
}

const ITEM: Record<OutfitItemId, string> = {
  linen: 'Breathable linen',
  tee: 'T-shirt',
  overshirt: 'Light overshirt',
  knit: 'Fine knit',
  'light-jacket': 'Light jacket',
  coat: 'Warm coat',
  insulated: 'Insulated coat',
  thermal: 'Thermal base layer',
  scarf: 'Scarf',
  gloves: 'Gloves',
  umbrella: 'Umbrella',
  shell: 'Waterproof shell',
  windbreaker: 'Windproof layer',
  sunscreen: 'SPF 30+',
  sunglasses: 'Sunglasses',
  hat: 'Sun hat',
  boots: 'Waterproof boots',
  water: 'Water bottle',
  mask: 'N95 mask',
};

/**
 * Builds a wardrobe suggestion for a window of hours (typically the next 12).
 * Uses the *feels-like* temperature because that is what the body experiences.
 */
export function outfitFor(hours: HourPoint[], usAqi: number | null = null): Outfit {
  if (hours.length === 0) return { headline: 'Dress for comfort.', items: [] };

  const feels = hours.map((h) => h.feelsLike);
  const warmest = Math.max(...feels);
  const coolest = Math.min(...feels);
  const maxRain = Math.max(...hours.map((h) => h.precipProbability));
  const maxWind = Math.max(...hours.map((h) => h.windSpeed));
  const maxUv = Math.max(...hours.map((h) => h.uvIndex));
  const storm = hours.some((h) => isStorm(h.weatherCode));
  const snow = hours.some((h) => isSnow(h.weatherCode));
  const typical = (warmest + coolest) / 2;

  const ids: OutfitItemId[] = [];
  let base: string;

  if (typical >= 30) {
    ids.push('linen', 'water');
    base = 'Hot, so wear loose, breathable layers';
  } else if (typical >= 24) {
    ids.push('tee');
    base = 'Warm enough for short sleeves';
  } else if (typical >= 18) {
    ids.push('tee', 'overshirt');
    base = 'Mild, so a light layer over a tee is ideal';
  } else if (typical >= 12) {
    ids.push('knit', 'light-jacket');
    base = 'Cool enough for a light jacket';
  } else if (typical >= 5) {
    ids.push('coat', 'scarf');
    base = 'Chilly, so reach for a warm coat';
  } else if (typical >= -5) {
    ids.push('insulated', 'scarf', 'gloves');
    base = 'Cold, so wrap up properly';
  } else {
    ids.push('thermal', 'insulated', 'gloves', 'scarf');
    base = 'Freezing, so layer up from the skin out';
  }

  if (warmest - coolest >= 8 && !ids.includes('overshirt') && typical < 24) ids.push('overshirt');

  let extra = '';
  if (storm) {
    ids.push('shell');
    extra = ', and pack a waterproof';
  } else if (maxRain >= 50) {
    ids.push('umbrella');
    extra = ', and take an umbrella';
  } else if (maxRain >= 30) {
    ids.push('umbrella');
    extra = ', with a compact umbrella just in case';
  }
  if (snow) ids.push('boots');
  if (maxWind >= 30 && !storm) ids.push('windbreaker');
  if (maxUv >= 6) ids.push('sunscreen', 'sunglasses');
  else if (maxUv >= 3) ids.push('sunglasses');
  if (maxUv >= 8 && typical >= 22) ids.push('hat');
  if (usAqi !== null && usAqi > 150) ids.push('mask');

  const unique = [...new Set(ids)];
  return {
    headline: `${base}${extra}.`,
    items: unique.map((id) => ({ id, label: ITEM[id] })),
  };
}
