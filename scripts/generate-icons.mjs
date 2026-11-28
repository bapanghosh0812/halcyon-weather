// Generates every app icon from the brand artwork in brand/.
//
//   npm run icons
//
// 1. Finds the artwork's rounded square on its dark background and crops a
//    full-bleed square inside it (no dark corners survive).
// 2. Full-bleed versions feed platforms that apply their own mask
//    (Android adaptive "maskable" icons, iOS home screen).
// 3. A rounded, transparent-corner version serves browser tabs, the install
//    prompt and in-app branding.
import { readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const brandDir = join(root, 'brand');
const publicDir = join(root, 'public');
const source = readdirSync(brandDir).find((f) => /^halcyon-icon-source\.(webp|png|jpe?g)$/i.test(f));
if (!source) throw new Error('Put the artwork in brand/halcyon-icon-source.(webp|png|jpg)');

const input = sharp(join(brandDir, source));
const { data, info } = await input.clone().removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H, channels: C } = info;
const bright = (x, y) => {
  const i = (y * W + x) * C;
  return (data[i] + data[i + 1] + data[i + 2]) / 3 > 40;
};

// Bounding box of the artwork (anything brighter than the dark backdrop).
let minX = W, minY = H, maxX = 0, maxY = 0;
for (let y = 0; y < H; y += 2) {
  for (let x = 0; x < W; x += 2) {
    if (!bright(x, y)) continue;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
}

// Corner radius: how far the first bright pixel sits along the top edge.
let corner = minX;
while (corner < maxX && !bright(corner, minY + 3)) corner++;
const radius = Math.max(0, corner - minX);

// Inset so the square's corners fall inside the rounded edge (plus the glossy rim).
const inset = Math.ceil(radius * (1 - Math.SQRT1_2)) + 16;
const size = Math.min(maxX - minX, maxY - minY) - inset * 2;
const left = Math.round((minX + maxX) / 2 - size / 2);
const top = Math.round((minY + maxY) / 2 - size / 2);

const fullBleed = await input.clone().extract({ left, top, width: size, height: size }).resize(1024, 1024).png().toBuffer();

// High-quality palette quantisation keeps photographic icons small without visible banding.
const optimised = (image) => image.png({ palette: true, quality: 92, effort: 10, compressionLevel: 9, dither: 1 }).toBuffer();

const rounded = async (px) => {
  const r = Math.round(px * 0.225);
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}"><rect width="${px}" height="${px}" rx="${r}" ry="${r}"/></svg>`);
  const masked = await sharp(fullBleed).resize(px, px).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  return optimised(sharp(masked));
};

const write = async (name, buffer) => {
  writeFileSync(join(publicDir, name), buffer);
  console.log(`✓ public/${name}`);
};

await write('maskable-icon-512x512.png', await optimised(sharp(fullBleed).resize(512, 512)));
await write('apple-touch-icon-180x180.png', await optimised(sharp(fullBleed).resize(180, 180)));
await write('pwa-64x64.png', await rounded(64));
await write('pwa-192x192.png', await rounded(192));
await write('pwa-512x512.png', await rounded(512));
await write('logo-mark.png', await rounded(256));

// favicon.ico with 16, 32 and 48 px PNG frames.
const frames = await Promise.all([16, 32, 48].map((px) => rounded(px)));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(frames.length, 4);
let offset = 6 + 16 * frames.length;
const entries = frames.map((png, i) => {
  const px = [16, 32, 48][i];
  const entry = Buffer.alloc(16);
  entry.writeUInt8(px, 0);
  entry.writeUInt8(px, 1);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(offset, 12);
  offset += png.length;
  return entry;
});
await write('favicon.ico', Buffer.concat([header, ...entries, ...frames]));
