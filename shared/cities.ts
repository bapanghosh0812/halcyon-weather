import { CITY_ROWS, COUNTRIES, REGIONS } from './cities-data.js';
import { langsFromBits, type PageLang } from './langs.ts';

export { COUNTRIES, REGIONS };

/**
 * A place with its own weather page: every town and city of 5,000 people or
 * more in GeoNames (built by scripts/build-cities.mjs).
 */
export interface City {
  /** GeoNames id; negative for the few places GeoNames' list doesn't have. */
  id: number;
  slug: string;
  /** English name. */
  name: string;
  /** State or province, in English; '' when GeoNames gives none. */
  region: string;
  /** Index into REGIONS, or -1. */
  regionIndex: number;
  regionSlug: string;
  /** Country, in English. */
  country: string;
  countrySlug: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  population: number;
  capital: boolean;
  /** A capital or a city of half a million people: it has pages in every language. */
  big: boolean;
  /** The languages besides English that the city has pages in. */
  langs: readonly PageLang[];
  /** Wikidata id, or ''. */
  wikidata: string;
}

const langSets = new Map<number, readonly PageLang[]>();
const langsFor = (bits: number) => {
  let langs = langSets.get(bits);
  if (!langs) {
    langs = langsFromBits(bits);
    langSets.set(bits, langs);
  }
  return langs;
};

/** Biggest first. */
export const CITIES: readonly City[] = CITY_ROWS.map(([id, slug, name, region, countryCode, latitude, longitude, population, flags, langs, wikidata]) => {
  const r = region >= 0 ? REGIONS[region] : undefined;
  const country = COUNTRIES[countryCode];
  return {
    id,
    slug,
    name,
    region: r?.[2] ?? '',
    regionIndex: r ? region : -1,
    regionSlug: r?.[3] ?? '',
    country: country?.[0] ?? countryCode,
    countrySlug: country?.[1] ?? countryCode.toLowerCase(),
    countryCode,
    latitude,
    longitude,
    population,
    capital: (flags & 1) === 1,
    big: (flags & 2) === 2,
    langs: langsFor(langs),
    wikidata,
  };
});
