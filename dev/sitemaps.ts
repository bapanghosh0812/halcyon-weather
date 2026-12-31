import { LANGS, LANG_INFO, type Lang } from '../shared/langs.ts';
import type { PageVersion, PublishedPage } from '../server/weatherPages/pages.ts';

/**
 * Sitemaps for every page: an index at /sitemap.xml pointing to small files,
 * India first. The site's own pages come first, then the country and state
 * pages, then each language's town and air quality pages, biggest towns first.
 * Every page is listed exactly once, and small files let Search Console show
 * how each part is indexed. Every address lists its versions in the other
 * languages (hreflang, with English as x-default), so search engines show each
 * reader the page in their language.
 */

/** Small files, far under the format's 50,000 addresses and 50 MB, that search engines fetch and process quickly. */
export const SITEMAP_CHUNK = 5_000;
/** Hub pages exist in up to 30 languages each, so their files hold fewer addresses. */
const HUB_CHUNK = 1_000;
/** India's own languages and English go first, as most readers are in India. */
const INDIA_FIRST: Lang[] = ['en', 'hi', 'bn', 'mr', 'ta', 'te', 'gu', 'kn', 'ml', 'pa', 'or', 'ur'];
const LANG_ORDER: Lang[] = [...INDIA_FIRST, ...LANGS.filter((l) => !INDIA_FIRST.includes(l))];

/** When the pages' own text last changed; raise it when it does, so search engines trust the date. */
export const CONTENT_DATE = '2026-12-31';

export interface SitemapFile {
  fileName: string;
  source: string;
}

interface Entry {
  path: string;
  versions: PageVersion[];
  lastmod: string;
}

/** Pages that exist once, in English only. */
const SINGLE_PAGES = ['/about', '/privacy', '/terms', '/contact'];

const escapeXml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function urlset(entries: Entry[], base: string): string {
  const rows = entries.map(({ path, versions, lastmod }) => {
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

/** The sitemap's parts in order: file name stem, pages, pages per file. */
function sections(pages: readonly PublishedPage[]): [string, PublishedPage[], number][] {
  const hubs = pages.filter((p) => p.kind !== 'city' && p.kind !== 'aqi' && p.kind !== 'month');
  const out: [string, PublishedPage[], number][] = [['pages', [...hubs.filter((p) => p.india), ...hubs.filter((p) => !p.india)], HUB_CHUNK]];
  for (const india of [true, false])
    for (const lang of LANG_ORDER)
      for (const [kind, name] of [
        ['city', 'weather'],
        ['aqi', 'aqi'],
        ['month', 'month'],
      ] as const)
        out.push([`${india ? 'india-' : ''}${name}-${lang}`, pages.filter((p) => p.kind === kind && p.lang === lang && p.india === india), SITEMAP_CHUNK]);
  return out;
}

/** Every address once, in the sitemap's order. */
export const orderedPaths = (pages: readonly PublishedPage[]): string[] => ['/', ...SINGLE_PAGES, ...sections(pages).flatMap(([, list]) => list.map((p) => p.path))];

/** `changed` gives the day a page's content is from, or null for the day its text last changed. */
export function sitemapFiles(site: string, pages: readonly PublishedPage[], changed: (page: PublishedPage) => string | null = () => null): SitemapFile[] {
  const base = site.replace(/\/$/, '');
  const files: SitemapFile[] = [];
  const fronts = pages.find((p) => p.kind === 'landing')?.versions ?? [];
  const own: Entry[] = [{ path: '/', versions: [{ lang: 'en', path: '/' }, ...fronts], lastmod: CONTENT_DATE }, ...SINGLE_PAGES.map((path) => ({ path, versions: [], lastmod: CONTENT_DATE }))];
  for (const [name, list, size] of sections(pages)) {
    const entries: Entry[] = [
      ...(name === 'pages' ? own : []),
      ...list.map((p) => ({ path: p.path, versions: p.kind === 'landing' ? [{ lang: 'en' as Lang, path: '/' }, ...p.versions] : p.versions, lastmod: changed(p) ?? CONTENT_DATE })),
    ];
    for (let i = 0; i < entries.length; i += size) files.push({ fileName: `sitemaps/${name}-${i / size + 1}.xml`, source: urlset(entries.slice(i, i + size), base) });
  }
  const newest = (source: string) => [...source.matchAll(/<lastmod>([\d-]+)</g)].reduce((a, m) => ((m[1] as string) > a ? (m[1] as string) : a), CONTENT_DATE);
  const index = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files
    .map((f) => `<sitemap><loc>${escapeXml(`${base}/${f.fileName}`)}</loc><lastmod>${newest(f.source)}</lastmod></sitemap>`)
    .join('\n')}\n</sitemapindex>\n`;
  return [{ fileName: 'sitemap.xml', source: index }, ...files];
}
