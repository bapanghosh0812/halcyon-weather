// Today's forecast for the most-visited towns, to be put into their pages (see build-pages.mts).
import type { City } from '../shared/cities.ts';
import { pageContent } from '../server/weatherPages/content.ts';
import { cityName } from '../server/weatherPages/catalog.ts';
import { pageFormat } from '../server/weatherPages/format.ts';
import { dictFor } from '../server/weatherPages/i18n/index.ts';
import { airUrl, forecastUrl, readAir, readForecast, type PageData } from '../server/weatherPages/pageData.ts';
import type { PublishedPage } from '../server/weatherPages/pages.ts';
import { demand } from '../server/weatherPages/published.ts';
import { livePlace, type Baked } from '../server/weatherPages/render.ts';
import { liveAir, liveWeather } from '../server/weatherPages/sections.ts';

/** The live part of one of the town's pages. */
export type BakedTown = (page: PublishedPage) => Baked | null;

const BATCH = 50;
/** Open-Meteo allows 600 calls a minute; a town's forecast and air quality count as about 2.5. */
const PAUSE_MS = 13_000;
/** The build has 20 minutes in all: whatever is not fetched by then goes out without a forecast. */
const BUDGET_MS = 9 * 60_000;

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

export async function bakePages(pages: PublishedPage[], limit: number): Promise<Map<City, BakedTown>> {
  const best = new Map<City, number>();
  for (const page of pages) if (page.city) best.set(page.city, Math.max(best.get(page.city) ?? 0, demand(page.city, page.lang)));
  const cities = [...best].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([city]) => city);
  const out = new Map<City, BakedTown>();
  const started = Date.now();
  for (let i = 0; i < cities.length && Date.now() - started < BUDGET_MS; i += BATCH) {
    const part = cities.slice(i, i + BATCH);
    const [forecasts, airs] = await Promise.all([getList(forecastUrl(part)), getList(airUrl(part))]);
    if (forecasts?.length === part.length) {
      part.forEach((city, k) => {
        const forecast = readForecast(forecasts[k]);
        if (!forecast) return;
        const data: PageData = { fetchedAt: Date.now(), forecast, air: airs?.length === part.length ? readAir(airs[k]) : null, station: null, stationAir: null, official: null };
        out.set(city, (page) => {
          const fmt = pageFormat(page.lang, city.countryCode, forecast.timezone);
          const c = pageContent(city, data, fmt, data.fetchedAt);
          if (!c) return null;
          const place = livePlace(city, page.lang, page.kind === 'aqi' ? 'aqi' : 'city');
          const input = { lang: page.lang, t: dictFor(page.lang), fmt, c, name: cityName(city, page.lang), place: place.place, airPath: place.air };
          return { html: page.kind === 'aqi' ? liveAir(input) : liveWeather(input), at: c.fetchedAt };
        });
      });
    }
    if (i + BATCH < cities.length) await pause(PAUSE_MS);
  }
  return out;
}
