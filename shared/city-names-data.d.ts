import type { PageLang } from './langs.ts';

export type Names = Readonly<Partial<Record<PageLang, string>>>;

/** GeoNames id: the city's names in its page languages, where they differ from the English one. */
export declare const CITY_NAMES: Readonly<Record<string, Names>>;
/** Region names in the page languages, in REGIONS order. */
export declare const REGION_NAMES: readonly Names[];
