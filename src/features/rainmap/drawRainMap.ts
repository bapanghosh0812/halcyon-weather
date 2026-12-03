import type { RainKind } from '@shared/rain-contract.ts';
import { GRID_SIZE, isThunderCode, samplerFor, snowField, type RainGrid } from '@/core/weather/rain.ts';

type Rgba = [number, number, number, number];

/** Millimetres per hour → colour, the familiar radar scale: blues, then yellow, orange, red and purple. */
export const RAIN_RAMP: [number, Rgba][] = [
  [0.1, [128, 196, 255, 0.34]],
  [0.5, [96, 172, 255, 0.52]],
  [1, [58, 141, 255, 0.64]],
  [2.5, [40, 100, 230, 0.74]],
  [5, [255, 213, 74, 0.8]],
  [10, [255, 138, 61, 0.85]],
  [20, [255, 77, 77, 0.88]],
  [40, [194, 58, 214, 0.9]],
];

/** Snow on its own lavender scale, so it reads apart from rain on light and dark themes alike. */
export const SNOW_RAMP: [number, Rgba][] = [
  [0.1, [205, 190, 255, 0.4]],
  [1, [175, 150, 250, 0.62]],
  [5, [145, 110, 235, 0.78]],
  [20, [115, 70, 205, 0.88]],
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

export interface MapColors {
  text: string;
  text2: string;
  text3: string;
  hairline: string;
  halo: string;
  accent: string;
  marker: string;
  rain: string;
  bolt: string;
  severe: string;
  font: string;
}

/** Reads the theme's colours from CSS, so the map follows day and night themes. */
export function readColors(el: Element): MapColors {
  const css = getComputedStyle(el);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    text: v('--text', '#f4f3ef'),
    text2: v('--text-2', 'rgb(244 243 239 / 0.7)'),
    text3: v('--text-3', 'rgb(244 243 239 / 0.46)'),
    hairline: v('--hairline-strong', 'rgb(255 255 255 / 0.22)'),
    halo: v('--ink', '#0b1430'),
    accent: v('--accent', '#f2c98b'),
    marker: v('--marker', '#ffffff'),
    rain: v('--rain', '#8ec5ff'),
    bolt: v('--icon-bolt', '#ffd26b'),
    severe: v('--severe', '#b680d8'),
    font: v('--font-ui', 'system-ui, sans-serif'),
  };
}

export const KIND_COLOR = (c: MapColors): Record<RainKind, string> => ({
  thunder: c.bolt,
  hail: c.severe,
  snow: rgba(SNOW_RAMP[1]![1]),
  rain: c.rain,
  showers: c.rain,
  drizzle: c.rain,
  dry: 'transparent',
});

export interface MapPoint {
  /** Kilometres east and north of the place. */
  x: number;
  y: number;
}

export interface MapScene {
  /** Size in CSS pixels; the map is square. */
  size: number;
  /** Kilometres from the centre to each edge. */
  viewKm: number;
  placeName: string;
  place: { latitude: number; longitude: number };
  grid: RainGrid | null;
  step: number;
  reports: (MapPoint & { kind: RainKind })[];
  labels: (MapPoint & { name: string })[];
  rings: { km: number; label: string }[];
}

const FIELD_PX = 120;

/** The rain (and snow) of one hour as a small image, later scaled up smoothly. */
function renderField(scene: MapScene, grid: RainGrid): ImageData {
  const sample = samplerFor(grid, scene.place);
  const rain = grid.rain[scene.step] ?? [];
  const snow = snowField(grid.codes[scene.step] ?? []);
  const image = new ImageData(FIELD_PX, FIELD_PX);
  const { data } = image;
  for (let py = 0; py < FIELD_PX; py++) {
    const y = (1 - ((py + 0.5) / FIELD_PX) * 2) * scene.viewKm;
    for (let px = 0; px < FIELD_PX; px++) {
      const x = (((px + 0.5) / FIELD_PX) * 2 - 1) * scene.viewKm;
      const mm = sample(rain, x, y);
      if (mm === null) continue;
      const wet = rampColor(RAIN_RAMP, mm);
      if (!wet) continue;
      const s = Math.max(0, Math.min(1, sample(snow, x, y) ?? 0));
      const white = s > 0 ? rampColor(SNOW_RAMP, mm) : null;
      const c = white ? (wet.map((v, k) => v * (1 - s) + (white[k] as number) * s) as Rgba) : wet;
      const o = (py * FIELD_PX + px) * 4;
      data[o] = c[0];
      data[o + 1] = c[1];
      data[o + 2] = c[2];
      data[o + 3] = Math.round(c[3] * 255);
    }
  }
  return image;
}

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
  ctx.lineWidth = 3.2;
  ctx.globalAlpha = 0.82;
  ctx.strokeStyle = colors.halo;
  ctx.strokeText(text, x, y);
  ctx.globalAlpha = 1;
  ctx.fillStyle = colors.text;
  ctx.fillText(text, x, y);
}

/** Draws the whole map: rain field, distance rings, towns, airports, storms and the place itself. */
export function drawRainMap(ctx: CanvasRenderingContext2D, scene: MapScene, colors: MapColors, dpr: number) {
  const { size, viewKm } = scene;
  const scale = size / 2 / viewKm;
  const cx = size / 2;
  const cy = size / 2;
  const toPx = (p: MapPoint) => ({ x: cx + p.x * scale, y: cy - p.y * scale });

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);

  if (scene.grid) {
    const field = document.createElement('canvas');
    field.width = FIELD_PX;
    field.height = FIELD_PX;
    field.getContext('2d')?.putImageData(renderField(scene, scene.grid), 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(field, 0, 0, size, size);
  }

  // Distance rings, labelled on their north-east side (the place's own name sits below it).
  ctx.setLineDash([3, 4]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = colors.hairline;
  for (const ring of scene.rings) {
    ctx.beginPath();
    ctx.arc(cx, cy, ring.km * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const taken: [number, number, number, number][] = [[cx - 9, cy - 9, cx + 9, cy + 9]];
  ctx.font = `560 10px ${colors.font}`;
  for (const ring of scene.rings) {
    const r = ring.km * scale;
    if (r > size / 2 - 8) continue;
    const x = cx + r * Math.SQRT1_2 + 3;
    const y = cy - r * Math.SQRT1_2 - 4;
    ctx.fillStyle = colors.text3;
    ctx.fillText(ring.label, x, y);
    taken.push([x - 2, y - 7, x + ctx.measureText(ring.label).width + 2, y + 7]);
  }

  // Thunderstorms the models expect this hour.
  if (scene.grid) {
    const codes = scene.grid.codes[scene.step] ?? [];
    const half = (GRID_SIZE - 1) / 2;
    const kmLat = 110.57;
    const kmLon = 111.32 * Math.cos((scene.place.latitude * Math.PI) / 180);
    codes.forEach((code, index) => {
      if (!isThunderCode(code)) return;
      const grid = scene.grid as RainGrid;
      const row = Math.floor(index / GRID_SIZE);
      const col = index % GRID_SIZE;
      const p = toPx({
        x: (grid.longitude + (col - half) * grid.dLon - scene.place.longitude) * kmLon,
        y: (grid.latitude + (row - half) * grid.dLat - scene.place.latitude) * kmLat,
      });
      if (p.x < 8 || p.y < 8 || p.x > size - 8 || p.y > size - 8) return;
      bolt(ctx, p.x, p.y, colors);
    });
  }

  // Towns: biggest first, skipping any that would overlap one already placed.
  const fits = (box: [number, number, number, number]) => taken.every((t) => box[2] < t[0] || box[0] > t[2] || box[3] < t[1] || box[1] > t[3]);
  ctx.font = `600 12.5px ${colors.font}`;
  const own = scene.placeName;
  const ownWidth = ctx.measureText(own).width;
  const ownBox: [number, number, number, number] = [cx - ownWidth / 2 - 2, cy + 9, cx + ownWidth / 2 + 2, cy + 25];
  taken.push(ownBox);
  ctx.font = `520 11.5px ${colors.font}`;
  let shown = 0;
  for (const town of scene.labels) {
    if (shown >= 12 || town.name.toLowerCase() === own.toLowerCase()) continue;
    const p = toPx(town);
    const width = ctx.measureText(town.name).width;
    const box: [number, number, number, number] = [p.x - 4, p.y - 8, p.x + 6 + width + 2, p.y + 8];
    if (box[0] < 2 || box[1] < 2 || box[2] > size - 2 || box[3] > size - 2 || !fits(box)) continue;
    taken.push(box);
    shown++;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = colors.text2;
    ctx.fill();
    label(ctx, town.name, p.x + 6, p.y, colors);
  }

  // Airports reporting now: filled with their weather, hollow when dry.
  if (scene.step === 0) {
    const fill = KIND_COLOR(colors);
    for (const report of scene.reports) {
      const p = toPx(report);
      if (p.x < 6 || p.y < 6 || p.x > size - 6 || p.y > size - 6) continue;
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
  }

  // The place itself.
  ctx.beginPath();
  ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = colors.halo;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = colors.accent;
  ctx.fill();
  ctx.textAlign = 'center';
  label(ctx, own, cx, cy + 17, colors, 650, 12.5);
  ctx.textAlign = 'left';
}
