// Generates public/og-image.png (1200×630), the preview shown when a link is shared.
//
//   node scripts/generate-og.mjs
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = readdirSync(join(root, 'brand')).find((f) => /^halcyon-icon-source\./.test(f));
const W = 1200;
const H = 630;

// Sky backdrop: the icon artwork, enlarged and softened.
const sky = await sharp(join(root, 'brand', source))
  .extract({ left: 160, top: 160, width: 930, height: 930 })
  .resize(W, W)
  .extract({ left: 0, top: 210, width: W, height: H })
  .blur(18)
  .modulate({ brightness: 0.92, saturation: 1.1 })
  .toBuffer();

const mark = await sharp(join(root, 'public', 'pwa-512x512.png')).resize(190, 190).toBuffer();

const overlay = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <linearGradient id="shade" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#0b1430" stop-opacity="0.82"/>
      <stop offset="0.62" stop-color="#0b1430" stop-opacity="0.45"/>
      <stop offset="1" stop-color="#0b1430" stop-opacity="0.05"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#shade)"/>
  <text x="300" y="268" font-family="Georgia, 'Times New Roman', serif" font-size="78" fill="#ffffff">Halcyon Weather</text>
  <text x="302" y="330" font-family="'Segoe UI', Arial, Helvetica, sans-serif" font-size="32" fill="#e9eefb">Live forecast, air quality and an AI weather assistant</text>
  <text x="302" y="374" font-family="'Segoe UI', Arial, Helvetica, sans-serif" font-size="32" fill="#e9eefb">for any city, neighbourhood or PIN code.</text>
  <rect x="302" y="430" width="280" height="64" rx="32" fill="#f2c98b"/>
  <text x="442" y="471" text-anchor="middle" font-family="'Segoe UI', Arial, Helvetica, sans-serif" font-size="27" font-weight="700" fill="#2a1a06">Free · Works offline</text>
</svg>`);

await sharp(sky)
  .composite([
    { input: overlay, left: 0, top: 0 },
    { input: mark, left: 78, top: 172 },
  ])
  .png({ palette: true, quality: 90, effort: 10 })
  .toFile(join(root, 'public', 'og-image.png'));

console.log('✓ public/og-image.png');
