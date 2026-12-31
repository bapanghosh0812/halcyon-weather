/**
 * Clouds painted once and then only moved: fractal noise cut off at the
 * height the real cloud cover asks for, lit from above. The picture repeats
 * from left to right, so it can drift for ever, and moving it costs the phone
 * nothing but shifting one layer.
 */

type Rgb = readonly [number, number, number];

export interface CloudLook {
  /** 0–1, the share of the sky covered. */
  cover: number;
  /** Colour and strength where the light falls, and on the underside. */
  lit: Rgb;
  litAlpha: number;
  shade: Rgb;
  shadeAlpha: number;
}

export const CLOUD_W = 512;
export const CLOUD_H = 200;
const OCTAVES = 6;

/** Repeatable random numbers, so the clouds of an hour do not jump to others when something small changes. */
function randomGrid(seed: number, size: number): Float32Array {
  let state = seed;
  return Float32Array.from({ length: size }, () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    return state / 4_294_967_296;
  });
}

const ease = (t: number) => t * t * (3 - 2 * t);
const step = (from: number, to: number, v: number) => ease(Math.min(1, Math.max(0, (v - from) / (to - from))));

/** Rows of one layer worked out between two pauses. */
const ROWS_A_STEP = 50;

/**
 * A few layers of noise, each finer and fainter; `warp` bends it, so no
 * straight grid shows through. Pauses often: the caller goes on when the
 * phone has time.
 */
function* layered(width: number, height: number, seed: number, octaves: number, warp?: readonly [x: Float32Array, y: Float32Array]): Generator<void, Float32Array> {
  const field = new Float32Array(width * height);
  let total = 0;
  for (let octave = 0, weight = 1; octave < octaves; octave++, weight *= 0.5) {
    const cols = 4 << octave;
    // Clouds lie flat: nearly twice as many cells from top to bottom as their shape would ask for.
    const rows = Math.ceil((cols * height * 1.7) / width) + 1;
    const grid = randomGrid(seed + octave * 101, cols * (rows + 1));
    for (let y = 0; y < height; y++) {
      for (let x = 0, i = y * width; x < width; x++, i++) {
        // To the side the noise goes round, up and down it ends.
        const gx = ((x / width + (warp ? (warp[0][i]! - 0.5) * 0.07 : 0) + 1) % 1) * cols;
        const gy = Math.min(0.999, Math.max(0, y / height + (warp ? (warp[1][i]! - 0.5) * 0.14 : 0))) * (rows - 1);
        const x0 = Math.floor(gx) % cols;
        const y0 = Math.floor(gy);
        const x1 = (x0 + 1) % cols;
        const tx = ease(gx - Math.floor(gx));
        const top = grid[y0 * cols + x0]! * (1 - tx) + grid[y0 * cols + x1]! * tx;
        const low = grid[(y0 + 1) * cols + x0]! * (1 - tx) + grid[(y0 + 1) * cols + x1]! * tx;
        field[i]! += (top + (low - top) * ease(gy - y0)) * weight;
      }
      if (y % ROWS_A_STEP === ROWS_A_STEP - 1) yield;
    }
    total += weight;
  }
  for (let i = 0; i < field.length; i++) field[i]! /= total;
  return field;
}

/** Noise from 0 to 1 for every pixel, the same on the left and the right edge. */
export function* cloudField(width = CLOUD_W, height = CLOUD_H, seed = 7): Generator<void, Float32Array> {
  const bendX = yield* layered(width, height, seed + 11, 2);
  const bendY = yield* layered(width, height, seed + 23, 2);
  return yield* layered(width, height, seed, OCTAVES, [bendX, bendY]);
}

/** The height of the noise above which lies this share of it. */
function lineFor(field: Float32Array, share: number): number {
  const sample = field.filter((_, i) => i % 23 === 0).sort();
  return sample[Math.min(sample.length - 1, Math.floor((1 - share) * sample.length))] ?? 0;
}

/** Turns the noise into a picture of clouds: how thick decides how solid, the light from above decides the colour. */
export function paintClouds(field: Float32Array, look: CloudLook, pixels: Uint8ClampedArray, width = CLOUD_W, height = CLOUD_H): void {
  // As much of the noise stands above the line as the sky is covered; the soft edge reaches to both sides of it.
  const soft = 0.1 + look.cover * 0.14;
  const line = lineFor(field, look.cover) - soft * 0.4;
  for (let y = 0; y < height; y++) {
    // Thin towards the zenith, gone before the cards begin.
    const row = step(-0.1, 0.12, y / height) * (1 - step(0.42, 0.98, y / height));
    const above = Math.max(0, y - 9) * width;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const thickness = step(line, line + soft, field[i]!) * row;
      const light = Math.min(1, Math.max(0, 0.6 + (field[i]! - field[above + x]!) * 5));
      const alpha = thickness * (look.shadeAlpha + (look.litAlpha - look.shadeAlpha) * light);
      const o = i * 4;
      for (let c = 0; c < 3; c++) pixels[o + c] = look.shade[c]! + (look.lit[c]! - look.shade[c]!) * light;
      pixels[o + 3] = alpha * 255;
    }
  }
}

/** The colours of the clouds for the hour, the weather and the theme. */
export function cloudLook({ cover, day, daylight, dark }: { cover: number; day: boolean; daylight: number; dark: boolean }): CloudLook {
  const mix = (a: Rgb, b: Rgb): Rgb => [a[0] + (b[0] - a[0]) * daylight, a[1] + (b[1] - a[1]) * daylight, a[2] + (b[2] - a[2]) * daylight];
  if (day) {
    return dark
      ? { cover, lit: [226, 231, 239], litAlpha: 0.75, shade: [122, 136, 160], shadeAlpha: 0.62 }
      : { cover, lit: [255, 255, 255], litAlpha: 0.95, shade: [168, 186, 214], shadeAlpha: 0.6 };
  }
  // The Night theme's words are light, so its clouds stay deep enough to read on.
  return dark
    ? { cover, lit: mix([92, 104, 138], [128, 144, 172]), litAlpha: 0.34, shade: mix([14, 19, 36], [30, 40, 62]), shadeAlpha: 0.6 }
    : { cover, lit: mix([132, 146, 186], [206, 220, 242]), litAlpha: 0.27, shade: mix([26, 34, 62], [62, 84, 124]), shadeAlpha: 0.42 };
}
