import type { MapSetup, StreetMap } from './streetMap.ts';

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
  library ??= import('./streetMap.ts').catch((error: unknown) => {
    library = null;
    throw error;
  });
  return library;
};
