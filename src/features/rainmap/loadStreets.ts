import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { MapSetup, StreetMap } from './streetMap.ts';

/** The street map (vector tiles made from OpenStreetMap, free and without a key) by OpenFreeMap. */
export const STREETS = 'https://tiles.openfreemap.org/planet';
export { workerUrl };

/** Whether this device and connection can show the street map; if not, the simple map takes its place. */
export function canShowStreets(): boolean {
  const { onLine, connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (!onLine || connection?.saveData) return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
}

/** The library and the map, fetched once, while the sheet is still sliding in. */
let library: Promise<{ createStreetMap: (setup: MapSetup) => StreetMap }> | null = null;
export const fetchStreets = () => {
  if (!library) {
    // Asked for beside the library, not after it: the browser keeps them for the moment the map wants them.
    for (const url of [workerUrl, STREETS]) void fetch(url).then((r) => r.arrayBuffer()).catch(() => undefined);
  }
  library ??= import('./streetMap.ts').catch((error: unknown) => {
    library = null;
    throw error;
  });
  return library;
};
