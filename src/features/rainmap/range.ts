/** Kilometres in a mile. */
export const KM_PER_MILE = 1.609344;

/** How far the map looks: the ring at this distance fills most of the picture. */
export interface Range {
  km: number;
  /** "10 km", "6 mi". */
  label: string;
}

const CHOICES = { km: [10, 50, 200, 500], mi: [6, 30, 120, 300] } as const;
const ROUND = [1, 2, 5, 10, 25, 50, 100, 200, 500, 1000, 2000];
/** A ring takes this share of the shorter side of the map, from the middle outwards. */
const SHARE = 0.36;

export const unitKm = (miles: boolean) => (miles ? KM_PER_MILE : 1);

export const ranges = (miles: boolean, unit: string): Range[] => CHOICES[miles ? 'mi' : 'km'].map((n) => ({ km: n * unitKm(miles), label: `${n} ${unit}` }));

/** Kilometres in one screen pixel for street-map zoom levels, whose tiles are 512 pixels wide. */
export const kmPerPixelAt = (latitude: number, zoom: number): number => (40_075 * Math.cos((latitude * Math.PI) / 180)) / (512 * 2 ** zoom);

/** The zoom at which a ring of `km` around `latitude` fills a map of this size. */
export function zoomFor(km: number, latitude: number, width: number, height: number): number {
  const perPixel = km / (SHARE * Math.max(120, Math.min(width, height)));
  return Math.log2((40_075 * Math.cos((latitude * Math.PI) / 180)) / (512 * perPixel));
}

/** How far a view reaches: the distance whose ring would fill it. */
export const reachOf = (latitude: number, zoom: number, width: number, height: number): number => SHARE * Math.max(120, Math.min(width, height)) * kmPerPixelAt(latitude, zoom);

/** The round distances worth a ring in a view of this reach: two or three of them. */
export function ringsFor(reachKm: number, miles: boolean): number[] {
  return ROUND.filter((n) => {
    const km = n * unitKm(miles);
    return km >= reachKm * 0.24 && km <= reachKm * 2.7;
  });
}

/** A circle on the ground as a line of points [longitude, latitude]. */
export function circle(latitude: number, longitude: number, km: number, points = 180): [number, number][] {
  const rad = Math.PI / 180;
  const d = km / 6371;
  const lat = latitude * rad;
  return Array.from({ length: points + 1 }, (_, i) => {
    const turn = (i / points) * 2 * Math.PI;
    const y = Math.asin(Math.sin(lat) * Math.cos(d) + Math.cos(lat) * Math.sin(d) * Math.cos(turn));
    const x = Math.atan2(Math.sin(turn) * Math.sin(d) * Math.cos(lat), Math.cos(d) - Math.sin(lat) * Math.sin(y));
    return [longitude + x / rad, y / rad];
  });
}
