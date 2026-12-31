import type { Dict } from '../../i18n/en.ts';
import { t } from '../../i18n/active.ts';
import { declination, halfTurn, rightAscension, siderealTime, sunCoords, toDays } from './sun.ts';

const RAD = Math.PI / 180;

/** Where the moon stands among the stars (radians) and how far away it is (kilometres). */
export function moonCoords(d: number) {
  const l = RAD * (218.316 + 13.176396 * d);
  const m = RAD * (134.963 + 13.064993 * d);
  const f = RAD * (93.272 + 13.22935 * d);
  const lon = l + RAD * 6.289 * Math.sin(m);
  const lat = RAD * 5.128 * Math.sin(f);
  const dist = 385_001 - 20_905 * Math.cos(m);
  return { ra: rightAscension(lon, lat), dec: declination(lon, lat), dist };
}

export interface MoonState {
  /** 0 = new, 0.25 = first quarter, 0.5 = full, 0.75 = last quarter. */
  phase: number;
  /** Illuminated fraction 0–1. */
  illumination: number;
  name: string;
  waxing: boolean;
}

type PhaseKey = keyof Dict['moon'];

const PHASE_NAMES: [number, PhaseKey][] = [
  [0.0339, 'new'],
  [0.216, 'waxingCrescent'],
  [0.284, 'firstQuarter'],
  [0.466, 'waxingGibbous'],
  [0.534, 'full'],
  [0.716, 'waningGibbous'],
  [0.784, 'lastQuarter'],
  [0.966, 'waningCrescent'],
  [1.01, 'new'],
];

export function moonState(unixSeconds: number): MoonState {
  const d = toDays(unixSeconds * 1000);
  const s = sunCoords(d);
  const m = moonCoords(d);
  const sunDist = 149_598_000;

  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(sunDist * Math.sin(phi), m.dist - sunDist * Math.cos(phi));
  const angle = Math.atan2(
    Math.cos(s.dec) * Math.sin(s.ra - m.ra),
    Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra),
  );

  const illumination = (1 + Math.cos(inc)) / 2;
  const phase = 0.5 + (0.5 * inc * (angle < 0 ? -1 : 1)) / Math.PI;
  const name = t().moon[PHASE_NAMES.find(([limit]) => phase < limit)?.[1] ?? 'new'];
  return { phase, illumination, name, waxing: phase < 0.5 };
}

/** The next moment (Unix seconds) at which the moon reaches the target phase. */
export function nextPhase(fromUnixSeconds: number, target: 0 | 0.5): number {
  const step = 3 * 3600;
  let previous = moonState(fromUnixSeconds).phase;
  for (let t = fromUnixSeconds + step; t < fromUnixSeconds + 32 * 86_400; t += step) {
    const current = moonState(t).phase;
    const crossed = target === 0 ? current < previous : previous < 0.5 && current >= 0.5;
    if (crossed) return t;
    previous = current;
  }
  return fromUnixSeconds + 29.53 * 86_400;
}

/**
 * Moon altitude above the horizon in degrees (negative below it), good to
 * about a degree: enough to tell whether moonlight is washing out the sky.
 */
export function moonAltitude(unixSeconds: number, latitude: number, longitude: number): number {
  const lw = RAD * -longitude;
  const phi = RAD * latitude;
  const d = toDays(unixSeconds * 1000);
  const m = moonCoords(d);
  const h = siderealTime(d, lw) - m.ra;
  return Math.asin(Math.sin(phi) * Math.sin(m.dec) + Math.cos(phi) * Math.cos(m.dec) * Math.cos(h)) / RAD;
}

/** How far the moon is past its highest point, in degrees: negative while it climbs, positive while it sinks. */
export function moonHourAngle(unixSeconds: number, longitude: number): number {
  const d = toDays(unixSeconds * 1000);
  return halfTurn((siderealTime(d, RAD * -longitude) - moonCoords(d).ra) / RAD);
}
