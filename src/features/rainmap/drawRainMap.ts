import type { RainKind } from '@shared/rain-contract.ts';
import { GRID_SIZE, isThunderCode, snowField, type RainGrid } from '@/core/weather/rain.ts';
import { loadTile, type RainFrame } from '@/core/weather/radar.ts';
import { kmPerPixel, tilesFor, toScreen, type TileSpot, type View } from './mercator.ts';

type Rgba = [number, number, number, number];

/** Millimetres per hour → colour: the radar pictures' own scale, so measured and forecast rain read the same. */
export const RAIN_RAMP: [number, Rgba][] = [
  [0.1, [136, 221, 238, 0.55]],
  [0.5, [0, 163, 224, 0.72]],
  [1.5, [0, 119, 170, 0.82]],
  [4, [0, 85, 136, 0.88]],
  [8, [255, 238, 0, 0.9]],
  [14, [255, 170, 0, 0.92]],
  [28, [255, 68, 0, 0.94]],
  [55, [153, 0, 0, 0.95]],
];

/** Snow on its own lavender scale, so it reads apart from rain on light and dark themes alike. */
export const SNOW_RAMP: [number, Rgba][] = [
  [0.1, [205, 190, 255, 0.5]],
  [1, [175, 150, 250, 0.7]],
  [5, [145, 110, 235, 0.82]],
  [20, [115, 70, 205, 0.9]],
];

export const rgba = ([r, g, b, a]: Rgba) => `rgb(${r} ${g} ${b} / ${a})`;

/** Colour for an amount, blending in log space between stops; null below the lowest stop. */
export function rampColor(stops: [number, Rgba][], mm: number): Rgba | null {
  const first = stops[0] as [number, Rgba];
  if (!(mm >= first[0] * 0.6)) return null;
  if (mm < first[0]) {
    // Fade in just below the first stop so edges are soft rather than stepped.
    const [r, g, b, a] = first[1];
    return [r, g, b, (a * (mm - first[0] * 0.6)) / (first[0] * 0.4)];
  }
  for (let i = 0; i < stops.length - 1; i++) {
    const [lo, cLo] = stops[i] as [number, Rgba];
    const [hi, cHi] = stops[i + 1] as [number, Rgba];
    if (mm > hi) continue;
    const t = Math.log(mm / lo) / Math.log(hi / lo);
    return cLo.map((v, k) => v + ((cHi[k] as number) - v) * t) as Rgba;
  }
  return (stops[stops.length - 1] as [number, Rgba])[1];
}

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

/** The satellite's scale runs from pale yellow to dark blue: brightness → mm per hour, then our own colours. */
const BRIGHTNESS: [number, number][] = [
  [252, 0.15],
  [222, 1],
  [190, 3],
  [158, 7],
  [120, 14],
  [88, 24],
  [40, 50],
];
export function satelliteRain(brightness: number): number {
  for (let i = 0; i < BRIGHTNESS.length - 1; i++) {
    const [b0, m0] = BRIGHTNESS[i] as [number, number];
    const [b1, m1] = BRIGHTNESS[i + 1] as [number, number];
    if (brightness >= b1) return m0 + ((m1 - m0) * (b0 - Math.min(b0, brightness))) / (b0 - b1);
  }
  return 50;
}
const paintSatellite = (image: HTMLImageElement) =>
  repaint(image, (d) => {
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const c = rampColor(RAIN_RAMP, satelliteRain(0.299 * (d[i] as number) + 0.587 * (d[i + 1] as number) + 0.114 * (d[i + 2] as number)));
      if (!c) {
        d[i + 3] = 0;
        continue;
      }
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = Math.round(c[3] * 255);
    }
  });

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

const FIELD_PX = 144;

/** One forecast hour as a picture of the grid's own area, drawn once and then scaled. */
export function forecastField(grid: RainGrid, step: number): HTMLCanvasElement | null {
  const rain = grid.rain[step];
  if (!rain) return null;
  const snow = snowField(grid.codes[step] ?? []);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = FIELD_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(FIELD_PX, FIELD_PX);
  const read = (values: readonly number[], fx: number, fy: number) => {
    const c = Math.min(GRID_SIZE - 2, Math.floor(fx));
    const r = Math.min(GRID_SIZE - 2, Math.floor(fy));
    const tx = fx - c;
    const ty = fy - r;
    const v = (row: number, col: number) => values[row * GRID_SIZE + col] ?? 0;
    return (v(r, c) * (1 - tx) + v(r, c + 1) * tx) * (1 - ty) + (v(r + 1, c) * (1 - tx) + v(r + 1, c + 1) * tx) * ty;
  };
  for (let py = 0; py < FIELD_PX; py++) {
    const fy = (1 - (py + 0.5) / FIELD_PX) * (GRID_SIZE - 1);
    for (let px = 0; px < FIELD_PX; px++) {
      const fx = ((px + 0.5) / FIELD_PX) * (GRID_SIZE - 1);
      const mm = read(rain, fx, fy);
      const wet = rampColor(RAIN_RAMP, mm);
      if (!wet) continue;
      const s = Math.max(0, Math.min(1, read(snow, fx, fy)));
      const white = s > 0 ? rampColor(SNOW_RAMP, mm) : null;
      const c = white ? (wet.map((v, k) => v * (1 - s) + (white[k] as number) * s) as Rgba) : wet;
      // Fades out at the edge of the area that was asked for, so it does not look like the end of the rain.
      const edge = Math.min(px, py, FIELD_PX - 1 - px, FIELD_PX - 1 - py) / (FIELD_PX * 0.08);
      const o = (py * FIELD_PX + px) * 4;
      image.data[o] = c[0];
      image.data[o + 1] = c[1];
      image.data[o + 2] = c[2];
      image.data[o + 3] = Math.round(c[3] * 255 * Math.min(1, edge));
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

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

const painter = (frame: RainFrame) => (frame.kind === 'satellite' ? paintSatellite : undefined);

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
    [0, height - 30, 130, height],
    // The buttons and the time in the corners.
    [width - 62, 0, width, 164],
    [0, 0, 190, 42],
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
  ctx.moveTo(12, height - 14);
  ctx.lineTo(12, height - 10);
  ctx.lineTo(12 + bar, height - 10);
  ctx.lineTo(12 + bar, height - 14);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = colors.text2;
  ctx.stroke();
  label(ctx, scene.scale.label, 12, height - 22, colors, 560, 10.5);
}
