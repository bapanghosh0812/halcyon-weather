// Writes the weather pages into dist/ after the app is built (npm run build runs it).
//
//   node --experimental-strip-types scripts/build-pages.mts [folder]
//
// Every page is a plain file, so Cloudflare serves it free of charge, however many visitors or
// crawlers come. In Cloudflare's builder the day's forecast of the 1,500 most-visited towns is put
// into their pages too (for search engines and slow phones); a daily rebuild keeps it fresh, see
// README. BAKE_TOWNS changes the number (0: none); elsewhere it is off unless set.
//
// The pages of some languages end up in <folder>-pages, for the second Worker (worker-config.mjs).
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { City } from '../shared/cities.ts';
import { SITE_URL } from '../shared/site.ts';
import { bakeCandidates, bakePages, type BakedTown } from './bake.mts';
import { PAGES_WORKER } from './worker-config.mjs';
import { findFiles } from '../dev/find-files.ts';
import { sitemapFiles } from '../dev/sitemaps.ts';
import { usualPieces } from '../server/weatherPages/climate.ts';
import { mapPieces, publishedPages, townLists, type PublishedPage } from '../server/weatherPages/pages.ts';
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
const set = process.env.BAKE_TOWNS?.trim();
const towns = set ? Number(set) || 0 : process.env.WORKERS_CI ? 1500 : 0;
const wanted = towns ? bakeCandidates(pages, towns) : [];
// The forecasts are fetched while the pages that need none are written.
const baking: Promise<Map<City, BakedTown>> = bakePages(pages, wanted);
const waiting = new Set(wanted);
const render = (page: PublishedPage, town?: BakedTown) => write(`${page.path.slice(1)}.html`, page.render(site, town?.(page) ?? null));

for (const page of pages) if (!page.city || !waiting.has(page.city)) await render(page);
const baked = await baking;
for (const page of pages) if (page.city && waiting.has(page.city)) await render(page, baked.get(page.city));
await write('404.html', renderFallback(site));
for (const [name, rows] of townLists()) await write(`towns/${name}.json`, JSON.stringify(rows));
for (const [name, text] of findFiles()) await write(`find/${name}.json`, text);
for (const [name, rows] of mapPieces()) await write(`map/${name}.json`, JSON.stringify(rows));
for (const [name, rows] of usualPieces()) await write(`usual/${name}.json`, JSON.stringify(rows));
const today = new Date(started).toISOString().slice(0, 10);
for (const file of sitemapFiles(site, pages, (page) => ((page.kind === 'city' || page.kind === 'aqi') && page.city && baked.has(page.city) ? today : null))) await write(file.fileName, file.source);
await Promise.all(writing);

/** Moves the second Worker's languages out, with the files it needs of its own. */
const second = `${dist.replace(/[\\/]+$/, '')}-pages`;
rmSync(second, { recursive: true, force: true });
if (PAGES_WORKER.on) {
  mkdirSync(second, { recursive: true });
  for (const lang of PAGES_WORKER.langs) {
    const folder = join(dist, lang);
    if (!existsSync(folder)) continue;
    cpSync(folder, join(second, lang), { recursive: true });
    rmSync(folder, { recursive: true, force: true });
    // /hi/ belongs to its route: the front page is needed there too, to lead on to /hi.
    if (existsSync(`${folder}.html`)) copyFileSync(`${folder}.html`, join(second, `${lang}.html`));
  }
  copyFileSync(join(dist, '404.html'), join(second, '404.html'));
  // The same security headers as the main Worker's files.
  copyFileSync('public/_headers', join(second, '_headers'));
}

const count = (folder: string): number => readdirSync(folder, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(join(folder, e.name)) : 1), 0);
const parts = PAGES_WORKER.on ? [dist, second] : [dist];
const files = parts.map(count);
console.log(`[pages] ${pages.length} pages, ${baked.size} towns with today's forecast, ${files.join(' + ')} files (${parts.join(', ')}), ${Math.round(bytes / 1e6)} MB, ${Math.round((Date.now() - started) / 1000)} s`);
if (files.some((n) => n > MAX_FILES)) {
  console.error(`[pages] More than ${MAX_FILES} files in one Worker is more than Cloudflare's Free plan takes; lower CITY_PAGES in server/weatherPages/published.ts or move a language in scripts/worker-config.mjs.`);
  process.exit(1);
}
