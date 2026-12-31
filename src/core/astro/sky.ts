import type { ConditionKind } from '../weather/codes.ts';

/**
 * Derives the backdrop gradient from the *physical* sun altitude at the
 * location, then weathers it with cloud cover and precipitation. Colours are
 * blended in OKLab so twilight transitions stay luminous instead of muddy.
 */

type Rgb = [number, number, number];
type Lab = [number, number, number];

const hexToRgb = (hex: string): Rgb => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

const toLinear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v: number) => {
  const c = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, c)) * 255);
};

function rgbToOklab([r, g, b]: Rgb): Lab {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToRgb([L, a, b]: Lab): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

export function mix(hexA: string, hexB: string, t: number): string {
  const a = rgbToOklab(hexToRgb(hexA));
  const b = rgbToOklab(hexToRgb(hexB));
  const k = Math.min(1, Math.max(0, t));
  const [r, g, bl] = oklabToRgb([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

/**
 * The brightest the sky may get behind the Night theme's light words (OKLab
 * lightness): outdoors, in the sun, small text needs the contrast. Colours keep
 * their hue and only sink; those below the knee stay as they are.
 */
const NIGHT_CEILING = { top: 0.36, mid: 0.39, horizon: 0.43 };

export function deepen(hex: string, ceiling: number): string {
  const [L, a, b] = rgbToOklab(hexToRgb(hex));
  const knee = ceiling * 0.75;
  if (L <= knee) return hex;
  const room = ceiling - knee;
  const lightness = knee + room * Math.tanh((L - knee) / room);
  // A darker colour holds less of its tint before it leaves the screen's range.
  const tint = Math.min(1, 0.45 + 0.55 * (lightness / L));
  const [r, g, bl] = oklabToRgb([lightness, a * tint, b * tint]);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

interface Stop {
  altitude: number;
  top: string;
  mid: string;
  horizon: string;
  glow: string;
}

/** Hand-tuned keyframes by sun altitude (degrees). */
const STOPS: Stop[] = [
  { altitude: -90, top: '#03071a', mid: '#070e2a', horizon: '#0f1a3d', glow: '#9fb3ff' },
  { altitude: -18, top: '#050b22', mid: '#0a1536', horizon: '#15234d', glow: '#a9b8ff' },
  { altitude: -12, top: '#071029', mid: '#12204a', horizon: '#27315f', glow: '#b9b5f2' },
  { altitude: -6, top: '#0d1a45', mid: '#2e3a74', horizon: '#6e5a86', glow: '#e7a9b8' },
  { altitude: -2, top: '#1a2a62', mid: '#5c5389', horizon: '#d98a7a', glow: '#ffb38a' },
  { altitude: 2, top: '#2a4688', mid: '#a7798c', horizon: '#f1b07f', glow: '#ffd29a' },
  { altitude: 8, top: '#2a58a6', mid: '#6f94cf', horizon: '#e2c3a6', glow: '#ffe2b5' },
  { altitude: 20, top: '#1d58ae', mid: '#4b86cf', horizon: '#93bde6', glow: '#fff0d4' },
  { altitude: 50, top: '#164f9f', mid: '#3e7cc7', horizon: '#86b4e2', glow: '#fff6e4' },
  { altitude: 90, top: '#134a98', mid: '#3a77c2', horizon: '#80afdf', glow: '#fff8ea' },
];

/** Day theme: the same sky, painted in pale, luminous tones for dark text. */
const DAY_STOPS: Stop[] = [
  { altitude: -90, top: '#c3cbe4', mid: '#d8dcee', horizon: '#e9e7f1', glow: '#ffffff' },
  { altitude: -12, top: '#c5cce6', mid: '#dcdcee', horizon: '#eee6ef', glow: '#fff4f6' },
  { altitude: -6, top: '#c2cbe8', mid: '#e1d8ea', horizon: '#f5ddd5', glow: '#ffe3d6' },
  { altitude: -2, top: '#bccbec', mid: '#ead6db', horizon: '#fadfca', glow: '#ffe2c4' },
  { altitude: 2, top: '#b4cbee', mid: '#ecdcd6', horizon: '#fde6c9', glow: '#fff0d6' },
  { altitude: 8, top: '#a6c6ef', mid: '#d2e2f3', horizon: '#f7ecdc', glow: '#fff6e6' },
  { altitude: 20, top: '#98c1f0', mid: '#cbe0f6', horizon: '#eef4fa', glow: '#ffffff' },
  { altitude: 50, top: '#8fbdf0', mid: '#c6def7', horizon: '#edf5fc', glow: '#ffffff' },
  { altitude: 90, top: '#8bbaef', mid: '#c3dcf7', horizon: '#ecf4fc', glow: '#ffffff' },
];

export type SkyTheme = 'day' | 'night';

export interface SkyPalette {
  top: string;
  mid: string;
  horizon: string;
  glow: string;
  /** Opacity of the sun/moon glow 0–1. */
  glowStrength: number;
  /** Star field visibility 0–1. */
  stars: number;
  /** Fog / haze veil 0–1. */
  haze: number;
  /** Sun position mapped to the viewport, used for the glow origin. */
  glowX: number;
  glowY: number;
  isNight: boolean;
}

export interface SkyInput {
  sunAltitude: number;
  sunAzimuth: number;
  cloudCover: number;
  kind: ConditionKind;
  moonIllumination: number;
  theme?: SkyTheme;
}

export function computeSky({ sunAltitude, sunAzimuth, cloudCover, kind, moonIllumination, theme = 'night' }: SkyInput): SkyPalette {
  const day = theme === 'day';
  const stops = day ? DAY_STOPS : STOPS;
  const alt = Math.max(-90, Math.min(90, sunAltitude));
  let upper = stops.findIndex((s) => s.altitude >= alt);
  if (upper <= 0) upper = 1;
  const a = stops[upper - 1] as Stop;
  const b = stops[upper] as Stop;
  const t = (alt - a.altitude) / (b.altitude - a.altitude || 1);

  let top = mix(a.top, b.top, t);
  let mid = mix(a.mid, b.mid, t);
  let horizon = mix(a.horizon, b.horizon, t);
  const glow = mix(a.glow, b.glow, t);

  const night = alt < -6;
  const daylight = Math.min(1, Math.max(0, (alt + 6) / 14));

  // Overcast skies drift toward slate; storms and heavy rain darken further.
  const cloud = Math.min(1, Math.max(0, cloudCover / 100));
  const wetness = kind === 'storm' ? 0.85 : kind === 'heavy-rain' ? 0.7 : kind === 'rain' || kind === 'sleet' ? 0.55 : kind === 'drizzle' ? 0.4 : 0;
  const overcast = Math.max(cloud * 0.62, wetness);
  if (overcast > 0) {
    const slateTop = day ? '#b6bfcd' : night ? '#0b0f1c' : mix('#2d3a52', '#46546d', daylight);
    const slateMid = day ? '#d1d7e0' : night ? '#141a2b' : mix('#3e4b63', '#6c7a91', daylight);
    const slateHorizon = day ? '#e7eaef' : night ? '#1e2538' : mix('#55617a', '#9aa6b8', daylight);
    top = mix(top, slateTop, overcast);
    mid = mix(mid, slateMid, overcast);
    horizon = mix(horizon, slateHorizon, overcast);
  }
  if (kind === 'storm') {
    top = mix(top, day ? '#8d97a8' : '#0c0f1e', 0.45);
    mid = mix(mid, day ? '#aab2c1' : '#1d2236', 0.35);
  }
  if (kind === 'snow') {
    mid = mix(mid, day ? '#e3e8ef' : night ? '#26304a' : '#b7c3d4', 0.35);
    horizon = mix(horizon, day ? '#f2f4f7' : night ? '#36415e' : '#dfe6ee', 0.45);
  }
  // A veil brightens what is behind the words too, so the Night theme gets a thin one.
  const haze = (kind === 'fog' ? 0.75 : Math.max(0, wetness - 0.3) * 0.5) * (day ? 1 : 0.15);
  if (kind === 'fog') {
    mid = mix(mid, day ? '#dfe3e8' : night ? '#2a3046' : '#a9b2bf', 0.55);
    horizon = mix(horizon, day ? '#eef0f2' : night ? '#3a4057' : '#cfd5dc', 0.65);
  }

  if (!day) {
    top = deepen(top, NIGHT_CEILING.top);
    mid = deepen(mid, NIGHT_CEILING.mid);
    horizon = deepen(horizon, NIGHT_CEILING.horizon);
  }

  const stars = day ? 0 : Math.min(1, Math.max(0, (-alt - 5) / 10)) * (1 - cloud) ** 1.4 * (kind === 'fog' ? 0.2 : 1);
  const glowStrength = day
    ? (night ? 0.25 : 0.55) * (1 - overcast * 0.7)
    : night
      ? 0.18 + 0.42 * moonIllumination * (1 - cloud * 0.8)
      : 0.12 + 0.3 * (1 - overcast) * Math.min(1, Math.max(0, (alt + 4) / 10));

  // Azimuth east→west sweeps the glow across the screen; altitude sets its height.
  const normalisedAz = ((sunAzimuth - 90 + 360) % 360) / 180;
  const glowX = night ? 0.72 : Math.min(0.92, Math.max(0.08, normalisedAz));
  const glowY = night ? 0.12 : Math.min(0.62, Math.max(0.04, 0.62 - (Math.max(0, alt) / 60) * 0.58));

  return { top, mid, horizon, glow, glowStrength: Math.min(1, glowStrength), stars, haze, glowX, glowY, isNight: night };
}
