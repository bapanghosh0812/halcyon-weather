/** [country code, GeoNames admin1 code, English name, slug] */
export type RegionRow = readonly [countryCode: string, code: string, name: string, slug: string];

/**
 * [GeoNames id (negative for places GeoNames doesn't list), slug, English name,
 * region index (-1: none), country code, latitude, longitude, population,
 * flags (1 capital, 2 big), page languages (bits in PAGE_LANGS order), Wikidata id or '']
 */
export type CityRow = readonly [
  id: number,
  slug: string,
  name: string,
  region: number,
  countryCode: string,
  latitude: number,
  longitude: number,
  population: number,
  flags: number,
  langs: number,
  wikidata: string,
];

/** Country code: [English name, slug]. */
export declare const COUNTRIES: Readonly<Record<string, readonly [name: string, slug: string]>>;
export declare const REGIONS: readonly RegionRow[];
/** Biggest first. */
export declare const CITY_ROWS: readonly CityRow[];
