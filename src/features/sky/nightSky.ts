import { moonCoords } from '../../core/astro/moon.ts';
import { siderealTime, sunCoords, toDays } from '../../core/astro/sun.ts';

/**
 * Where things stand in the sky over a place, and where on the screen: the
 * same camera that took the photographs, turned to the south (to the north in
 * the southern half of the world), or towards the moon while it is up.
 */

const RAD = Math.PI / 180;

export interface Camera {
  /** Direction and height it looks at, in radians; direction from north over east. */
  azimuth: number;
  pitch: number;
  /** Points on the screen for one radian at its centre. */
  focal: number;
  /** The point of the screen it looks at. */
  x: number;
  y: number;
}

/** From its place among the stars to its place over the horizon. */
export function overHorizon(ra: number, dec: number, sidereal: number, latitude: number): { azimuth: number; altitude: number } {
  const hour = sidereal - ra;
  const sinAlt = Math.sin(latitude) * Math.sin(dec) + Math.cos(latitude) * Math.cos(dec) * Math.cos(hour);
  const azimuth = Math.atan2(-Math.sin(hour) * Math.cos(dec), Math.cos(latitude) * Math.sin(dec) - Math.sin(latitude) * Math.cos(dec) * Math.cos(hour));
  return { azimuth, altitude: Math.asin(Math.min(1, Math.max(-1, sinAlt))) };
}

/** The point of the screen where the camera sees a direction, or null behind it. */
export function project(camera: Camera, azimuth: number, altitude: number): { x: number; y: number } | null {
  const side = Math.cos(altitude) * Math.sin(azimuth - camera.azimuth);
  const ahead = Math.cos(altitude) * Math.cos(azimuth - camera.azimuth);
  const up = Math.sin(altitude);
  const depth = ahead * Math.cos(camera.pitch) + up * Math.sin(camera.pitch);
  if (depth < 0.1) return null;
  const rise = up * Math.cos(camera.pitch) - ahead * Math.sin(camera.pitch);
  return { x: camera.x + (side / depth) * camera.focal, y: camera.y - (rise / depth) * camera.focal };
}

/** Turns the camera until it sees a direction at the given point of the screen. */
export function aim(camera: Camera, azimuth: number, altitude: number, x: number, y: number): Camera {
  const turned = { ...camera, azimuth, pitch: Math.min(1.3, altitude) };
  for (let i = 0; i < 40; i++) {
    const seen = project(turned, azimuth, altitude);
    if (!seen) break;
    turned.azimuth += (seen.x - x) / turned.focal / Math.max(0.3, Math.cos(altitude));
    turned.pitch += (y - seen.y) / turned.focal;
  }
  return turned;
}

export interface MoonLook {
  azimuth: number;
  altitude: number;
  /** Radians its north pole is turned to the left of straight up. */
  tilt: number;
  /** From the disc's centre towards the sun: right, up, towards us. */
  light: readonly [number, number, number];
}

/** How the moon hangs in the sky of a place: its tilt, and from where the sun lights it. */
export function moonLook(unixSeconds: number, latitudeDeg: number, longitudeDeg: number): MoonLook {
  const d = toDays(unixSeconds * 1000);
  const latitude = latitudeDeg * RAD;
  const sidereal = siderealTime(d, -longitudeDeg * RAD);
  const moon = moonCoords(d);
  const sun = sunCoords(d);
  const place = overHorizon(moon.ra, moon.dec, sidereal, latitude);
  const hour = sidereal - moon.ra;
  // Angles on the disc are counted from celestial north to the left (east); `zenith` is where straight up is.
  const zenith = Math.atan2(Math.sin(hour), Math.tan(latitude) * Math.cos(moon.dec) - Math.sin(moon.dec) * Math.cos(hour));
  const bright = Math.atan2(Math.cos(sun.dec) * Math.sin(sun.ra - moon.ra), Math.sin(sun.dec) * Math.cos(moon.dec) - Math.cos(sun.dec) * Math.sin(moon.dec) * Math.cos(sun.ra - moon.ra));
  // The moon's axis stands nearly straight on the plane of the Earth's orbit.
  const axis = Math.atan2(-Math.sin(23.44 * RAD) * Math.cos(moon.ra), Math.sin(23.44 * RAD) * Math.sin(moon.dec) * Math.sin(moon.ra) + Math.cos(23.44 * RAD) * Math.cos(moon.dec));
  const apart = Math.acos(Math.sin(sun.dec) * Math.sin(moon.dec) + Math.cos(sun.dec) * Math.cos(moon.dec) * Math.cos(sun.ra - moon.ra));
  const angle = Math.atan2(149_598_000 * Math.sin(apart), moon.dist - 149_598_000 * Math.cos(apart));
  // On the screen left is minus, so an angle to the left points to minus its sine.
  const towards = bright - zenith;
  return {
    azimuth: place.azimuth,
    altitude: place.altitude,
    tilt: axis - zenith,
    light: [-Math.sin(angle) * Math.sin(towards), Math.sin(angle) * Math.cos(towards), Math.cos(angle)],
  };
}

export interface Star {
  ra: number;
  dec: number;
  magnitude: number;
  /** Blue light over red: below 1 orange, above 1 blue. */
  tint: number;
}

/** The six bytes of each star (see scripts/build-sky.py), brightest first. */
export function readStars(data: ArrayBuffer): Star[] {
  const view = new DataView(data);
  return Array.from({ length: Math.floor(data.byteLength / 6) }, (_, i) => ({
    ra: (view.getUint16(i * 6, true) / 65535) * 2 * Math.PI,
    dec: ((view.getUint16(i * 6 + 2, true) / 65535) * 180 - 90) * RAD,
    magnitude: view.getUint8(i * 6 + 4) / 28 - 1.5,
    tint: view.getUint8(i * 6 + 5) / 100,
  }));
}

/** The faintest star to be seen: twilight, moonlight and haze take the small ones first. */
export function faintest(sunAltitude: number, moonAltitudeDeg: number, illumination: number, haze: number): number {
  const twilight = sunAltitude > -5 ? -3 : sunAltitude > -17 ? -1 + ((-5 - sunAltitude) / 12) * 6.8 : 5.8;
  const moonlight = moonAltitudeDeg > 0 ? 2 * illumination * Math.min(1, moonAltitudeDeg / 25) : 0;
  return twilight - moonlight - haze * 2.5;
}

/** Sidereal time over a place, in radians. */
export const siderealAt = (unixSeconds: number, longitudeDeg: number) => siderealTime(toDays(unixSeconds * 1000), -longitudeDeg * RAD);
