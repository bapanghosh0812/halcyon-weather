import { isPageLang, type Lang } from '../../shared/langs.ts';
import { nearbyCpcb, readCpcb, withBudget } from '../cpcb.ts';
import { recordServerError } from '../usage.ts';
import { citiesBySlug, countryBySlug, hasLang, regionIndexBySlug } from './catalog.ts';
import { pageContent } from './content.ts';
import { loadPageData, type PageKeys } from './data.ts';
import { pageFormat } from './format.ts';
import { renderCountry, renderIndex, renderNotFound, renderRegion } from './hubs.ts';
import { renderLanding } from './landing.ts';
import { loadWatchData, renderWatch, watchKindBySlug, watchLangs, WATCH_SLUGS, type WatchKind } from './season.ts';
import { renderAqiPage, renderCityPage, renderUnavailable } from './render.ts';
import { PAGE_HEADERS } from './shell.ts';

/**
 * Halcyon's weather pages, in English at /weather/… and in 29 more languages
 * at /<lang>/weather/…:
 *   /weather                              every country, and the biggest cities
 *   /weather/<city>                       a city's live weather
 *   /weather/country/<country>            a country's states and their cities
 *   /weather/country/<country>/<state>    every place in a state
 *   /aqi/<city>                           a city's air quality, hour by hour
 *   /weather/heatwave|cold-wave|rain/<country>   a country's biggest places ranked by the week ahead
 *   /<lang>                               the front page in that language (English: the app at /)
 */

export type Route =
  | { kind: 'landing'; lang: Lang }
  | { kind: 'index'; lang: Lang }
  | { kind: 'city'; lang: Lang; slug: string }
  | { kind: 'aqi'; lang: Lang; slug: string }
  | { kind: 'country'; lang: Lang; country: string }
  | { kind: 'region'; lang: Lang; country: string; region: string }
  | { kind: 'watch'; lang: Lang; watch: WatchKind; country: string }
  | { kind: 'none'; lang: Lang };

export function parseRoute(pathname: string): Route {
  const parts = pathname.toLowerCase().split('/').filter(Boolean);
  let lang: Lang = 'en';
  const first = parts[0];
  if (first && first !== 'weather' && isPageLang(first)) {
    lang = first;
    parts.shift();
  }
  if (!parts.length && lang !== 'en') return { kind: 'landing', lang };
  if (parts[0] === 'aqi') {
    // /aqi on its own has no page of its own: it goes to the list of places.
    if (parts.length === 1) return { kind: 'index', lang };
    return parts.length === 2 && parts[1] ? { kind: 'aqi', lang, slug: parts[1] } : { kind: 'none', lang };
  }
  if (parts[0] !== 'weather') return { kind: 'none', lang };
  const [, a, b, c, ...extra] = parts;
  if (extra.length) return { kind: 'none', lang };
  if (!a) return { kind: 'index', lang };
  const watch = watchKindBySlug(a);
  if (watch && b) return c ? { kind: 'none', lang } : { kind: 'watch', lang, watch, country: b };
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
    case 'landing':
      return prefix;
    case 'index':
      return `${prefix}/weather`;
    case 'city':
      return `${prefix}/weather/${route.slug}`;
    case 'aqi':
      return `${prefix}/aqi/${route.slug}`;
    case 'country':
      return `${prefix}/weather/country/${route.country}`;
    case 'region':
      return `${prefix}/weather/country/${route.country}/${route.region}`;
    case 'watch':
      return `${prefix}/weather/${WATCH_SLUGS[route.watch]}/${route.country}`;
    default:
      return null;
  }
}

const CITY_CACHE = { 'cache-control': 'public, max-age=300', 'cdn-cache-control': 'public, s-maxage=3600, stale-while-revalidate=86400' };
/** A page that went out without air quality is kept only briefly, so the next reader gets it complete. */
const PARTIAL_CACHE = { 'cache-control': 'public, max-age=300', 'cdn-cache-control': 'public, s-maxage=600' };
const HUB_CACHE = { 'cache-control': 'public, max-age=3600', 'cdn-cache-control': 'public, s-maxage=86400, stale-while-revalidate=604800' };
const WATCH_CACHE = { 'cache-control': 'public, max-age=900', 'cdn-cache-control': 'public, s-maxage=3600, stale-while-revalidate=86400' };
const MISSING_CACHE = { 'cache-control': 'public, max-age=300', 'cdn-cache-control': 'public, s-maxage=3600' };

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
    case 'landing':
      return page(200, renderLanding(route.lang, site), HUB_CACHE);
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
    case 'watch': {
      const country = countryBySlug(route.country);
      if (!country || !watchLangs(country).includes(route.lang)) return notFound();
      const data = await loadWatchData(country);
      const html = renderWatch(route.watch, country, route.lang, data, site);
      if (!html) return notFound();
      return data ? page(200, html, WATCH_CACHE) : page(503, html, { 'cache-control': 'no-store', 'retry-after': '60' });
    }
    case 'city':
    case 'aqi': {
      const city = citiesBySlug(route.slug);
      if (!city || !hasLang(city, route.lang)) return notFound();
      try {
        const data = await loadPageData(city, { waqi: keys.waqi?.trim() || undefined, cpcb: keys.cpcb?.trim() || undefined });
        const fmt = data ? pageFormat(route.lang, city.countryCode, data.forecast.timezone) : null;
        const content = data && fmt ? pageContent(city, data, fmt) : null;
        if (content && fmt && route.kind === 'aqi') {
          // Every official monitor nearby, from the stored CPCB snapshot (already in memory when the data was just fetched).
          const stations =
            city.countryCode === 'IN' && keys.cpcb?.trim()
              ? await withBudget(readCpcb(), 1500)
                  .then((state) => nearbyCpcb(city.latitude, city.longitude, state?.snapshot?.stations ?? null))
                  .catch(() => [])
              : [];
          return page(200, renderAqiPage(city, route.lang, content, fmt, site, stations ?? []), data?.air ? CITY_CACHE : PARTIAL_CACHE);
        }
        if (content && fmt) return page(200, renderCityPage(city, route.lang, content, fmt, site), data?.air ? CITY_CACHE : PARTIAL_CACHE);
      } catch (error) {
        await recordServerError('weather-page', error);
      }
      return page(503, renderUnavailable(city, route.lang, site), { 'cache-control': 'no-store', 'retry-after': '60' });
    }
    default:
      return notFound();
  }
}
