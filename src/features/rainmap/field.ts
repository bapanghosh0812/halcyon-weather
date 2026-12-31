import { dbzOf, SNOW_BIT, worldAt } from '@/core/weather/radar.ts';
import { GRID_SIZE, type RainGrid } from '@/core/weather/rain.ts';

/**
 * Everything the map paints as colour is a field: one byte of strength per
 * pixel over a rectangle of the world square (0 to 1 from west to east and from
 * north to south). Radar, satellite, forecast, temperature and wind all become
 * fields, so they are smoothed, blended and coloured by the same code.
 */
export interface Field {
  key: string;
  width: number;
  height: number;
  /** Two bytes per pixel: the strength, and the strength again where it is snow. */
  data: Uint8Array;
  west: number;
  north: number;
  east: number;
  south: number;
  /** The share of each side over which it fades out, where the data ends but the weather does not. */
  fade: number;
}

export type Rgba = [number, number, number, number];
export type Ramp = [value: number, colour: Rgba][];

/** What 50 dBZ means in millimetres an hour; echoes this strong are typical of thunderstorms. */
export const STORM_MM = 48;

/** Millimetres per hour → colour: blues up to moderate rain, then yellow, orange and red, as on a radar screen. */
export const RAIN_RAMP: Ramp = [
  [0.16, [112, 198, 250, 0.34]],
  [0.5, [66, 172, 248, 0.64]],
  [1.5, [30, 130, 240, 0.78]],
  [3.5, [26, 88, 214, 0.86]],
  [5.6, [36, 62, 184, 0.9]],
  [6.2, [255, 219, 82, 0.92]],
  [11, [255, 164, 46, 0.93]],
  [22, [248, 84, 50, 0.94]],
  [45, [196, 26, 82, 0.95]],
  // About 50 dBZ and more, the heart of a storm cell: a step of its own.
  [STORM_MM, [224, 64, 232, 0.97]],
  [80, [142, 22, 138, 0.97]],
];

/** Snow on its own lavender scale, so it reads apart from rain on light and dark maps alike. */
export const SNOW_RAMP: Ramp = [
  [0.12, [205, 190, 255, 0.45]],
  [1, [175, 150, 250, 0.72]],
  [5, [145, 110, 235, 0.84]],
  [20, [115, 70, 205, 0.92]],
];

/** Degrees Celsius → colour. */
export const HEAT_RAMP: Ramp = [
  [-35, [132, 92, 196, 0.62]],
  [-15, [92, 116, 222, 0.6]],
  [0, [92, 176, 236, 0.56]],
  [10, [92, 200, 184, 0.54]],
  [18, [150, 208, 122, 0.54]],
  [25, [244, 208, 92, 0.58]],
  [32, [244, 146, 62, 0.62]],
  [39, [222, 74, 62, 0.66]],
  [48, [150, 30, 74, 0.7]],
];

/** Kilometres per hour → colour. */
export const WIND_RAMP: Ramp = [
  [0, [120, 150, 190, 0.18]],
  [12, [92, 178, 214, 0.42]],
  [25, [92, 200, 160, 0.52]],
  [40, [240, 208, 92, 0.6]],
  [60, [244, 146, 62, 0.66]],
  [90, [222, 74, 80, 0.72]],
  [130, [160, 60, 170, 0.76]],
];

export const rgba = ([r, g, b, a]: Rgba) => `rgb(${r} ${g} ${b} / ${a})`;

/** Colour for a value, blended between the stops; `log` for amounts that people feel as steps of "twice as much". */
export function rampColor(stops: Ramp, value: number, log = true): Rgba | null {
  const [lowest, colour] = stops[0] as Ramp[number];
  if (value < lowest) {
    if (!log) return colour;
    // Fades in just below the first stop, so edges are soft rather than stepped.
    if (value < lowest * 0.5) return null;
    return [colour[0], colour[1], colour[2], (colour[3] * (value - lowest * 0.5)) / (lowest * 0.5)];
  }
  for (let i = 0; i < stops.length - 1; i++) {
    const [lo, from] = stops[i] as Ramp[number];
    const [hi, to] = stops[i + 1] as Ramp[number];
    if (value > hi) continue;
    const t = log ? Math.log(value / lo) / Math.log(hi / lo) : (value - lo) / (hi - lo);
    return from.map((v, k) => v + ((to[k] as number) - v) * t) as Rgba;
  }
  return (stops[stops.length - 1] as Ramp[number])[1];
}

/* ---------------- Strength as one byte ---------------- */

/** Three steps per dBZ, from −11 (dry). */
const clampByte = (value: number) => Math.max(0, Math.min(255, Math.round(value)));
export const rainLevel = (mm: number): number => (mm <= 0.01 ? 0 : clampByte((dbzOf(mm) + 11) * 3));
export const rainOfLevel = (level: number): number => (level <= 0 ? 0 : 10 ** ((level / 3 - 11 - 23.01) / 16));
const heatLevel = (celsius: number) => clampByte(((celsius + 40) * 255) / 95);
const windLevel = (kmh: number) => clampByte((kmh * 255) / 150);

export type LayerId = 'rain' | 'temperature' | 'wind';

/** The 256 colours a layer can take, for what is not snow and, in the second half, for what is. */
export function lookup(layer: LayerId): Uint8Array {
  const out = new Uint8Array(512 * 4);
  for (let row = 0; row < 2; row++) {
    for (let level = 0; level < 256; level++) {
      const colour =
        layer === 'rain'
          ? rampColor(row ? SNOW_RAMP : RAIN_RAMP, rainOfLevel(level))
          : layer === 'temperature'
            ? rampColor(HEAT_RAMP, (level * 95) / 255 - 40, false)
            : rampColor(WIND_RAMP, (level * 150) / 255, false);
      if (colour) out.set([colour[0], colour[1], colour[2], colour[3] * 255].map(Math.round), (row * 256 + level) * 4);
    }
  }
  return out;
}

/** Clouds: a pale veil, never a colour of the rain scale; darker on the light map so that it shows. */
export function cloudColours(theme: 'day' | 'night'): Uint8Array {
  const [r, g, b, most] = theme === 'night' ? [205, 214, 232, 0.5] : [112, 122, 146, 0.5];
  const out = new Uint8Array(512 * 4);
  for (let i = 0; i < 512; i++) out.set([r, g, b, Math.round((255 * most * Math.min(252, i % 256)) / 252)] as number[], i * 4);
  return out;
}

/* ---------------- Fields from map tiles ---------------- */

/** A block of map tiles; `x0` may lie outside the world, on the other side of the date line. */
export interface Region {
  z: number;
  x0: number;
  y0: number;
  cols: number;
  rows: number;
}

/** The tiles that cover a part of the world square, about one tile pixel to a screen pixel, never more than four across. */
export function regionFor(view: { west: number; north: number; east: number; south: number }, zoom: number, maxZoom: number): Region {
  for (let z = Math.max(0, Math.min(maxZoom, Math.floor(zoom + 0.2))); ; z--) {
    const n = 2 ** z;
    const x0 = Math.floor(view.west * n);
    const y0 = Math.max(0, Math.floor(view.north * n));
    const cols = Math.floor(view.east * n) - x0 + 1;
    const rows = Math.min(n - 1, Math.floor(view.south * n)) - y0 + 1;
    if (z === 0 || (cols <= 4 && rows <= 4)) return { z, x0, y0, cols: Math.max(1, cols), rows: Math.max(1, rows) };
  }
}

export const regionKey = (r: Region) => `${r.z}/${r.x0}/${r.y0}/${r.cols}x${r.rows}`;

/** Joins tiles of codes (see core/weather/radar.ts) into one field; a missing tile is left dry. */
export function mosaic(key: string, region: Region, size: number, tileAt: (x: number, y: number) => Uint8Array | null): Field {
  const width = region.cols * size;
  const height = region.rows * size;
  const data = new Uint8Array(width * height * 2);
  for (let row = 0; row < region.rows; row++) {
    for (let col = 0; col < region.cols; col++) {
      const codes = tileAt(region.x0 + col, region.y0 + row);
      if (!codes) continue;
      for (let y = 0; y < size; y++) {
        let to = ((row * size + y) * width + col * size) * 2;
        for (let from = y * size, end = from + size; from < end; from++, to += 2) {
          const code = codes[from] as number;
          if (!code) continue;
          const level = Math.min(255, (code & 127) * 3);
          data[to] = level;
          if (code & SNOW_BIT) data[to + 1] = level;
        }
      }
    }
  }
  const n = 2 ** region.z;
  return { key, width, height, data, west: region.x0 / n, north: region.y0 / n, east: (region.x0 + region.cols) / n, south: (region.y0 + region.rows) / n, fade: 0 };
}

/* ---------------- Fields from forecast grids ---------------- */

export type GridShape = Pick<RainGrid, 'latitude' | 'longitude' | 'dLat' | 'dLon'>;

const FIELD_PX = 96;
export const latitudeAt = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/** Draws a grid of forecast points as a field; `level` gets a reader for the grid's values at each pixel. */
export function gridField(key: string, grid: GridShape, level: (read: (values: readonly number[]) => number) => [strength: number, snow: number]): Field {
  const half = (GRID_SIZE - 1) / 2;
  const centre = worldAt(grid.latitude, grid.longitude);
  const [west, east] = [centre.x - (half * grid.dLon) / 360, centre.x + (half * grid.dLon) / 360];
  const north = worldAt(Math.min(85, grid.latitude + half * grid.dLat), 0).y;
  const south = worldAt(Math.max(-85, grid.latitude - half * grid.dLat), 0).y;
  const data = new Uint8Array(FIELD_PX * FIELD_PX * 2);
  for (let py = 0; py < FIELD_PX; py++) {
    // The grid's rows are even in degrees, the map's are not.
    const fy = (latitudeAt(north + ((py + 0.5) / FIELD_PX) * (south - north)) - grid.latitude) / grid.dLat + half;
    const r = Math.max(0, Math.min(GRID_SIZE - 2, Math.floor(fy)));
    const ty = fy - r;
    for (let px = 0; px < FIELD_PX; px++) {
      const fx = ((px + 0.5) / FIELD_PX) * (GRID_SIZE - 1);
      const c = Math.min(GRID_SIZE - 2, Math.floor(fx));
      const tx = fx - c;
      const v = (values: readonly number[], row: number, col: number) => values[row * GRID_SIZE + col] ?? 0;
      const [strength, snow] = level((values) => (v(values, r, c) * (1 - tx) + v(values, r, c + 1) * tx) * (1 - ty) + (v(values, r + 1, c) * (1 - tx) + v(values, r + 1, c + 1) * tx) * ty);
      const o = (py * FIELD_PX + px) * 2;
      data[o] = strength;
      data[o + 1] = snow;
    }
  }
  return { key, width: FIELD_PX, height: FIELD_PX, data, west, north, east, south, fade: 0.1 };
}

/** One forecast hour of rain. */
export function rainField(key: string, grid: RainGrid, snow: readonly number[], step: number): Field {
  const rain = grid.rain[step] ?? [];
  return gridField(key, grid, (read) => {
    const level = rainLevel(read(rain));
    return [level, Math.round(level * Math.max(0, Math.min(1, read(snow))))];
  });
}

export const heatField = (key: string, grid: GridShape, celsius: readonly number[]): Field => gridField(key, grid, (read) => [heatLevel(read(celsius)), 0]);
export const windField = (key: string, grid: GridShape, kmh: readonly number[]): Field => gridField(key, grid, (read) => [windLevel(read(kmh)), 0]);

/** A field as a small picture, for the simple map that has no graphics chip to colour it. */
export function paintField(field: Field, colours: Uint8Array): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = field.width;
  canvas.height = field.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(field.width, field.height);
  for (let i = 0; i < field.width * field.height; i++) {
    const level = field.data[i * 2] as number;
    if (!level) continue;
    const white = (field.data[i * 2 + 1] as number) / level;
    const [x, y] = [i % field.width, Math.floor(i / field.width)];
    const edge = field.fade ? Math.min(1, Math.min(x, y, field.width - 1 - x, field.height - 1 - y) / (field.fade * field.width)) : 1;
    for (let k = 0; k < 4; k++) {
      const value = (colours[level * 4 + k] as number) * (1 - white) + (colours[(256 + level) * 4 + k] as number) * white;
      image.data[i * 4 + k] = k === 3 ? value * edge : value;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
