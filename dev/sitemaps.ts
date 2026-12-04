import { LANGS, LANG_INFO, type Lang } from '../shared/langs.ts';
import { CITIES, allCountries, citiesInRegion, cityPath, countryByCode, countryPath, hasLang, indexPath, regionPath } from '../netlify/lib/weatherPages/catalog.ts';
import { REGIONS } from '../shared/cities.ts';
import { landingPath } from '../netlify/lib/weatherPages/landing.ts';
import { aqiIndexed, aqiPath } from '../netlify/lib/weatherPages/render.ts';
import { WATCH_SLUGS, watchLangs, watchPath, type WatchKind } from '../netlify/lib/weatherPages/season.ts';

/**
 * Sitemaps for every page: an index at /sitemap.xml pointing to one file of
 * hub pages (home, about, privacy, terms, contact and the country and state
 * pages in every language), to each language's city pages and to the air
 * quality pages of towns of 100,000 people or more. Every address
 * lists its versions in the other languages (hreflang, with English as
 * x-default), so search engines show each reader the page in their language.
 */

/** City files stay well under the format's 50,000 addresses and 50 MB with their language links. */
export const SITEMAP_CHUNK = 20_000;
/** Hub pages exist in up to 30 languages each, so their files hold fewer addresses. */
const HUB_CHUNK = 4_000;

export interface SitemapFile {
  fileName: string;
  source: string;
}

/** One page and the same page in other languages. */
interface Entry {
  path: string;
  versions: { lang: Lang; path: string }[];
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
  for (const country of allCountries()) {
    out.push(...group(LANGS.filter((lang) => country.cities.some((c) => hasLang(c, lang))).map((lang) => ({ lang, path: countryPath(country, lang) }))));
    // Heat, cold and rain watch pages, for countries with enough big towns.
    const langs = watchLangs(country);
    for (const kind of Object.keys(WATCH_SLUGS) as WatchKind[]) out.push(...group(langs.map((lang) => ({ lang, path: watchPath(kind, country, lang) }))));
  }
  REGIONS.forEach(([cc], index) => {
    const country = countryByCode(cc);
    const cities = citiesInRegion(index);
    if (!country || !cities.length) return;
    out.push(...group(LANGS.filter((lang) => cities.some((c) => hasLang(c, lang))).map((lang) => ({ lang, path: regionPath(country, index, lang) }))));
  });
  return out;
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
    versions: LANGS.filter((l) => hasLang(c, l)).map((l) => ({ lang: l, path: cityPath(c, l) })),
  }));
}

export function aqiPaths(lang: Lang): string[] {
  return CITIES.filter((c) => aqiIndexed(c) && hasLang(c, lang)).map((c) => aqiPath(c, lang));
}

function aqiEntries(lang: Lang): Entry[] {
  return CITIES.filter((c) => aqiIndexed(c) && hasLang(c, lang)).map((c) => ({
    path: aqiPath(c, lang),
    versions: LANGS.filter((l) => hasLang(c, l)).map((l) => ({ lang: l, path: aqiPath(c, l) })),
  }));
}

export function sitemapFiles(site: string, lastmod: string): SitemapFile[] {
  const base = site.replace(/\/$/, '');
  const files: SitemapFile[] = [];
  const hubs = hubEntries();
  for (let i = 0; i < hubs.length; i += HUB_CHUNK) {
    files.push({ fileName: `sitemaps/pages-${i / HUB_CHUNK + 1}.xml`, source: urlset(hubs.slice(i, i + HUB_CHUNK), base, lastmod) });
  }
  for (const lang of LANGS) {
    const entries = cityEntries(lang);
    for (let i = 0; i < entries.length; i += SITEMAP_CHUNK) {
      files.push({ fileName: `sitemaps/${lang}-${i / SITEMAP_CHUNK + 1}.xml`, source: urlset(entries.slice(i, i + SITEMAP_CHUNK), base, lastmod) });
    }
  }
  for (const lang of LANGS) {
    const entries = aqiEntries(lang);
    for (let i = 0; i < entries.length; i += SITEMAP_CHUNK) {
      files.push({ fileName: `sitemaps/aqi-${lang}-${i / SITEMAP_CHUNK + 1}.xml`, source: urlset(entries.slice(i, i + SITEMAP_CHUNK), base, lastmod) });
    }
  }
  const index = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files
    .map((f) => `<sitemap><loc>${escapeXml(`${base}/${f.fileName}`)}</loc><lastmod>${lastmod}</lastmod></sitemap>`)
    .join('\n')}\n</sitemapindex>\n`;
  return [{ fileName: 'sitemap.xml', source: index }, ...files];
}
