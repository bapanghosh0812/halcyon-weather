import { mix } from '@/core/astro/sky.ts';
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

/** What clouds and mist leave of the disc: whole in a clear sky, veiled between clouds, nothing under a closed deck. */
export function throughClouds(cloudCover: number, kind: ConditionKind): number {
  if (kind === 'clear') return 1;
  if (kind === 'partly') return 1 - Math.min(0.25, Math.max(0, cloudCover / 100 - 0.35));
  return kind === 'fog' ? 0.3 : 0;
}

/**
 * Where the sun stands right now, or after sunset the moon if it is up.
 * Null when neither can be seen: under closed clouds, or on a moonless night.
 */
export function bodyInSky(now: number, latitude: number, longitude: number, cloudCover: number, kind: ConditionKind): Body | null {
  const strength = throughClouds(cloudCover, kind);
  if (strength === 0) return null;
  // In the southern half of the world the way of the sun lies in the north, and east is on the right.
  const side = latitude < 0 ? -1 : 1;
  const place = (what: Body['kind'], altitude: number, hourAngle: number): Body => ({
    kind: what,
    x: Math.min(1, Math.max(0, 0.5 + (side * hourAngle) / 180)),
    height: Math.min(1, Math.max(0, altitude / HIGH)),
    strength,
  });
  const sun = sunAltitude(now, latitude, longitude);
  // Its upper edge, lifted by the air, is still seen a little below the horizon.
  if (sun > -0.8) return place('sun', sun, sunHourAngle(now, longitude));
  const moon = moonAltitude(now, latitude, longitude);
  return moon > 0 && sun < -3 ? place('moon', moon, moonHourAngle(now, longitude)) : null;
}

export interface SunLook {
  colour: string;
  /** How strong the rays of the photographed sun are, and the light it spreads over the sky around it. */
  burst: number;
  glow: number;
  /** 1 is a high sun; near the horizon and in haze its light spreads further. */
  size: number;
}

/** The light of the sun through the air: white and hard when it is high, wide and golden when it is low, a pale coin in haze. */
export function sunLook(altitude: number, strength: number, murk: number): SunLook {
  const low = 1 - Math.min(1, Math.max(0, altitude / 16));
  // Thick air takes the hardness out of the light: a low sun has no rays.
  const hard = Math.min(1, Math.max(0, (altitude - 8) / 20));
  const veiled = Math.max(low, murk * 0.7);
  const colour = veiled < 0.5 ? mix('#fffdf9', '#ffe2ae', veiled * 2) : mix('#ffe2ae', '#ffae66', veiled * 2 - 1);
  return {
    colour,
    burst: Math.max(0, strength ** 2 * (0.05 + 0.8 * hard) * Math.max(0, 1 - murk * 2)),
    glow: (0.72 + 0.28 * low) * strength * (1 - murk * 0.45),
    size: 1 + low * 0.3 + murk * 0.15,
  };
}
