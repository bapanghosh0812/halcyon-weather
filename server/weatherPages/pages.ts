import { CITY_NAMES } from '../../shared/city-names-data.js';
import { LANGS, type Lang } from '../../shared/langs.ts';
import { cellOf, type MapTown } from '../../shared/map-cells.ts';
import { REGIONS } from '../../shared/cities.ts';
import {
  CITIES,
  allCountries,
  citiesInRegion,
  cityPath,
  countryByCode,
  countryPath,
  countryPublished,
  hasLang,
  indexPath,
  regionPath,
  regionPublished,
  type City,
} from './catalog.ts';
import { renderCountry, renderIndex, renderRegion } from './hubs.ts';
import { landingPath, renderLanding } from './landing.ts';
import { shardOf, type TownRow } from './live.ts';
import { MONTH_SLUGS, monthPath, renderMonth } from './months.ts';
import { isAirPublished, monthPages } from './published.ts';
import { aqiPath, renderAqiPage, renderCityPage, type Baked } from './render.ts';
import { WATCH_SLUGS, renderWatch, watchLangs, watchPath, type WatchKind } from './season.ts';

/** Every published page: the build writes each to a file, the sitemaps list them, the dev server draws them. */

export interface PageVersion {
  lang: Lang;
  path: string;
}

export interface PublishedPage extends PageVersion {
  kind: 'landing' | 'index' | 'country' | 'region' | 'watch' | 'city' | 'aqi' | 'month';
  /** India's pages come first in the sitemaps. */
  india: boolean;
  /** The same page in every language it exists in, this one included. */
  versions: PageVersion[];
  city?: City;
  render(site: string, baked?: Baked | null): string;
}

/** One page in all its languages. */
function versions(page: Omit<PublishedPage, 'lang' | 'path' | 'versions' | 'render'>, langs: readonly Lang[], path: (lang: Lang) => string, render: (lang: Lang, site: string, baked: Baked | null) => string | null): PublishedPage[] {
  const all = langs.map((lang) => ({ lang, path: path(lang) }));
  return all.map((v) => ({
    ...page,
    ...v,
    versions: all,
    render: (site, baked = null) => {
      const html = render(v.lang, site, baked);
      if (html === null) throw new Error(`${v.path} has nothing to show`);
      return html;
    },
  }));
}

let pages: PublishedPage[] | null = null;

/** Biggest towns first within each kind. The English front page is the app itself, so it is not here. */
export function publishedPages(): PublishedPage[] {
  if (pages) return pages;
  const out: PublishedPage[] = [];
  out.push(...versions({ kind: 'landing', india: true }, LANGS.filter((l) => l !== 'en'), landingPath, renderLanding));
  out.push(...versions({ kind: 'index', india: true }, LANGS, indexPath, renderIndex));
  for (const country of allCountries()) {
    const india = country.code === 'IN';
    out.push(
      ...versions(
        { kind: 'country', india },
        LANGS.filter((l) => countryPublished(country, l)),
        (l) => countryPath(country, l),
        (l, site) => renderCountry(l, country, site),
      ),
    );
    for (const kind of Object.keys(WATCH_SLUGS) as WatchKind[]) {
      const langs = watchLangs(country, kind);
      out.push(
        ...versions(
          { kind: 'watch', india },
          langs,
          (l) => watchPath(kind, country, l),
          (l, site) => renderWatch(kind, country, l, site),
        ),
      );
    }
  }
  REGIONS.forEach(([code], index) => {
    const country = countryByCode(code);
    if (!country || !citiesInRegion(index).length) return;
    out.push(
      ...versions(
        { kind: 'region', india: code === 'IN' },
        LANGS.filter((l) => regionPublished(index, l)),
        (l) => regionPath(country, index, l),
        (l, site) => renderRegion(l, country, index, site),
      ),
    );
  });
  for (const city of CITIES) {
    const india = city.countryCode === 'IN';
    const langs = LANGS.filter((l) => hasLang(city, l));
    if (!langs.length) continue;
    out.push(
      ...versions(
        { kind: 'city', india, city },
        langs,
        (l) => cityPath(city, l),
        (l, site, baked) => renderCityPage(city, l, site, baked),
      ),
      ...versions(
        { kind: 'aqi', india, city },
        langs.filter((l) => isAirPublished(city, l)),
        (l) => aqiPath(city, l),
        (l, site, baked) => renderAqiPage(city, l, site, baked),
      ),
    );
    const monthly = monthPages(city);
    if (!monthly.length) continue;
    MONTH_SLUGS.forEach((_, month) => {
      out.push(
        ...versions(
          { kind: 'month', india },
          monthly,
          (l) => monthPath(city, l, month),
          (l, site) => renderMonth(city, l, month, site),
        ),
      );
    });
  }
  return (pages = out);
}

/** The lists behind /towns/<list>.json: every town, so even those without a file open with live weather. */
export function townLists(): Map<string, TownRow[]> {
  const lists = new Map<string, TownRow[]>();
  for (const c of CITIES) {
    const names = CITY_NAMES[String(c.id)];
    const row: TownRow = [c.slug, c.name, c.region, c.country, c.countryCode, c.latitude, c.longitude];
    if (names && Object.keys(names).length) row.push(names as Record<string, string>);
    const list = lists.get(shardOf(c.slug)) ?? [];
    list.push(row);
    lists.set(shardOf(c.slug), list);
  }
  return lists;
}

/** Names on one piece of the rain map: enough for the closest zoom, small enough for a slow phone. */
const TOWNS_PER_PIECE = 400;

/** The files behind /map/<column>_<row>.json: each piece's biggest towns. */
export function mapPieces(): Map<string, MapTown[]> {
  const pieces = new Map<string, MapTown[]>();
  for (const c of CITIES) {
    const cell = cellOf(c.latitude, c.longitude);
    const list = pieces.get(cell) ?? [];
    if (list.length >= TOWNS_PER_PIECE) continue;
    const names = CITY_NAMES[String(c.id)];
    const row: MapTown = [c.name, c.latitude, c.longitude, c.population];
    if (names && Object.keys(names).length) row.push(names as Record<string, string>);
    list.push(row);
    pieces.set(cell, list);
  }
  return pieces;
}
