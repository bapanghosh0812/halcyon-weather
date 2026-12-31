import type { ConditionKind } from '@/core/weather/codes.ts';

/**
 * Rain, snow and hail in front of the sky. Rain is three sheets of streaks,
 * one behind the other, each a small picture repeated and pulled down at its
 * own speed: three strokes of the brush a frame, however hard it rains.
 */

export interface Weather {
  kind: ConditionKind;
  /** Millimetres an hour. */
  precipitation: number;
  hail: boolean;
  /** How far the wind leans the rain: sideways for each step down, right is plus. */
  slant: number;
  /** Dark letters stand on a bright sky: what falls is drawn darker than it. */
  bright: boolean;
}

interface Sheet {
  tile: HTMLCanvasElement;
  speed: number;
  alpha: number;
}

interface Flake {
  x: number;
  y: number;
  /** 0 far away, 1 close to the eye. */
  near: number;
  phase: number;
}

const rand = (from: number, to: number) => from + Math.random() * (to - from);

const RAINS: Partial<Record<ConditionKind, number>> = { drizzle: 0.35, rain: 1, 'heavy-rain': 1.7, storm: 1.5, sleet: 0.5 };

function streaks(width: number, height: number, count: number, length: number, thick: number, colour: string, dpr: number): HTMLCanvasElement {
  const tile = document.createElement('canvas');
  tile.width = Math.round(width * dpr);
  tile.height = Math.round(height * dpr);
  const ctx = tile.getContext('2d');
  if (!ctx) return tile;
  ctx.scale(dpr, dpr);
  for (let i = 0; i < count; i++) {
    const x = rand(2, width - 2);
    const y = rand(0, height);
    const long = length * rand(0.6, 1.3);
    // A falling drop leaves a line that comes up softly and ends a little brighter.
    for (const top of [y, y - height]) {
      const line = ctx.createLinearGradient(0, top, 0, top + long);
      line.addColorStop(0, `rgb(${colour} / 0)`);
      line.addColorStop(0.7, `rgb(${colour} / 0.75)`);
      line.addColorStop(1, `rgb(${colour} / 0.1)`);
      ctx.fillStyle = line;
      ctx.globalAlpha = rand(0.45, 1);
      ctx.fillRect(x, top, thick * rand(0.7, 1.2), long);
    }
  }
  return tile;
}

/** A flake as a lens sees it: a soft crumb of light, blurred when it is close. */
function flakePicture(radius: number, soft: number, colour: string, dpr: number): HTMLCanvasElement {
  const size = Math.ceil(radius * 2 * dpr) + 2;
  const picture = document.createElement('canvas');
  picture.width = size;
  picture.height = size;
  const ctx = picture.getContext('2d');
  if (!ctx) return picture;
  const light = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  light.addColorStop(0, `rgb(${colour} / 1)`);
  light.addColorStop(1 - soft, `rgb(${colour} / 0.85)`);
  light.addColorStop(1, `rgb(${colour} / 0)`);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, size, size);
  return picture;
}

export class Falling {
  private sheets: Sheet[] = [];
  private flakes: Flake[] = [];
  private pictures: HTMLCanvasElement[] = [];
  private pellets: Flake[] = [];
  private weather: Weather | null = null;
  private key = '';
  private width = 1;
  private height = 1;
  private dpr = 1;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
  }

  /** Whether anything comes down at all. */
  get active(): boolean {
    return this.sheets.length + this.flakes.length + this.pellets.length > 0;
  }

  set(weather: Weather, width: number, height: number): void {
    this.weather = weather;
    const key = [weather.kind, Math.round(weather.precipitation * 2), weather.hail, weather.bright, width, height].join();
    if (key === this.key) return;
    this.key = key;
    this.width = width;
    this.height = height;
    this.dpr = Math.min(1.75, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    const { kind, precipitation, hail, bright } = weather;
    const area = Math.min(2.2, (width * height) / (390 * 844));

    const rain = RAINS[kind] ?? 0;
    const heavy = rain * (1 + Math.min(1, precipitation / 8));
    const colour = bright ? '92 108 134' : '214 226 244';
    this.sheets = !rain
      ? []
      : [
          { tile: streaks(331, 467, Math.round(105 * heavy), 20, 0.65, colour, this.dpr), speed: 520, alpha: bright ? 0.42 : 0.26 },
          { tile: streaks(397, 613, kind === 'drizzle' ? 8 : Math.round(42 * heavy), 44, 0.95, colour, this.dpr), speed: 980, alpha: bright ? 0.46 : 0.32 },
          { tile: streaks(541, 811, kind === 'drizzle' ? 0 : Math.round(9 * heavy), 92, 1.7, colour, this.dpr), speed: 1500, alpha: bright ? 0.26 : 0.2 },
        ];

    const snow = kind === 'snow' ? 110 + Math.min(120, precipitation * 60) : kind === 'sleet' ? 45 : 0;
    this.flakes = Array.from({ length: Math.round(snow * area) }, () => ({ x: rand(0, width), y: rand(0, height), near: Math.random() ** 2.2, phase: rand(0, 6.3) }));
    this.pictures = snow || hail ? [flakePicture(1.3, 0.5, bright ? '146 158 182' : '255 255 255', this.dpr), flakePicture(2.4, 0.6, bright ? '166 177 198' : '255 255 255', this.dpr), flakePicture(5.5, 0.8, bright ? '186 194 210' : '255 255 255', this.dpr)] : [];
    this.pellets = hail ? Array.from({ length: Math.round(34 * area) }, () => ({ x: rand(0, width), y: rand(0, height), near: Math.random(), phase: rand(0, 6.3) })) : [];
  }

  clear(): void {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  draw(seconds: number, dt: number): void {
    const { ctx, dpr, width, height, weather } = this;
    this.clear();
    if (!weather) return;
    for (const { tile, speed, alpha } of this.sheets) {
      const w = tile.width / dpr;
      const h = tile.height / dpr;
      const down = (seconds * speed) % h;
      // The whole sheet leans with the wind.
      ctx.setTransform(dpr, 0, weather.slant * dpr, dpr, 0, 0);
      ctx.globalAlpha = alpha;
      const lean = Math.abs(weather.slant) * height;
      const left = weather.slant > 0 ? -lean : 0;
      for (let y = down - h; y < height; y += h) for (let x = left - (left % w) - w; x < width + lean; x += w) ctx.drawImage(tile, x, y, w, h);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const f of this.flakes) {
      const speed = 26 + f.near * 95;
      f.y += speed * dt;
      f.x += (weather.slant * speed * 1.8 + Math.sin(seconds * (0.6 + f.near) + f.phase) * (8 + 16 * f.near)) * dt;
      if (f.y > height + 8) {
        f.y = -8;
        f.x = rand(0, width);
      }
      f.x = ((f.x % (width + 20)) + width + 20) % (width + 20);
      const picture = this.pictures[f.near < 0.25 ? 0 : f.near < 0.72 ? 1 : 2]!;
      const scale = (0.7 + f.near * 0.6) / dpr;
      ctx.globalAlpha = (f.near > 0.72 ? 0.42 : 0.5 + f.near * 0.45) * (weather.bright ? 0.75 : 1);
      ctx.drawImage(picture, f.x - 10, f.y, picture.width * scale, picture.height * scale);
    }
    for (const p of this.pellets) {
      const speed = 620 + p.near * 520;
      p.y += speed * dt;
      p.x += weather.slant * speed * dt;
      if (p.y > height) {
        p.y = rand(-60, -5);
        p.x = rand(-20, width + 20);
      }
      const size = 1.3 + p.near * 1.7;
      ctx.globalAlpha = 0.8;
      ctx.drawImage(this.pictures[1]!, p.x, p.y, size, size * 2.4);
    }
    ctx.globalAlpha = 1;
  }

  /** A bolt that forks on its way down, only as bright as the flash it belongs to. */
  bolt(path: readonly (readonly [number, number, number, number, number])[], strength: number): void {
    const { ctx, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    for (const [spread, alpha, colour] of [
      [9, 0.1, '150 175 255'],
      [3.4, 0.28, '190 208 255'],
      [1, 0.95, '250 252 255'],
    ] as const) {
      ctx.strokeStyle = `rgb(${colour} / ${(alpha * strength).toFixed(3)})`;
      for (const [x0, y0, x1, y1, thick] of path) {
        ctx.lineWidth = thick * spread;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
    }
  }
}

/** The way of a lightning from the cloud to the ground, in short straight pieces with side branches. */
export function boltPath(x: number, top: number, bottom: number): [number, number, number, number, number][] {
  const pieces: [number, number, number, number, number][] = [];
  const run = (fromX: number, fromY: number, toY: number, lean: number, thick: number) => {
    let px = fromX;
    let py = fromY;
    while (py < toY) {
      const ny = py + rand(7, 20);
      const nx = px + rand(-11, 11) + lean * (ny - py);
      pieces.push([px, py, nx, ny, thick * (1 - (0.45 * (py - top)) / Math.max(1, bottom - top))]);
      if (thick > 0.9 && Math.random() < 0.13) run(nx, ny, ny + rand(40, 150), rand(-1.1, 1.1), thick * 0.45);
      px = nx;
      py = ny;
    }
  };
  run(x, top, bottom, rand(-0.25, 0.25), 1.5);
  return pieces;
}
