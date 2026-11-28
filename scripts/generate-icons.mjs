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
// 4. Maskable icons keep the sun and cloud inside the safe zone so any phone
//    shape (circle, squircle, teardrop) shows the whole mark.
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

// Safe-zone composition for platforms that cut their own shape (circle, squircle,
// rounded square, teardrop): the sun-and-cloud group is re-centred and scaled into
// the central 80% safe circle, and the sky continues outwards as a soft blur, so no
// edge or clipped cloud shows whatever mask the phone applies.
const GROUP_CENTRE = { x: 306 / 512, y: 262 / 512 };
const safeZone = async (px, scale = 0.8) => {
  const art = Math.round(px * scale);
  const feather = Math.max(2, Math.round(px * 0.05));
  const backdrop = await sharp(fullBleed).resize(px, px).blur(Math.max(1, px / 20)).toBuffer();
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${art}" height="${art}"><defs><filter id="f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${feather / 2}"/></filter></defs>` +
      `<rect x="${feather}" y="${feather}" width="${art - feather * 2}" height="${art - feather * 2}" rx="${art * 0.18}" fill="#fff" filter="url(#f)"/></svg>`,
  );
  const piece = await sharp(fullBleed).resize(art, art).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const left = Math.min(px - art, Math.max(0, Math.round(px / 2 - GROUP_CENTRE.x * art)));
  const top = Math.min(px - art, Math.max(0, Math.round(px / 2 - GROUP_CENTRE.y * art)));
  return sharp(backdrop).composite([{ input: piece, left, top }]);
};

// Single-colour silhouette of the mark (sun behind a cloud) for Android themed
// icons and the notification badge in the status bar.
const silhouette = (px, colour = '#fff') =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 512 512">` +
      '<defs><mask id="m"><rect width="512" height="512" fill="#fff"/>' +
      '<path d="M190 365h196a58 58 0 0 0 6-115.7A78 78 0 0 0 246 236a62 62 0 0 0-56 129z" fill="#000" stroke="#000" stroke-width="30" stroke-linejoin="round"/></mask></defs>' +
      `<circle cx="214" cy="236" r="96" fill="${colour}" mask="url(#m)"/>` +
      `<path d="M190 365h196a58 58 0 0 0 6-115.7A78 78 0 0 0 246 236a62 62 0 0 0-56 129z" fill="${colour}"/></svg>`,
  );

await write('maskable-icon-512x512.png', await optimised(await safeZone(512)));
await write('maskable-icon-192x192.png', await optimised(await safeZone(192)));
await write('monochrome-icon-512x512.png', await optimised(sharp(silhouette(512))));
await write('badge-96x96.png', await optimised(sharp(silhouette(96))));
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
