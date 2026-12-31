import type { RainKind } from '@shared/rain-contract.ts';
import { GRID_SIZE, isThunderCode, snowField, type RainGrid } from '@/core/weather/rain.ts';
import { loadTile, readTile, type RainFrame } from '@/core/weather/radar.ts';
import { lookup, mosaic, paintField, rainField, rgba, SNOW_RAMP } from './field.ts';
import { kmPerPixel, tilesFor, toScreen, type TileSpot, type View } from './mercator.ts';

/* ---------------- Colours of the theme ---------------- */

export interface MapColors {
  text: string;
  text2: string;
  halo: string;
  accent: string;
  rain: string;
  bolt: string;
  severe: string;
  font: string;
  land: [number, number, number];
  water: [number, number, number];
}

/** Reads the theme's colours from CSS, so the map follows day and night themes. */
export function readColors(el: Element): MapColors {
  const css = getComputedStyle(el);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  const day = document.documentElement.dataset.theme === 'day';
  return {
    text: v('--text', '#f4f3ef'),
    text2: v('--text-2', 'rgb(244 243 239 / 0.7)'),
    halo: day ? '#f7f9fd' : '#0b1430',
    accent: v('--accent', '#f2c98b'),
    rain: v('--rain', '#8ec5ff'),
    bolt: v('--icon-bolt', '#ffd26b'),
    severe: v('--severe', '#b680d8'),
    font: v('--font-ui', 'system-ui, sans-serif'),
    land: day ? [236, 240, 247] : [28, 40, 76],
    water: day ? [201, 217, 238] : [13, 22, 49],
  };
}

const KIND_COLOR = (c: MapColors): Record<RainKind, string> => ({ thunder: c.bolt, hail: c.severe, snow: rgba(SNOW_RAMP[1]![1]), rain: c.rain, showers: c.rain, drizzle: c.rain, dry: 'transparent' });

/* ---------------- Tiles ---------------- */

/** Land and water only: no borders, which countries draw differently. NASA GIBS, from OpenStreetMap. */
const LAND = (z: number, x: number, y: number) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/OSM_Land_Water_Map/default/GoogleMapsCompatible_Level9/${z}/${y}/${x}.png`;
const LAND_MAX_ZOOM = 8;

type Painted = HTMLImageElement | HTMLCanvasElement;

function repaint(image: HTMLImageElement, change: (data: Uint8ClampedArray) => void): Painted {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return image;
  ctx.drawImage(image, 0, 0);
  try {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    change(pixels.data);
    ctx.putImageData(pixels, 0, 0);
    return canvas;
  } catch {
    return image;
  }
}

/** The land map is two greys (75 land, 128 water), painted here in the theme's colours. */
const paintLand = (colors: MapColors) => (image: HTMLImageElement) =>
  repaint(image, (d) => {
    for (let i = 0; i < d.length; i += 4) {
      const t = Math.max(0, Math.min(1, ((d[i] as number) - 75) / 53));
      for (let k = 0; k < 3; k++) d[i + k] = (colors.land[k] as number) + ((colors.water[k] as number) - (colors.land[k] as number)) * t;
    }
  });

/** Measured pictures in the app's own colours, the same as the street map's and the legend's. */
const paintRain = (kind: RainFrame['kind']) => (image: HTMLImageElement) => {
  const codes = readTile(image, kind);
  if (!codes) return image;
  const field = mosaic('', { z: 0, x0: 0, y0: 0, cols: 1, rows: 1 }, image.width, () => codes);
  return paintField(field, rainColours()) ?? image;
};
let colours: Uint8Array | null = null;
const rainColours = () => (colours ??= lookup('rain'));

const KEPT = 420;
/** At most this many tiles are on their way at once, so a slow connection is not flooded. */
const AT_ONCE = 8;

/** Loads tiles, keeps the recent ones, and says when a new one is ready to be drawn. */
export class TileStore {
  private tiles = new Map<string, Painted | 'loading' | 'failed'>();
  private queue: { url: string; paint?: ((image: HTMLImageElement) => Painted) | undefined }[] = [];
  private running = 0;
  private stop = new AbortController();
  private onReady: () => void = () => undefined;

  /** Starts loading; `onReady` runs whenever a tile has arrived. Returns the way to stop. */
  open(onReady: () => void): () => void {
    this.stop = new AbortController();
    this.onReady = onReady;
    this.next();
    return () => {
      this.stop.abort();
      this.running = 0;
      this.queue = [];
      this.tiles.clear();
    };
  }

  get(url: string, paint?: (image: HTMLImageElement) => Painted): Painted | null {
    const known = this.tiles.get(url);
    if (known === undefined) {
      this.tiles.set(url, 'loading');
      this.queue.push({ url, paint });
      this.next();
      return null;
    }
    return typeof known === 'string' ? null : known;
  }

  /** Whether everything asked for has arrived (or failed). */
  settled(urls: string[]): boolean {
    return urls.every((url) => {
      const tile = this.tiles.get(url);
      return tile !== undefined && tile !== 'loading';
    });
  }

  private next(): void {
    while (this.running < AT_ONCE) {
      // The newest wish first: it is what the person is looking at.
      const job = this.queue.pop();
      if (!job) return;
      this.running++;
      const { signal } = this.stop;
      void loadTile(job.url, signal).then((image) => {
        if (signal.aborted) return;
        this.running--;
        this.tiles.set(job.url, image ? (job.paint ? job.paint(image) : image) : 'failed');
        if (this.tiles.size > KEPT) for (const key of [...this.tiles.keys()].slice(0, this.tiles.size - KEPT)) if (this.tiles.get(key) !== 'loading') this.tiles.delete(key);
        this.onReady();
        this.next();
      });
    }
  }
}

/* ---------------- The forecast's rain ---------------- */

/** One forecast hour as a picture of the grid's own area, drawn once and then scaled. */
export const forecastField = (grid: RainGrid, step: number): HTMLCanvasElement | null => (grid.rain[step] ? paintField(rainField('', grid, snowField(grid.codes[step] ?? []), step), rainColours()) : null);

/* ---------------- Drawing ---------------- */

export interface Town {
  name: string;
  latitude: number;
  longitude: number;
  population: number;
}

export interface Scene {
  width: number;
  height: number;
  view: View;
  place: { name: string; latitude: number; longitude: number };
  /** The measured picture shown, or null on a forecast hour. */
  frame: RainFrame | null;
  /** Drawn while the next picture is still loading, so the map never blinks. */
  previous: RainFrame | null;
  grid: RainGrid | null;
  /** The forecast hour shown, or null on a measured picture. */
  step: number | null;
  field: HTMLCanvasElement | null;
  reports: { latitude: number; longitude: number; kind: RainKind }[];
  towns: Town[];
  scale: { km: number; label: string };
}

export const frameTiles = (scene: Pick<Scene, 'view' | 'width' | 'height'>, frame: RainFrame): (TileSpot & { url: string })[] =>
  tilesFor(scene.view, scene.width, scene.height, frame.maxZoom).map((spot) => ({ ...spot, url: frame.tile(spot.z, spot.x, spot.y) }));

export const painter = (frame: RainFrame) => paintRain(frame.kind);

function bolt(ctx: CanvasRenderingContext2D, x: number, y: number, colors: MapColors) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(1.5, -8);
  ctx.lineTo(-4.5, 1);
  ctx.lineTo(-0.5, 1);
  ctx.lineTo(-2, 8);
  ctx.lineTo(4.5, -1.5);
  ctx.lineTo(0.5, -1.5);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = colors.halo;
  ctx.stroke();
  ctx.fillStyle = colors.bolt;
  ctx.fill();
  ctx.restore();
}

/** Text with a soft halo in the background colour, readable over rain. */
function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, colors: MapColors, weight = 520, size = 11.5) {
  ctx.font = `${weight} ${size}px ${colors.font}`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.4;
  ctx.globalAlpha = 0.86;
  ctx.strokeStyle = colors.halo;
  ctx.strokeText(text, x, y);
  ctx.globalAlpha = 1;
  ctx.fillStyle = colors.text;
  ctx.fillText(text, x, y);
}

/** Draws the whole map: land, rain, storms, towns, airports, the place itself and a scale. */
export function drawRainMap(ctx: CanvasRenderingContext2D, scene: Scene, tiles: TileStore, colors: MapColors, dpr: number): void {
  const { width, height, view } = scene;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = `rgb(${colors.water.join(' ')})`;
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const land = paintLand(colors);
  const theme = colors.land.join();
  for (const spot of tilesFor(view, width, height, LAND_MAX_ZOOM)) {
    const image = tiles.get(`${LAND(spot.z, spot.x, spot.y)}#${theme}`, land);
    // Half a pixel more hides the seams between tiles.
    if (image) ctx.drawImage(image, spot.left, spot.top, spot.size + 0.5, spot.size + 0.5);
  }

  const drawFrame = (frame: RainFrame) => {
    for (const spot of frameTiles(scene, frame)) {
      const image = tiles.get(spot.url, painter(frame));
      if (image) ctx.drawImage(image, spot.left, spot.top, spot.size, spot.size);
    }
  };
  if (scene.frame) {
    const ready = tiles.settled(frameTiles(scene, scene.frame).map((s) => s.url));
    ctx.globalAlpha = 0.86;
    if (!ready && scene.previous) drawFrame(scene.previous);
    if (ready || !scene.previous) drawFrame(scene.frame);
    else for (const spot of frameTiles(scene, scene.frame)) tiles.get(spot.url, painter(scene.frame));
    ctx.globalAlpha = 1;
  } else if (scene.grid && scene.field) {
    const { latitude, longitude, dLat, dLon } = scene.grid;
    const half = (GRID_SIZE - 1) / 2;
    const nw = toScreen(view, width, height, latitude + half * dLat, longitude - half * dLon);
    const se = toScreen(view, width, height, latitude - half * dLat, longitude + half * dLon);
    ctx.drawImage(scene.field, nw.x, nw.y, se.x - nw.x, se.y - nw.y);
    (scene.grid.codes[scene.step ?? 0] ?? []).forEach((code, index) => {
      if (!isThunderCode(code)) return;
      const p = toScreen(view, width, height, latitude + (Math.floor(index / GRID_SIZE) - half) * dLat, longitude + ((index % GRID_SIZE) - half) * dLon);
      if (p.x > 8 && p.y > 8 && p.x < width - 8 && p.y < height - 8) bolt(ctx, p.x, p.y, colors);
    });
  }

  // Towns: biggest first, skipping any that would overlap one already placed.
  type Box = [number, number, number, number];
  const own = toScreen(view, width, height, scene.place.latitude, scene.place.longitude);
  const taken: Box[] = [
    [own.x - 9, own.y - 9, own.x + 9, own.y + 9],
    [0, height - 90, 130, height],
    // The buttons in the corner.
    [width - 62, 0, width, 120],
  ];
  const fits = (box: Box) => taken.every((t) => box[2] < t[0] || box[0] > t[2] || box[3] < t[1] || box[1] > t[3]);
  ctx.textBaseline = 'middle';
  ctx.font = `650 12.5px ${colors.font}`;
  const ownWidth = ctx.measureText(scene.place.name).width;
  taken.push([own.x - ownWidth / 2 - 2, own.y + 9, own.x + ownWidth / 2 + 2, own.y + 25]);
  ctx.font = `520 11.5px ${colors.font}`;
  const most = Math.round((width * height) / 11_000);
  let shown = 0;
  for (const town of scene.towns) {
    if (shown >= most) break;
    if (town.name === scene.place.name) continue;
    const p = toScreen(view, width, height, town.latitude, town.longitude);
    if (p.x < 6 || p.y < 10 || p.x > width || p.y > height - 10) continue;
    const box: Box = [p.x - 6, p.y - 10, p.x + 10 + ctx.measureText(town.name).width, p.y + 10];
    if (box[2] > width - 2 || !fits(box)) continue;
    taken.push(box);
    shown++;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = colors.text2;
    ctx.fill();
    label(ctx, town.name, p.x + 6, p.y, colors);
  }

  // Airports reporting now: filled with their weather, hollow when dry.
  const fill = KIND_COLOR(colors);
  for (const report of scene.reports) {
    const p = toScreen(view, width, height, report.latitude, report.longitude);
    if (p.x < 6 || p.y < 6 || p.x > width - 6 || p.y > height - 6) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = colors.halo;
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = report.kind === 'dry' ? colors.text2 : fill[report.kind];
    ctx.stroke();
    if (report.kind !== 'dry') {
      ctx.fillStyle = fill[report.kind];
      ctx.fill();
    }
  }

  // The place itself.
  ctx.beginPath();
  ctx.arc(own.x, own.y, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = colors.halo;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(own.x, own.y, 5, 0, Math.PI * 2);
  ctx.fillStyle = colors.accent;
  ctx.fill();
  ctx.textAlign = 'center';
  label(ctx, scene.place.name, own.x, own.y + 18, colors, 650, 12.5);
  ctx.textAlign = 'left';

  // How far is far: a bar of a round distance.
  const bar = scene.scale.km / kmPerPixel(view);
  ctx.beginPath();
  const foot = height - 74;
  ctx.moveTo(12, foot - 4);
  ctx.lineTo(12, foot);
  ctx.lineTo(12 + bar, foot);
  ctx.lineTo(12 + bar, foot - 4);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = colors.text2;
  ctx.stroke();
  label(ctx, scene.scale.label, 12, foot - 12, colors, 560, 10.5);
}
