/**
 * Solar position and event times, after the NOAA / Meeus simplified
 * algorithms (accurate to about a minute, which is ample for a weather app).
 */

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2_440_588;
const J2000 = 2_451_545;
const OBLIQUITY = RAD * 23.4397;
const J0 = 0.0009;

const toJulian = (ms: number) => ms / DAY_MS - 0.5 + J1970;
const fromJulian = (j: number) => (j + 0.5 - J1970) * DAY_MS;
const toDays = (ms: number) => toJulian(ms) - J2000;

export const rightAscension = (l: number, b: number) =>
  Math.atan2(Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY), Math.cos(l));
export const declination = (l: number, b: number) =>
  Math.asin(Math.sin(b) * Math.cos(OBLIQUITY) + Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l));

const solarMeanAnomaly = (d: number) => RAD * (357.5291 + 0.98560028 * d);

function eclipticLongitude(m: number): number {
  const center = RAD * (1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m));
  const perihelion = RAD * 102.9372;
  return m + center + perihelion + Math.PI;
}

export function sunCoords(d: number) {
  const m = solarMeanAnomaly(d);
  const l = eclipticLongitude(m);
  return { dec: declination(l, 0), ra: rightAscension(l, 0) };
}

/** Local sidereal time in radians; `lw` is the west longitude in radians. */
export const siderealTime = (d: number, lw: number) => RAD * (280.16 + 360.9856235 * d) - lw;

export { toDays };

/** Sun altitude above the horizon in degrees (negative below it). */
export function sunAltitude(unixSeconds: number, latitude: number, longitude: number): number {
  const lw = RAD * -longitude;
  const phi = RAD * latitude;
  const d = toDays(unixSeconds * 1000);
  const c = sunCoords(d);
  const h = siderealTime(d, lw) - c.ra;
  return Math.asin(Math.sin(phi) * Math.sin(c.dec) + Math.cos(phi) * Math.cos(c.dec) * Math.cos(h)) / RAD;
}

/** How far the sun is past its highest point, in degrees: negative in the morning, positive in the afternoon. */
export function sunHourAngle(unixSeconds: number, longitude: number): number {
  const d = toDays(unixSeconds * 1000);
  return halfTurn((siderealTime(d, RAD * -longitude) - sunCoords(d).ra) / RAD);
}

/** Any angle in degrees as −180 to 180. */
export const halfTurn = (degrees: number): number => ((((degrees + 180) % 360) + 360) % 360) - 180;

/** Sun azimuth in degrees clockwise from north. */
export function sunAzimuth(unixSeconds: number, latitude: number, longitude: number): number {
  const lw = RAD * -longitude;
  const phi = RAD * latitude;
  const d = toDays(unixSeconds * 1000);
  const c = sunCoords(d);
  const h = siderealTime(d, lw) - c.ra;
  const az = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(phi) - Math.tan(c.dec) * Math.cos(phi));
  return ((az / RAD + 180) % 360 + 360) % 360;
}

export interface SunEvents {
  sunrise: number | null;
  sunset: number | null;
  solarNoon: number;
  /** Morning golden hour ends when the sun climbs past 6°. */
  goldenMorningEnd: number | null;
  /** Evening golden hour starts when the sun drops below 6°. */
  goldenEveningStart: number | null;
  /** Civil dawn / dusk (−6°): the edges of blue hour. */
  dawn: number | null;
  dusk: number | null;
  /** −4°: the boundary between golden and blue hour. */
  blueMorningEnd: number | null;
  blueEveningStart: number | null;
}

/**
 * Event times (Unix seconds) for the solar day nearest `unixSeconds`.
 * Pass a moment near local noon of the day of interest.
 */
export function sunEvents(unixSeconds: number, latitude: number, longitude: number): SunEvents {
  const lw = RAD * -longitude;
  const phi = RAD * latitude;
  const d = toDays(unixSeconds * 1000);
  const n = Math.round(d - J0 - lw / (2 * Math.PI));
  const ds = J0 + lw / (2 * Math.PI) + n;
  const m = solarMeanAnomaly(ds);
  const l = eclipticLongitude(m);
  const dec = declination(l, 0);
  const jNoon = J2000 + ds + 0.0053 * Math.sin(m) - 0.0069 * Math.sin(2 * l);

  const pair = (angle: number): [number | null, number | null] => {
    const cosW = (Math.sin(angle * RAD) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
    if (cosW < -1 || cosW > 1) return [null, null];
    const w = Math.acos(cosW);
    const a = J0 + (w + lw) / (2 * Math.PI) + n;
    const jSet = J2000 + a + 0.0053 * Math.sin(m) - 0.0069 * Math.sin(2 * l);
    const jRise = jNoon - (jSet - jNoon);
    return [Math.round(fromJulian(jRise) / 1000), Math.round(fromJulian(jSet) / 1000)];
  };

  const [sunrise, sunset] = pair(-0.833);
  const [goldenMorningEnd, goldenEveningStart] = pair(6);
  const [dawn, dusk] = pair(-6);
  const [blueMorningEnd, blueEveningStart] = pair(-4);

  return {
    sunrise,
    sunset,
    solarNoon: Math.round(fromJulian(jNoon) / 1000),
    goldenMorningEnd,
    goldenEveningStart,
    dawn,
    dusk,
    blueMorningEnd,
    blueEveningStart,
  };
}
