/** Place search without Open-Meteo: the town lists the site already ships for its weather pages (GeoNames). */
import { getJson } from '../lib/http.ts';
import type { Place } from './model.ts';

type TownRow = [slug: string, name: string, region: string, country: string, cc: string, lat: number, lon: number, names?: Record<string, string>];

/** As scripts/build-cities.mjs spells a town's address. */
const slugify = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[øØ]/g, 'o')
    .replace(/[łŁ]/g, 'l')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Which list a town is in; the same sum as shardOf in server/weatherPages/live.ts. */
export function townList(slug: string): string {
  let hash = 0;
  for (let i = 0; i < slug.length; i++) hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  return (hash % 128).toString(36);
}

export async function searchTowns(query: string, lang: string, signal?: AbortSignal): Promise<Place[]> {
  const slug = slugify(query);
  if (slug.length < 2) return [];
  const rows = (await getJson(`/towns/${townList(slug)}.json`, signal ? { signal, timeoutMs: 8000 } : { timeoutMs: 8000 })) as TownRow[];
  // An exact name first, then names that begin with what was typed.
  const found = rows.filter((r) => r[0] === slug || r[0].startsWith(slug)).sort((a, b) => Number(b[0] === slug) - Number(a[0] === slug));
  return found.slice(0, 8).map(([id, name, region, country, cc, latitude, longitude, names]) => ({
    id: `town:${id}`,
    name: names?.[lang] ?? name,
    region: region || undefined,
    country,
    countryCode: cc,
    latitude,
    longitude,
  }));
}
