import { CITIES, type City } from '../../shared/cities.ts';
import { CITY_NAMES } from '../../shared/city-names-data.js';
import { LANGS, type Lang, type PageLang } from '../../shared/langs.ts';
import { climateOf } from './climate.ts';
import { foundClicks } from './found.ts';
import { monthLangsFor, monthTowns } from './monthCities.ts';

/**
 * Which pages are published as files. Cloudflare serves files for free and
 * without a daily limit, but one Worker holds at most 20,000 of them, so the
 * places and languages people actually search in come first: a town's own
 * languages, English where it is spoken, and the countries whose readers have
 * found Halcyon. A page somebody already found in Google (found.ts) is always
 * kept. Every other town still opens live (public/404.html renders it
 * in the browser), it just isn't offered to search engines.
 */

/** How many files each kind of page may use. */
export const CITY_PAGES = 24_500;
export const AIR_PAGES = 3_200;
/** Cloudflare's limit for one Worker on the Free plan, with room for the app's own files, sitemaps and town lists.
 * The pages are shared between two Workers (scripts/worker-config.mjs); each must stay under it. */
export const MAX_FILES = 19_800;

/** Countries where English is a language people search in. */
const ENGLISH: Record<string, number> = {
  IN: 0.8, US: 1, GB: 1, IE: 1, AU: 1, NZ: 1, CA: 1, PK: 0.6, BD: 0.35, LK: 0.8, NP: 0.9, BT: 1, MV: 1, PH: 1, SG: 1, MY: 0.7, HK: 0.6, NG: 1, GH: 1, KE: 1, UG: 1, TZ: 0.6, ZA: 1, ZM: 1, ZW: 1, BW: 1, NA: 1, MW: 1, RW: 0.6,
  SL: 1, LR: 1, GM: 1, JM: 1, TT: 1, GY: 1, BB: 1, BS: 1, BZ: 1, FJ: 1, PG: 1, MT: 1, AE: 0.8, QA: 0.8, KW: 0.6, BH: 0.7, OM: 0.6, SA: 0.35, IL: 0.4, CY: 0.5, ET: 0.5, SO: 0.4, SS: 0.5, MM: 0.4, KH: 0.4, LA: 0.4, MU: 0.8, SC: 1,
  SE: 0.35, NO: 0.35, DK: 0.35, FI: 0.35, IS: 0.6, GR: 0.35, HR: 0.35, AL: 0.35, GE: 0.35, AM: 0.35, AZ: 0.3, MN: 0.4, HU: 0.3, CZ: 0.3, SK: 0.3, RO: 0.3, BG: 0.3, RS: 0.3, SI: 0.35, EE: 0.4, LV: 0.4, LT: 0.4, BA: 0.3, MK: 0.35, ME: 0.4, UZ: 0.25,
};
/** English pages of places elsewhere: read by travellers, so only big cities make it. */
const ENGLISH_ELSEWHERE = 0.1;
/** A language that is not spoken there: only the world's best-known cities. */
const FOREIGN = 0.005;

/** Where readers come from and whose pages Google showed (Search Console, found.json), and where Google is hardly used. */
const COUNTRY: Record<string, number> = { IR: 6, EG: 3, DZ: 3, IQ: 2.5, TH: 5, KR: 2.5, IN: 3, NP: 3, BD: 2, PK: 2, AF: 3, LY: 2.5, SY: 2, YE: 2, SA: 2, MA: 2, TN: 2.5, SD: 1.5, ES: 1.6, TR: 1.8, BR: 1.2, ID: 1.2, JP: 1.2, VN: 1.2, US: 0.7, GB: 0.7, DE: 0.8, FR: 0.8, RU: 0.7, CN: 0.015 };

let local: Map<string, Set<PageLang>> | null = null;
/** The languages spoken around a place: those of the smaller towns of its state, or of its country. */
export function localLangs(city: City): Set<PageLang> {
  if (!local) {
    local = new Map();
    for (const c of CITIES) {
      if (c.big) continue;
      for (const at of [`r${c.regionIndex}`, `c${c.countryCode}`]) {
        const set = local.get(at) ?? new Set<PageLang>();
        for (const l of c.langs) set.add(l);
        local.set(at, set);
      }
    }
  }
  const near = city.regionIndex >= 0 ? local.get(`r${city.regionIndex}`) : undefined;
  return near?.size ? near : (local.get(`c${city.countryCode}`) ?? new Set());
}

/** How many people might look for this page: the town's size, by country and language. */
export function demand(city: City, lang: Lang): number {
  const base = Math.max(city.population, 1000) * (COUNTRY[city.countryCode] ?? 1);
  if (lang === 'en') return base * (ENGLISH[city.countryCode] ?? ENGLISH_ELSEWHERE);
  if (!city.langs.includes(lang)) return 0;
  return base * (localLangs(city).has(lang) ? 1 : FOREIGN);
}

/** Air quality is searched for most where it is worst. */
const AIR_COUNTRY: Record<string, number> = { IN: 2, PK: 2, BD: 2, NP: 2, IR: 2, TH: 2, IQ: 1.5, EG: 1, VN: 1.2, ID: 1.2, KR: 1.2 };

/** Two entries this close (degrees) with one name are the same town listed twice, or its suburb. */
const TWIN_REACH = 0.27;
let seen: Map<string, City[]> | null = null;
/** Whether a bigger place of the same name lies right beside this one: two pages about one town would only compete. */
function isTwin(city: City, lang: Lang): boolean {
  const nameOf = (c: City) => CITY_NAMES[String(c.id)]?.[lang as PageLang] ?? c.name;
  if (!seen) {
    seen = new Map();
    for (const c of CITIES) for (const name of new Set([c.name, ...Object.values(CITY_NAMES[String(c.id)] ?? {})])) seen.set(name, [...(seen.get(name) ?? []), c]);
  }
  const name = nameOf(city);
  return (seen.get(name) ?? []).some((c) => c.id !== city.id && (c.population > city.population || (c.population === city.population && c.id < city.id)) && nameOf(c) === name && Math.abs(c.latitude - city.latitude) < TWIN_REACH && Math.abs(c.longitude - city.longitude) < TWIN_REACH);
}

type Chosen = Map<number, Set<Lang>>;
/** Above any town's demand. */
const FOUND = 1e12;

function pick(kind: 'city' | 'aqi', limit: number, score: (city: City, lang: Lang) => number): Chosen {
  const rows: { id: number; lang: Lang; s: number; found: boolean }[] = [];
  for (const city of CITIES)
    for (const lang of LANGS) {
      // The pages people found, and those the month pages link to, come first and take their places from the limit.
      const clicks = foundClicks(kind, city.id, lang);
      if (clicks >= 0 || (kind === 'city' && monthPages(city).includes(lang))) rows.push({ id: city.id, lang, s: FOUND + Math.max(0, clicks), found: true });
      else if (lang === 'en' || city.langs.includes(lang)) rows.push({ id: city.id, lang, s: score(city, lang), found: false });
    }
  rows.sort((a, b) => b.s - a.s);
  const chosen: Chosen = new Map();
  const byId = new Map(CITIES.map((c) => [c.id, c]));
  let left = limit;
  for (const { id, lang, s, found } of rows) {
    if (s <= 0 || left === 0) break;
    const town = byId.get(id) as City;
    // Without climate figures a page would say the same as any other town's.
    if (!found && (isTwin(town, lang) || !climateOf(town))) continue;
    left -= 1;
    const langs = chosen.get(id) ?? new Set<Lang>();
    langs.add(lang);
    chosen.set(id, langs);
  }
  return chosen;
}

let monthly: Map<number, Lang[]> | null = null;
/** The languages of a town's month pages; none for most towns. */
export const monthPages = (city: City): Lang[] => (monthly ??= new Map(monthTowns().map((c) => [c.id, monthLangsFor(c, localLangs(c))]))).get(city.id) ?? [];

let cityPages: Chosen | null = null;
let airPages: Chosen | null = null;

/** Whether a place's weather page in a language is published. */
export const isPublished = (city: City, lang: Lang): boolean => (cityPages ??= pick('city', CITY_PAGES, demand)).get(city.id)?.has(lang) ?? false;

/** Whether its air quality page is; it always has a weather page too. */
export const isAirPublished = (city: City, lang: Lang): boolean =>
  (airPages ??= pick('aqi', AIR_PAGES, (c, l) => (isPublished(c, l) && c.population >= 50_000 ? demand(c, l) * (AIR_COUNTRY[c.countryCode] ?? 0.4) : 0))).get(city.id)?.has(lang) ?? false;
