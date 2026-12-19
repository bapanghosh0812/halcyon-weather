import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LANGS, LANG_INFO, type Lang } from '../../shared/langs.ts';
import { aqiPaths, cityPaths, hubPaths, pathGroups, sitemapFiles, SITEMAP_CHUNK } from '../../dev/sitemaps.ts';
import { resetMemoryStores } from '../blobs.ts';
import { CITIES, citiesBySlug, cityName, nearbyCities, nearbyRegions, regionIndexBySlug, regionName } from './catalog.ts';
import { pageContent } from './content.ts';
import { loadPageData, OPTIONAL_MS, PARTIAL_FRESH_MS, type AirData, type ForecastData, type PageData } from './data.ts';
import { pageFormat } from './format.ts';
import { handleWeatherPage, parseRoute } from './handler.ts';
import { DICTS, fill, fillHtml, placeholders } from './i18n/index.ts';
import { condKey, renderAqiPage, renderCityPage } from './render.ts';
import { rankPlaces, readWatch, renderWatch, watchLangs, type WatchData } from './season.ts';
import { countryBySlug } from './catalog.ts';
import { renderCountry, renderIndex, renderRegion } from './hubs.ts';
import { renderLanding } from './landing.ts';
import { fitDescription, fitTitle } from './shell.ts';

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

describe('page words', () => {
  const english = new Map(strings(DICTS.en));

  it('gives every language every key the English pages use', () => {
    for (const lang of LANGS) expect(new Set(strings(DICTS[lang]).map(([k]) => k)), lang).toEqual(new Set(english.keys()));
  });

  it('uses only placeholders the English text has', () => {
    for (const lang of LANGS) {
      for (const [key, text] of strings(DICTS[lang])) {
        const allowed = new Set(placeholders(english.get(key) ?? ''));
        for (const name of placeholders(text)) expect(allowed.has(name), `${lang}.${key} uses {${name}}`).toBe(true);
      }
    }
  });

  it('names the city in every title, heading and question', () => {
    const keys = ['title', 'h1', 'description', 'qRain', 'qTemp', 'qAir', 'qWear', 'qWalk', 'cityWeather', 'daily', 'airTitle', 'wearTitle', 'planTitle', 'faqTitle'] as const;
    for (const lang of LANGS) for (const key of keys) expect(DICTS[lang][key], `${lang}.${key}`).toContain('{city}');
  });

  it('keeps every text free of stray braces and blank entries', () => {
    for (const lang of LANGS) {
      for (const [key, text] of strings(DICTS[lang])) {
        expect(text.trim().length, `${lang}.${key}`).toBeGreaterThan(0);
        expect(text.replace(/\{\w+\}/g, ''), `${lang}.${key}`).not.toMatch(/[{}]/);
      }
    }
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

describe('catalogue', () => {
  it('has every town with a unique address, Kolkata among them in Bangla and Hindi', () => {
    expect(CITIES.length).toBeGreaterThan(60000);
    expect(new Set(CITIES.map((c) => c.slug)).size).toBe(CITIES.length);
    const city = kolkata();
    expect(city.langs).toEqual(expect.arrayContaining(['hi', 'bn']));
    expect(cityName(city, 'bn')).toBe('কলকাতা');
    expect(cityName(city, 'en')).toBe('Kolkata');
  });

  it('lists nearby places with pages in the same language, the closest first', () => {
    const near = nearbyCities(kolkata(), 'bn');
    expect(near.length).toBe(12);
    expect(near.every((c) => c.langs.includes('bn'))).toBe(true);
    expect(near.map((c) => c.slug)).toContain('howrah');
  });
});

/* ---------------- Routes ---------------- */

describe('routes', () => {
  it('reads every kind of address', () => {
    expect(parseRoute('/weather')).toEqual({ kind: 'index', lang: 'en' });
    expect(parseRoute('/hi/weather/kolkata')).toEqual({ kind: 'city', lang: 'hi', slug: 'kolkata' });
    expect(parseRoute('/weather/country/india')).toEqual({ kind: 'country', lang: 'en', country: 'india' });
    expect(parseRoute('/bn/weather/country/india/west-bengal')).toEqual({ kind: 'region', lang: 'bn', country: 'india', region: 'west-bengal' });
    expect(parseRoute('/xx/weather/kolkata').kind).toBe('none');
    expect(parseRoute('/weather/a/b').kind).toBe('none');
    expect(parseRoute('/weather/country/a/b/c').kind).toBe('none');
    expect(parseRoute('/aqi/delhi')).toEqual({ kind: 'aqi', lang: 'en', slug: 'delhi' });
    expect(parseRoute('/hi/aqi/delhi')).toEqual({ kind: 'aqi', lang: 'hi', slug: 'delhi' });
    expect(parseRoute('/aqi')).toEqual({ kind: 'index', lang: 'en' });
    expect(parseRoute('/aqi/delhi/more').kind).toBe('none');
    expect(parseRoute('/weather/heatwave/india')).toEqual({ kind: 'watch', lang: 'en', watch: 'heat', country: 'india' });
    expect(parseRoute('/hi/weather/cold-wave/india')).toEqual({ kind: 'watch', lang: 'hi', watch: 'cold', country: 'india' });
    expect(parseRoute('/weather/rain/india')).toEqual({ kind: 'watch', lang: 'en', watch: 'rain', country: 'india' });
    // A place called Rain keeps its own page.
    expect(parseRoute('/weather/rain')).toEqual({ kind: 'city', lang: 'en', slug: 'rain' });
  });
});

/* ---------------- Pages ---------------- */

describe('city page', () => {
  const NOW = Date.UTC(2026, 11, 3, 6, 30);

  it('says the same things in every language the city has', () => {
    const city = kolkata();
    for (const lang of ['en', ...city.langs] as Lang[]) {
      const data = pageData(NOW);
      const fmt = pageFormat(lang, city.countryCode, data.forecast.timezone);
      const content = pageContent(city, data, fmt, NOW);
      expect(content, lang).not.toBeNull();
      const html = renderCityPage(city, lang, content!, fmt, SITE);
      expect(html, lang).toContain(`<html lang="${LANG_INFO[lang].tag}"`);
      expect(html, lang).toContain(cityName(city, lang));
      const leak = /.{0,30}(\{[a-z]+\}|\bundefined\b|\bNaN\b|\[object).{0,30}/.exec(html);
      expect(leak?.[0] ?? null, lang).toBeNull();
      expect(html, lang).toContain('rel="canonical"');
      expect(html, lang).toContain('hreflang="x-default"');
      const ld = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)?.[1];
      expect(() => JSON.parse(ld ?? ''), lang).not.toThrow();
    }
  });

  it('has an air quality page in every language the city has', () => {
    const city = kolkata();
    for (const lang of ['en', ...city.langs] as Lang[]) {
      const data = pageData(NOW);
      const fmt = pageFormat(lang, city.countryCode, data.forecast.timezone);
      const content = pageContent(city, data, fmt, NOW)!;
      const html = renderAqiPage(city, lang, content, fmt, SITE);
      const leak = /.{0,30}(\{[a-z]+\}|\bundefined\b|\bNaN\b|\[object).{0,30}/.exec(html);
      expect(leak?.[0] ?? null, lang).toBeNull();
      expect(html, lang).toContain(`/aqi/${city.slug}"`);
      expect(html, lang).toContain('PM2.5');
      expect(html, lang).toContain('hreflang="x-default"');
      expect(html, lang).not.toContain('noindex');
      for (const block of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) expect(() => JSON.parse(block[1] ?? ''), lang).not.toThrow();
      // The city page links to it.
      expect(renderCityPage(city, lang, content, fmt, SITE), lang).toContain(`/aqi/${city.slug}"`);
    }
  });

  it('lists the CPCB monitors near an Indian city, with the health scale, and GRAP only in Delhi NCR', () => {
    const now = NOW / 1000;
    const stations = [
      { name: 'Anand Vihar, Delhi (DPCC)', distanceKm: 12.4, observedAt: now - 1800, aqi: 412, dominant: 'PM2.5' },
      { name: 'Lodhi Road, Delhi (IMD)', distanceKm: 3.1, observedAt: now - 1800, aqi: 236, dominant: 'PM10' },
    ];
    const delhi = citiesBySlug('delhi')!;
    for (const lang of ['en', 'hi'] as Lang[]) {
      const data = pageData(NOW);
      const fmt = pageFormat(lang, delhi.countryCode, data.forecast.timezone);
      const content = pageContent(delhi, data, fmt, NOW)!;
      const html = renderAqiPage(delhi, lang, content, fmt, SITE, stations);
      const leak = /.{0,30}(\{[a-z]+\}|\bundefined\b|\bNaN\b|\[object).{0,30}/.exec(html);
      expect(leak?.[0] ?? null, lang).toBeNull();
      expect(html, lang).toContain('Anand Vihar, Delhi (DPCC)');
      expect(html, lang).toContain('id="scale"');
      expect(html, lang).toContain('id="grap"');
      expect(html, lang).toContain(`${lang === 'en' ? '' : '/hi'}/aqi/noida"`);
      const faq = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1] ?? '')).flat().find((x: { '@type'?: string }) => x['@type'] === 'FAQPage');
      expect(faq.mainEntity.length, lang).toBe(3);
    }
    // Kolkata: the monitors and the scale, no GRAP.
    const city = kolkata();
    const data = pageData(NOW);
    const fmt = pageFormat('en', city.countryCode, data.forecast.timezone);
    const html = renderAqiPage(city, 'en', pageContent(city, data, fmt, NOW)!, fmt, SITE, stations);
    expect(html).toContain('id="stations"');
    expect(html).not.toContain('id="grap"');
    // Languages without these words keep the page as it was.
    const bn = pageFormat('bn', city.countryCode, data.forecast.timezone);
    expect(renderAqiPage(city, 'bn', pageContent(city, data, bn, NOW)!, bn, SITE, stations)).not.toContain('id="stations"');
  });

  it('links an air quality page to the air quality pages of nearby towns, in its language', () => {
    const delhi = citiesBySlug('delhi')!;
    for (const lang of ['en', 'hi', 'es'] as Lang[]) {
      const data = pageData(NOW);
      const fmt = pageFormat(lang, delhi.countryCode, data.forecast.timezone);
      const html = renderAqiPage(delhi, lang, pageContent(delhi, data, fmt, NOW)!, fmt, SITE);
      const section = /<section aria-labelledby="nearby-air">(.*?)<\/section>/s.exec(html)?.[1] ?? '';
      const links = [...section.matchAll(/href="([^"]+)"/g)].map((m) => m[1] as string);
      expect(links.length, lang).toBeGreaterThanOrEqual(4);
      expect(links.length, lang).toBeLessThanOrEqual(8);
      const prefix = lang === 'en' ? '/aqi/' : `/${lang}/aqi/`;
      for (const href of links) expect(href.startsWith(prefix), href).toBe(true);
      expect(links).not.toContain(`${prefix}delhi`);
    }
    const near = nearbyCities(delhi, 'en', 8, (c) => c.population >= 100_000);
    expect(near.every((c) => c.population >= 100_000)).toBe(true);
  });

  it('ranks a country’s biggest places in heat, cold and rain watch pages in every language they have', () => {
    const india = countryBySlug('india')!;
    const langs = watchLangs(india);
    expect(langs).toContain('en');
    expect(langs).toContain('hi');
    const cities = india.cities.slice(0, 40);
    const places = readWatch(watchFixture(cities.length, NOW), cities)!;
    expect(places).toHaveLength(40);
    const data: WatchData = { fetchedAt: NOW, places };
    const hot = rankPlaces('heat', cities, data);
    expect(hot[0]!.peak).toBeGreaterThanOrEqual(hot.at(-1)!.peak);
    const cold = rankPlaces('cold', cities, data);
    expect(cold[0]!.peak).toBeLessThanOrEqual(cold.at(-1)!.peak);
    for (const lang of langs) {
      for (const kind of ['heat', 'cold', 'rain'] as const) {
        const html = renderWatch(kind, india, lang, data, SITE, NOW)!;
        expect(html, `${lang} ${kind}`).toContain('<h1>');
        const leak = /.{0,30}(\{[a-z]+\}|\bundefined\b|\bNaN\b|\[object).{0,30}/.exec(html);
        expect(leak?.[0] ?? null, `${lang} ${kind}`).toBeNull();
        expect((html.match(/<tr>/g) ?? []).length, `${lang} ${kind}`).toBeGreaterThan(10);
        for (const block of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) expect(() => JSON.parse(block[1] ?? '')).not.toThrow();
      }
    }
    // No data: the page says so and stays out of search results.
    expect(renderWatch('heat', india, 'en', null, SITE, NOW)).toContain('noindex');
    // Answers of the wrong size are refused.
    expect(readWatch(watchFixture(3, NOW), cities)).toBeNull();
  });

  it('writes right-to-left languages right to left', () => {
    const city = CITIES.find((c) => c.langs.includes('ar'))!;
    const data = pageData(NOW);
    const fmt = pageFormat('ar', city.countryCode, data.forecast.timezone);
    const html = renderCityPage(city, 'ar', pageContent(city, data, fmt, NOW)!, fmt, SITE);
    expect(html).toContain('<html lang="ar" dir="rtl">');
  });

  it('works out what to wear, a walk and the air ahead from the data', () => {
    const city = kolkata();
    const data = pageData(NOW);
    const fmt = pageFormat('en', city.countryCode, data.forecast.timezone);
    const content = pageContent(city, data, fmt, NOW)!;
    expect(content.outfit.segments?.length).toBeGreaterThan(0);
    expect(content.plans.map((p) => p.id)).toEqual(['walk', 'run']);
    expect(content.aqiAhead?.days.length).toBeGreaterThan(1);
    expect(content.days).toHaveLength(7);
    expect(content.hours).toHaveLength(12);
    expect(content.sunrise).not.toBeNull();
  });

  it('uses Fahrenheit and miles only on English pages for the United States', () => {
    expect(pageFormat('en', 'US', 'America/New_York').unit).toBe('F');
    expect(pageFormat('es', 'US', 'America/New_York').unit).toBe('C');
    expect(pageFormat('en', 'IN', 'Asia/Kolkata').wind(36)).toBe('36 km/h');
    expect(pageFormat('ru', 'RU', 'Europe/Moscow').wind(36)).toMatch(/^10\s?м\/с$/);
  });
});

describe('handler', () => {
  const original = globalThis.fetch;

  beforeEach(() => {
    resetMemoryStores();
    const now = Date.now();
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('daily=temperature_2m_max')) {
        const count = new URL(url).searchParams.get('latitude')!.split(',').length;
        return new Response(JSON.stringify(watchFixture(count, now)));
      }
      if (url.includes('air-quality-api.open-meteo.com')) return new Response(JSON.stringify(airFixture(now)));
      if (url.includes('api.open-meteo.com')) return new Response(JSON.stringify(forecastFixture(now, 5.5, 'Asia/Kolkata')));
      if (url.includes('aviationweather.gov')) return new Response('[]');
      return new Response('not found', { status: 404 });
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = original;
  });

  const get = (path: string) => handleWeatherPage(new Request(`${SITE}${path}`), SITE);

  it('serves a city page in English and in the city’s own languages', async () => {
    for (const path of ['/weather/kolkata', '/bn/weather/kolkata', '/hi/weather/kolkata']) {
      const res = await get(path);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('cdn-cache-control'), path).toContain('s-maxage');
    }
  });

  it('serves the air quality page and sends /aqi to the list of places', async () => {
    for (const path of ['/aqi/kolkata', '/bn/aqi/kolkata']) {
      const res = await get(path);
      expect(res.status, path).toBe(200);
      expect(await res.text(), path).toContain('<h1>');
    }
    const res = await get('/aqi');
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('/weather');
    expect((await get('/aqi/no-such-place')).status).toBe(404);
  });

  it('serves heat, cold and rain watch pages, linked from the country page', async () => {
    for (const path of ['/weather/heatwave/india', '/hi/weather/cold-wave/india', '/bn/weather/rain/india']) {
      const res = await get(path);
      expect(res.status, path).toBe(200);
      expect(await res.text(), path).toContain('<table>');
    }
    expect(await (await get('/weather/country/india')).text()).toContain('/weather/heatwave/india');
    expect((await get('/weather/heatwave/atlantis')).status).toBe(404);
  });

  it('serves the index, a country and a state in several languages', async () => {
    for (const path of ['/weather', '/ja/weather', '/weather/country/india', '/bn/weather/country/india/west-bengal']) {
      const res = await get(path);
      expect(res.status, path).toBe(200);
      expect(await res.text(), path).toContain('<h1>');
    }
  });

  it('answers unknown places and languages a city has no page in with 404', async () => {
    expect((await get('/weather/no-such-place')).status).toBe(404);
    expect((await get('/weather/country/atlantis')).status).toBe(404);
    const small = CITIES.find((c) => c.countryCode === 'US' && c.langs.length === 0)!;
    expect((await get(`/ta/weather/${small.slug}`)).status).toBe(404);
  });

  it('sends other spellings of an address to the one canonical form', async () => {
    const res = await get('/WEATHER/Kolkata/');
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('/weather/kolkata');
  });

  it('does not keep a reader waiting on slow air quality, and keeps that page only briefly', async () => {
    const plain = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('air-quality-api.open-meteo.com'))
        return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
      return plain(input, init);
    }) as typeof fetch;
    const started = Date.now();
    const res = await get('/weather/asansol');
    expect(res.status).toBe(200);
    expect(Date.now() - started).toBeLessThan(OPTIONAL_MS + 1000);
    expect(res.headers.get('cdn-cache-control')).toBe('public, s-maxage=600');
  });

  it('tries again for air quality after a short while, not after hours', async () => {
    const city = citiesBySlug('siliguri')!;
    const plain = globalThis.fetch;
    let airDown = true;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (airDown && String(input).includes('air-quality-api.open-meteo.com')) return new Response('down', { status: 503 });
      return plain(input, init);
    }) as typeof fetch;
    const t0 = Date.now();
    expect((await loadPageData(city, {}, t0))?.air).toBeNull();
    airDown = false;
    expect((await loadPageData(city, {}, t0 + 5 * 60_000))?.air).toBeNull();
    expect((await loadPageData(city, {}, t0 + PARTIAL_FRESH_MS + 60_000))?.air).not.toBeNull();
  });

  it('says so, without caching, when no live data can be had', async () => {
    globalThis.fetch = vi.fn(async () => new Response('down', { status: 503 })) as typeof fetch;
    const res = await get('/weather/howrah');
    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.text()).toContain('noindex');
  });
});

describe('state pages', () => {
  it('link to the state’s air quality pages and to the nearest states of the same country', () => {
    const india = countryBySlug('india')!;
    const up = regionIndexBySlug('IN', 'uttar-pradesh')!;
    expect(up).toBeGreaterThanOrEqual(0);
    const near = nearbyRegions('IN', up, 'en');
    expect(near.length).toBe(8);
    expect(near.map((i) => regionName(i, 'en'))).toContain('Uttarakhand');
    expect(near.map((i) => regionName(i, 'en'))).not.toContain('Kerala');
    for (const lang of ['en', 'hi'] as Lang[]) {
      const html = renderRegion(lang, india, up, SITE)!;
      const prefix = lang === 'en' ? '' : `/${lang}`;
      expect(html, lang).toContain('id="region-air"');
      expect(html, lang).toContain(`href="${prefix}/aqi/lucknow"`);
      expect(html, lang).toContain(`href="${prefix}/weather/country/india/uttarakhand"`);
      const leak = /.{0,30}(\{[a-z]+\}|\bundefined\b|\bNaN\b|\[object).{0,30}/.exec(html);
      expect(leak?.[0] ?? null, lang).toBeNull();
    }
  });
});

/* ---------------- Sitemaps ---------------- */

describe('sitemaps', { timeout: 60_000 }, () => {
  it('lists every page once, in files the format allows', () => {
    const files = sitemapFiles(SITE, '2026-12-03');
    const index = files[0]!;
    expect(index.fileName).toBe('sitemap.xml');
    let total = 0;
    const seen = new Set<string>();
    for (const file of files.slice(1)) {
      expect(index.source).toContain(`${SITE}/${file.fileName}`);
      const locs = [...file.source.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1] as string);
      expect(locs.length).toBeLessThanOrEqual(SITEMAP_CHUNK);
      for (const loc of locs) seen.add(loc);
      total += locs.length;
    }
    const expected = hubPaths().length + LANGS.reduce((n, lang) => n + cityPaths(lang).length + aqiPaths(lang).length, 0);
    expect(aqiPaths('en')).toContain('/aqi/kolkata');
    expect(total).toBe(expected);
    expect(seen.size).toBe(total);
  });

  it('puts India’s pages in their own files, right after the site pages, and splits the rest by country group', () => {
    const files = sitemapFiles(SITE, '2026-12-03').slice(1).map((f) => f.fileName);
    const firstTown = files.findIndex((f) => !f.startsWith('sitemaps/pages-'));
    expect(files[firstTown]).toBe('sitemaps/india-weather-en-1.xml');
    expect(files.indexOf('sitemaps/india-aqi-hi-1.xml')).toBeLessThan(files.indexOf('sitemaps/weather-en-1.xml'));
    const { india, world } = pathGroups();
    expect(india).toContain('/weather/delhi');
    expect(india).toContain('/hi/aqi/delhi');
    expect(india).toContain('/weather/country/india');
    expect(world).toContain('/weather/london');
    expect(world).not.toContain('/weather/delhi');
  });

  it('links every page to its other languages, with English as the default', () => {
    const files = sitemapFiles(SITE, '2026-12-03');
    const pages = files.filter((f) => f.fileName.startsWith('sitemaps/pages-')).map((f) => f.source).join('');
    expect(pages).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    expect(pages).toContain(`<xhtml:link rel="alternate" hreflang="hi" href="${SITE}/hi/weather"/>`);
    expect(pages).toContain(`<xhtml:link rel="alternate" hreflang="x-default" href="${SITE}/weather"/>`);
    expect(pages).toContain(`<loc>${SITE}/contact</loc>`);
    // Each language file stays far below the 50 MB limit.
    for (const file of files) expect(file.source.length).toBeLessThan(45_000_000);
  });
});

describe('front page in each language', () => {
  it('answers /<lang> with a landing page that opens the app in that language', async () => {
    expect(parseRoute('/hi')).toEqual({ kind: 'landing', lang: 'hi' });
    expect(parseRoute('/en')).toEqual({ kind: 'none', lang: 'en' });
    const response = await handleWeatherPage(new Request(`${SITE}/hi`), SITE);
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('<html lang="hi"');
    expect(html).toContain('आपकी भाषा में मौसम');
    expect(html).toContain('href="/?lang=hi"');
    expect(html).toContain(`hreflang="x-default" href="${SITE}/"`);
    expect(html).toContain('"@type":"WebApplication"');
  });

  it('sends city readers into the app in the page language', async () => {
    const NOW = Date.UTC(2026, 11, 3, 6, 30);
    const city = CITIES.find((c) => c.langs.includes('hi'))!;
    const data = pageData(NOW);
    const fmt = pageFormat('hi', city.countryCode, data.forecast.timezone);
    const html = renderCityPage(city, 'hi', pageContent(city, data, fmt, NOW)!, fmt, SITE);
    expect(html).toContain('lang=hi');
    expect(html).toContain('href="/contact"');
  });
});

/* ---------------- Titles and descriptions ---------------- */

describe('titles and descriptions', () => {
  const NOW = Date.UTC(2026, 11, 3, 6, 30);
  const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const head = (html: string) => ({
    title: decode(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? ''),
    description: decode(/<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? ''),
  });
  // Bing flags titles over 70 characters and descriptions over 160.
  const check = (html: string, label: string) => {
    const { title, description } = head(html);
    expect([...title].length, `${label} title: ${title}`).toBeLessThanOrEqual(70);
    expect([...title].length, `${label} title`).toBeGreaterThan(10);
    expect([...description].length, `${label} description: ${description}`).toBeLessThanOrEqual(160);
    expect([...description].length, `${label} description`).toBeGreaterThan(25);
  };

  it('keeps every kind of page within what search engines show, in every language', () => {
    const india = countryBySlug('india')!;
    // The longest names are the hardest case.
    const long = CITIES.filter((c) => c.langs.length >= 5).sort((a, b) => b.name.length - a.name.length)[0]!;
    const data = pageData(NOW);
    const cities = india.cities.slice(0, 40);
    const watch: WatchData = { fetchedAt: NOW, places: readWatch(watchFixture(cities.length, NOW), cities)! };
    for (const lang of LANGS) {
      check(renderIndex(lang, SITE), `${lang} index`);
      if (lang !== 'en') check(renderLanding(lang, SITE), `${lang} landing`);
      const country = renderCountry(lang, india, SITE);
      if (country) check(country, `${lang} country`);
      if (lang === 'en' || long.langs.includes(lang)) {
        const fmt = pageFormat(lang, long.countryCode, data.forecast.timezone);
        const content = pageContent(long, data, fmt, NOW)!;
        check(renderCityPage(long, lang, content, fmt, SITE), `${lang} city ${long.slug}`);
        check(renderAqiPage(long, lang, content, fmt, SITE), `${lang} aqi ${long.slug}`);
      }
      if (watchLangs(india).includes(lang)) for (const kind of ['heat', 'cold', 'rain'] as const) check(renderWatch(kind, india, lang, watch, SITE, NOW)!, `${lang} ${kind}`);
    }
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
