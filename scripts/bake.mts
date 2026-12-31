// Today's forecast for the most-visited towns, to be put into their pages (see build-pages.mts).
import type { City } from '../shared/cities.ts';
import { pageContent } from '../server/weatherPages/content.ts';
import { cityName } from '../server/weatherPages/catalog.ts';
import { pageFormat } from '../server/weatherPages/format.ts';
import { dictFor } from '../server/weatherPages/i18n/index.ts';
import { fromMetno, METNO_AGENT, metnoUrl, zoneFor, zoneOfCountry } from '../src/core/weather/metno.ts';
import { airUrl, forecastUrl, readAir, readForecast, type PageData } from '../server/weatherPages/pageData.ts';
import type { PublishedPage } from '../server/weatherPages/pages.ts';
import { demand } from '../server/weatherPages/published.ts';
import { livePlace, type Baked } from '../server/weatherPages/render.ts';
import { liveAir, liveWeather } from '../server/weatherPages/sections.ts';

/** The live part of one of the town's pages. */
export type BakedTown = (page: PublishedPage) => Baked | null;

const BATCH = 50;
/**
 * Open-Meteo's free service allows 600 calls a minute: a town's 14-day forecast counts as about 1.5,
 * its air quality as about 1. The pause after a batch keeps under that.
 */
const MS_PER_CALL = 110;
/** A whole build should stay under about six minutes: what is not fetched by then goes out without a forecast. */
const BUDGET_MS = 4 * 60_000;
/** Air quality is asked for the most-wanted towns with an air page only, to leave time for more forecasts. */
const AIR_TOWNS = 300;
/** Failed batches in a row after which the service is left alone. */
const GIVE_UP = 3;

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function getList(url: string): Promise<unknown[] | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) return null;
    const body = (await response.json()) as unknown;
    return Array.isArray(body) ? body : [body];
  } catch {
    return null;
  }
}

/** MET Norway allows 20 requests a second and asks for restraint: only the first towns, a few at a time. */
const BACKUP_TOWNS = 200;

/** The second source, in Open-Meteo's shape, when the first gives the build nothing. */
async function metnoList(part: readonly City[]): Promise<unknown[]> {
  const out: unknown[] = [];
  for (let i = 0; i < part.length; i += 5) {
    const five = part.slice(i, i + 5).map(async (city) => {
      try {
        const response = await fetch(metnoUrl(city.latitude, city.longitude), { headers: { 'user-agent': METNO_AGENT }, signal: AbortSignal.timeout(15_000) });
        return response.ok ? fromMetno(await response.json(), city.latitude, city.longitude, zoneFor(city.longitude, zoneOfCountry(city.countryCode))) : null;
      } catch {
        return null;
      }
    });
    out.push(...(await Promise.all(five)));
    await new Promise((done) => setTimeout(done, 500));
  }
  return out;
}

/** The most-wanted towns, the ones whose pages get the day's forecast. */
export function bakeCandidates(pages: PublishedPage[], limit: number): City[] {
  const best = new Map<City, number>();
  for (const page of pages) if (page.city && page.kind !== 'month') best.set(page.city, Math.max(best.get(page.city) ?? 0, demand(page.city, page.lang)));
  return [...best].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([city]) => city);
}

/** Never fails: a town that could not be fetched is left out, and its pages load the weather in the browser. */
export async function bakePages(pages: PublishedPage[], cities: City[]): Promise<Map<City, BakedTown>> {
  const withAir = new Set(pages.filter((p) => p.kind === 'aqi').map((p) => p.city));
  const airTowns = new Set(cities.filter((c) => withAir.has(c)).slice(0, AIR_TOWNS));
  const out = new Map<City, BakedTown>();
  const started = Date.now();
  let failures = 0;
  for (let i = 0; i < cities.length && Date.now() - started < BUDGET_MS && failures < GIVE_UP; i += BATCH) {
    const part = cities.slice(i, i + BATCH);
    const airPart = part.filter((c) => airTowns.has(c));
    const asked = Date.now();
    const [primary, airs] = await Promise.all([getList(forecastUrl(part)), airPart.length ? getList(airUrl(airPart)) : null]);
    const forecasts = primary ?? (i < BACKUP_TOWNS ? await metnoList(part) : null);
    failures = forecasts ? 0 : failures + 1;
    if (forecasts?.length === part.length) {
      part.forEach((city, k) => {
        const forecast = readForecast(forecasts[k]);
        if (!forecast) return;
        const at = airPart.indexOf(city);
        const air = at >= 0 && airs?.length === airPart.length ? readAir(airs[at]) : null;
        const data: PageData = { fetchedAt: Date.now(), forecast, air, station: null, stationAir: null, official: null };
        out.set(city, (page) => {
          // An air page without air figures would say there are none.
          if (page.kind === 'month' || (page.kind === 'aqi' && !air)) return null;
          const fmt = pageFormat(page.lang, city.countryCode, forecast.timezone);
          const c = pageContent(city, data, fmt, data.fetchedAt);
          if (!c) return null;
          const place = livePlace(city, page.lang, page.kind === 'aqi' ? 'aqi' : 'city');
          const input = { lang: page.lang, t: dictFor(page.lang), fmt, c, name: cityName(city, page.lang), place: place.place, airPath: place.air };
          return { html: page.kind === 'aqi' ? liveAir(input) : liveWeather(input), at: c.fetchedAt };
        });
      });
    }
    const wait = (part.length * 1.5 + airPart.length) * MS_PER_CALL - (Date.now() - asked);
    if (i + BATCH < cities.length) await pause(Math.max(0, wait));
  }
  return out;
}
