import { LANGS, type Lang } from '../shared/langs.ts';
import { CITIES, allCountries, citiesInRegion, cityPath, countryByCode, countryPath, hasLang, indexPath, regionPath } from '../netlify/lib/weatherPages/catalog.ts';
import { REGIONS } from '../shared/cities.ts';

/**
 * Sitemaps for every page: an index at /sitemap.xml pointing to one file of
 * hub pages (home, about, privacy and the country and state pages in every
 * language) and to each language's city pages in files of at most 40,000
 * addresses (the format allows 50,000).
 */

export const SITEMAP_CHUNK = 40_000;

export interface SitemapFile {
  fileName: string;
  source: string;
}

const urlset = (urls: string[], lastmod: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((loc) => `<url><loc>${loc}</loc><lastmod>${lastmod}</lastmod></url>`).join('\n')}\n</urlset>\n`;

const escapeXml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The hub pages, in every language they exist in. */
export function hubPaths(): string[] {
  const out = ['/', '/about', '/privacy'];
  for (const lang of LANGS) out.push(indexPath(lang));
  for (const country of allCountries()) {
    for (const lang of LANGS) if (country.cities.some((c) => hasLang(c, lang))) out.push(countryPath(country, lang));
  }
  REGIONS.forEach(([cc], index) => {
    const country = countryByCode(cc);
    const cities = citiesInRegion(index);
    if (!country || !cities.length) return;
    for (const lang of LANGS) if (cities.some((c) => hasLang(c, lang))) out.push(regionPath(country, index, lang));
  });
  return out;
}

export function cityPaths(lang: Lang): string[] {
  return CITIES.filter((c) => hasLang(c, lang)).map((c) => cityPath(c, lang));
}

export function sitemapFiles(site: string, lastmod: string): SitemapFile[] {
  const base = site.replace(/\/$/, '');
  const files: SitemapFile[] = [{ fileName: 'sitemaps/pages.xml', source: urlset(hubPaths().map((p) => escapeXml(`${base}${p}`)), lastmod) }];
  for (const lang of LANGS) {
    const paths = cityPaths(lang);
    for (let i = 0; i < paths.length; i += SITEMAP_CHUNK) {
      files.push({ fileName: `sitemaps/${lang}-${i / SITEMAP_CHUNK + 1}.xml`, source: urlset(paths.slice(i, i + SITEMAP_CHUNK).map((p) => escapeXml(`${base}${p}`)), lastmod) });
    }
  }
  const index = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files
    .map((f) => `<sitemap><loc>${escapeXml(`${base}/${f.fileName}`)}</loc><lastmod>${lastmod}</lastmod></sitemap>`)
    .join('\n')}\n</sitemapindex>\n`;
  return [{ fileName: 'sitemap.xml', source: index }, ...files];
}
