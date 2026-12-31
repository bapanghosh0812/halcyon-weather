import { CITIES, COUNTRIES, REGIONS, type City } from '../../shared/cities.ts';
import { CITY_NAMES, REGION_NAMES } from '../../shared/city-names-data.js';
import { LANGS, LANG_INFO, type Lang, type PageLang } from '../../shared/langs.ts';
import { isFound } from './found.ts';
import { demand, isPublished } from './published.ts';

/**
 * Lookups over the city catalogue (about 65,000 places) for building the
 * pages: by address, by country and state, and by position.
 */

export { CITIES, type City };

// Every lookup table is built on first use.
let bySlug: Map<string, City> | null = null;

export const citiesBySlug = (slug: string): City | undefined => (bySlug ??= new Map<string, City>(CITIES.map((c) => [c.slug, c]))).get(slug);

/** Whether a city has a published page in a language. */
export const hasLang = (city: City, lang: Lang): boolean => isPublished(city, lang);

/** The languages a city's page is published in, English first. */
export const langsOf = (city: City): Lang[] => LANGS.filter((lang) => hasLang(city, lang));

/** The towns most people look for in a language. */
export const mostVisited = (lang: Lang, count: number): City[] =>
  CITIES.filter((c) => hasLang(c, lang))
    .sort((a, b) => demand(b, lang) - demand(a, lang))
    .slice(0, count);

/** The smallest state page worth having: fewer towns are listed on the country's page. */
const REGION_MIN = 4;
/** Whether a country's or a state's page exists in a language. */
export const countryPublished = (country: CountryEntry, lang: Lang): boolean => isFound('country', country.code, lang) || country.cities.some((c) => hasLang(c, lang));
export function regionPublished(index: number, lang: Lang): boolean {
  if (isFound('region', index, lang)) return true;
  let count = 0;
  for (const c of citiesInRegion(index)) if (hasLang(c, lang) && ++count >= REGION_MIN) return true;
  return false;
}

/** The city's name in a language: its own name there, or the English one. */
export function cityName(city: City, lang: Lang): string {
  if (lang === 'en') return city.name;
  return CITY_NAMES[String(city.id)]?.[lang] ?? city.name;
}

export function regionName(index: number, lang: Lang): string {
  const row = REGIONS[index];
  if (!row) return '';
  if (lang === 'en') return row[2];
  return REGION_NAMES[index]?.[lang as PageLang] ?? row[2];
}

const displayNames = new Map<Lang, Intl.DisplayNames | null>();

/** A country's name in a language, from the runtime's own CLDR data (English: the catalogue's). */
export function countryName(code: string, lang: Lang): string {
  const english = COUNTRIES[code]?.[0] ?? code;
  if (lang === 'en') return english;
  let names = displayNames.get(lang);
  if (names === undefined) {
    try {
      names = new Intl.DisplayNames([LANG_INFO[lang].tag], { type: 'region', fallback: 'none' });
    } catch {
      names = null;
    }
    displayNames.set(lang, names);
  }
  const local = names?.of(code);
  return local && local !== code ? local : english;
}

/* ---------------- Countries and regions ---------------- */

export interface CountryEntry {
  code: string;
  slug: string;
  /** Biggest first. */
  cities: City[];
}

const countries = new Map<string, CountryEntry>();
const countriesBySlug = new Map<string, CountryEntry>();
/** Country code → region slug → region index. */
const regionSlugs = new Map<string, Map<string, number>>();
const regionCities = new Map<number, City[]>();

let indexed = false;
function indexCountries(): void {
  if (indexed) return;
  indexed = true;
  for (const city of CITIES) {
    let entry = countries.get(city.countryCode);
    if (!entry) {
      entry = { code: city.countryCode, slug: city.countrySlug, cities: [] };
      countries.set(city.countryCode, entry);
      countriesBySlug.set(entry.slug, entry);
    }
    entry.cities.push(city);
    if (city.regionIndex >= 0) {
      const list = regionCities.get(city.regionIndex) ?? [];
      list.push(city);
      regionCities.set(city.regionIndex, list);
    }
  }
  REGIONS.forEach(([cc, , , slug], index) => {
    const map = regionSlugs.get(cc) ?? new Map<string, number>();
    map.set(slug, index);
    regionSlugs.set(cc, map);
  });
}

export const allCountries = (): CountryEntry[] => {
  indexCountries();
  return [...countries.values()];
};
export const countryBySlug = (slug: string): CountryEntry | undefined => {
  indexCountries();
  return countriesBySlug.get(slug);
};
export const countryByCode = (code: string): CountryEntry | undefined => {
  indexCountries();
  return countries.get(code);
};
export const regionIndexBySlug = (countryCode: string, slug: string): number | undefined => {
  indexCountries();
  return regionSlugs.get(countryCode)?.get(slug);
};
/** A region's cities, biggest first. */
export const citiesInRegion = (index: number): City[] => {
  indexCountries();
  return regionCities.get(index) ?? [];
};
export const regionSlug = (index: number): string => REGIONS[index]?.[3] ?? '';

/* ---------------- Addresses ---------------- */

const prefix = (lang: Lang) => (lang === 'en' ? '' : `/${lang}`);
export const indexPath = (lang: Lang) => `${prefix(lang)}/weather`;
export const cityPath = (city: City, lang: Lang) => `${prefix(lang)}/weather/${city.slug}`;
export const countryPath = (country: { slug: string }, lang: Lang) => `${prefix(lang)}/weather/country/${country.slug}`;
export const regionPath = (country: { slug: string }, index: number, lang: Lang) => `${countryPath(country, lang)}/${regionSlug(index)}`;

/**
 * Where to send a reader for a town: its page in their language, else in
 * English, else whichever it has. For hub pages in a language few of their
 * towns are published in; null when the town has no page at all.
 */
export function cityHref(city: City, lang: Lang): string | null {
  if (hasLang(city, lang)) return cityPath(city, lang);
  const other = hasLang(city, 'en') ? 'en' : langsOf(city)[0];
  return other ? cityPath(city, other) : null;
}

/** A hub page's towns: those with a page in its language; where there are hardly any, the biggest with a page at all. */
export function hubCities(cities: City[], lang: Lang, least: number): City[] {
  const own = cities.filter((c) => hasLang(c, lang));
  if (own.length >= least) return own;
  const others = cities.filter((c) => !hasLang(c, lang) && cityHref(c, lang)).slice(0, least - own.length);
  return [...own, ...others].sort((a, b) => b.population - a.population);
}

/* ---------------- Nearby places ---------------- */

/** One-degree cells of latitude and longitude → the cities inside. */
let gridCells: Map<string, City[]> | null = null;
const cell = (lat: number, lon: number) => `${Math.floor(lat)}:${Math.floor(lon)}`;
function grid(): Map<string, City[]> {
  if (gridCells) return gridCells;
  gridCells = new Map<string, City[]>();
  for (const city of CITIES) {
    const key = cell(city.latitude, city.longitude);
    const list = gridCells.get(key) ?? [];
    list.push(city);
    gridCells.set(key, list);
  }
  return gridCells;
}

export function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/**
 * Places to link from a city's page: the closest ones with a page in the
 * language, then the biggest within about 150 km that aren't among them.
 */
export function nearbyCities(city: City, lang: Lang, count = 12, keep: (c: City) => boolean = () => true): City[] {
  const closest = closestCities(city, lang, count + 40, keep);
  const near = closest.slice(0, count - 4);
  const big = closest
    .slice(count - 4)
    .filter((c) => c.countryCode === city.countryCode && distanceKm(city, c) <= 150)
    .sort((a, b) => b.population - a.population)
    .slice(0, count - near.length);
  return [...near, ...big];
}

/** Each region's middle, from its five biggest towns, by country; worked out once per country. */
const regionCentres = new Map<string, { index: number; latitude: number; longitude: number }[]>();
function centresOf(countryCode: string): { index: number; latitude: number; longitude: number }[] {
  const known = regionCentres.get(countryCode);
  if (known) return known;
  const centres: { index: number; latitude: number; longitude: number }[] = [];
  REGIONS.forEach(([cc], index) => {
    if (cc !== countryCode) return;
    const top = citiesInRegion(index).slice(0, 5);
    if (!top.length) return;
    centres.push({ index, latitude: top.reduce((n, c) => n + c.latitude, 0) / top.length, longitude: top.reduce((n, c) => n + c.longitude, 0) / top.length });
  });
  regionCentres.set(countryCode, centres);
  return centres;
}

/** The regions of the same country closest to this one that have pages in the language. */
export function nearbyRegions(countryCode: string, index: number, lang: Lang, count = 8): number[] {
  const centres = centresOf(countryCode);
  const self = centres.find((c) => c.index === index);
  if (!self) return [];
  return centres
    .filter((c) => c.index !== index && regionPublished(c.index, lang))
    .map((c) => ({ index: c.index, d: distanceKm(self, c) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map((c) => c.index);
}

/**
 * Places for an air quality page to link to: the closest that pass `keep`,
 * from the town's own region and the three regions nearest it. It uses only
 * the region lists already built for every page, not the map grid, so it
 * adds no start-up work to the Worker.
 */
export function nearbyInRegions(city: City, lang: Lang, count: number, keep: (c: City) => boolean): City[] {
  if (city.regionIndex < 0) return [];
  const regions = [city.regionIndex, ...nearbyRegions(city.countryCode, city.regionIndex, lang, 3)];
  return regions
    .flatMap((index) => citiesInRegion(index).filter((c) => c.id !== city.id && hasLang(c, lang) && keep(c)).slice(0, 60))
    .map((c) => ({ c, d: distanceKm(city, c) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map((x) => x.c);
}

/**
 * The closest places with a page in the language, nearest first, preferring the
 * same country; searches outward a ring of cells at a time.
 */
function closestCities(city: City, lang: Lang, count: number, keep: (c: City) => boolean): City[] {
  const lat = Math.floor(city.latitude);
  const lon = Math.floor(city.longitude);
  const found = new Map<number, { c: City; d: number }>();
  for (let ring = 0; ring <= 6; ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        let x = lon + dx;
        if (x < -180) x += 360;
        if (x >= 180) x -= 360;
        for (const c of grid().get(`${lat + dy}:${x}`) ?? []) {
          if (c.id === city.id || !hasLang(c, lang) || !keep(c)) continue;
          found.set(c.id, { c, d: distanceKm(city, c) + (c.countryCode === city.countryCode ? 0 : 5000) });
        }
      }
    }
    // Everything within `reach` has been seen: once enough places are that close, nothing further out can beat them.
    const reach = ring * 111 * Math.max(0.2, Math.cos((city.latitude * Math.PI) / 180));
    if (ring >= 1 && [...found.values()].filter((f) => f.d < reach).length >= count) break;
  }
  return [...found.values()]
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map((f) => f.c);
}
