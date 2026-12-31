import { moonAltitude, moonHourAngle } from '@/core/astro/moon.ts';
import { sunAltitude, sunHourAngle } from '@/core/astro/sun.ts';
import type { ConditionKind } from '@/core/weather/codes.ts';

/** The sun or the moon as it stands in the sky behind the hero. */
export interface Body {
  kind: 'sun' | 'moon';
  /** 0 in the east, 0.5 at its highest, 1 in the west. */
  x: number;
  /** 0 on the horizon, 1 high up. */
  height: number;
  /** How much of it the clouds let through, 0 to 1. */
  strength: number;
}

/** Above this altitude the sun or moon stands as high as the picture goes. */
const HIGH = 65;

/**
 * The share of the sky to paint with clouds, 0 to 1. The measured cover
 * decides, within what the condition on screen says: under the word "Sunny"
 * there is never a closed deck, and rain never falls from a blue sky.
 * `spotless` is a sky reported without any cloud.
 */
export function paintedCover(cloudCover: number, kind: ConditionKind, spotless = false): number {
  const cover = Math.min(1, Math.max(0, cloudCover / 100));
  if (spotless) return 0;
  if (kind === 'clear') return Math.min(cover, 0.3);
  if (kind === 'partly') return Math.min(0.6, Math.max(0.35, cover));
  return Math.max(cover, kind === 'cloudy' ? 0.8 : 0.88);
}

/** What clouds and mist leave of the disc: whole in a clear sky, veiled between clouds, nothing under a closed deck. */
export function throughClouds(cloudCover: number, kind: ConditionKind): number {
  if (kind === 'clear') return 1;
  if (kind === 'partly') return 1 - Math.max(0, paintedCover(cloudCover, kind) - 0.35);
  return kind === 'fog' ? 0.3 : 0;
}

/**
 * Where the sun stands right now, or after sunset the moon if it is up.
 * Null when neither can be seen: under closed clouds, or on a moonless night.
 */
export function bodyInSky(now: number, latitude: number, longitude: number, cloudCover: number, kind: ConditionKind): Body | null {
  const strength = throughClouds(cloudCover, kind);
  if (strength === 0) return null;
  const place = (what: Body['kind'], altitude: number, hourAngle: number): Body => ({
    kind: what,
    x: Math.min(1, Math.max(0, 0.5 + hourAngle / 180)),
    height: Math.min(1, Math.max(0, altitude / HIGH)),
    strength,
  });
  const sun = sunAltitude(now, latitude, longitude);
  // Its upper edge, lifted by the air, is still seen a little below the horizon.
  if (sun > -0.8) return place('sun', sun, sunHourAngle(now, longitude));
  const moon = moonAltitude(now, latitude, longitude);
  return moon > 0 && sun < -3 ? place('moon', moon, moonHourAngle(now, longitude)) : null;
}
