import { CITIES } from '../../shared/cities.ts';
import { LANG_INFO, type Lang } from '../../shared/langs.ts';
import { bandFor, scaleForCountry, type AqiScale } from '../../src/core/insights/aqi.ts';
import {
  citiesBySlug,
  cityName,
  cityPath,
  countryByCode,
  countryName,
  countryPath,
  countryPublished,
  hasLang,
  indexPath,
  langsOf,
  nearbyCities,
  nearbyInRegions,
  regionName,
  regionPath,
  regionPublished,
  type City,
} from './catalog.ts';
import { climateOf } from './climate.ts';
import { climateQuestions, climateSection, monthName } from './climateSections.ts';
import { compareTable, townSentences } from './compare.ts';
import { pageFormat } from './format.ts';
import { climateDict } from './i18n/climate/index.ts';
import { dictFor, escapeHtml as esc, fill, fillHtml, type PageDict } from './i18n/index.ts';
import { NCR_SLUGS, indiaScale } from './indiaAir.ts';
import type { LivePlace } from './live.ts';
import { monthLinks } from './months.ts';
import { isAirPublished } from './published.ts';
import { aqiLabel, faqHtml } from './sections.ts';
import { appHome, frontPath, shell, type Alternate } from './shell.ts';

/**
 * A town's weather page and air quality page, as files. They hold what stays
 * true from day to day (the usual weather, day length, questions, links); the
 * visitor's browser puts the live weather into #live when the page opens, and
 * the daily build can put the day's forecast there for readers without it.
 */

/** "Kolkata, West Bengal" joins differently in some scripts. */
const SEPARATOR: Partial<Record<Lang, string>> = { zh: '，', ja: '、', ar: '، ', fa: '، ', ur: '، ' };
export const joinPlace = (lang: Lang, parts: string[]) => parts.filter(Boolean).join(SEPARATOR[lang] ?? ', ');

/* ---------------- Links ---------------- */

export function appLink(city: City, install = false, lang: Lang = 'en'): string {
  const params = new URLSearchParams({
    lat: String(city.latitude),
    lon: String(city.longitude),
    name: city.name,
    region: city.region,
    country: city.country,
    cc: city.countryCode,
  });
  if (install) params.set('install', '1');
  if (lang !== 'en') params.set('lang', lang);
  return `/?${params}`;
}

export const aqiPath = (city: City, lang: Lang) => `${lang === 'en' ? '' : `/${lang}`}/aqi/${city.slug}`;
export const cityAlternates = (city: City): Alternate[] => langsOf(city).map((lang) => ({ lang, path: cityPath(city, lang) }));
export const aqiAlternates = (city: City): Alternate[] => langsOf(city).filter((lang) => isAirPublished(city, lang)).map((lang) => ({ lang, path: aqiPath(city, lang) }));

/* ---------------- Pieces ---------------- */

type Crumb = [text: string, href: string];

const crumbsHtml = (crumbs: Crumb[], current: string, label: string) =>
  `<nav class="crumbs" aria-label="${esc(label)}">${crumbs.map(([text, href]) => `<a href="${esc(href)}">${esc(text)}</a> <span aria-hidden="true">›</span> `).join('')}<span aria-current="page">${esc(current)}</span></nav>`;

const breadcrumbLd = (site: string, crumbs: Crumb[]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: crumbs.map(([text, href], i) => ({ '@type': 'ListItem', position: i + 1, name: text, item: `${site}${href}` })),
});

const faqLd = (faq: readonly [string, string][]) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});

/** The day's part of a page, when the build has a forecast for it. */
export interface Baked {
  html: string;
  /** Unix seconds. */
  at: number;
}

/** Where the live weather goes: the day's forecast from the build, or a placeholder of the same shape. */
function liveBlock(place: LivePlace, name: string, lang: Lang, baked: Baked | null): string {
  const d = climateDict(lang);
  const inner = baked
    ? baked.html
    : `<noscript><link rel="stylesheet" href="/nojs.css"><p>${esc(d.needsScript)}</p></noscript><p class="sub" role="status">${esc(fill(d.loading, { city: name }))}</p><div class="now ghosted" aria-hidden="true"><i></i><i></i><i></i></div><div class="ghosted rows" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>`;
  return `<div id="live"${baked ? '' : ' data-state="loading"'}>${inner}</div>
<script type="application/json" id="place">${JSON.stringify(place).replace(/</g, '\\u003c')}</script>`;
}

const getApp = (city: City, name: string, lang: Lang, t: PageDict) =>
  `<section class="get"><p><strong>${esc(fill(t.pitchLead, { city: name }))}</strong> ${esc(fill(t.pitch, { city: name }))}</p><p class="open"><a class="cta big" href="${esc(appLink(city, true, lang))}" rel="nofollow">${esc(t.install)}</a> <a class="ghost" href="${esc(appLink(city, false, lang))}" rel="nofollow">${esc(t.openApp)}</a></p></section>`;

interface Naming {
  name: string;
  /** "West Bengal, India" */
  place: string;
  /** The same without a state named like its city ("Delhi, Delhi, India" reads oddly). */
  named: string;
  country: string;
  region: string;
}

function naming(city: City, lang: Lang): Naming {
  const name = cityName(city, lang);
  const country = countryName(city.countryCode, lang);
  const region = city.regionIndex >= 0 ? regionName(city.regionIndex, lang) : '';
  return { name, country, region, place: joinPlace(lang, [region, country]), named: joinPlace(lang, [region === name ? '' : region, country]) };
}

/** A town's name with its state or country: "Aurangabad, Bihar". */
const qualified = (n: Naming, lang: Lang) => joinPlace(lang, [n.name, n.region && n.region !== n.name ? n.region : n.country]);

interface Names {
  /** How many published towns have each name: "Hyderabad" is in India and in Pakistan. */
  count: Map<string, number>;
  /** The biggest town of each name-and-state. */
  first: Map<string, number>;
}
const names = new Map<Lang, Names>();
function namesIn(lang: Lang): Names {
  let known = names.get(lang);
  if (!known) {
    known = { count: new Map(), first: new Map() };
    for (const c of CITIES) {
      if (!hasLang(c, lang)) continue;
      const n = naming(c, lang);
      known.count.set(n.name, (known.count.get(n.name) ?? 0) + 1);
      if (!known.first.has(qualified(n, lang))) known.first.set(qualified(n, lang), c.id);
    }
    names.set(lang, known);
  }
  return known;
}

/**
 * The name for titles: with its state or country where another town has the
 * same one, and for a second town of that name in one state, where it lies.
 */
function nameForTitle(city: City, n: Naming, lang: Lang): string {
  const { count, first } = namesIn(lang);
  if ((count.get(n.name) ?? 0) < 2) return n.name;
  const full = qualified(n, lang);
  return first.get(full) === city.id ? full : `${full} (${city.latitude.toFixed(2)}°, ${city.longitude.toFixed(2)}°)`;
}
export const titleName = (city: City, lang: Lang) => nameForTitle(city, naming(city, lang), lang);

function trail(city: City, lang: Lang, n: Naming, t: PageDict): Crumb[] {
  const country = countryByCode(city.countryCode);
  const crumbs: Crumb[] = [
    [t.home, frontPath(lang)],
    [t.byCity, indexPath(lang)],
  ];
  if (country && countryPublished(country, lang)) crumbs.push([n.country, countryPath(country, lang)]);
  if (country && city.regionIndex >= 0 && regionPublished(city.regionIndex, lang)) crumbs.push([n.region, regionPath(country, city.regionIndex, lang)]);
  return crumbs;
}

const pageLd = (site: string, path: string, lang: Lang, title: string, description: string, city: City, n: Naming, baked: Baked | null) => ({
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: title,
  description,
  url: `${site}${path}`,
  ...(baked ? { dateModified: new Date(baked.at * 1000).toISOString() } : {}),
  inLanguage: LANG_INFO[lang].tag,
  isPartOf: { '@type': 'WebSite', name: 'Halcyon Weather', url: site },
  about: {
    '@type': 'Place',
    name: n.name,
    ...(city.wikidata ? { sameAs: `https://www.wikidata.org/wiki/${city.wikidata}` } : {}),
    address: { '@type': 'PostalAddress', addressLocality: n.name, ...(n.region ? { addressRegion: n.region } : {}), addressCountry: city.countryCode },
    geo: { '@type': 'GeoCoordinates', latitude: city.latitude, longitude: city.longitude },
  },
});

/** What the browser needs to load a town's live weather. */
export function livePlace(city: City, lang: Lang, kind: LivePlace['kind']): LivePlace {
  const n = naming(city, lang);
  const air = kind === 'city' && isAirPublished(city, lang) ? { air: aqiPath(city, lang) } : {};
  return { kind, lang, name: n.name, place: n.place, lat: city.latitude, lon: city.longitude, cc: city.countryCode, ...air };
}

/* ---------------- The weather page ---------------- */

export function renderCityPage(city: City, lang: Lang, site: string, baked: Baked | null = null): string {
  const t = dictFor(lang);
  const d = climateDict(lang);
  const n = naming(city, lang);
  const { name } = n;
  const path = cityPath(city, lang);
  const fmt = pageFormat(lang, city.countryCode, 'UTC');
  const climate = climateOf(city);
  const input = climate ? { city, name, lang, d, fmt, climate } : null;

  const title = fill(d.title, { city: nameForTitle(city, n, lang) });
  const description = climate
    ? fill(d.description, {
        city: name,
        place: n.named,
        hot: monthName(lang, climate.hottest.index),
        high: fmt.tempWithUnit(climate.hottest.high),
        cold: monthName(lang, climate.coldest.index),
        low: fmt.tempWithUnit(climate.coldest.low),
      })
    : fill(t.pitch, { city: name });
  const faq = input ? climateQuestions(input) : [];
  const crumbs = trail(city, lang, n, t);
  const nearby = nearbyCities(city, lang);

  const body = `
${crumbsHtml(crumbs, name, t.byCity)}
<h1>${esc(fill(t.h1, { city: name }))}</h1>
${liveBlock(livePlace(city, lang, 'city'), name, lang, baked)}
${getApp(city, name, lang, t)}
${input ? climateSection(input, townSentences(input)) : ''}
${faq.length ? `<section class="faq" aria-labelledby="faq"><h2 id="faq">${esc(fill(t.faqTitle, { city: name }))}</h2>\n${faqHtml(faq)}</section>` : ''}
${input ? compareTable(input, nearby, t.thPlace) : ''}
${monthLinks(city, lang)}
${nearby.length ? `<section aria-labelledby="nearby"><h2 id="nearby">${esc(t.nearby)}</h2><ul class="links">${isAirPublished(city, lang) ? `<li><a href="${esc(aqiPath(city, lang))}">${esc(fill(t.aqiH1, { city: name }))}</a></li>` : ''}${nearby.map((c) => `<li><a href="${esc(cityPath(c, lang))}">${esc(fill(t.cityWeather, { city: cityName(c, lang) }))}</a></li>`).join('')}</ul></section>` : ''}`;

  const ld = [pageLd(site, path, lang, title, description, city, n, baked), breadcrumbLd(site, [...crumbs, [name, path]]), ...(faq.length ? [faqLd(faq)] : [])];
  return shell({ site, lang, path, title, description, body, ld, alternates: cityAlternates(city), live: true });
}

/* ---------------- The air quality page ---------------- */

/** What each band of the country's own scale means, and what to do. */
function scaleTable(scale: AqiScale, lang: Lang, t: PageDict): string {
  const rows: string[] = [];
  let from = 0;
  for (;;) {
    const band = bandFor(scale, from);
    const range = Number.isFinite(band.max) ? `${from}–${band.max}` : `${from}+`;
    rows.push(`<tr><td><span class="dot tone-${band.tone}"></span><bdi dir="ltr">${range}</bdi> ${esc(aqiLabel(t, band.label))}</td><td class="wrap">${esc(lang === 'en' ? band.advice : t.advice[band.tone])}</td></tr>`);
    if (!Number.isFinite(band.max)) break;
    from = band.max + 1;
  }
  return `<section aria-labelledby="scale"><h2 id="scale">${esc(t.scales[scale])}</h2><div class="table"><table><tbody>${rows.join('')}</tbody></table></div></section>`;
}

export function renderAqiPage(city: City, lang: Lang, site: string, baked: Baked | null = null): string {
  const t = dictFor(lang);
  const d = climateDict(lang);
  const n = naming(city, lang);
  const { name } = n;
  const path = aqiPath(city, lang);
  const title = fill(d.airTitle, { city: nameForTitle(city, n, lang) });
  const description = fill(d.airDescription, { city: name, place: n.named });
  const heading = fill(t.aqiH1, { city: name });
  const weather = fill(t.cityWeather, { city: name });
  const crumbs: Crumb[] = [...trail(city, lang, n, t), [weather, cityPath(city, lang)]];
  const scale = scaleForCountry(city.countryCode);
  const ncr = NCR_SLUGS.includes(city.slug)
    ? NCR_SLUGS.filter((slug) => slug !== city.slug)
        .map((slug) => citiesBySlug(slug))
        .filter((c): c is City => c !== undefined && isAirPublished(c, lang))
        .map((c) => ({ name: cityName(c, lang), path: aqiPath(c, lang) }))
    : null;
  const nearAir = nearbyInRegions(city, lang, 12, (c) => isAirPublished(c, lang));

  const body = `
${crumbsHtml(crumbs, heading, t.byCity)}
<h1>${esc(heading)}</h1>
${liveBlock(livePlace(city, lang, 'aqi'), name, lang, baked)}
${(scale === 'in' && indiaScale(lang, t, ncr)) || scaleTable(scale, lang, t)}
${nearAir.length ? `<section aria-labelledby="nearby-air"><h2 id="nearby-air">${esc(t.nearbyAir)}</h2><ul class="links">${nearAir.map((c) => `<li><a href="${esc(aqiPath(c, lang))}">${esc(cityName(c, lang))}</a></li>`).join('')}</ul></section>` : ''}
<section class="get"><p class="open"><a class="cta big" href="${esc(appLink(city, true, lang))}" rel="nofollow">${esc(t.install)}</a> <a class="ghost" href="${esc(cityPath(city, lang))}">${esc(weather)}</a></p></section>`;

  const ld = [pageLd(site, path, lang, title, description, city, n, baked), breadcrumbLd(site, [...crumbs, [heading, path]])];
  return shell({ site, lang, path, title, description, body, ld, alternates: aqiAlternates(city), live: true });
}

/* ---------------- The page for everything else ---------------- */

/**
 * 404.html, which answers every address without a file. When the address is a
 * town's (the catalogue has 64,725, more than there are files), the browser
 * shows its live weather here; otherwise it says there is no such page.
 */
export function renderFallback(site: string): string {
  const t = dictFor('en');
  const body = `<div id="live"><h1>${esc(t.notFoundTitle)}</h1><p class="sub">${fillHtml(t.notFound, {}, { app: `<a href="${appHome('en')}">${esc(t.appName)}</a>`, byCity: `<a href="${indexPath('en')}">${esc(t.byCity)}</a>` })}</p></div>`;
  return shell({ site, lang: 'en', path: '/404', title: `${t.notFoundTitle} | Halcyon Weather`, description: t.byCity, body, ld: [], index: false, live: true, lookup: true });
}

