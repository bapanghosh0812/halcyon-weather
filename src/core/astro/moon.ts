import { declination, rightAscension, siderealTime, sunCoords, toDays } from './sun.ts';

const RAD = Math.PI / 180;

function moonCoords(d: number) {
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

const PHASE_NAMES: [number, string][] = [
  [0.0339, 'New moon'],
  [0.216, 'Waxing crescent'],
  [0.284, 'First quarter'],
  [0.466, 'Waxing gibbous'],
  [0.534, 'Full moon'],
  [0.716, 'Waning gibbous'],
  [0.784, 'Last quarter'],
  [0.966, 'Waning crescent'],
  [1.01, 'New moon'],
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
  const name = PHASE_NAMES.find(([limit]) => phase < limit)?.[1] ?? 'New moon';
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
