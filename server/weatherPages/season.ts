import { LANG_INFO, LANGS, type Lang } from '../../shared/langs.ts';
import { cityHref, cityName, countryName, countryPath, hubCities, indexPath, type City, type CountryEntry } from './catalog.ts';
import { climateOf } from './climate.ts';
import { monthName } from './climateSections.ts';
import { pageFormat } from './format.ts';
import { climateDict } from './i18n/climate/index.ts';
import { isFound } from './found.ts';
import { dictFor, escapeHtml as esc, fill } from './i18n/index.ts';
import type { LiveWatch } from './live.ts';
import { frontPath, shell } from './shell.ts';

/**
 * Heat, cold and rain watch pages for a country: its biggest places ranked by
 * the next seven days' forecast (/weather/heatwave/india, /hi/weather/rain/india…).
 * The ranking is live, drawn in the browser (watchTable.ts); the page itself
 * lists each place's usual peak and links to the places.
 */

type FoundWatch = 'heatwave' | 'cold-wave' | 'rain';
export type WatchKind = 'heat' | 'cold' | 'rain';
export const WATCH_SLUGS: Record<WatchKind, string> = { heat: 'heatwave', cold: 'cold-wave', rain: 'rain' };
export const watchKindBySlug = (slug: string): WatchKind | undefined => (Object.keys(WATCH_SLUGS) as WatchKind[]).find((k) => WATCH_SLUGS[k] === slug);

/** Places fetched per country; a language's page shows those of them it has pages for. */
const FETCHED = 40;
const SHOWN = 25;
/** A page needs at least this many places to be worth having. */
const MIN_SHOWN = 10;
/** Countries need this many towns of 100,000 people or more to have watch pages. */
const MIN_BIG_TOWNS = 10;

/** South Asia's monsoon months: the rain page is the monsoon page then. */
const MONSOON = new Set(['IN', 'BD', 'NP', 'LK', 'PK', 'BT', 'MM']);
const MONSOON_MONTHS = new Set([5, 6, 7, 8]);

export const watchPath = (kind: WatchKind, country: { slug: string }, lang: Lang) => `${lang === 'en' ? '' : `/${lang}`}/weather/${WATCH_SLUGS[kind]}/${country.slug}`;

/** Whether a country has watch pages at all. */
export const hasWatch = (country: CountryEntry): boolean => country.cities.filter((c) => c.population >= 100_000).length >= MIN_BIG_TOWNS;

const fetchedCities = (country: CountryEntry): City[] => country.cities.slice(0, FETCHED);
const shownCities = (country: CountryEntry, lang: Lang): City[] => hubCities(fetchedCities(country), lang, MIN_SHOWN).slice(0, SHOWN);
const ownCount = (country: CountryEntry, lang: Lang) => fetchedCities(country).filter((c) => cityHref(c, lang)?.startsWith(lang === 'en' ? '/weather/' : `/${lang}/`)).length;

/** The languages a country's watch page of one kind exists in, English first. */
export const watchLangs = (country: CountryEntry, kind: WatchKind): Lang[] => {
  const ranked = hasWatch(country);
  return LANGS.filter((lang) => isFound(WATCH_SLUGS[kind] as FoundWatch, country.code, lang) || (ranked && ownCount(country, lang) >= MIN_SHOWN));
};

/** Tropical and subtropical countries get the thresholds India's weather service uses; cooler ones lower and higher bars. */
function warmCountry(country: CountryEntry): boolean {
  const lats = fetchedCities(country)
    .map((c) => Math.abs(c.latitude))
    .sort((a, b) => a - b);
  return (lats[Math.floor(lats.length / 2)] ?? 0) < 35;
}
export const thresholds = (country: CountryEntry) => (warmCountry(country) ? { heat: 40, cold: 4, rain: 64.5 } : { heat: 32, cold: -10, rain: 64.5 });

/* ---------------- Page ---------------- */

function heading(kind: WatchKind, country: CountryEntry, lang: Lang, at: number): string {
  const t = dictFor(lang);
  const label = countryName(country.code, lang);
  if (kind === 'heat') return fill(t.heatH1, { country: label });
  if (kind === 'cold') return fill(t.coldH1, { country: label });
  const monsoon = MONSOON.has(country.code) && MONSOON_MONTHS.has(new Date(at).getUTCMonth());
  return fill(monsoon ? t.monsoonH1 : t.rainH1, { country: label });
}

/** The page, or null when the country has no watch pages in this language. */
export function renderWatch(kind: WatchKind, country: CountryEntry, lang: Lang, site: string, now = Date.now()): string | null {
  const langs = watchLangs(country, kind);
  if (!langs.includes(lang)) return null;
  const t = dictFor(lang);
  const d = climateDict(lang);
  const cities = shownCities(country, lang);
  const label = countryName(country.code, lang);
  const path = watchPath(kind, country, lang);
  const h1 = heading(kind, country, lang, now);
  const title = fill(t.seasonTitle, { watch: h1 });
  // The heading first: heat, cold and rain of one country share the sentence after it.
  const description = `${h1}${/[.!?。।؟]$/.test(h1) ? ' ' : ': '}${fill(t.seasonDescription, { n: String(cities.length), country: label })}`;
  const crumbs: [string, string][] = [
    [t.home, frontPath(lang)],
    [t.byCity, indexPath(lang)],
    [label, countryPath(country, lang)],
  ];
  const others = (Object.keys(WATCH_SLUGS) as WatchKind[])
    .filter((k) => k !== kind && watchLangs(country, k).includes(lang))
    .map((k) => `<li><a href="${esc(watchPath(k, country, lang))}">${esc(heading(k, country, lang, now))}</a></li>`)
    .join('');
  const place: LiveWatch = {
    kind,
    lang,
    name: label,
    cc: country.code,
    limit: thresholds(country)[kind],
    towns: cities.map((c) => ({ name: cityName(c, lang), path: cityHref(c, lang) as string, lat: c.latitude, lon: c.longitude })),
  };

  // Each place's usual extreme: the same every day, so it is part of the page itself.
  const usual = cities
    .map((city) => ({ city, climate: climateOf(city) }))
    .filter((x) => x.climate !== null)
    .map(({ city, climate }) => {
      const month = kind === 'heat' ? climate!.hottest : kind === 'cold' ? climate!.coldest : climate!.wettest;
      return { city, month, value: kind === 'heat' ? month.high : kind === 'cold' ? -month.low : month.rain };
    })
    .sort((a, b) => b.value - a.value);
  const fmt = pageFormat(lang, country.code, 'UTC');
  const shown = (value: number) => (kind === 'rain' ? fmt.rain(value) : fmt.tempWithUnit(kind === 'cold' ? -value : value));
  const usualTable = usual.length
    ? `<section aria-labelledby="usual"><h2 id="usual">${esc(fill(d.regionHeading, { region: label }))}</h2><div class="table" tabindex="0" role="region" aria-labelledby="usual"><table><thead><tr><th scope="col">${esc(t.thPlace)}</th><th scope="col">${esc(kind === 'heat' ? d.hottest : kind === 'cold' ? d.coldest : d.wettest)}</th></tr></thead><tbody>${usual
        .map((x) => `<tr><th scope="row"><a href="${esc(cityHref(x.city, lang) as string)}">${esc(cityName(x.city, lang))}</a></th><td>${esc(monthName(lang, x.month.index))} <span class="muted">${esc(shown(x.value))}</span></td></tr>`)
        .join('')}</tbody></table></div><p class="source">${esc(d.source)}</p></section>`
    : '';

  const body = `
<nav class="crumbs" aria-label="${esc(t.byCity)}">${crumbs.map(([text, href]) => `<a href="${esc(href)}">${esc(text)}</a> <span aria-hidden="true">›</span> `).join('')}<span aria-current="page">${esc(h1)}</span></nav>
<h1>${esc(h1)}</h1>
<p class="sub">${esc(fill(t.seasonSub, { n: fmt.number(cities.length) }))}</p>
<div id="live" data-state="loading"><p role="status">${esc(fill(d.loading, { city: label }))}</p><div class="ghosted rows" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><noscript><p>${esc(d.needsScript)}</p></noscript></div>
<script type="application/json" id="place">${JSON.stringify(place).replace(/</g, '\\u003c')}</script>
<p class="source">${esc(t.officialNote)}</p>
${usualTable}
${others ? `<section class="group" aria-labelledby="watch"><h2 id="watch">${esc(t.watchTitle)}</h2><ul class="links">${others}</ul></section>` : ''}`;

  const ld = [
    { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description, url: `${site}${path}`, inLanguage: LANG_INFO[lang].tag, isPartOf: { '@type': 'WebSite', name: 'Halcyon Weather', url: site } },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [...crumbs, [h1, path] as [string, string]].map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${site}${href}` })),
    },
  ];
  return shell({ site, lang, path, title, description, body, ld, alternates: langs.map((l) => ({ lang: l, path: watchPath(kind, country, l) })), live: true });
}

/** Links from a country's page to its watch pages. */
export function watchLinks(country: CountryEntry, lang: Lang, now = Date.now()): string {
  const kinds = (Object.keys(WATCH_SLUGS) as WatchKind[]).filter((k) => watchLangs(country, k).includes(lang));
  if (!kinds.length) return '';
  const t = dictFor(lang);
  const links = kinds.map((k) => `<li><a href="${esc(watchPath(k, country, lang))}">${esc(heading(k, country, lang, now))}</a></li>`).join('');
  return `<section class="group" aria-labelledby="watch"><h2 id="watch">${esc(t.watchTitle)}</h2><ul class="links">${links}</ul></section>`;
}
