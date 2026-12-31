import { LANG_INFO, type Lang } from '../../shared/langs.ts';
import { cityName, cityPath, countryByCode, countryName, countryPath, countryPublished, distanceKm, indexPath, type City } from './catalog.ts';
import { climateOf, type Climate, type Month } from './climate.ts';
import { monthName } from './climateSections.ts';
import { pageFormat, type PageFormat } from './format.ts';
import { climateDict } from './i18n/climate/index.ts';
import { dictFor, escapeHtml as esc, fill } from './i18n/index.ts';
import { monthTowns } from './monthCities.ts';
import { MONTH_WORDS, type MonthWords } from './monthWords.ts';
import { monthPages } from './published.ts';
import { joinPlace, titleName } from './render.ts';
import { frontPath, shell } from './shell.ts';

/**
 * A town's page for one month (/weather/shimla/december): what travellers
 * search all year. Everything on it comes from the usual weather of that town,
 * so the page is the same every day and needs no script.
 */

export const MONTH_SLUGS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'] as const;

export const monthPath = (city: City, lang: Lang, month: number) => `${cityPath(city, lang)}/${MONTH_SLUGS[month]}`;

/** Sentences chosen by the month's figures. */
export function feel(w: MonthWords, m: Month): string {
  if (m.high >= 36) return w.veryHot;
  if (m.high >= 30) return w.hot;
  if (m.high >= 24) return w.warm;
  if (m.high >= 17) return w.mild;
  if (m.high >= 10) return w.cool;
  return m.high > 0 ? w.cold : w.freezing;
}

export function wetness(w: MonthWords, mm: number): string {
  if (mm < 10) return w.dryMonth;
  if (mm < 50) return w.lightRain;
  if (mm < 150) return w.someRain;
  return mm < 300 ? w.muchRain : w.veryMuchRain;
}

export function packing(w: MonthWords, m: Month): string[] {
  const out: string[] = [];
  if (m.high >= 24) out.push(w.light);
  if (m.high >= 27) out.push(w.sun, w.water);
  if (m.rain >= 50) out.push(w.umbrella);
  if (m.rain >= 150) out.push(w.shoes);
  if (m.low < 3) out.push(w.thermals);
  if (m.high < 14) out.push(w.coat);
  else if (m.low < 18) out.push(w.layer);
  if (m.humidity < 45) out.push(w.moisturiser);
  return out;
}

/** Degrees of difference worth a sentence. */
const ALIKE = 1.5;

function against(w: MonthWords, fmt: PageFormat, month: string, m: Month, other: Month, otherName: string): string {
  const gap = m.high - other.high;
  if (Math.abs(gap) < ALIKE) return fill(w.alike, { month, other: otherName });
  return fill(gap > 0 ? w.warmer : w.cooler, { month, other: otherName, delta: fmt.tempDelta(Math.abs(gap)) });
}

function figures(climate: Climate, lang: Lang, fmt: PageFormat, shown: number[]): string {
  const d = climateDict(lang);
  const heads = [d.month, d.day, d.night, d.rainMonth, d.humidity, d.daylightShort];
  return `<div class="table" tabindex="0" role="region" aria-labelledby="compare"><table><thead><tr>${heads.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${shown
    .map((i) => {
      const m = climate.months[i] as Month;
      return `<tr><th scope="row">${esc(monthName(lang, i))}</th><td>${esc(fmt.temp(m.high))}</td><td>${esc(fmt.temp(m.low))}</td><td>${esc(fmt.rain(m.rain))}</td><td>${esc(fmt.percent(m.humidity))}</td><td>${esc(fmt.duration(m.daylight))}</td></tr>`;
    })
    .join('')}</tbody></table></div><p class="source">${esc(d.source)}</p>`;
}

/** The closest other towns with month pages in the language. */
const neighbours = (city: City, lang: Lang): City[] =>
  monthTowns()
    .filter((c) => c.id !== city.id && monthPages(c).includes(lang))
    .map((c) => ({ c, d: distanceKm(city, c) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 8)
    .map((x) => x.c);

/** Links from a town's live page to its months. */
export function monthLinks(city: City, lang: Lang): string {
  const w = monthPages(city).includes(lang) ? MONTH_WORDS[lang] : undefined;
  if (!w) return '';
  return `<section aria-labelledby="months"><h2 id="months">${esc(fill(w.byMonth, { city: cityName(city, lang) }))}</h2><ul class="links">${MONTH_SLUGS.map((_, i) => `<li><a href="${esc(monthPath(city, lang, i))}">${esc(monthName(lang, i))}</a></li>`).join('')}</ul></section>`;
}

export function renderMonth(city: City, lang: Lang, index: number, site: string): string | null {
  const w = MONTH_WORDS[lang];
  const climate = climateOf(city);
  if (!w || !climate) return null;
  const t = dictFor(lang);
  const fmt = pageFormat(lang, city.countryCode, 'UTC');
  const m = climate.months[index] as Month;
  const name = cityName(city, lang);
  const month = monthName(lang, index);
  const before = (index + 11) % 12;
  const after = (index + 1) % 12;
  const vars = { city: name, month, high: fmt.tempWithUnit(m.high), low: fmt.tempWithUnit(m.low), rain: fmt.rain(m.rain) };
  const path = monthPath(city, lang, index);
  const title = fill(w.title, { ...vars, city: titleName(city, lang) });
  const description = fill(w.description, vars);
  const h1 = fill(w.h1, vars);

  const country = countryByCode(city.countryCode);
  const crumbs: [string, string][] = [
    [t.home, frontPath(lang)],
    [t.byCity, indexPath(lang)],
  ];
  if (country && countryPublished(country, lang)) crumbs.push([countryName(country.code, lang), countryPath(country, lang)]);
  crumbs.push([name, cityPath(city, lang)]);

  const air = [m.humidity >= 75 && m.high >= 26 ? w.sticky : '', m.humidity <= 40 ? w.dryAir : ''].filter(Boolean).map((s) => fill(s, { humidity: fmt.percent(m.humidity) }));
  const swing = m.high - m.low >= 12 ? fill(w.swing, { delta: fmt.tempDelta(m.high - m.low) }) : '';
  const best = climate.best.map((x) => monthName(lang, x.index));
  const verdict = climate.best.some((x) => x.index === index) ? fill(w.bestYes, vars) : !best.length && m.rain < 50 && m.high >= 24 && m.high <= 34 ? fill(w.bestWarm, vars) : best.length ? fill(w.bestNo, { months: fmt.list(best) }) : fill(w.bestNone, { best: monthName(lang, climate.nearest.index) });

  const body = `
<nav class="crumbs" aria-label="${esc(t.byCity)}">${crumbs.map(([text, href]) => `<a href="${esc(href)}">${esc(text)}</a> <span aria-hidden="true">›</span> `).join('')}<span aria-current="page">${esc(month)}</span></nav>
<h1>${esc(h1)}</h1>
<p class="lead">${esc(fill(w.lead, vars))}</p>
<p class="open"><a class="cta big" href="${esc(cityPath(city, lang))}">${esc(fill(w.live, vars))}</a></p>
<section aria-labelledby="feel"><h2 id="feel">${esc(w.feelTitle)}</h2><p>${esc([feel(w, m), wetness(w, m.rain), ...air, swing, fill(w.daylight, { hours: fmt.duration(m.daylight) })].filter(Boolean).join(' '))}</p></section>
<section aria-labelledby="pack"><h2 id="pack">${esc(w.packTitle)}</h2><ul class="chips">${packing(w, m).map((p) => `<li>${esc(p)}</li>`).join('')}</ul></section>
<section aria-labelledby="best"><h2 id="best">${esc(fill(w.bestTitle, vars))}</h2><p>${esc(verdict)}</p></section>
<section aria-labelledby="compare"><h2 id="compare">${esc(fill(w.compareTitle, { month, prev: monthName(lang, before), next: monthName(lang, after) }))}</h2>
<p>${esc(against(w, fmt, month, m, climate.months[before] as Month, monthName(lang, before)))} ${esc(against(w, fmt, month, m, climate.months[after] as Month, monthName(lang, after)))}</p>
${figures(climate, lang, fmt, [before, index, after])}</section>
<section aria-labelledby="others"><h2 id="others">${esc(fill(w.others, vars))}</h2><ul class="links">${MONTH_SLUGS.map((_, i) => (i === index ? '' : `<li><a href="${esc(monthPath(city, lang, i))}">${esc(monthName(lang, i))}</a></li>`)).join('')}</ul></section>
<section aria-labelledby="elsewhere"><h2 id="elsewhere">${esc(fill(w.elsewhere, vars))}</h2><ul class="links">${neighbours(city, lang)
    .map((c) => `<li><a href="${esc(monthPath(c, lang, index))}">${esc(joinPlace(lang, [cityName(c, lang)]))}</a></li>`)
    .join('')}</ul></section>`;

  const ld = [
    { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description, url: `${site}${path}`, inLanguage: LANG_INFO[lang].tag, isPartOf: { '@type': 'WebSite', name: 'Halcyon Weather', url: site } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [...crumbs, [month, path] as [string, string]].map(([n, href], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: `${site}${href}` })) },
  ];
  const alternates = monthPages(city).map((l) => ({ lang: l, path: monthPath(city, l, index) }));
  return shell({ site, lang, path, title, description, body, ld, alternates });
}
