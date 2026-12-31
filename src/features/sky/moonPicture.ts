import type { MoonLook } from './nightSky.ts';

/**
 * NASA's photographs of the moon laid on a sphere and lit from where the sun
 * stands tonight. The file holds three squares: the face, and how steep its
 * ground is to the east and to the north, so craters throw their shadows
 * along the edge of the light as they do in a telescope.
 */

/** Slopes are stored around middle grey, 1.6 times enlarged; seen from Earth they are drawn a little steeper than they are. */
const RELIEF = 2.2 / 1.6;

const linear = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
const smooth = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

function pixels(picture: HTMLImageElement): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = picture.naturalWidth;
  canvas.height = picture.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D is not available');
  ctx.drawImage(picture, 0, 0);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** Paints the moon `size` pixels wide. The unlit part stays clear, so twilight shows through it, but for a breath of earthshine. */
export function paintMoon(canvas: HTMLCanvasElement, picture: HTMLImageElement, look: MoonLook, size: number): void {
  const { data, width: row, height: tile } = pixels(picture);
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const out = ctx.createImageData(size, size);
  const [lx, ly, lz] = look.light;
  const sin = Math.sin(look.tilt);
  const cos = Math.cos(look.tilt);
  const radius = size / 2 - 1;
  const lit = (1 + lz) / 2;
  const earthshine = 0.055 * (1 - lit) ** 1.5;
  const at = (tx: number, ty: number, square: number, channel: number) => {
    // Between four pixels of the picture.
    const u = Math.min(tile - 1.001, Math.max(0, (tx * 0.996 * 0.5 + 0.5) * tile - 0.5));
    const v = Math.min(tile - 1.001, Math.max(0, (0.5 - ty * 0.996 * 0.5) * tile - 0.5));
    const x = Math.floor(u);
    const y = Math.floor(v);
    const i = (y * row + x + square * tile) * 4 + channel;
    const top = data[i]! * (1 - u + x) + data[i + 4]! * (u - x);
    const bottom = data[i + row * 4]! * (1 - u + x) + data[i + row * 4 + 4]! * (u - x);
    return top * (1 - v + y) + bottom * (v - y);
  };
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5 - size / 2) / radius;
      const y = (size / 2 - py - 0.5) / radius;
      const r = Math.hypot(x, y);
      const edge = Math.min(1, Math.max(0, (1 - r) * radius + 0.5));
      if (edge === 0) continue;
      const inside = Math.min(1, 0.998 / Math.max(r, 1e-6));
      const sx = x * inside;
      const sy = y * inside;
      const z = Math.sqrt(Math.max(0, 1 - sx * sx - sy * sy));
      const tx = sx * cos + sy * sin;
      const ty = sy * cos - sx * sin;
      const east = (at(tx, ty, 1, 0) / 255 - 0.5) * RELIEF;
      const north = (at(tx, ty, 2, 0) / 255 - 0.5) * RELIEF;
      // The slopes tip the ground away from the light or towards it.
      const right = sx - (east * cos - north * sin);
      const up = sy - (east * sin + north * cos);
      const length = Math.hypot(right, up, z);
      const sun = Math.max(0, (right * lx + up * ly + z * lz) / length);
      // Moon dust throws light back the way it came: a full moon is as bright at its rim as in its middle.
      const shine = ((2 * sun) / (sun + Math.max(0.08, z))) * smooth(-0.02, 0.1, sx * lx + sy * ly + z * lz + 0.02);
      const light = Math.min(1.25, shine);
      const o = (py * size + px) * 4;
      let strongest = 0;
      for (let c = 0; c < 3; c++) {
        const ground = linear[Math.round(at(tx, ty, 0, c))]! ** 1.25;
        const value = 1 - Math.exp(-(ground * 3.1 * light + ground * earthshine * (c === 2 ? 1.5 : 1)));
        const shown = (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055) * 255;
        out.data[o + c] = shown;
        strongest = Math.max(strongest, shown);
      }
      // Dark ground on the lit side is still ground: only the night side lets the sky through.
      const solid = Math.max(smooth(0.01, 0.16, light), Math.min(1, strongest / 200) * 0.9);
      for (let c = 0; c < 3; c++) out.data[o + c] = Math.min(255, out.data[o + c]! / Math.max(0.35, solid));
      out.data[o + 3] = 255 * edge * solid;
    }
  }
  ctx.putImageData(out, 0, 0);
}
