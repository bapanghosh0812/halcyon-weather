// Rebuilds data/places-in.txt.gz, every village, town and neighbourhood of India, from GeoNames (CC BY 4.0).
//
//   node scripts/build-places.mjs <folder>
//
// The folder holds IN.txt (from https://download.geonames.org/export/dump/IN.zip), admin1CodesASCII.txt and admin2Codes.txt.
// Format: a line "@state|district" opens a district; then "name|north|east|size" per place, the position in
// steps of 0.002° (base 36) from the line before, size left out when unknown.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const from = process.argv[2];
if (!from) throw new Error('usage: node scripts/build-places.mjs <folder with the GeoNames files>');
const read = (file) => readFileSync(join(from, file), 'utf8').split('\n').filter(Boolean);
const names = (file) => new Map(read(file).map((line) => line.split('\t')).map((r) => [r[0], r[2] || r[1]]));
const states = names('admin1CodesASCII.txt');
const districts = names('admin2Codes.txt');

/** Abandoned, historical and destroyed places are left out. */
const GONE = new Set(['PPLQ', 'PPLH', 'PPLW', 'PPLCH']);
const rows = [];
for (const line of read('IN.txt')) {
  const f = line.split('\t');
  if (f[6] !== 'P' || GONE.has(f[7])) continue;
  const name = f[2].replace(/[|@\n]/g, ' ').trim();
  if (!/[a-z]/i.test(name)) continue;
  const people = Number(f[14]) || 0;
  const size = people >= 5e6 ? 7 : people >= 1e6 ? 6 : people >= 3e5 ? 5 : people >= 1e5 ? 4 : people >= 3e4 ? 3 : people >= 5000 ? 2 : people >= 500 ? 1 : 0;
  rows.push({ name, lat: Number(f[4]), lon: Number(f[5]), size, state: states.get(`IN.${f[10]}`) ?? '', district: districts.get(`IN.${f[10]}.${f[11]}`) ?? '' });
}

// The same name within a kilometre is one place; the entry that knows the size is kept.
rows.sort((a, b) => b.size - a.size);
const cells = new Map();
const kept = rows.filter((r) => {
  const key = r.name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const y = Math.floor(r.lat * 50);
  const x = Math.floor(r.lon * 50);
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      if (cells.get(`${key}|${y + i}|${x + j}`)?.some((o) => Math.hypot(o.lat - r.lat, (o.lon - r.lon) * Math.cos((r.lat * Math.PI) / 180)) < 0.009)) return false;
    }
  }
  const at = `${key}|${y}|${x}`;
  cells.set(at, [...(cells.get(at) ?? []), r]);
  return true;
});

const groups = new Map();
for (const r of kept) {
  const key = `${r.state}|${r.district}`;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(r);
}
let out = '';
for (const key of [...groups.keys()].sort()) {
  out += `@${key}\n`;
  let y = 0;
  let x = 0;
  for (const r of groups.get(key).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.lat - b.lat))) {
    const north = Math.round(r.lat * 500);
    const east = Math.round(r.lon * 500);
    out += `${r.name}|${(north - y).toString(36)}|${(east - x).toString(36)}${r.size ? `|${r.size}` : ''}\n`;
    y = north;
    x = east;
  }
}
const packed = gzipSync(out, { level: 9 });
writeFileSync(new URL('../data/places-in.txt.gz', import.meta.url), packed);
console.log(`${kept.length} places of ${rows.length}, ${(packed.length / 1e6).toFixed(2)} MB`);
