import { LANGS, LANG_INFO, type Lang } from '../shared/langs.ts';
import { CITIES, allCountries, citiesInRegion, cityPath, countryByCode, countryPath, hasLang, indexPath, regionPath } from '../server/weatherPages/catalog.ts';
import { REGIONS } from '../shared/cities.ts';
import { landingPath } from '../server/weatherPages/landing.ts';
import { aqiIndexed, aqiPath } from '../server/weatherPages/render.ts';
import { WATCH_SLUGS, watchLangs, watchPath, type WatchKind } from '../server/weatherPages/season.ts';

/**
 * Sitemaps for every page: an index at /sitemap.xml pointing to small files,
 * India first. The hub pages (home, about, privacy, terms, contact and the
 * country and state pages in every language) come first, with India's; then
 * each language's India city and air quality pages; then the rest of the
 * world's, biggest towns first. Every page is listed exactly once, and small
 * files let Search Console show how each part is indexed. Every address lists
 * its versions in the other languages (hreflang, with English as x-default),
 * so search engines show each reader the page in their language. The files
 * are built once per release and served as static files, so they cost the
 * Worker no CPU time.
 */

/** Small files, far under the format's 50,000 addresses and 50 MB, that search engines fetch and process quickly. */
export const SITEMAP_CHUNK = 5_000;
/** Hub pages exist in up to 30 languages each, so their files hold fewer addresses. */
const HUB_CHUNK = 1_000;
/** India's own languages and English go first, as most readers are in India. */
const INDIA_FIRST: Lang[] = ['en', 'hi', 'bn', 'mr', 'ta', 'te', 'gu', 'kn', 'ml', 'pa', 'or', 'ur'];
const LANG_ORDER: Lang[] = [...INDIA_FIRST.filter((l) => LANGS.includes(l)), ...LANGS.filter((l) => !INDIA_FIRST.includes(l))];

export interface SitemapFile {
  fileName: string;
  source: string;
}

/** One page and the same page in other languages. */
interface Entry {
  path: string;
  versions: { lang: Lang; path: string }[];
  /** Set on town pages, to put India's in files of their own. */
  india?: boolean;
}

/** Pages that exist once, in English only. */
const SINGLE_PAGES = ['/about', '/privacy', '/terms', '/contact'];

const escapeXml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function urlset(entries: Entry[], base: string, lastmod: string): string {
  const rows = entries.map(({ path, versions }) => {
    const links =
      versions.length > 1
        ? [
            ...versions.map((v) => `<xhtml:link rel="alternate" hreflang="${LANG_INFO[v.lang].tag}" href="${escapeXml(`${base}${v.path}`)}"/>`),
            ...versions.filter((v) => v.lang === 'en').map((v) => `<xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(`${base}${v.path}`)}"/>`),
          ].join('')
        : '';
    return `<url><loc>${escapeXml(`${base}${path}`)}</loc><lastmod>${lastmod}</lastmod>${links}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${rows.join('\n')}\n</urlset>\n`;
}

/** Every language version of one page becomes an entry that lists all of them. */
const group = (versions: { lang: Lang; path: string }[]): Entry[] => versions.map((v) => ({ path: v.path, versions }));

function hubEntries(): Entry[] {
  const out: Entry[] = SINGLE_PAGES.map((path) => ({ path, versions: [] }));
  // The front page: the app at / in English, a landing page at /<lang> for every other language.
  out.push(...group(LANGS.map((lang) => ({ lang, path: landingPath(lang) }))));
  out.push(...group(LANGS.map((lang) => ({ lang, path: indexPath(lang) }))));
  // Country, state and watch pages, India's first.
  const india: Entry[] = [];
  const world: Entry[] = [];
  const into = (cc: string) => (cc === 'IN' ? india : world);
  for (const country of allCountries()) {
    const list = into(country.code);
    list.push(...group(LANGS.filter((lang) => country.cities.some((c) => hasLang(c, lang))).map((lang) => ({ lang, path: countryPath(country, lang) }))));
    // Heat, cold and rain watch pages, for countries with enough big towns.
    const langs = watchLangs(country);
    for (const kind of Object.keys(WATCH_SLUGS) as WatchKind[]) list.push(...group(langs.map((lang) => ({ lang, path: watchPath(kind, country, lang) }))));
  }
  REGIONS.forEach(([cc], index) => {
    const country = countryByCode(cc);
    const cities = citiesInRegion(index);
    if (!country || !cities.length) return;
    into(cc).push(...group(LANGS.filter((lang) => cities.some((c) => hasLang(c, lang))).map((lang) => ({ lang, path: regionPath(country, index, lang) }))));
  });
  for (const e of world) e.india = false;
  return [...out, ...india, ...world];
}

/** The hub pages, in every language they exist in. */
export function hubPaths(): string[] {
  return hubEntries().map((e) => e.path);
}

export function cityPaths(lang: Lang): string[] {
  return CITIES.filter((c) => hasLang(c, lang)).map((c) => cityPath(c, lang));
}

function cityEntries(lang: Lang): Entry[] {
  return CITIES.filter((c) => hasLang(c, lang)).map((c) => ({
    path: cityPath(c, lang),
    india: c.countryCode === 'IN',
    versions: LANGS.filter((l) => hasLang(c, l)).map((l) => ({ lang: l, path: cityPath(c, l) })),
  }));
}

export function aqiPaths(lang: Lang): string[] {
  return CITIES.filter((c) => aqiIndexed(c) && hasLang(c, lang)).map((c) => aqiPath(c, lang));
}

function aqiEntries(lang: Lang): Entry[] {
  return CITIES.filter((c) => aqiIndexed(c) && hasLang(c, lang)).map((c) => ({
    path: aqiPath(c, lang),
    india: c.countryCode === 'IN',
    versions: LANGS.filter((l) => hasLang(c, l)).map((l) => ({ lang: l, path: aqiPath(c, l) })),
  }));
}

/** The sitemap's parts in order: file name stem, pages, pages per file. */
function sections(): [string, Entry[], number][] {
  const out: [string, Entry[], number][] = [['pages', hubEntries(), HUB_CHUNK]];
  // Entries keep the catalogue's order, biggest towns first.
  const weather = new Map(LANG_ORDER.map((lang) => [lang, cityEntries(lang)] as const));
  const air = new Map(LANG_ORDER.map((lang) => [lang, aqiEntries(lang)] as const));
  for (const lang of LANG_ORDER) {
    out.push([`india-weather-${lang}`, weather.get(lang)!.filter((e) => e.india), SITEMAP_CHUNK]);
    out.push([`india-aqi-${lang}`, air.get(lang)!.filter((e) => e.india), SITEMAP_CHUNK]);
  }
  for (const lang of LANG_ORDER) {
    out.push([`weather-${lang}`, weather.get(lang)!.filter((e) => !e.india), SITEMAP_CHUNK]);
    out.push([`aqi-${lang}`, air.get(lang)!.filter((e) => !e.india), SITEMAP_CHUNK]);
  }
  return out;
}

/** Every page, split into the site's own and India's pages, and the rest of the world's; each biggest towns first. */
export function pathGroups(): { india: string[]; world: string[] } {
  const india: string[] = [];
  const world: string[] = [];
  for (const [name, entries] of sections()) {
    for (const e of entries) (name === 'pages' ? (e.india === false ? world : india) : name.startsWith('india-') ? india : world).push(e.path);
  }
  return { india, world };
}

export function sitemapFiles(site: string, lastmod: string): SitemapFile[] {
  const base = site.replace(/\/$/, '');
  const files: SitemapFile[] = [];
  for (const [name, entries, size] of sections()) {
    for (let i = 0; i < entries.length; i += size) files.push({ fileName: `sitemaps/${name}-${i / size + 1}.xml`, source: urlset(entries.slice(i, i + size), base, lastmod) });
  }
  const index = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files
    .map((f) => `<sitemap><loc>${escapeXml(`${base}/${f.fileName}`)}</loc><lastmod>${lastmod}</lastmod></sitemap>`)
    .join('\n')}\n</sitemapindex>\n`;
  return [{ fileName: 'sitemap.xml', source: index }, ...files];
}
