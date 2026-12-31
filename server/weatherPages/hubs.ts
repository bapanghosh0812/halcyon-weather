import { LANG_INFO, LANGS, type Lang } from '../../shared/langs.ts';
import {
  CITIES,
  allCountries,
  cityHref,
  cityName,
  citiesInRegion,
  countryName,
  countryPath,
  countryPublished,
  hasLang,
  hubCities,
  indexPath,
  mostVisited,
  nearbyRegions,
  regionName,
  regionPath,
  regionPublished,
  type City,
  type CountryEntry,
} from './catalog.ts';
import { climateOf } from './climate.ts';
import { monthName } from './climateSections.ts';
import { pageFormat } from './format.ts';
import { climateDict } from './i18n/climate/index.ts';
import { dictFor, escapeHtml as esc, fill, fillHtml } from './i18n/index.ts';
import { isAirPublished } from './published.ts';
import { aqiPath } from './render.ts';
import { watchLinks } from './season.ts';
import { appHome, frontPath, shell, type Alternate } from './shell.ts';

/**
 * The pages that lead to the city pages: every place by country, then by state
 * or province. Each lists only the places that have a page in its language.
 */

/** Cities shown per state on a country's page; the state's own page lists them all. */
const PER_REGION = 12;
const POPULAR = 60;
/** A hub with fewer towns in its own language lists the biggest of the others too. */
const HUB_TOWNS = 10;

const numbers = (lang: Lang) => new Intl.NumberFormat(`${LANG_INFO[lang].tag}-u-nu-latn`);
const collator = (lang: Lang) => new Intl.Collator(LANG_INFO[lang].tag);

const cityLinks = (cities: City[], lang: Lang) => `<ul class="links">${cities.map((c) => `<li><a href="${esc(cityHref(c, lang) as string)}">${esc(cityName(c, lang))}</a></li>`).join('')}</ul>`;

/** Towns in a hub page's table of usual weather. */
const CLIMATE_ROWS = 15;

/** The biggest towns' hottest, coldest and wettest months, side by side. */
function climateTable(cities: City[], lang: Lang, region: string): string {
  const d = climateDict(lang);
  const rows = cities
    .map((city) => ({ city, climate: climateOf(city) }))
    .filter((x) => x.climate !== null)
    .slice(0, CLIMATE_ROWS)
    .map(({ city, climate }) => {
      const fmt = pageFormat(lang, city.countryCode, 'UTC');
      const { hottest, coldest, wettest } = climate!;
      const cell = (month: number, value: string) => `<td>${esc(monthName(lang, month))} <span class="muted">${esc(value)}</span></td>`;
      return `<tr><th scope="row"><a href="${esc(cityHref(city, lang) as string)}">${esc(cityName(city, lang))}</a></th>${cell(hottest.index, fmt.temp(hottest.high))}${cell(coldest.index, fmt.temp(coldest.low))}${cell(wettest.index, fmt.rain(wettest.rain))}</tr>`;
    });
  if (rows.length < 3) return '';
  return `<section aria-labelledby="climate"><h2 id="climate">${esc(fill(d.regionHeading, { region }))}</h2><div class="table" tabindex="0" role="region" aria-labelledby="climate"><table><thead><tr><th scope="col">${esc(dictFor(lang).thPlace)}</th><th scope="col">${esc(d.hottest)}</th><th scope="col">${esc(d.coldest)}</th><th scope="col">${esc(d.wettest)}</th></tr></thead><tbody>${rows.join('')}</tbody></table></div><p class="source">${esc(d.source)}</p></section>`;
}

function crumbsHtml(crumbs: [string, string][], current: string, lang: Lang): string {
  return `<nav class="crumbs" aria-label="${esc(dictFor(lang).byCity)}">${crumbs.map(([text, href]) => `<a href="${esc(href)}">${esc(text)}</a> <span aria-hidden="true">›</span> `).join('')}<span aria-current="page">${esc(current)}</span></nav>`;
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

const appLinkHtml = (lang: Lang) => `<a href="${esc(appHome(lang))}">${esc(dictFor(lang).appName)}</a>`;

export function renderIndex(lang: Lang, site: string): string {
  const t = dictFor(lang);
  const cities = CITIES.filter((c) => hasLang(c, lang));
  const sort = collator(lang);
  const countries = allCountries()
    .filter((entry) => countryPublished(entry, lang))
    .map((entry) => ({ entry, name: countryName(entry.code, lang), count: hubCities(entry.cities, lang, HUB_TOWNS).length }))
    .sort((a, b) => sort.compare(a.name, b.name));
  const n = numbers(lang).format(cities.length);
  const path = indexPath(lang);
  const title = fill(t.indexTitle, { n });
  const description = fill(t.indexDescription, { n });
  const crumbs: [string, string][] = [[t.home, frontPath(lang)]];
  const body = `
${crumbsHtml(crumbs, t.byCity, lang)}
<h1>${esc(t.byCity)}</h1>
<p class="sub">${fillHtml(t.indexSub, {}, { app: appLinkHtml(lang) })}</p>
<section aria-labelledby="popular"><h2 id="popular">${esc(t.popular)}</h2>${cityLinks(mostVisited(lang, POPULAR), lang)}</section>
<section aria-labelledby="countries"><h2 id="countries">${esc(t.countries)}</h2><ul class="links">${countries
    .map((x) => `<li><a href="${esc(countryPath(x.entry, lang))}">${esc(x.name)}</a> <span class="count">${esc(numbers(lang).format(x.count))}</span></li>`)
    .join('')}</ul></section>`;
  const alternates: Alternate[] = LANGS.map((l) => ({ lang: l, path: indexPath(l) }));
  return shell({ site, lang, path, title, description, body, ld: hubLd(site, lang, path, title, description, crumbs, t.byCity), alternates });
}

export function renderCountry(lang: Lang, country: CountryEntry, site: string): string | null {
  const t = dictFor(lang);
  if (!countryPublished(country, lang)) return null;
  const cities = hubCities(country.cities, lang, HUB_TOWNS);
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
    [t.home, frontPath(lang)],
    [t.byCity, indexPath(lang)],
  ];
  const body = `
${crumbsHtml(crumbs, label, lang)}
<h1>${esc(h1)}</h1>
<p class="sub">${esc(description)}</p>
${watchLinks(country, lang)}
${climateTable(cities, lang, label)}
${regions
  .map(({ index, name, list }) => {
    const all = index >= 0 && regionPublished(index, lang) ? regionPath(country, index, lang) : '';
    const shown = all ? list.slice(0, PER_REGION) : list;
    const more = all && list.length > shown.length ? `<p class="more"><a href="${esc(all)}">${esc(fill(t.allIn, { region: name, n: numbers(lang).format(list.length) }))}</a></p>` : '';
    return `<section class="group"><h2>${all ? `<a href="${esc(all)}">${esc(name)}</a>` : esc(name)}</h2>${cityLinks(shown, lang)}${more}</section>`;
  })
  .join('\n')}`;
  const alternates = LANGS.filter((l) => countryPublished(country, l)).map((l) => ({ lang: l, path: countryPath(country, l) }));
  return shell({ site, lang, path, title, description, body, ld: hubLd(site, lang, path, title, description, crumbs, label), alternates });
}

export function renderRegion(lang: Lang, country: CountryEntry, index: number, site: string): string | null {
  const t = dictFor(lang);
  const all = citiesInRegion(index);
  const sort = collator(lang);
  const towns = hubCities(all, lang, HUB_TOWNS);
  const cities = towns
    .map((c) => ({ c, name: cityName(c, lang) }))
    .sort((a, b) => sort.compare(a.name, b.name));
  if (!regionPublished(index, lang)) return null;
  const label = regionName(index, lang);
  const countryLabel = countryName(country.code, lang);
  const path = regionPath(country, index, lang);
  // The region's biggest towns with an air quality page, and the closest regions of the same country.
  const airLinks = all.filter((c) => isAirPublished(c, lang)).slice(0, 12);
  const near = nearbyRegions(country.code, index, lang);
  const title = fill(t.regionTitle, { region: label, country: countryLabel });
  const description = fill(t.regionDescription, { region: label, country: countryLabel });
  const crumbs: [string, string][] = [
    [t.home, frontPath(lang)],
    [t.byCity, indexPath(lang)],
    [countryLabel, countryPath(country, lang)],
  ];
  const body = `
${crumbsHtml(crumbs, label, lang)}
<h1>${esc(fill(t.regionH1, { region: label }))}</h1>
<p class="sub">${esc(description)}</p>
<ul class="links">${cities.map(({ c, name }) => `<li><a href="${esc(cityHref(c, lang) as string)}">${esc(name)}</a></li>`).join('')}</ul>
${climateTable(towns, lang, label)}
${airLinks.length ? `<section aria-labelledby="region-air"><h2 id="region-air">${esc(fill(t.airTitle, { city: label }))}</h2><ul class="links">${airLinks.map((c) => `<li><a href="${esc(aqiPath(c, lang))}">${esc(cityName(c, lang))}</a></li>`).join('')}</ul></section>` : ''}
${near.length ? `<section aria-labelledby="nearby"><h2 id="nearby">${esc(t.nearbyRegions)}</h2><ul class="links">${near.map((i) => `<li><a href="${esc(regionPath(country, i, lang))}">${esc(regionName(i, lang))}</a></li>`).join('')}</ul></section>` : ''}`;
  const alternates = LANGS.filter((l) => regionPublished(index, l)).map((l) => ({ lang: l, path: regionPath(country, index, l) }));
  return shell({ site, lang, path, title, description, body, ld: hubLd(site, lang, path, title, description, crumbs, label), alternates });
}
