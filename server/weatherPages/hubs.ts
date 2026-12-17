import { LANG_INFO, LANGS, type Lang } from '../../shared/langs.ts';
import {
  CITIES,
  allCountries,
  cityName,
  cityPath,
  citiesInRegion,
  countryName,
  countryPath,
  hasLang,
  indexPath,
  nearbyRegions,
  regionName,
  regionPath,
  type City,
  type CountryEntry,
} from './catalog.ts';
import { dictFor, escapeHtml as esc, fill, fillHtml } from './i18n/index.ts';
import { aqiIndexed, aqiPath, joinPlace } from './render.ts';
import { watchLinks } from './season.ts';
import { shell, type Alternate } from './shell.ts';

/**
 * The pages that lead to the city pages: every place by country, then by state
 * or province. Each lists only the places that have a page in its language.
 */

/** Cities shown per state on a country's page; the state's own page lists them all. */
const PER_REGION = 12;
const POPULAR = 60;

const numbers = (lang: Lang) => new Intl.NumberFormat(`${LANG_INFO[lang].tag}-u-nu-latn`);
const collator = (lang: Lang) => new Intl.Collator(LANG_INFO[lang].tag);

const cityLinks = (cities: City[], lang: Lang) => `<ul class="links">${cities.map((c) => `<li><a href="${esc(cityPath(c, lang))}">${esc(cityName(c, lang))}</a></li>`).join('')}</ul>`;

/** The languages a set of cities has pages in, English first. */
function languagesOf(cities: City[]): Lang[] {
  const found = new Set<Lang>(['en']);
  for (const c of cities) for (const lang of c.langs) found.add(lang);
  return LANGS.filter((lang) => found.has(lang));
}

function crumbsHtml(crumbs: [string, string][], current: string): string {
  return `<nav class="crumbs" aria-label="Breadcrumb">${crumbs.map(([text, href]) => `<a href="${esc(href)}">${esc(text)}</a> <span>›</span> `).join('')}${esc(current)}</nav>`;
}

function hubLd(site: string, lang: Lang, path: string, title: string, description: string, crumbs: [string, string][], current: string): unknown[] {
  return [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, description, url: `${site}${path}`, inLanguage: LANG_INFO[lang].tag, isPartOf: { '@type': 'WebSite', name: 'Halcyon Weather', url: site } },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [...crumbs, [current, path] as [string, string]].map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${site}${href}` })),
    },
  ];
}

const appLinkHtml = (lang: Lang) => `<a href="/">${esc(dictFor(lang).appName)}</a>`;

export function renderIndex(lang: Lang, site: string): string {
  const t = dictFor(lang);
  const cities = lang === 'en' ? CITIES : CITIES.filter((c) => hasLang(c, lang));
  const sort = collator(lang);
  const countries = allCountries()
    .map((entry) => ({ entry, name: countryName(entry.code, lang), count: entry.cities.reduce((n, c) => n + (hasLang(c, lang) ? 1 : 0), 0) }))
    .filter((x) => x.count > 0)
    .sort((a, b) => sort.compare(a.name, b.name));
  const n = numbers(lang).format(cities.length);
  const path = indexPath(lang);
  const title = fill(t.indexTitle, { n });
  const description = fill(t.indexDescription, { n });
  const crumbs: [string, string][] = [[t.home, '/']];
  const body = `
${crumbsHtml(crumbs, t.byCity)}
<h1>${esc(t.byCity)}</h1>
<p class="sub">${fillHtml(t.indexSub, {}, { app: appLinkHtml(lang) })}</p>
<section aria-labelledby="popular"><h2 id="popular">${esc(t.popular)}</h2>${cityLinks(cities.slice(0, POPULAR), lang)}</section>
<section aria-labelledby="countries"><h2 id="countries">${esc(t.countries)}</h2><ul class="links">${countries
    .map((x) => `<li><a href="${esc(countryPath(x.entry, lang))}">${esc(x.name)}</a> <span class="count">${esc(numbers(lang).format(x.count))}</span></li>`)
    .join('')}</ul></section>`;
  const alternates: Alternate[] = LANGS.map((l) => ({ lang: l, path: indexPath(l) }));
  return shell({ site, lang, path, title, description, body, ld: hubLd(site, lang, path, title, description, crumbs, t.byCity), alternates });
}

export function renderCountry(lang: Lang, country: CountryEntry, site: string): string | null {
  const t = dictFor(lang);
  const cities = country.cities.filter((c) => hasLang(c, lang));
  if (!cities.length) return null;
  const label = countryName(country.code, lang);
  const sort = collator(lang);
  const groups = new Map<number, City[]>();
  for (const c of cities) {
    const list = groups.get(c.regionIndex) ?? [];
    list.push(c);
    groups.set(c.regionIndex, list);
  }
  const regions = [...groups.entries()]
    .map(([index, list]) => ({ index, name: index >= 0 ? regionName(index, lang) : label, list }))
    .sort((a, b) => (a.index < 0 ? 1 : 0) - (b.index < 0 ? 1 : 0) || sort.compare(a.name, b.name));
  const path = countryPath(country, lang);
  const title = fill(t.countryTitle, { country: label });
  const description = fill(t.countryDescription, { country: label });
  const h1 = fill(t.countryH1, { country: label });
  const crumbs: [string, string][] = [
    [t.home, '/'],
    [t.byCity, indexPath(lang)],
  ];
  const single = regions.length === 1;
  const body = `
${crumbsHtml(crumbs, label)}
<h1>${esc(h1)}</h1>
<p class="sub">${esc(description)}</p>
${watchLinks(country, lang)}
${regions
  .map(({ index, name, list }) => {
    const all = index >= 0 ? regionPath(country, index, lang) : '';
    const shown = single && index < 0 ? list : list.slice(0, PER_REGION);
    const more = all && list.length > shown.length ? `<p class="more"><a href="${esc(all)}">${esc(fill(t.allIn, { region: name, n: numbers(lang).format(list.length) }))}</a></p>` : '';
    return `<section class="group"><h2>${all ? `<a href="${esc(all)}">${esc(name)}</a>` : esc(name)}</h2>${cityLinks(shown, lang)}${more}</section>`;
  })
  .join('\n')}`;
  const alternates = languagesOf(country.cities).map((l) => ({ lang: l, path: countryPath(country, l) }));
  return shell({ site, lang, path, title, description, body, ld: hubLd(site, lang, path, title, description, crumbs, label), alternates });
}

export function renderRegion(lang: Lang, country: CountryEntry, index: number, site: string): string | null {
  const t = dictFor(lang);
  const all = citiesInRegion(index);
  const sort = collator(lang);
  const cities = all
    .filter((c) => hasLang(c, lang))
    .map((c) => ({ c, name: cityName(c, lang) }))
    .sort((a, b) => sort.compare(a.name, b.name));
  if (!cities.length) return null;
  const label = regionName(index, lang);
  const countryLabel = countryName(country.code, lang);
  const path = regionPath(country, index, lang);
  // The region's biggest towns with an air quality page, and the closest regions of the same country.
  const airLinks = all.filter((c) => aqiIndexed(c) && hasLang(c, lang)).slice(0, 12);
  const near = nearbyRegions(country.code, index, lang);
  const title = fill(t.regionTitle, { region: label, country: countryLabel });
  const description = fill(t.regionDescription, { region: label, country: countryLabel });
  const crumbs: [string, string][] = [
    [t.home, '/'],
    [t.byCity, indexPath(lang)],
    [countryLabel, countryPath(country, lang)],
  ];
  const body = `
${crumbsHtml(crumbs, label)}
<h1>${esc(fill(t.regionH1, { region: label }))}</h1>
<p class="sub">${esc(joinPlace(lang, [label, countryLabel]))}. ${esc(description)}</p>
<ul class="links">${cities.map(({ c, name }) => `<li><a href="${esc(cityPath(c, lang))}">${esc(name)}</a></li>`).join('')}</ul>
${airLinks.length ? `<section aria-labelledby="region-air"><h2 id="region-air">${esc(fill(t.airTitle, { city: label }))}</h2><ul class="links">${airLinks.map((c) => `<li><a href="${esc(aqiPath(c, lang))}">${esc(cityName(c, lang))}</a></li>`).join('')}</ul></section>` : ''}
${near.length ? `<section aria-labelledby="nearby"><h2 id="nearby">${esc(t.nearbyRegions)}</h2><ul class="links">${near.map((i) => `<li><a href="${esc(regionPath(country, i, lang))}">${esc(regionName(i, lang))}</a></li>`).join('')}</ul></section>` : ''}`;
  const alternates = languagesOf(all).map((l) => ({ lang: l, path: regionPath(country, index, l) }));
  return shell({ site, lang, path, title, description, body, ld: hubLd(site, lang, path, title, description, crumbs, label), alternates });
}

export function renderNotFound(lang: Lang, site: string, path: string): string {
  const t = dictFor(lang);
  const body = `<h1>${esc(t.notFoundTitle)}</h1><p class="sub">${fillHtml(t.notFound, {}, { app: appLinkHtml(lang), byCity: `<a href="${esc(indexPath(lang))}">${esc(t.byCity)}</a>` })}</p>`;
  return shell({ site, lang, path, title: `${t.notFoundTitle} | Halcyon Weather`, description: t.byCity, body, ld: [], index: false });
}
