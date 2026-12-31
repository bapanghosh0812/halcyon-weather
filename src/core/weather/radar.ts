import { array, integer, object, safeParse, string } from '@shared/schema.ts';
import { getJson } from '../lib/http.ts';

/**
 * Measured rain for the rain map: weather radar where there is one
 * (RainViewer, about 150 countries, a picture every 10 minutes), and elsewhere
 * the rain EUMETSAT's satellites see (Africa, the Middle East and around, every
 * 10 to 15 minutes). Both are map tiles the phone loads by itself.
 */

const RADAR_INDEX = 'https://api.rainviewer.com/public/weather-maps.json';
const SATELLITE = 'https://view.eumetsat.int/geoserver/wms';
/** Radar pictures exist up to this zoom; closer in they are enlarged. */
export const RADAR_MAX_ZOOM = 7;
/** Satellite rain is seen in cells of a few kilometres, so finer tiles add nothing. */
export const SATELLITE_MAX_ZOOM = 6;

export interface RainFrame {
  /** Unix seconds. */
  time: number;
  kind: 'radar' | 'satellite';
  maxZoom: number;
  tile: (z: number, x: number, y: number) => string;
}

const indexSchema = object({
  host: string({ min: 8, max: 120 }),
  radar: object({ past: array(object({ time: integer({ min: 0 }), path: string({ min: 2, max: 80 }) }), { max: 60 }) }),
});

const RADAR_HOST = 'https://tilecache.rainviewer.com';

/** The last two hours of radar pictures, oldest first; empty when the service cannot be read. */
export async function fetchRadarFrames(signal?: AbortSignal): Promise<RainFrame[]> {
  const json = await getJson(RADAR_INDEX, { timeoutMs: 9000, ...(signal ? { signal } : {}) }).catch(() => null);
  const parsed = safeParse(indexSchema, json);
  if (!parsed.ok) return [];
  return parsed.value.radar.past
    .filter((f) => /^\/v2\/radar\/[\w/-]+$/.test(f.path))
    .sort((a, b) => a.time - b.time)
    .map((f) => ({ time: f.time, kind: 'radar' as const, maxZoom: RADAR_MAX_ZOOM, tile: (z, x, y) => `${RADAR_HOST}${f.path}/256/${z}/${x}/${y}/2/1_1.png` }));
}

const HALF_WORLD = 20_037_508.342789244;

/** The satellite that sees a longitude best, and how often it reports. */
function satelliteFor(latitude: number, longitude: number): { layer: string; every: number; delay: number } | null {
  if (Math.abs(latitude) > 62) return null;
  if (longitude >= -60 && longitude <= 48) return { layer: 'mtg_fd:h40b', every: 600, delay: 1800 };
  if (longitude > 48 && longitude <= 118) return { layer: 'msg_iodc:h63', every: 900, delay: 2100 };
  return null;
}

/** Two hours of satellite rain, oldest first; empty where no satellite of theirs looks. */
export function satelliteFrames(latitude: number, longitude: number, now = Date.now() / 1000): RainFrame[] {
  const source = satelliteFor(latitude, longitude);
  if (!source) return [];
  const last = Math.floor((now - source.delay) / source.every) * source.every;
  const count = Math.round(7200 / source.every);
  return Array.from({ length: count + 1 }, (_, i) => {
    const time = last - (count - i) * source.every;
    const at = new Date(time * 1000).toISOString().replace('.000', '');
    return {
      time,
      kind: 'satellite' as const,
      maxZoom: SATELLITE_MAX_ZOOM,
      tile: (z: number, x: number, y: number) => {
        const size = (2 * HALF_WORLD) / 2 ** z;
        const west = -HALF_WORLD + x * size;
        const north = HALF_WORLD - y * size;
        const params = new URLSearchParams({
          service: 'WMS',
          version: '1.3.0',
          request: 'GetMap',
          layers: source.layer,
          styles: '',
          crs: 'EPSG:3857',
          bbox: [west, north - size, west + size, north].map((v) => v.toFixed(2)).join(','),
          width: '256',
          height: '256',
          format: 'image/png',
          transparent: 'true',
          time: at,
        });
        return `${SATELLITE}?${params}`;
      },
    };
  });
}

/** Loads a tile so its pixels can be read; null when it cannot be had. */
export function loadTile(url: string, signal?: AbortSignal): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(null);
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    signal?.addEventListener('abort', () => {
      image.onload = image.onerror = null;
      image.src = '';
      resolve(null);
    });
    image.src = url;
  });
}

/** How opaque a tile is at a spot (0 to 255); null when it cannot be read. */
async function opacityAt(tile: (z: number, x: number, y: number) => string, zoom: number, latitude: number, longitude: number, reach = 0, signal?: AbortSignal): Promise<number | null> {
  const n = 2 ** zoom;
  const x = (((longitude + 180) / 360) * n + n) % n;
  const rad = (Math.max(-85, Math.min(85, latitude)) * Math.PI) / 180;
  const y = ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * n;
  const image = await loadTile(tile(zoom, Math.floor(x), Math.floor(y)), signal);
  if (!image) return null;
  const size = 1 + reach * 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, reach - Math.floor((x % 1) * image.width), reach - Math.floor((y % 1) * image.height));
  try {
    const { data } = ctx.getImageData(0, 0, size, size);
    let most = 0;
    for (let i = 3; i < data.length; i += 4) most = Math.max(most, data[i] as number);
    return most;
  } catch {
    return null;
  }
}

const COVERAGE_ZOOM = 5;

/** Whether a weather radar sees this spot; null when it cannot be found out. */
export async function radarSees(latitude: number, longitude: number, signal?: AbortSignal): Promise<boolean | null> {
  // The picture is opaque where no radar reaches and clear where one does.
  const opacity = await opacityAt((z, x, y) => `${RADAR_HOST}/v2/coverage/0/256/${z}/${x}/${y}/0/0_0.png`, COVERAGE_ZOOM, latitude, longitude, 0, signal);
  return opacity === null ? null : opacity < 128;
}

/** Whether a picture shows rain over a place, or right beside it (about 2 km); null when it cannot be read. */
export async function rainOver(frame: RainFrame, latitude: number, longitude: number, signal?: AbortSignal): Promise<boolean | null> {
  const opacity = await opacityAt(frame.tile, frame.maxZoom, latitude, longitude, 1, signal);
  return opacity === null ? null : opacity > 40;
}

/** The measured pictures for a place: radar where it reaches, satellite elsewhere, or none. */
export async function fetchRainFrames(latitude: number, longitude: number, signal?: AbortSignal): Promise<RainFrame[]> {
  const [seen, radar] = await Promise.all([radarSees(latitude, longitude, signal), fetchRadarFrames(signal)]);
  if (radar.length && seen !== false) return radar;
  return satelliteFrames(latitude, longitude);
}
