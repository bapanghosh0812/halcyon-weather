// Writes the weather pages into dist/ after the app is built (npm run build runs it).
//
//   node --experimental-strip-types scripts/build-pages.mts [folder]
//
// Every page is a plain file, so Cloudflare serves it free of charge, however many visitors or
// crawlers come. With BAKE_TOWNS=1500 in the build settings, the day's forecast of the 1,500
// most-visited towns is put into their pages too (for search engines and slow phones); a daily
// rebuild keeps it fresh, see README. Without it the pages carry no forecast of their own.
import { mkdirSync, readdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { City } from '../shared/cities.ts';
import { SITE_URL } from '../shared/site.ts';
import { bakePages, type BakedTown } from './bake.mts';
import { sitemapFiles } from '../dev/sitemaps.ts';
import { usualPieces } from '../server/weatherPages/climate.ts';
import { mapPieces, publishedPages, townLists } from '../server/weatherPages/pages.ts';
import { MAX_FILES } from '../server/weatherPages/published.ts';
import { renderFallback } from '../server/weatherPages/render.ts';

const dist = process.argv[2] ?? 'dist';
const site = (process.env.SITE_URL || SITE_URL).replace(/\/$/, '');
const started = Date.now();
const folders = new Set<string>();
let bytes = 0;
/** Files on their way to the disk; many at once is much faster than one by one. */
const writing = new Set<Promise<void>>();
const AT_ONCE = 64;

async function write(path: string, text: string): Promise<void> {
  const file = join(dist, path);
  const folder = dirname(file);
  if (!folders.has(folder)) {
    mkdirSync(folder, { recursive: true });
    folders.add(folder);
  }
  bytes += Buffer.byteLength(text);
  const job: Promise<void> = writeFile(file, text).finally(() => writing.delete(job));
  writing.add(job);
  if (writing.size >= AT_ONCE) await Promise.race(writing);
}

const pages = publishedPages();
const towns = Number(process.env.BAKE_TOWNS) || 0;
const baked: Map<City, BakedTown> = towns ? await bakePages(pages, towns) : new Map();

for (const page of pages) {
  const town = page.city ? baked.get(page.city) : undefined;
  await write(`${page.path.slice(1)}.html`, page.render(site, town?.(page) ?? null));
}
await write('404.html', renderFallback(site));
for (const [name, rows] of townLists()) await write(`towns/${name}.json`, JSON.stringify(rows));
for (const [name, rows] of mapPieces()) await write(`map/${name}.json`, JSON.stringify(rows));
for (const [name, rows] of usualPieces()) await write(`usual/${name}.json`, JSON.stringify(rows));
for (const file of sitemapFiles(site, pages, (page) => (page.city && baked.has(page.city) ? new Date(started).toISOString().slice(0, 10) : null))) await write(file.fileName, file.source);
await Promise.all(writing);

const count = (folder: string): number => readdirSync(folder, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(join(folder, e.name)) : 1), 0);
const files = count(dist);
console.log(`[pages] ${pages.length} pages, ${baked.size} towns with today's forecast, ${files} files in all, ${Math.round(bytes / 1e6)} MB, ${Math.round((Date.now() - started) / 1000)} s`);
if (files > MAX_FILES) {
  console.error(`[pages] ${files} files are more than Cloudflare's Free plan takes (${MAX_FILES}); lower CITY_PAGES in server/weatherPages/published.ts.`);
  process.exit(1);
}
