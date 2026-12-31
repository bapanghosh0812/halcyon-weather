// Builds shared/climate-data.js: the usual weather of every published place, month by month.
//
//   node --experimental-strip-types scripts/build-climate.mts --cru <folder>
//
// <folder> holds grid_10min_{tmp,dtr,pre,reh,wnd,elv}.dat.gz from the Climatic Research Unit,
// University of East Anglia (https://crudata.uea.ac.uk/cru/data/hrg/tmc/): averages of weather
// stations for 1961 to 1990 on a grid of about 18 km (New, Lister, Hulme and Makin, 2002).
// Each town's own height comes from Open Topo Data and is kept in scripts/.cache/climate.json,
// so a second run only asks for new towns.
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import { CITIES, type City } from '../shared/cities.ts';
import type { Lang } from '../shared/langs.ts';
import { demand } from '../server/weatherPages/published.ts';

const folder = process.argv[process.argv.indexOf('--cru') + 1];
if (!process.argv.includes('--cru') || !folder) throw new Error('Say where the CRU files are: --cru <folder>');

const CACHE = 'scripts/.cache/climate.json';
/** Somewhat more pages than are published, so the selection can move without a new run. */
const PAGES = 17_000;
/** A town on the coast may lie in a sea cell: the nearest land cell this many steps away will do. */
const REACH = 3;

const rows: { city: City; score: number }[] = [];
for (const city of CITIES) for (const lang of ['en', ...city.langs] as Lang[]) rows.push({ city, score: demand(city, lang) });
rows.sort((a, b) => b.score - a.score);
const cities = [...new Set(rows.slice(0, PAGES).map((r) => r.city))];

/* ---------------- Heights ---------------- */

mkdirSync('scripts/.cache', { recursive: true });
const heights = existsSync(CACHE) ? (JSON.parse(readFileSync(CACHE, 'utf8')) as { heights: Record<string, number> }).heights : {};
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const missing = cities.filter((c) => heights[c.id] === undefined);
for (let i = 0; i < missing.length; i += 100) {
  const part = missing.slice(i, i + 100);
  // The public service asks for at most one request a second, 100 places each.
  const response = await fetch(`https://api.opentopodata.org/v1/mapzen?locations=${part.map((c) => `${c.latitude},${c.longitude}`).join('|')}`).catch(() => null);
  const data = response?.ok ? ((await response.json()) as { results?: { elevation?: number | null }[] }) : null;
  data?.results?.forEach((r, k) => {
    if (typeof r.elevation === 'number') heights[part[k]!.id] = Math.max(-430, Math.round(r.elevation));
  });
  await pause(1100);
}
writeFileSync(CACHE, JSON.stringify({ heights }));

/* ---------------- Climate ---------------- */

const column = (lon: number) => Math.floor((lon + 180) * 6) % 2160;
const line = (lat: number) => Math.floor((lat + 90) * 6);
const keyOf = (y: number, x: number) => y * 2160 + ((x + 2160) % 2160);

/** The cells around every town, so only those are kept in memory. */
const wanted = new Set<number>();
for (const c of cities) for (let dy = -REACH; dy <= REACH; dy++) for (let dx = -REACH; dx <= REACH; dx++) wanted.add(keyOf(line(c.latitude) + dy, column(c.longitude) + dx));

async function grid(name: string, values: number): Promise<Map<number, number[]>> {
  const out = new Map<number, number[]>();
  const input = createReadStream(join(folder as string, `grid_10min_${name}.dat.gz`)).pipe(createGunzip());
  for await (const text of createInterface({ input, crlfDelay: Infinity })) {
    const key = keyOf(line(Number(text.slice(0, 9))), column(Number(text.slice(9, 18))));
    if (wanted.has(key))
      out.set(
        key,
        text
          .slice(18)
          .trim()
          .split(/\s+/)
          .slice(0, values)
          .map(Number),
      );
  }
  return out;
}

const [tmp, dtr, pre, reh, wnd, elv] = await Promise.all([grid('tmp', 12), grid('dtr', 12), grid('pre', 12), grid('reh', 12), grid('wnd', 12), grid('elv', 1)]);
const complete = (key: number) => [tmp, dtr, pre, reh, wnd, elv].every((g) => g.get(key)?.every(Number.isFinite));

/** The town's own cell, or the nearest one with data. */
function cellFor(c: City): number | null {
  const y = line(c.latitude);
  const x = column(c.longitude);
  let best: { key: number; d: number } | null = null;
  for (let dy = -REACH; dy <= REACH; dy++)
    for (let dx = -REACH; dx <= REACH; dx++) {
      const key = keyOf(y + dy, x + dx);
      const d = ((y + dy + 0.5) / 6 - 90 - c.latitude) ** 2 + (((x + dx + 0.5) / 6 - 180 - c.longitude) * Math.cos((c.latitude * Math.PI) / 180)) ** 2;
      if ((!best || d < best.d) && complete(key)) best = { key, d };
    }
  return best?.key ?? null;
}

const index = new Map<number, number>();
const cells: string[] = [];
const places: string[] = [];
for (const c of [...cities].sort((a, b) => a.id - b.id)) {
  const key = cellFor(c);
  const height = heights[c.id];
  if (key === null || height === undefined) continue;
  let at = index.get(key);
  if (at === undefined) {
    at = cells.length;
    index.set(key, at);
    const tenths = [tmp, dtr, pre, reh, wnd].flatMap((g) => g.get(key)!.map((v) => Math.round(v * 10)));
    cells.push(JSON.stringify([Math.round(elv.get(key)![0]! * 1000), ...tenths]));
  }
  places.push(`${JSON.stringify(String(c.id))}:[${at},${height}]`);
}
writeFileSync(
  'shared/climate-data.js',
  `// Generated by scripts/build-climate.mts; do not edit. Averages for 1961 to 1990: CRU CL 2.0, Climatic Research Unit,\n` +
    `// University of East Anglia (New et al. 2002), Open Database License. Heights: Open Topo Data (Mapzen terrain tiles).\n` +
    `/** Height of the grid cell in metres, then 12 months each, in tenths: mean temperature, daily range, rain, humidity, wind (m/s). */\n` +
    `export const CLIMATE_CELLS = [\n${cells.join(',\n')}\n];\n` +
    `/** Place id: [cell, height of the town in metres]. */\n` +
    `export const CLIMATE_PLACES = {\n${places.join(',\n')}\n};\n`,
);
console.log(`[climate] ${cells.length} cells, ${places.length} of ${cities.length} places`);
