/**
 * Town names for the rain map, as small files the build writes: one for each
 * 10° × 10° piece of the world (/map/<column>_<row>.json), biggest towns first.
 */

/** Names by language only where they differ from English. */
export type MapTown = [name: string, latitude: number, longitude: number, population: number, names?: Record<string, string>];

const CELL = 10;
const COLUMNS = 360 / CELL;

export const cellOf = (latitude: number, longitude: number): string =>
  `${(((Math.floor((longitude + 180) / CELL) % COLUMNS) + COLUMNS) % COLUMNS)}_${Math.max(0, Math.min(180 / CELL - 1, Math.floor((latitude + 90) / CELL)))}`;

/** The pieces a stretch of the map touches. */
export function cellsIn(south: number, west: number, north: number, east: number): string[] {
  const out = new Set<string>();
  for (let lat = Math.floor(south / CELL) * CELL; lat <= north; lat += CELL) for (let lon = Math.floor(west / CELL) * CELL; lon <= east; lon += CELL) out.add(cellOf(Math.max(-90, lat) + 0.01, lon + 0.01));
  return [...out];
}
