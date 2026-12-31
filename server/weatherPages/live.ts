import type { Lang } from '../../shared/langs.ts';

/** What a page tells the browser about itself, so it can load the live weather (written into #place). */
export interface LivePlace {
  kind: 'city' | 'aqi';
  lang: Lang;
  name: string;
  place: string;
  lat: number;
  lon: number;
  cc: string;
  /** The town's air quality page, when it has one. */
  air?: string;
}

/** The heat, cold and rain pages: a country's biggest towns, ranked by the week ahead. */
export interface LiveWatch {
  kind: 'heat' | 'cold' | 'rain';
  lang: Lang;
  /** The country's name in the page's language. */
  name: string;
  cc: string;
  limit: number;
  towns: { name: string; path: string; lat: number; lon: number }[];
}

/** A town in /towns/<list>.json, for the towns without a file of their own: names by language only where they differ from English. */
export type TownRow = [slug: string, name: string, region: string, country: string, code: string, lat: number, lon: number, names?: Record<string, string>];

/** Which list a town is in. */
export function shardOf(slug: string): string {
  let hash = 0;
  for (let i = 0; i < slug.length; i++) hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  return (hash % 128).toString(36);
}
