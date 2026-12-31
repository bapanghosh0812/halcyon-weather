/**
 * The static files behind the place search (/find/…): India's villages from data/places-in.txt.gz
 * with the world's towns, split by sound so one search reads only a few. Written into dist/ by
 * scripts/build-pages.mts and served from memory by the dev server.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CITIES, type City } from '../shared/cities.ts';
import { CITY_NAMES } from '../shared/city-names-data.js';
import { filesOfPlace, HEAD_FILES, keyLetters, plain, sound, TWO_FILES } from '../src/core/search/sound.ts';

export interface SourcePlace {
  name: string;
  district: string;
  state: string;
  cc: string;
  latitude: number;
  longitude: number;
  size: number;
  city?: City;
}

export function indianPlaces(): SourcePlace[] {
  const text = gunzipSync(readFileSync(new URL('../data/places-in.txt.gz', import.meta.url))).toString('utf8');
  const out: SourcePlace[] = [];
  let state = '';
  let district = '';
  let y = 0;
  let x = 0;
  for (const line of text.split('\n')) {
    if (line.startsWith('@')) {
      [state = '', district = ''] = line.slice(1).split('|');
      y = 0;
      x = 0;
      continue;
    }
    const [name, north, east, size] = line.split('|');
    if (!name) continue;
    y += parseInt(north!, 36);
    x += parseInt(east!, 36);
    out.push({ name, district, state, cc: 'IN', latitude: y / 500, longitude: x / 500, size: Number(size ?? 0) });
  }
  return out;
}

const sizeOf = (people: number) => (people >= 5e6 ? 7 : people >= 1e6 ? 6 : people >= 3e5 ? 5 : people >= 1e5 ? 4 : people >= 3e4 ? 3 : people >= 5000 ? 2 : 1);

/** Every place once: a town that has a weather page takes its district from the village list and replaces that entry. */
export function allPlaces(): SourcePlace[] {
  const villages = indianPlaces();
  const cell = (lat: number, lon: number) => `${Math.floor(lat * 10)}|${Math.floor(lon * 10)}`;
  const near = new Map<string, SourcePlace[]>();
  for (const v of villages) {
    const key = cell(v.latitude, v.longitude);
    const list = near.get(key);
    if (list) list.push(v);
    else near.set(key, [v]);
  }
  const replaced = new Set<SourcePlace>();
  const towns = CITIES.map((city): SourcePlace => {
    let district = '';
    let state = city.region;
    if (city.countryCode === 'IN') {
      const heard = sound(plain(city.name));
      const around: SourcePlace[] = [];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) around.push(...(near.get(cell(city.latitude + i / 10, city.longitude + j / 10)) ?? []));
      const gap = (v: SourcePlace) => Math.hypot(v.latitude - city.latitude, v.longitude - city.longitude);
      around.sort((a, b) => gap(a) - gap(b));
      const twins = around.filter((v) => gap(v) < 0.08 && sound(plain(v.name)) === heard);
      for (const twin of twins) replaced.add(twin);
      const home = twins[0] ?? around[0];
      district = home?.district ?? '';
      state ||= home?.state ?? '';
    }
    return { name: city.name, district, state, cc: city.countryCode, latitude: city.latitude, longitude: city.longitude, size: sizeOf(city.population), city };
  });
  return [...towns, ...villages.filter((v) => !replaced.has(v))];
}

const code = (value: number) => Math.round(value * 500).toString(36);

/** File name (without .json) → its text. */
export function findFiles(): Map<string, string> {
  interface Draft {
    areas: Map<string, number>;
    /** Lines by the key letters they share, so a search can pass over whole groups. */
    groups: Map<string, string[]>;
  }
  const drafts = new Map<string, Draft>();
  const put = (file: string, key: string, p: SourcePlace) => {
    let draft = drafts.get(file);
    if (!draft) drafts.set(file, (draft = { areas: new Map(), groups: new Map() }));
    const area = JSON.stringify([p.district, p.state, p.cc]);
    let at = draft.areas.get(area);
    if (at === undefined) draft.areas.set(area, (at = draft.areas.size));
    let lines = draft.groups.get(key);
    if (!lines) draft.groups.set(key, (lines = []));
    lines.push(`${p.name}|${at}|${code(p.latitude + 90)}|${code(p.longitude + 180)}|${p.size}${p.city && CITY_NAMES[String(p.city.id)] ? `|${p.city.slug}` : ''}`);
  };
  const names = new Map<string, Record<string, string>>();
  for (const p of allPlaces()) {
    const heard = sound(plain(p.name));
    const key = keyLetters(heard);
    for (const file of filesOfPlace(heard, p.size)) put(file, key, p);
    // The well-known places answer the shortest and the most mistaken spellings from one file.
    const city = p.city;
    if (city && (city.capital || city.population >= (p.cc === 'IN' ? 80_000 : 400_000))) put('top', key, p);
    if (city) {
      for (const [lang, name] of Object.entries(CITY_NAMES[String(city.id)] ?? {})) {
        if (!name || name === city.name) continue;
        if (!names.has(lang)) names.set(lang, {});
        names.get(lang)![city.slug] = name;
      }
    }
  }
  const out = new Map<string, string>();
  const all = ['top', ...Array.from({ length: TWO_FILES }, (_, i) => `s${i}`), ...Array.from({ length: HEAD_FILES }, (_, i) => `h${i}`)];
  for (const file of all) {
    const draft = drafts.get(file);
    out.set(file, JSON.stringify({ a: draft ? [...draft.areas.keys()].map((a) => JSON.parse(a) as unknown) : [], p: draft ? [...draft.groups.keys()].sort().map((key) => `#${key}\n${draft.groups.get(key)!.sort().join('\n')}`).join('\n') : '' }));
  }
  for (const [lang, list] of names) out.set(`n-${lang}`, JSON.stringify(list));
  return out;
}
