import { isPageLang, type Lang } from '../../../shared/langs.ts';
import { recordServerError } from '../usage.ts';
import { citiesBySlug, countryBySlug, hasLang, regionIndexBySlug } from './catalog.ts';
import { pageContent } from './content.ts';
import { loadPageData, type PageKeys } from './data.ts';
import { pageFormat } from './format.ts';
import { renderCountry, renderIndex, renderNotFound, renderRegion } from './hubs.ts';
import { renderCityPage, renderUnavailable } from './render.ts';
import { PAGE_HEADERS } from './shell.ts';

/**
 * Halcyon's weather pages, in English at /weather/… and in 29 more languages
 * at /<lang>/weather/…:
 *   /weather                              every country, and the biggest cities
 *   /weather/<city>                       a city's live weather
 *   /weather/country/<country>            a country's states and their cities
 *   /weather/country/<country>/<state>    every place in a state
 */

export type Route =
  | { kind: 'index'; lang: Lang }
  | { kind: 'city'; lang: Lang; slug: string }
  | { kind: 'country'; lang: Lang; country: string }
  | { kind: 'region'; lang: Lang; country: string; region: string }
  | { kind: 'none'; lang: Lang };

export function parseRoute(pathname: string): Route {
  const parts = pathname.toLowerCase().split('/').filter(Boolean);
  let lang: Lang = 'en';
  const first = parts[0];
  if (first && first !== 'weather' && isPageLang(first)) {
    lang = first;
    parts.shift();
  }
  if (parts[0] !== 'weather') return { kind: 'none', lang };
  const [, a, b, c, ...extra] = parts;
  if (extra.length) return { kind: 'none', lang };
  if (!a) return { kind: 'index', lang };
  if (a === 'country') {
    if (b && c) return { kind: 'region', lang, country: b, region: c };
    if (b) return { kind: 'country', lang, country: b };
    return { kind: 'none', lang };
  }
  return b ? { kind: 'none', lang } : { kind: 'city', lang, slug: a };
}

/** The one address each page answers to (lower case, no trailing slash). */
function canonicalPath(route: Route): string | null {
  const prefix = route.lang === 'en' ? '' : `/${route.lang}`;
  switch (route.kind) {
    case 'index':
      return `${prefix}/weather`;
    case 'city':
      return `${prefix}/weather/${route.slug}`;
    case 'country':
      return `${prefix}/weather/country/${route.country}`;
    case 'region':
      return `${prefix}/weather/country/${route.country}/${route.region}`;
    default:
      return null;
  }
}

const CITY_CACHE = { 'cache-control': 'public, max-age=300', 'netlify-cdn-cache-control': 'public, durable, s-maxage=900, stale-while-revalidate=86400' };
const HUB_CACHE = { 'cache-control': 'public, max-age=3600', 'netlify-cdn-cache-control': 'public, durable, s-maxage=86400, stale-while-revalidate=604800' };
const MISSING_CACHE = { 'cache-control': 'public, max-age=300', 'netlify-cdn-cache-control': 'public, durable, s-maxage=3600' };

const page = (status: number, body: string, headers: Record<string, string>) => new Response(body, { status, headers: { ...PAGE_HEADERS, ...headers } });

export async function handleWeatherPage(request: Request, siteUrl: string | undefined, keys: PageKeys = {}): Promise<Response> {
  const url = new URL(request.url);
  const site = (siteUrl || url.origin).replace(/\/$/, '');
  const route = parseRoute(url.pathname);
  const notFound = () => page(404, renderNotFound(route.lang, site, url.pathname), MISSING_CACHE);

  const canonical = canonicalPath(route);
  if (!canonical) return notFound();
  if (canonical !== url.pathname) return new Response(null, { status: 301, headers: { location: canonical, 'cache-control': 'public, max-age=86400' } });

  switch (route.kind) {
    case 'index':
      return page(200, renderIndex(route.lang, site), HUB_CACHE);
    case 'country': {
      const country = countryBySlug(route.country);
      const html = country ? renderCountry(route.lang, country, site) : null;
      return html ? page(200, html, HUB_CACHE) : notFound();
    }
    case 'region': {
      const country = countryBySlug(route.country);
      const index = country ? regionIndexBySlug(country.code, route.region) : undefined;
      const html = country && index !== undefined ? renderRegion(route.lang, country, index, site) : null;
      return html ? page(200, html, HUB_CACHE) : notFound();
    }
    case 'city': {
      const city = citiesBySlug(route.slug);
      if (!city || !hasLang(city, route.lang)) return notFound();
      try {
        const data = await loadPageData(city, { waqi: keys.waqi?.trim() || undefined, cpcb: keys.cpcb?.trim() || undefined });
        const fmt = data ? pageFormat(route.lang, city.countryCode, data.forecast.timezone) : null;
        const content = data && fmt ? pageContent(city, data, fmt) : null;
        if (content && fmt) return page(200, renderCityPage(city, route.lang, content, fmt, site), CITY_CACHE);
      } catch (error) {
        await recordServerError('weather-page', error);
      }
      return page(503, renderUnavailable(city, route.lang, site), { 'cache-control': 'no-store', 'retry-after': '60' });
    }
    default:
      return notFound();
  }
}
