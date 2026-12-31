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
  /** Cloud pictures: 'cloud' is EUMETSAT's grey infrared, 'gibs' NASA's coloured one. */
  kind: 'radar' | 'satellite' | 'cloud' | 'gibs';
  maxZoom: number;
  /** Pixels per side of its pictures. */
  size: number;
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
    .map((f) => ({ time: f.time, kind: 'radar' as const, maxZoom: RADAR_MAX_ZOOM, size: 512, tile: (z, x, y) => `${RADAR_HOST}${f.path}/512/${z}/${x}/${y}/2/1_1.png` }));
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
/** A tile of one of EUMETSAT's layers at one moment. */
const wms = (layer: string, time: number) => (z: number, x: number, y: number) => {
  const size = (2 * HALF_WORLD) / 2 ** z;
  const west = -HALF_WORLD + x * size;
  const north = HALF_WORLD - y * size;
  const params = new URLSearchParams({
    service: 'WMS',
    version: '1.3.0',
    request: 'GetMap',
    layers: layer,
    styles: '',
    crs: 'EPSG:3857',
    bbox: [west, north - size, west + size, north].map((v) => v.toFixed(2)).join(','),
    width: '256',
    height: '256',
    format: 'image/png',
    transparent: 'true',
    time: new Date(time * 1000).toISOString().replace('.000', ''),
  });
  return `${SATELLITE}?${params}`;
};

/** Which satellite sees the clouds here, how often it looks and how long its picture takes to appear. */
function cloudSource(latitude: number, longitude: number): { layer: string; gibs: boolean; every: number; delay: number } {
  const eumetsat = (layer: string, every = 900, delay = 1800) => ({ layer, gibs: false, every, delay });
  const nasa = (name: string) => ({ layer: `${name}_Band13_Clean_Infrared`, gibs: true, every: 600, delay: 2400 });
  if (Math.abs(latitude) > 68) return eumetsat('mumi:worldcloudmap_ir108', 10_800, 14_400);
  if (longitude >= -37 && longitude <= 22) return eumetsat('msg_fes:ir108');
  if (longitude > 22 && longitude <= 100) return eumetsat('msg_iodc:ir108');
  if (longitude > 100 || longitude < -170) return nasa('Himawari_AHI');
  return nasa(longitude < -106 ? 'GOES-West_ABI' : 'GOES-East_ABI');
}

/** The cloud picture of a moment, or the newest there is if that one is not out yet. */
export function cloudFrame(latitude: number, longitude: number, time: number, now = Date.now() / 1000): RainFrame {
  const { layer, gibs, every, delay } = cloudSource(latitude, longitude);
  const at = Math.floor(Math.min(time, now - delay) / every) * every;
  const stamp = new Date(at * 1000).toISOString().replace('.000', '');
  return {
    time: at,
    kind: gibs ? 'gibs' : 'cloud',
    maxZoom: 5,
    size: 256,
    tile: gibs ? (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${layer}/default/${stamp}/GoogleMapsCompatible_Level6/${z}/${y}/${x}.png` : wms(layer, at),
  };
}

export function satelliteFrames(latitude: number, longitude: number, now = Date.now() / 1000): RainFrame[] {
  const source = satelliteFor(latitude, longitude);
  if (!source) return [];
  const last = Math.floor((now - source.delay) / source.every) * source.every;
  const count = Math.round(7200 / source.every);
  return Array.from({ length: count + 1 }, (_, i) => {
    const time = last - (count - i) * source.every;
    return {
      time,
      kind: 'satellite' as const,
      maxZoom: SATELLITE_MAX_ZOOM,
      size: 256,
      tile: wms(source.layer, time),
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

/* ---------------- Reading rain out of the pictures ---------------- */

/**
 * How hard it rains, in one byte: 0 is dry, and every step above is one dBZ, the
 * radar's own unit, starting at −10. The top bit marks snow.
 */
export const SNOW_BIT = 128;
const DRY_DBZ = -11;
export const codeOf = (dbz: number): number => Math.max(0, Math.min(127, Math.round(dbz - DRY_DBZ)));
/** Marshall and Palmer's rule between what a radar sees and what falls: Z = 200 × R^1.6. */
export const dbzOf = (mm: number): number => (mm > 0 ? 23.01 + 16 * Math.log10(mm) : DRY_DBZ);
/** Millimetres an hour for a code; 0 where it is dry. */
export const mmOf = (code: number): number => ((code & 127) === 0 ? 0 : 10 ** (((code & 127) + DRY_DBZ - 23.01) / 16));

type Colour = [red: number, green: number, blue: number, alpha: number];
/** RainViewer's published "Universal Blue" scale: a colour for every dBZ, evenly blended between these. */
const RAIN_SCALE: [dbz: number, colour: Colour][] = [
  [-10, [99, 97, 89, 20]],
  [5, [146, 136, 113, 100]],
  [10, [206, 192, 135, 150]],
  [14, [222, 208, 151, 190]],
  [15, [136, 221, 238, 255]],
  [20, [0, 163, 224, 255]],
  [25, [0, 119, 170, 255]],
  [30, [0, 85, 136, 255]],
  [34, [0, 71, 104, 255]],
  [35, [255, 238, 0, 255]],
  [40, [255, 170, 0, 255]],
  [44, [255, 129, 0, 255]],
  [45, [255, 68, 0, 255]],
  [50, [193, 0, 0, 255]],
  [54, [93, 0, 0, 255]],
  [55, [255, 170, 255, 255]],
  [64, [255, 78, 255, 255]],
  [65, [255, 255, 255, 255]],
];
const SNOW_SCALE: [dbz: number, colour: Colour][] = [
  [-9, [206, 255, 255, 12]],
  [10, [191, 255, 255, 255]],
  [25, [95, 159, 255, 255]],
  [40, [47, 111, 255, 255]],
  [55, [0, 63, 255, 255]],
  [74, [0, 2, 255, 255]],
];

const palette = [RAIN_SCALE, SNOW_SCALE].flatMap((scale, snow) =>
  scale.slice(0, -1).flatMap(([from, a], i) => {
    const [to, b] = scale[i + 1] as [number, Colour];
    return Array.from({ length: to - from + (i === scale.length - 2 ? 1 : 0) }, (_, k) => ({
      code: codeOf(from + k) | (snow ? SNOW_BIT : 0),
      colour: a.map((v, c) => v + (((b[c] as number) - v) * k) / (to - from)) as Colour,
    }));
  }),
);

/** The code of a radar picture's colour: the nearest one on its scale, as some browsers blur colours a little. */
export function radarCode(r: number, g: number, b: number, a: number): number {
  if (a < 10) return 0;
  let best = 0;
  let least = Infinity;
  for (const { code, colour } of palette) {
    const off = (r - colour[0]) ** 2 + (g - colour[1]) ** 2 + (b - colour[2]) ** 2 + (a - colour[3]) ** 2;
    if (off < least) {
      least = off;
      best = code;
    }
  }
  return best;
}

/** EUMETSAT's legend for these pictures, from pale yellow to dark blue: brightness → mm per hour. */
const BRIGHTNESS: [number, number][] = [
  [249, 0.1],
  [233, 0.15],
  [216, 1],
  [197, 2],
  [179, 3],
  [164, 5],
  [149, 7],
  [132, 10],
  [116, 15],
  [101, 20],
  [84, 30],
  [45, 50],
];
export function satelliteRain(brightness: number): number {
  for (let i = 0; i < BRIGHTNESS.length - 1; i++) {
    const [b0, m0] = BRIGHTNESS[i] as [number, number];
    const [b1, m1] = BRIGHTNESS[i + 1] as [number, number];
    if (brightness >= b1) return m0 + ((m1 - m0) * (b0 - Math.min(b0, brightness))) / (b0 - b1);
  }
  return 50;
}
const satelliteCode = (r: number, g: number, b: number, a: number): number => (a < 60 ? 0 : codeOf(dbzOf(satelliteRain(0.299 * r + 0.587 * g + 0.114 * b))));

/** Colours met before: a picture has a few hundred, over a quarter of a million pixels. */
/** The thickest cloud's code; three of these steps make one of the map's strengths. */
export const CLOUD_CODE = 84;
const ramp = (value: number, from: number, to: number) => Math.round(CLOUD_CODE * Math.max(0, Math.min(1, (value - from) / (to - from))));
/** Infrared: the colder a cloud top, the brighter it is drawn. Warm ground stays clear. */
const cloudCode = (r: number, g: number, b: number, a: number): number => (a < 60 ? 0 : ramp(0.299 * r + 0.587 * g + 0.114 * b, 70, 200));
/** NASA paints the coldest tops in colour: those are thick cloud. */
const gibsCode = (r: number, g: number, b: number, a: number): number => (a < 60 ? 0 : Math.max(r, g, b) - Math.min(r, g, b) > 45 ? CLOUD_CODE : ramp(r, 135, 210));

const READ = { radar: radarCode, satellite: satelliteCode, cloud: cloudCode, gibs: gibsCode };
const known = { radar: new Map<number, number>(), satellite: new Map<number, number>(), cloud: new Map<number, number>(), gibs: new Map<number, number>() };

let reader: CanvasRenderingContext2D | null = null;
/** The rain in a picture, one code per pixel; null when it cannot be read. */
export function readTile(image: HTMLImageElement, kind: RainFrame['kind']): Uint8Array | null {
  const { width, height } = image;
  reader ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!reader || !width || !height) return null;
  if (reader.canvas.width !== width || reader.canvas.height !== height) {
    reader.canvas.width = width;
    reader.canvas.height = height;
  }
  reader.clearRect(0, 0, width, height);
  reader.drawImage(image, 0, 0);
  let pixels: Uint32Array;
  try {
    pixels = new Uint32Array(reader.getImageData(0, 0, width, height).data.buffer);
  } catch {
    return null;
  }
  const codes = new Uint8Array(width * height);
  const seen = known[kind];
  const read = READ[kind];
  let last = 0;
  let code = 0;
  for (let i = 0; i < pixels.length; i++) {
    const pixel = pixels[i] as number;
    if (!pixel) continue;
    if (pixel !== last) {
      last = pixel;
      const met = seen.get(pixel);
      code = met ?? read(pixel & 255, (pixel >> 8) & 255, (pixel >> 16) & 255, pixel >>> 24);
      if (met === undefined && seen.size < 20_000) seen.set(pixel, code);
    }
    codes[i] = code;
  }
  return codes;
}

/** Where a spot lies on the world square of map tiles, from 0 to 1. */
export function worldAt(latitude: number, longitude: number): { x: number; y: number } {
  const rad = (Math.max(-85, Math.min(85, latitude)) * Math.PI) / 180;
  return { x: (((longitude + 180) / 360) % 1 + 1) % 1, y: (1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2 };
}

/** How opaque a tile is at a spot (0 to 255); null when it cannot be read. */
async function opacityAt(tile: (z: number, x: number, y: number) => string, zoom: number, latitude: number, longitude: number, signal?: AbortSignal): Promise<number | null> {
  const at = worldAt(latitude, longitude);
  const [x, y] = [at.x * 2 ** zoom, at.y * 2 ** zoom];
  const image = await loadTile(tile(zoom, Math.floor(x), Math.floor(y)), signal);
  if (!image) return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, -Math.floor((x % 1) * image.width), -Math.floor((y % 1) * image.height));
  try {
    return ctx.getImageData(0, 0, 1, 1).data[3] as number;
  } catch {
    return null;
  }
}

const COVERAGE_ZOOM = 5;

/** Whether a weather radar sees this spot; null when it cannot be found out. */
export async function radarSees(latitude: number, longitude: number, signal?: AbortSignal): Promise<boolean | null> {
  // The picture is opaque where no radar reaches and clear where one does.
  const opacity = await opacityAt((z, x, y) => `${RADAR_HOST}/v2/coverage/0/256/${z}/${x}/${y}/0/0_0.png`, COVERAGE_ZOOM, latitude, longitude, signal);
  return opacity === null ? null : opacity < 128;
}

/** From this strength the echo is rain that reaches the ground (about 0.2 mm an hour), not haze or insects. */
export const WET_CODE = codeOf(12);

/** The strongest rain a picture shows over a spot or right beside it (about 1 km), as a code; null when it cannot be read. */
export async function rainCodeAt(frame: RainFrame, latitude: number, longitude: number, signal?: AbortSignal): Promise<number | null> {
  const at = worldAt(latitude, longitude);
  const n = 2 ** frame.maxZoom;
  const [x, y] = [at.x * n, at.y * n];
  const image = await loadTile(frame.tile(frame.maxZoom, Math.floor(x), Math.floor(y)), signal);
  const codes = image && readTile(image, frame.kind);
  if (!image || !codes) return null;
  const [px, py] = [Math.floor((x % 1) * image.width), Math.floor((y % 1) * image.height)];
  let most = 0;
  for (let j = Math.max(0, py - 1); j <= Math.min(image.height - 1, py + 1); j++) {
    for (let i = Math.max(0, px - 1); i <= Math.min(image.width - 1, px + 1); i++) {
      const code = codes[j * image.width + i] as number;
      if ((code & 127) > (most & 127)) most = code;
    }
  }
  return (most & 127) >= WET_CODE ? most : 0;
}

export interface MeasuredSpot {
  latitude: number;
  longitude: number;
  distanceKm: number;
  /** Degrees clockwise from north, from the place. */
  bearing: number;
}

/** The spot of rain nearest to `centre` in one picture, in pixels; single pixels are echoes of something else. */
export function nearestWet(codes: Uint8Array, size: number, centre: { x: number; y: number }, reach: number): { x: number; y: number } | null {
  const wet = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && ((codes[y * size + x] as number) & 127) >= WET_CODE + 2;
  let best: { x: number; y: number } | null = null;
  let least = reach * reach;
  for (let y = Math.max(0, Math.floor(centre.y - reach)); y < Math.min(size, centre.y + reach); y++) {
    const dy = (y + 0.5 - centre.y) ** 2;
    if (dy >= least) continue;
    for (let x = Math.max(0, Math.floor(centre.x - reach)); x < Math.min(size, centre.x + reach); x++) {
      const off = dy + (x + 0.5 - centre.x) ** 2;
      if (off >= least || !wet(x, y)) continue;
      const beside = Number(wet(x - 1, y)) + Number(wet(x + 1, y)) + Number(wet(x, y - 1)) + Number(wet(x, y + 1));
      if (beside < 2) continue;
      least = off;
      best = { x: x + 0.5, y: y + 0.5 };
    }
  }
  return best;
}

/** How far around a place measured rain is looked for. */
export const NEAREST_REACH_KM = 500;

/** The nearest measured rain within 500 km; `spot` is null when there is none, and the whole answer when the pictures cannot be read. */
export async function nearestRain(frame: RainFrame, latitude: number, longitude: number, signal?: AbortSignal): Promise<{ spot: MeasuredSpot | null } | null> {
  const zoom = Math.abs(latitude) > 50 ? 4 : 5;
  const n = 2 ** zoom;
  const cos = Math.cos((latitude * Math.PI) / 180);
  const kmPerTile = (40_075 * cos) / n;
  const reach = NEAREST_REACH_KM / kmPerTile;
  const at = worldAt(latitude, longitude);
  const [cx, cy] = [at.x * n, at.y * n];
  const tiles: { x: number; y: number }[] = [];
  for (let y = Math.max(0, Math.floor(cy - reach)); y <= Math.min(n - 1, Math.floor(cy + reach)); y++) for (let x = Math.floor(cx - reach); x <= Math.floor(cx + reach); x++) tiles.push({ x, y });
  const found = await Promise.all(
    tiles.map(async ({ x, y }) => {
      const image = await loadTile(frame.tile(zoom, ((x % n) + n) % n, y), signal);
      const codes = image && readTile(image, frame.kind);
      if (!image || !codes) return undefined;
      const near = nearestWet(codes, image.width, { x: (cx - x) * image.width, y: (cy - y) * image.width }, reach * image.width);
      return near ? { x: x + near.x / image.width - cx, y: y + near.y / image.width - cy } : null;
    }),
  );
  if (found.some((f) => f === undefined)) return null;
  const spots = found.flatMap((f) => (f ? [f] : [])).sort((p, q) => Math.hypot(p.x, p.y) - Math.hypot(q.x, q.y));
  const first = spots[0];
  if (!first) return { spot: null };
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (cy + first.y)) / n))) * 180) / Math.PI;
  const lon = ((((cx + first.x) / n) * 360) % 360 + 360) % 360 - 180;
  return { spot: { latitude: lat, longitude: lon, ...between({ latitude, longitude }, { latitude: lat, longitude: lon }) } };
}

/** Distance and direction from one spot to another, over the round earth. */
export function between(from: { latitude: number; longitude: number }, to: { latitude: number; longitude: number }): { distanceKm: number; bearing: number } {
  const rad = Math.PI / 180;
  const [p1, p2] = [from.latitude * rad, to.latitude * rad];
  const dl = (to.longitude - from.longitude) * rad;
  const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  const bearing = Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / rad;
  return { distanceKm: 12_742 * Math.asin(Math.min(1, Math.sqrt(h))), bearing: (bearing + 360) % 360 };
}

/** The measured pictures for a place: radar where it reaches, satellite elsewhere, or none. */
export async function fetchRainFrames(latitude: number, longitude: number, signal?: AbortSignal): Promise<RainFrame[]> {
  const [seen, radar] = await Promise.all([radarSees(latitude, longitude, signal), fetchRadarFrames(signal)]);
  if (radar.length && seen !== false) return radar;
  return satelliteFrames(latitude, longitude);
}
