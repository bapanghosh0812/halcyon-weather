import { LANG_INFO, LANGS, type Lang } from '../../../shared/langs.ts';
import { jsonStore, type JsonStore } from '../blobs.ts';
import { recordServerError } from '../usage.ts';
import { cityName, cityPath, countryName, countryPath, hasLang, indexPath, type City, type CountryEntry } from './catalog.ts';
import { fetchJson } from './data.ts';
import { pageFormat, type PageFormat } from './format.ts';
import { dictFor, escapeHtml as esc, fill, fillHtml } from './i18n/index.ts';
import { shell } from './shell.ts';

/**
 * Heat, cold and rain watch pages for a country: its biggest places ranked by
 * the next seven days' forecast (/weather/heatwave/india, /hi/weather/rain/india…).
 * One upstream call covers a country's places for all three pages and every
 * language, and is kept for three hours.
 */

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

const FRESH_MS = 3 * 60 * 60 * 1000;
const STALE_MS = 24 * 60 * 60 * 1000;
const STORE = 'weather-watch';

/** South Asia's monsoon months: the rain page is the monsoon page then. */
const MONSOON = new Set(['IN', 'BD', 'NP', 'LK', 'PK', 'BT', 'MM']);
const MONSOON_MONTHS = new Set([5, 6, 7, 8]);

export const watchPath = (kind: WatchKind, country: { slug: string }, lang: Lang) => `${lang === 'en' ? '' : `/${lang}`}/weather/${WATCH_SLUGS[kind]}/${country.slug}`;

/** Whether a country has watch pages at all. */
export const hasWatch = (country: CountryEntry): boolean => country.cities.filter((c) => c.population >= 100_000).length >= MIN_BIG_TOWNS;

const fetchedCities = (country: CountryEntry): City[] => country.cities.slice(0, FETCHED);
const shownCities = (country: CountryEntry, lang: Lang): City[] => fetchedCities(country).filter((c) => hasLang(c, lang)).slice(0, SHOWN);

/** The languages a country's watch pages exist in, English first. */
export const watchLangs = (country: CountryEntry): Lang[] => (hasWatch(country) ? LANGS.filter((lang) => shownCities(country, lang).length >= MIN_SHOWN) : []);

/** Tropical and subtropical countries get the thresholds India's weather service uses; cooler ones lower and higher bars. */
function warmCountry(country: CountryEntry): boolean {
  const lats = fetchedCities(country)
    .map((c) => Math.abs(c.latitude))
    .sort((a, b) => a - b);
  return (lats[Math.floor(lats.length / 2)] ?? 0) < 35;
}
export const thresholds = (country: CountryEntry) => (warmCountry(country) ? { heat: 40, cold: 4, rain: 64.5 } : { heat: 32, cold: -10, rain: 64.5 });

/* ---------------- Data ---------------- */

export interface PlaceWeek {
  id: number;
  timezone: string;
  /** Local midnight of each day, unix seconds. */
  time: number[];
  max: (number | null)[];
  min: (number | null)[];
  rain: (number | null)[];
}

export interface WatchData {
  fetchedAt: number;
  places: PlaceWeek[];
}

const isSeries = (value: unknown, length: number): value is (number | null)[] =>
  Array.isArray(value) && value.length === length && value.every((v) => v === null || (typeof v === 'number' && Number.isFinite(v)));

/** Reads Open-Meteo's answer for several places (an array, or one object for a single place). */
export function readWatch(raw: unknown, cities: City[]): PlaceWeek[] | null {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  if (list.length !== cities.length) return null;
  const out: PlaceWeek[] = [];
  for (const [i, item] of list.entries()) {
    const d = (item as { daily?: Record<string, unknown>; timezone?: unknown } | null)?.daily;
    const time = d?.time;
    if (!Array.isArray(time) || !time.length || !time.every((t) => typeof t === 'number')) return null;
    const n = time.length;
    const [max, min, rain] = [d?.temperature_2m_max, d?.temperature_2m_min, d?.precipitation_sum];
    if (!isSeries(max, n) || !isSeries(min, n) || !isSeries(rain, n)) return null;
    const zone = (item as { timezone?: unknown }).timezone;
    out.push({ id: cities[i]!.id, timezone: typeof zone === 'string' ? zone : 'UTC', time: time as number[], max, min, rain });
  }
  return out;
}

let store: JsonStore | null = null;
const watchStore = () => (store ??= jsonStore(STORE, { consistency: 'eventual' }));

export async function loadWatchData(country: CountryEntry, now = Date.now()): Promise<WatchData | null> {
  const key = `v1/${country.code}`;
  const cached = await watchStore()
    .get<WatchData>(key)
    .catch(() => null);
  if (cached && now - cached.fetchedAt < FRESH_MS) return cached;
  const cities = fetchedCities(country);
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${cities.map((c) => c.latitude).join(',')}&longitude=${cities.map((c) => c.longitude).join(',')}` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto&timeformat=unixtime&forecast_days=7`;
  try {
    const places = readWatch(await fetchJson(url, 8000), cities);
    if (places) {
      const fresh: WatchData = { fetchedAt: now, places };
      await watchStore()
        .set(key, fresh)
        .catch(() => undefined);
      return fresh;
    }
  } catch (error) {
    await recordServerError('weather-watch', error);
  }
  return cached && now - cached.fetchedAt < STALE_MS ? cached : null;
}

/* ---------------- Ranking ---------------- */

interface Row {
  city: City;
  today: number;
  peak: number;
  peakDay: number;
  timezone: string;
}

const pick = (values: (number | null)[], better: (a: number, b: number) => boolean) => {
  let best: { value: number; index: number } | null = null;
  values.forEach((v, index) => {
    if (typeof v === 'number' && (!best || better(v, best.value))) best = { value: v, index };
  });
  return best as { value: number; index: number } | null;
};

/** Each place's today and its most extreme day of the week, most extreme place first. */
export function rankPlaces(kind: WatchKind, cities: City[], data: WatchData): Row[] {
  const byId = new Map(data.places.map((p) => [p.id, p]));
  const rows: Row[] = [];
  for (const city of cities) {
    const p = byId.get(city.id);
    if (!p) continue;
    const series = kind === 'heat' ? p.max : kind === 'cold' ? p.min : p.rain;
    const today = series[0];
    const peak = pick(series, kind === 'cold' ? (a, b) => a < b : (a, b) => a > b);
    if (typeof today !== 'number' || !peak) continue;
    rows.push({ city, today, peak: peak.value, peakDay: p.time[peak.index] ?? p.time[0]!, timezone: p.timezone });
  }
  return rows.sort((a, b) => (kind === 'cold' ? a.peak - b.peak : b.peak - a.peak));
}

/* ---------------- Page ---------------- */

function heading(kind: WatchKind, country: CountryEntry, lang: Lang, at: number): string {
  const t = dictFor(lang);
  const label = countryName(country.code, lang);
  if (kind === 'heat') return fill(t.heatH1, { country: label });
  if (kind === 'cold') return fill(t.coldH1, { country: label });
  const monsoon = MONSOON.has(country.code) && MONSOON_MONTHS.has(new Date(at).getUTCMonth());
  return fill(monsoon ? t.monsoonH1 : t.rainH1, { country: label });
}

const value = (kind: WatchKind, fmt: PageFormat, v: number) => (kind === 'rain' ? fmt.rain(v) : fmt.tempWithUnit(v));

function toneOf(kind: WatchKind, v: number, limits: ReturnType<typeof thresholds>): string {
  if (kind === 'heat') return v >= limits.heat + 5 ? 'severe' : v >= limits.heat ? 'high' : v >= limits.heat - 5 ? 'notable' : 'calm';
  if (kind === 'cold') return v <= limits.cold - 5 ? 'severe' : v <= limits.cold ? 'high' : v <= limits.cold + 5 ? 'notable' : 'calm';
  return v >= 115.6 ? 'severe' : v >= limits.rain ? 'high' : v >= 15.6 ? 'notable' : 'calm';
}

/** The page, or null when the country has no watch pages in this language. */
export function renderWatch(kind: WatchKind, country: CountryEntry, lang: Lang, data: WatchData | null, site: string, now = Date.now()): string | null {
  const langs = watchLangs(country);
  if (!langs.includes(lang)) return null;
  const t = dictFor(lang);
  const cities = shownCities(country, lang);
  const label = countryName(country.code, lang);
  const path = watchPath(kind, country, lang);
  const h1 = heading(kind, country, lang, data?.fetchedAt ?? now);
  const n = String(cities.length);
  const title = fill(t.seasonTitle, { watch: h1 });
  const description = fill(t.seasonDescription, { n, country: label });
  const crumbs: [string, string][] = [
    [t.home, '/'],
    [t.byCity, indexPath(lang)],
    [label, countryPath(country, lang)],
  ];
  const others = (Object.keys(WATCH_SLUGS) as WatchKind[])
    .filter((k) => k !== kind)
    .map((k) => `<a href="${esc(watchPath(k, country, lang))}">${esc(heading(k, country, lang, data?.fetchedAt ?? now))}</a>`)
    .join(' · ');
  const crumbsHtml = `<nav class="crumbs" aria-label="Breadcrumb">${crumbs.map(([text, href]) => `<a href="${esc(href)}">${esc(text)}</a> <span>›</span> `).join('')}${esc(h1)}</nav>`;
  const alternates = langs.map((l) => ({ lang: l, path: watchPath(kind, country, l) }));

  if (!data) {
    const open = `<a href="${esc(countryPath(country, lang))}">${esc(fill(t.countryH1, { country: label }))}</a>`;
    const body = `${crumbsHtml}<h1>${esc(h1)}</h1><p class="sub">${fillHtml(t.unavailable, { city: label }, { open })}</p>`;
    return shell({ site, lang, path, title, description, body, ld: [], index: false });
  }

  const rows = rankPlaces(kind, cities, data);
  const zone = data.places[0]?.timezone ?? 'UTC';
  const fmt = pageFormat(lang, country.code, zone);
  // Days are named in each place's own time zone: a country can span several.
  const zones = new Map<string, PageFormat>();
  const dayIn = (zoneName: string, t: number) => {
    let f = zones.get(zoneName);
    if (!f) zones.set(zoneName, (f = pageFormat(lang, country.code, zoneName)));
    return f.day(t);
  };
  const limits = thresholds(country);
  const limit = limits[kind];
  const count = rows.filter((r) => (kind === 'cold' ? r.peak <= limit : r.peak >= limit)).length;
  const countLine =
    kind === 'rain'
      ? fill(t.rainCount, { count: fmt.number(count), n: fmt.number(rows.length), amount: fmt.rain(limit) })
      : fill(kind === 'heat' ? t.heatCount : t.coldCount, { count: fmt.number(count), n: fmt.number(rows.length), temp: fmt.tempWithUnit(limit) });

  const body = `
${crumbsHtml}
<h1>${esc(h1)}</h1>
<p class="sub">${esc(fill(t.seasonSub, { n: fmt.number(rows.length) }))} ${esc(fill(t.updated, { place: label, time: fmt.full(Math.floor(data.fetchedAt / 1000)) }))}</p>
<p><strong>${esc(countLine)}</strong></p>
<div class="table"><table><thead><tr><th>${esc(t.thPlace)}</th><th>${esc(t.thToday)}</th><th>${esc(t.thWeek)}</th></tr></thead><tbody>${rows
    .map(
      (r) =>
        `<tr><td><a href="${esc(cityPath(r.city, lang))}">${esc(cityName(r.city, lang))}</a></td><td>${esc(value(kind, fmt, r.today))}</td><td><span class="dot tone-${toneOf(kind, r.peak, limits)}"></span>${esc(value(kind, fmt, r.peak))} <span class="muted">${esc(dayIn(r.timezone, r.peakDay))}</span></td></tr>`,
    )
    .join('')}</tbody></table></div>
<p class="source">${esc(t.officialNote)} ${esc(t.fromModel)}</p>
<p>${others}</p>`;

  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description,
      url: `${site}${path}`,
      dateModified: new Date(data.fetchedAt).toISOString(),
      inLanguage: LANG_INFO[lang].tag,
      isPartOf: { '@type': 'WebSite', name: 'Halcyon Weather', url: site },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [...crumbs, [h1, path] as [string, string]].map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${site}${href}` })),
    },
  ];
  return shell({ site, lang, path, title, description, body, ld, alternates, index: rows.length >= MIN_SHOWN });
}

/** Links from a country's page to its watch pages. */
export function watchLinks(country: CountryEntry, lang: Lang, now = Date.now()): string {
  if (!watchLangs(country).includes(lang)) return '';
  const t = dictFor(lang);
  const links = (Object.keys(WATCH_SLUGS) as WatchKind[]).map((k) => `<li><a href="${esc(watchPath(k, country, lang))}">${esc(heading(k, country, lang, now))}</a></li>`).join('');
  return `<section class="group" aria-labelledby="watch"><h2 id="watch">${esc(t.watchTitle)}</h2><ul class="links">${links}</ul></section>`;
}
