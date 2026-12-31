import { CITIES, COUNTRIES, REGIONS, type City } from '../../shared/cities.ts';
import { LANGS, type Lang } from '../../shared/langs.ts';
import found from './found.json' with { type: 'json' };

/**
 * The addresses people found in Google (found.json, from Search Console). A page
 * named there is always published, whatever its rank and even in a language
 * foreign to the place: somebody searched for it, and a missing page is a
 * visitor and its search ranking lost.
 */

export type WantedKind = 'city' | 'aqi' | 'country' | 'region' | 'heatwave' | 'cold-wave' | 'rain';

export interface Wanted {
  kind: WantedKind;
  lang: Lang;
  /** A city's id, a country's code or a region's index. */
  id: number | string;
  clicks: number;
}

/** Times each listed page was clicked; a page only shown counts 0. */
export const FOUND_PATHS: ReadonlyMap<string, number> = new Map<string, number>([...found.seen.map((p): [string, number] => [p, 0]), ...Object.entries(found.clicked as Record<string, number>)]);

const WATCHES = ['heatwave', 'cold-wave', 'rain'] as const;

/** What an address names, or why it can name nothing. The front pages (/, /hi) always exist. */
export function readPath(path: string): Omit<Wanted, 'clicks'> | 'front' | 'unknown' {
  const parts = path.split('/').filter(Boolean);
  const lang = ((LANGS as readonly string[]).includes(parts[0] ?? '') ? parts.shift() : 'en') as Lang;
  if (!parts.length) return 'front';
  const [section, a, b, c] = parts;
  if (section !== 'weather' && section !== 'aqi') return 'unknown';
  if (!a) return 'front';
  if (section === 'weather' && a === 'country' && b) {
    const code = countryCodes().get(b);
    if (!code) return 'unknown';
    if (!c) return { kind: 'country', lang, id: code };
    const index = REGIONS.findIndex(([cc, , , slug]) => cc === code && slug === c);
    return index < 0 ? 'unknown' : { kind: 'region', lang, id: index };
  }
  const watch = WATCHES.find((w) => w === a);
  if (section === 'weather' && watch && b) {
    const code = countryCodes().get(b);
    return code ? { kind: watch, lang, id: code } : 'unknown';
  }
  const city = citySlugs().get(a);
  return city && !b ? { kind: section === 'aqi' ? 'aqi' : 'city', lang, id: city.id } : 'unknown';
}

let slugs: Map<string, City> | null = null;
const citySlugs = () => (slugs ??= new Map(CITIES.map((c) => [c.slug, c])));
let codes: Map<string, string> | null = null;
const countryCodes = () => (codes ??= new Map(Object.entries(COUNTRIES).map(([code, row]) => [row[1], code])));

/** Towns a found hub is sure to be able to link to. */
const HUB_SURE = 5;
function hubTowns(kind: WantedKind, id: number | string): City[] {
  if (kind === 'city' || kind === 'aqi') return [];
  return CITIES.filter((c) => (kind === 'region' ? c.regionIndex === id : c.countryCode === id)).slice(0, HUB_SURE);
}

let wanted: Map<string, number> | null = null;
/** Clicks on a page people found, or -1 when it isn't one of them. */
export function foundClicks(kind: WantedKind, id: number | string, lang: Lang): number {
  if (!wanted) {
    wanted = new Map();
    for (const [path, clicks] of FOUND_PATHS) {
      const page = readPath(path);
      if (typeof page === 'string') continue;
      // An air quality page has a weather page to go with it.
      for (const k of page.kind === 'aqi' ? (['aqi', 'city'] as const) : [page.kind]) {
        const key = `${k}:${page.id}:${page.lang}`;
        wanted.set(key, Math.max(clicks, wanted.get(key) ?? 0));
      }
      // A state's and a watch page lead back to the country's page.
      if (page.kind !== 'city' && page.kind !== 'aqi' && page.kind !== 'country') {
        const code = page.kind === 'region' ? (REGIONS[page.id as number]?.[0] as string) : (page.id as string);
        const key = `country:${code}:${page.lang}`;
        if (!wanted.has(key)) wanted.set(key, 0);
      }
      // A hub or watch page needs towns to link to, so its biggest ones are kept in English.
      for (const town of hubTowns(page.kind, page.id)) {
        const key = `city:${town.id}:en`;
        if (!wanted.has(key)) wanted.set(key, 0);
      }
    }
  }
  return wanted.get(`${kind}:${id}:${lang}`) ?? -1;
}
export const isFound = (kind: WantedKind, id: number | string, lang: Lang): boolean => foundClicks(kind, id, lang) >= 0;
