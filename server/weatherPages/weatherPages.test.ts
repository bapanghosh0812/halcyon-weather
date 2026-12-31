import { PAGES_WORKER } from '../../scripts/worker-config.mjs';
import { FOUND_PATHS, readPath } from './found.ts';
import { climateDict } from './i18n/climate/index.ts';
import { townSentences } from './compare.ts';
import { describe, expect, it } from 'vitest';
import { LANGS, LANG_INFO, type Lang } from '../../shared/langs.ts';
import { orderedPaths, sitemapFiles, SITEMAP_CHUNK } from '../../dev/sitemaps.ts';
import { CITIES, citiesBySlug, cityName, countryBySlug, hasLang, langsOf, nearbyCities, nearbyRegions, regionIndexBySlug, regionName } from './catalog.ts';
import { climateOf, dayLength } from './climate.ts';
import { pageContent } from './content.ts';
import { pageFormat } from './format.ts';
import { renderCountry, renderRegion } from './hubs.ts';
import { CLIMATE_DICTS } from './i18n/climate/index.ts';
import { DICTS, fill, fillHtml, placeholders } from './i18n/index.ts';
import { renderLanding } from './landing.ts';
import { shardOf } from './live.ts';
import type { AirData, ForecastData, PageData } from './pageData.ts';
import { publishedPages, townLists, type PublishedPage } from './pages.ts';
import { AIR_PAGES, CITY_PAGES, MAX_FILES, isAirPublished } from './published.ts';
import { livePlace, renderAqiPage, renderCityPage, renderFallback } from './render.ts';
import { condKey, liveAir, liveWeather } from './sections.ts';
import { renderWatch, watchLangs } from './season.ts';
import { fitDescription, fitTitle } from './shell.ts';
import { liveWatch, rankTowns, readWatch } from './watchTable.ts';

const SITE = 'https://halcyonweather.com';

/* ---------------- Fixtures ---------------- */

/** Seven days of plausible hourly weather from the local midnight before `now`, in the place's time zone. */
function forecastFixture(nowMs: number, offsetHours: number, timezone: string): ForecastData {
  const offset = offsetHours * 3600;
  const now = Math.floor(nowMs / 1000);
  const midnight = Math.floor((now + offset) / 86400) * 86400 - offset;
  const time = Array.from({ length: 168 }, (_, i) => midnight + i * 3600);
  const hourOf = (t: number) => ((t + offset) / 3600) % 24;
  const temp = time.map((t) => 22 + 7 * Math.sin(((hourOf(t) - 9) / 24) * 2 * Math.PI));
  return {
    timezone,
    hourly: {
      time,
      temperature_2m: temp,
      apparent_temperature: temp.map((t) => t + 1.5),
      relative_humidity_2m: time.map(() => 60),
      dew_point_2m: temp.map((t) => t - 6),
      precipitation_probability: time.map((_, i) => (i % 24 === 16 ? 70 : 5)),
      precipitation: time.map((_, i) => (i % 24 === 16 ? 2.4 : 0)),
      weather_code: time.map((_, i) => (i % 24 === 16 ? 63 : i % 24 < 6 ? 0 : 2)),
      pressure_msl: time.map(() => 1010),
      cloud_cover: time.map(() => 30),
      visibility: time.map(() => 20000),
      wind_speed_10m: time.map(() => 12),
      wind_direction_10m: time.map(() => 200),
      wind_gusts_10m: time.map(() => 22),
      uv_index: time.map((t) => Math.max(0, 8 * Math.sin(((hourOf(t) - 6) / 12) * Math.PI))),
      is_day: time.map((t) => (hourOf(t) >= 6 && hourOf(t) < 18 ? 1 : 0)),
    },
  };
}

function airFixture(nowMs: number): AirData {
  const start = Math.floor(nowMs / 3600000) * 3600 - 24 * 3600;
  const time = Array.from({ length: 120 }, (_, i) => start + i * 3600);
  const wave = time.map((_, i) => 40 + 30 * Math.sin((i / 24) * 2 * Math.PI));
  return {
    current: { us_aqi: 90, european_aqi: 45 },
    hourly: {
      time,
      us_aqi: wave.map((v) => Math.round(v * 2)),
      european_aqi: wave.map((v) => Math.round(v)),
      pm2_5: wave,
      pm10: wave.map((v) => v * 1.6),
      nitrogen_dioxide: wave.map((v) => v / 2),
      sulphur_dioxide: wave.map(() => 8),
      ozone: wave.map(() => 60),
      carbon_monoxide: wave.map(() => 400),
    },
  };
}

/** A week of daily highs, lows and rain for `count` places, as Open-Meteo sends it for several places. */
function watchFixture(count: number, nowMs: number) {
  const day = Math.floor(nowMs / 86_400_000) * 86_400;
  const week = (f: (d: number) => number) => Array.from({ length: 7 }, (_, d) => f(d));
  return Array.from({ length: count }, (_, i) => ({
    timezone: 'Asia/Kolkata',
    daily: {
      time: week((d) => day + d * 86_400),
      temperature_2m_max: week((d) => 30 + (i % 15) + d),
      temperature_2m_min: week((d) => 2 + (i % 10) - d / 2),
      precipitation_sum: week((d) => (i * 7 + d * 13) % 90),
    },
  }));
}

const kolkata = () => {
  const city = citiesBySlug('kolkata');
  if (!city) throw new Error('Kolkata is missing from the catalogue');
  return city;
};

const pageData = (nowMs: number): PageData => ({
  fetchedAt: nowMs - 5 * 60 * 1000,
  forecast: forecastFixture(nowMs, 5.5, 'Asia/Kolkata'),
  air: airFixture(nowMs),
  station: null,
  stationAir: null,
  official: null,
});

/* ---------------- Words ---------------- */

/** Every string in a dictionary with its path: "title", "aqi.Good"… */
function strings(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));
  return [];
}

describe.each([
  ['live parts', DICTS],
  ['usual weather', CLIMATE_DICTS],
])('page words: %s', (_, dicts: Record<Lang, object>) => {
  const english = new Map(strings(dicts.en));

  it('gives every language every key the English pages use', () => {
    for (const lang of LANGS) expect(new Set(strings(dicts[lang]).map(([k]) => k)), lang).toEqual(new Set(english.keys()));
  });

  it('uses only placeholders the English text has', () => {
    for (const lang of LANGS) {
      for (const [key, text] of strings(dicts[lang])) {
        const allowed = new Set(placeholders(english.get(key) ?? ''));
        for (const name of placeholders(text)) expect(allowed.has(name), `${lang}.${key} uses {${name}}`).toBe(true);
      }
    }
  });

  it('keeps every text free of stray braces and blank entries', () => {
    for (const lang of LANGS) {
      for (const [key, text] of strings(dicts[lang])) {
        expect(text.trim().length, `${lang}.${key}`).toBeGreaterThan(0);
        expect(text.replace(/\{\w+\}/g, ''), `${lang}.${key}`).not.toMatch(/[{}]/);
      }
    }
  });
});

describe('page words', () => {
  it('names the city in every title, heading and question', () => {
    const keys = ['h1', 'qAir', 'cityWeather', 'daily', 'airTitle', 'wearTitle', 'planTitle', 'faqTitle'] as const;
    for (const lang of LANGS) for (const key of keys) expect(DICTS[lang][key], `${lang}.${key}`).toContain('{city}');
  });

  it('fills templates, escaping HTML except the links the page builds', () => {
    expect(fill('{city} weather', { city: 'Kolkata' })).toBe('Kolkata weather');
    expect(fill('{city} {missing}', { city: 'A' })).toBe('A {missing}');
    expect(fillHtml('<b>{city}</b> {link}', { city: '<script>' }, { link: '<a href="/">x</a>' })).toBe('&lt;b&gt;&lt;script&gt;&lt;/b&gt; <a href="/">x</a>');
  });

  it('names weather codes by day and night', () => {
    expect(condKey(0, true)).toBe('0d');
    expect(condKey(1, false)).toBe('1n');
    expect(condKey(63, true)).toBe('63');
    expect(condKey(42, true)).toBe('x');
  });
});

/* ---------------- Catalogue ---------------- */

/** A placeholder nobody filled, or a value that is not one. */
const leak = (html: string) => /.{0,30}(\{[a-zA-Z]+\}|\bundefined\b|\bNaN\b|\[object).{0,30}/.exec(html.replace(/<script type="application\/json"[^>]*>.*?<\/script>/gs, ''))?.[0] ?? null;
const ldBlocks = (html: string) => [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].flatMap((m) => JSON.parse(m[1] ?? '') as { '@type': string }[]);

describe('catalogue', () => {
  it('has every town with a unique address, Kolkata among them in Bangla and Hindi', () => {
    expect(CITIES.length).toBeGreaterThan(60000);
    expect(new Set(CITIES.map((c) => c.slug)).size).toBe(CITIES.length);
    expect(langsOf(kolkata())).toEqual(expect.arrayContaining(['en', 'hi', 'bn']));
    expect(cityName(kolkata(), 'bn')).toBe('কলকাতা');
    expect(cityName(kolkata(), 'en')).toBe('Kolkata');
  });

  it('lists nearby places with pages in the same language, the closest first', () => {
    const near = nearbyCities(kolkata(), 'bn');
    expect(near.length).toBe(12);
    expect(near.every((c) => hasLang(c, 'bn'))).toBe(true);
    expect(near.map((c) => c.slug)).toContain('howrah');
  });

  it('publishes the languages people search in: a town’s own first, never one nobody there speaks', () => {
    const birjand = citiesBySlug('birjand')!;
    expect(langsOf(birjand)).toContain('fa');
    expect(langsOf(birjand)).not.toContain('or');
    expect(langsOf(citiesBySlug('durgapur')!)).toEqual(expect.arrayContaining(['en', 'bn']));
  });
});

/* ---------------- Usual weather ---------------- */

describe('usual weather', () => {
  const of = (slug: string) => climateOf(citiesBySlug(slug)!)!;

  it('matches what weather stations measured', () => {
    // India Meteorological Department and Met Office averages, within what a town's grid cell can say.
    const near = (value: number, expected: number, within = 2.5) => expect(Math.abs(value - expected), `${value} for ${expected}`).toBeLessThanOrEqual(within);
    near(of('kolkata').months[0]!.high, 26);
    near(of('kolkata').months[0]!.low, 13.5);
    near(of('delhi').months[0]!.low, 7.5);
    near(of('london').months[6]!.high, 22.5);
    near(of('kolkata').yearRain, 1650, 250);
    expect(of('sydney').hottest.index).toBeLessThan(3);
    expect(of('cairo').yearRain).toBeLessThan(60);
  });

  it('works out how long the days are', () => {
    expect(dayLength(0, 80) / 3600).toBeCloseTo(12.1, 1);
    expect(dayLength(51.5, 172) / 3600).toBeCloseTo(16.6, 1);
    expect(dayLength(75, 172)).toBe(86_400);
    expect(dayLength(75, 355)).toBe(0);
  });
});

/* ---------------- Pages ---------------- */

const NOW = Date.UTC(2026, 11, 3, 6, 30);

const input = (slug: string, lang: Lang) => {
  const city = citiesBySlug(slug)!;
  const data = pageData(NOW);
  const fmt = pageFormat(lang, city.countryCode, data.forecast.timezone);
  const place = livePlace(city, lang, 'city');
  return { lang, t: DICTS[lang], fmt, c: pageContent(city, data, fmt, NOW)!, name: cityName(city, lang), place: place.place, airPath: place.air };
};

describe('a town’s pages', () => {
  it('say the same things in every language the town is published in', () => {
    for (const slug of ['kolkata', 'tehran', 'bangkok', 'new-york', 'tokyo']) {
      const city = citiesBySlug(slug)!;
      for (const lang of langsOf(city)) {
        const html = renderCityPage(city, lang, SITE);
        const label = `${slug} ${lang}`;
        expect(html, label).toContain(`<html lang="${LANG_INFO[lang].tag}"`);
        expect(html, label).toContain(cityName(city, lang));
        expect(html, label).toContain('id="climate"');
        expect(html, label).toContain('rel="canonical"');
        expect(leak(html), label).toBeNull();
        expect(ldBlocks(html).map((b) => b['@type']), label).toEqual(['WebPage', 'BreadcrumbList', 'FAQPage']);
        expect(html, label).not.toContain('noindex');
      }
    }
  });

  it('tell the browser which place to load, without letting a name end the script', () => {
    const html = renderCityPage(kolkata(), 'bn', SITE);
    const place = JSON.parse(/<script type="application\/json" id="place">(.*?)<\/script>/s.exec(html)![1]!);
    expect(place).toMatchObject({ kind: 'city', lang: 'bn', name: 'কলকাতা', cc: 'IN', air: '/bn/aqi/kolkata' });
    expect(renderCityPage({ ...kolkata(), name: '</script><b>' }, 'en', SITE)).not.toContain('</script><b>');
  });

  it('put the day’s forecast in place of the placeholder when the build has one', () => {
    const html = renderCityPage(kolkata(), 'en', SITE, { html: '<p>Today’s forecast</p>', at: NOW / 1000 });
    expect(html).toContain('<p>Today’s forecast</p>');
    expect(html).not.toContain('data-state="loading"');
    expect(html).toContain('"dateModified":"2026-12-03T06:30:00.000Z"');
  });

  it('link only to pages that exist', () => {
    const known = new Set(publishedPages().map((p) => p.path));
    const own = /^\/(?:$|\?|about|privacy|terms|contact)/;
    const sample = publishedPages().filter((_, i) => i % 211 === 0);
    for (const page of sample) for (const [, href] of page.render(SITE).matchAll(/<a [^>]*href="(\/[^"]*)"/g)) if (!own.test(href!)) expect(known.has(href!), `${page.path} links to ${href}`).toBe(true);
  });

  it('keep the reader’s language on the way into the app', () => {
    const html = renderCityPage(kolkata(), 'hi', SITE);
    expect(html).toContain('href="/?install=1&amp;lang=hi"');
    expect(html).toContain('class="brand" href="/hi"');
    expect(html).toContain('href="/contact"');
  });

  it('write right-to-left languages right to left', () => {
    expect(renderCityPage(citiesBySlug('birjand')!, 'fa', SITE)).toContain('<html lang="fa" dir="rtl">');
  });

  it('explain the air quality scale of the country, with GRAP only in Delhi NCR', () => {
    const delhi = citiesBySlug('delhi')!;
    for (const lang of ['en', 'hi'] as Lang[]) {
      const html = renderAqiPage(delhi, lang, SITE);
      expect(leak(html), lang).toBeNull();
      expect(html, lang).toContain('id="grap"');
      expect(html, lang).toContain(`${lang === 'en' ? '' : '/hi'}/aqi/noida"`);
    }
    expect(renderAqiPage(kolkata(), 'en', SITE)).not.toContain('id="grap"');
    const tehran = renderAqiPage(citiesBySlug('tehran')!, 'fa', SITE);
    expect(tehran).toContain('id="scale"');
    expect(leak(tehran)).toBeNull();
  });

  it('answer any other address with a page that can open a town by itself, and stays out of search', () => {
    const html = renderFallback(SITE);
    expect(html).toContain('noindex');
    expect(html).toContain('src="/page.js"');
  });
});

describe('the live parts', () => {
  it('are complete in every language', () => {
    for (const lang of LANGS) {
      const ctx = input('kolkata', lang);
      for (const html of [liveWeather(ctx), liveAir(ctx, [], true)]) {
        expect(leak(html), lang).toBeNull();
        expect(html, lang).toContain('PM2.5');
      }
      expect(liveWeather(ctx).match(/<li>/g)!.length, lang).toBeGreaterThan(18);
    }
  });

  it('list the CPCB monitors near an Indian town, worst first, in the languages that have the words', () => {
    const at = NOW / 1000 - 1800;
    const monitors = [
      { name: 'Anand Vihar, Delhi (DPCC)', distanceKm: 12.4, observedAt: at, aqi: 412, dominant: 'PM2.5' },
      { name: 'Lodhi Road, Delhi (IMD)', distanceKm: 3.1, observedAt: at, aqi: 236, dominant: 'PM10' },
    ];
    for (const lang of ['en', 'hi'] as Lang[]) expect(liveAir(input('delhi', lang), monitors, true), lang).toContain('Anand Vihar, Delhi (DPCC)');
    expect(liveAir(input('kolkata', 'bn'), monitors, true)).not.toContain('id="stations"');
  });

  it('give advice for the air right now when it is worse than the day’s average', () => {
    const ctx = input('delhi', 'hi');
    const aqi = { ...ctx.c.aqi!, value: 180, tone: 'fair' as const, now: { value: 346, label: 'Very poor', color: '#e5534b', source: 'station' as const } };
    const html = liveAir({ ...ctx, c: { ...ctx.c, aqi } });
    expect(html).toContain(DICTS.hi.advice.high);
    expect(html).not.toContain(DICTS.hi.advice.fair);
  });

  it('work out what to wear, a walk and the air ahead from the data', () => {
    const { c } = input('kolkata', 'en');
    expect(c.outfit.segments?.length).toBeGreaterThan(0);
    expect(c.plans.map((p) => p.id)).toEqual(['walk', 'run']);
    expect(c.aqiAhead?.days.length).toBeGreaterThan(1);
    expect(c.days).toHaveLength(7);
    expect(c.hours).toHaveLength(12);
    expect(c.sunrise).not.toBeNull();
  });

  it('use Fahrenheit and miles only on English pages for the United States', () => {
    expect(pageFormat('en', 'US', 'America/New_York').unit).toBe('F');
    expect(pageFormat('es', 'US', 'America/New_York').unit).toBe('C');
    expect(pageFormat('en', 'IN', 'Asia/Kolkata').wind(36)).toBe('36 km/h');
    expect(pageFormat('fa', 'IR', 'Asia/Tehran').wind(36)).toBe('36 کیلومتر/ساعت');
    expect(pageFormat('ru', 'RU', 'Europe/Moscow').wind(36)).toMatch(/^10\s?м\/с$/);
  });
});

describe('heat, cold and rain pages', () => {
  const india = countryBySlug('india')!;

  it('exist in the country’s languages, with each place’s usual peak in the page', () => {
    const langs = watchLangs(india, 'heat');
    expect(langs).toEqual(expect.arrayContaining(['en', 'hi']));
    for (const lang of langs)
      for (const kind of ['heat', 'cold', 'rain'] as const) {
        const html = renderWatch(kind, india, lang, SITE, NOW)!;
        expect(leak(html), `${lang} ${kind}`).toBeNull();
        expect((html.match(/<tr>/g) ?? []).length, `${lang} ${kind}`).toBeGreaterThan(10);
        expect(ldBlocks(html).length).toBe(2);
      }
  });

  it('rank the places by the week ahead', () => {
    const place = JSON.parse(/<script type="application\/json" id="place">(.*?)<\/script>/s.exec(renderWatch('heat', india, 'hi', SITE, NOW)!)![1]!);
    const weeks = readWatch(watchFixture(place.towns.length, NOW), place.towns.length)!;
    const hot = rankTowns('heat', place.towns, weeks);
    expect(hot[0]!.peak).toBeGreaterThanOrEqual(hot.at(-1)!.peak);
    const cold = rankTowns('cold', place.towns, weeks);
    expect(cold[0]!.peak).toBeLessThanOrEqual(cold.at(-1)!.peak);
    const html = liveWatch(place, weeks, DICTS.hi, NOW);
    expect(leak(html)).toBeNull();
    expect(html).toContain('href="/hi/weather/');
    // Answers of the wrong size are refused.
    expect(readWatch(watchFixture(3, NOW), 25)).toBeNull();
  });
});

describe('state pages', () => {
  it('link to the state’s air quality pages and to the nearest states of the same country', () => {
    const india = countryBySlug('india')!;
    const up = regionIndexBySlug('IN', 'uttar-pradesh')!;
    const near = nearbyRegions('IN', up, 'en');
    expect(near.length).toBe(8);
    expect(near.map((i) => regionName(i, 'en'))).toContain('Uttarakhand');
    expect(near.map((i) => regionName(i, 'en'))).not.toContain('Kerala');
    for (const lang of ['en', 'hi'] as Lang[]) {
      const html = renderRegion(lang, india, up, SITE)!;
      const prefix = lang === 'en' ? '' : `/${lang}`;
      expect(html, lang).toContain('id="region-air"');
      expect(html, lang).toContain('id="climate"');
      expect(html, lang).toContain(`href="${prefix}/aqi/lucknow"`);
      expect(html, lang).toContain(`href="${prefix}/weather/country/india/uttarakhand"`);
      expect(leak(html), lang).toBeNull();
    }
    expect(renderCountry('en', india, SITE)).toContain('/weather/heatwave/india');
  });
});

/* ---------------- What is published ---------------- */

describe('the published pages', { timeout: 60_000 }, () => {
  const pages = publishedPages();
  const of = (kind: PublishedPage['kind']) => pages.filter((p) => p.kind === kind);

  it('fit into one Worker on the Free plan, each address once', () => {
    expect(new Set(pages.map((p) => p.path)).size).toBe(pages.length);
    expect(of('city').length).toBe(CITY_PAGES);
    expect(of('aqi').length).toBe(AIR_PAGES);
    // 128 town lists, about 100 sitemaps and 300 files of the app's own.
    // 128 town lists, the map and usual-weather pieces, sitemaps and the app's own files.
    const second = pages.filter((p) => p.kind !== 'landing' && PAGES_WORKER.langs.includes(p.lang)).length;
    expect(second + 100).toBeLessThan(MAX_FILES);
    expect(pages.length - second + 1200).toBeLessThan(MAX_FILES);
    expect(pages.every((p) => /^\/[a-z0-9/-]+$/.test(p.path))).toBe(true);
  });

  it('include the pages readers came for', () => {
    const paths = new Set(pages.map((p) => p.path));
    for (const path of ['/fa/weather/birjand', '/fa/weather/babol', '/ar/weather/beni-suef', '/ko/weather/osan', '/th/weather', '/weather/kolkata', '/hi/aqi/delhi', '/ar/weather/country/egypt', '/ja/weather/country/japan', '/hi/weather/country/india'])
      expect(paths.has(path), path).toBe(true);
  });

  it('give every air quality page a weather page to go with it', () => {
    for (const p of of('aqi')) expect(hasLang(p.city!, p.lang) && isAirPublished(p.city!, p.lang), p.path).toBe(true);
  });

  it('can all be found in the town lists by their address, published or not', () => {
    const lists = townLists();
    let total = 0;
    for (const [name, rows] of lists) {
      total += rows.length;
      for (const row of rows.slice(0, 5)) expect(shardOf(row[0])).toBe(name);
    }
    expect(total).toBe(CITIES.length);
    expect(lists.size).toBe(128);
  });

  it('are each in the sitemap once, India first, with their other languages', () => {
    const files = sitemapFiles(SITE, pages);
    const index = files[0]!;
    expect(index.fileName).toBe('sitemap.xml');
    const locs: string[] = [];
    for (const file of files.slice(1)) {
      expect(index.source).toContain(`${SITE}/${file.fileName}`);
      const here = [...file.source.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1] as string);
      expect(here.length).toBeLessThanOrEqual(SITEMAP_CHUNK);
      expect(file.source.length).toBeLessThan(45_000_000);
      locs.push(...here);
    }
    expect(new Set(locs).size).toBe(locs.length);
    expect(locs.length).toBe(pages.length + 5); // and the front page, about, privacy, terms and contact
    expect(locs).toEqual(orderedPaths(pages).map((path) => `${SITE}${path}`));
    const names = files.slice(1).map((f) => f.fileName);
    expect(names.indexOf('sitemaps/india-aqi-hi-1.xml')).toBeLessThan(names.indexOf('sitemaps/weather-en-1.xml'));
    const hubs = files[1]!.source;
    expect(hubs).toContain(`<xhtml:link rel="alternate" hreflang="hi" href="${SITE}/hi/weather"/>`);
    expect(hubs).toContain(`<xhtml:link rel="alternate" hreflang="x-default" href="${SITE}/weather"/>`);
  });
});

/* ---------------- Titles and descriptions ---------------- */

describe('titles and descriptions', () => {
  const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

  it('stay within what search engines show, on every kind of page in every language', () => {
    const first = new Map<string, PublishedPage[]>();
    for (const p of publishedPages()) {
      const key = `${p.kind} ${p.lang}`;
      const list = first.get(key) ?? [];
      list.push(p);
      first.set(key, list);
    }
    for (const [key, list] of first) {
      // The longest names are the hardest case.
      const hard = [...list].sort((a, b) => b.path.length - a.path.length).slice(0, 2);
      for (const page of [list[0]!, ...hard]) {
        const html = page.render(SITE);
        const title = decode(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '');
        const description = decode(/<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '');
        // Bing flags titles over 70 characters and descriptions over 160.
        // A handful of places have names that fill a title on their own.
        const long = page.city ? [...cityName(page.city, page.lang)].length > 32 : false;
        expect([...title].length, `${key} ${page.path}: ${title}`).toBeLessThanOrEqual(long ? 90 : 70);
        expect([...title].length, `${key} ${page.path}: ${title}`).toBeGreaterThan(7);
        expect([...description].length, `${key} ${page.path}: ${description}`).toBeLessThanOrEqual(160);
        expect([...description].length, `${key} ${page.path}: ${description}`).toBeGreaterThan(25);
      }
    }
  }, 60_000);

  it('open the app in the language of the front page', () => {
    const html = renderLanding('hi', SITE);
    expect(html).toContain('<html lang="hi"');
    expect(html).toContain('href="/?lang=hi"');
    expect(html).toContain(`hreflang="x-default" href="${SITE}/"`);
    expect(html).toContain('"@type":"WebApplication"');
  });

  it('cuts long descriptions at a whole sentence or word', () => {
    expect(fitDescription('Short one.')).toBe('Short one.');
    const long = `${'A sentence about the weather today. '.repeat(3)}${'word '.repeat(40)}`;
    const cut = fitDescription(long);
    expect([...cut].length).toBeLessThanOrEqual(160);
    expect(cut.endsWith('today.')).toBe(true);
    expect(fitDescription('word '.repeat(60)).endsWith('word…')).toBe(true);
    expect(fitTitle('Kolkata Weather Today: 23°C, Partly cloudy with light rain | Live Forecast & AQI')).toBe('Kolkata Weather Today: 23°C, Partly cloudy with light rain');
  });
});

describe('sentences about one town', () => {
  const sentences = (slug: string, lang: Lang = 'en') => {
    const city = citiesBySlug(slug)!;
    return townSentences({ city, name: cityName(city, lang), lang, d: climateDict(lang), fmt: pageFormat(lang, city.countryCode, 'UTC'), climate: climateOf(city)! }).join(' ');
  };

  it('are worked out from its own numbers', () => {
    expect(sentences('memari')).toContain('Most of the rain comes from June to September: about 76% of the year’s total.');
    expect(sentences('memari')).toMatch(/35°C or more in April, May,? and June/);
    expect(sentences('shimla')).toMatch(/about \d° cooler/);
    expect(sentences('phoenix')).toContain('95°F');
    // A winter over New Year is told in its own order.
    expect(sentences('moscow')).toMatch(/November, December, January, February,? and March/);
  });

  it('say something in every language, without a leftover placeholder', () => {
    const city = citiesBySlug('delhi')!;
    for (const lang of LANGS) expect(townSentences({ city, name: cityName(city, lang), lang, d: climateDict(lang), fmt: pageFormat(lang, 'IN', 'UTC'), climate: climateOf(city)! }).join(' '), lang).toMatch(/^(?!.*[{}]).{40,}/);
  });
});

describe('the pages people found in Google', { timeout: 60_000 }, () => {
  it('name only real places, hubs and watches', () => {
    expect([...FOUND_PATHS.keys()].filter((path) => readPath(path) === 'unknown')).toEqual([]);
  });

  it('are all published, whatever their rank or language', () => {
    const paths = new Set(publishedPages().map((p) => p.path));
    expect([...FOUND_PATHS.keys()].filter((path) => path !== '/' && !paths.has(path))).toEqual([]);
    expect(paths.has('/fa/aqi/changchun')).toBe(true);
  });
});
