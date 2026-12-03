import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LANGS, LANG_INFO, PAGE_LANGS, type Lang } from '../../../shared/langs.ts';
import { cityPaths, hubPaths, sitemapFiles, SITEMAP_CHUNK } from '../../../dev/sitemaps.ts';
import { resetMemoryStores } from '../blobs.ts';
import { CITIES, citiesBySlug, cityName, nearbyCities } from './catalog.ts';
import { pageContent } from './content.ts';
import type { AirData, ForecastData, PageData } from './data.ts';
import { pageFormat } from './format.ts';
import { handleWeatherPage, parseRoute } from './handler.ts';
import { DICTS, fill, fillHtml, placeholders } from './i18n/index.ts';
import { condKey, renderCityPage } from './render.ts';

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
  });

  it('serves every language prefix from the function', () => {
    const source = readFileSync(new URL('../../functions/city.mts', import.meta.url), 'utf8');
    const listed = [...source.matchAll(/'(\/[^']*weather[^']*)'/g)].map((m) => m[1]);
    const expected = ['/weather', '/weather/*', ...PAGE_LANGS.flatMap((l) => [`/${l}/weather`, `/${l}/weather/*`])];
    expect(listed).toEqual(expected);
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
      expect(res.headers.get('netlify-cdn-cache-control'), path).toContain('s-maxage');
    }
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

  it('says so, without caching, when no live data can be had', async () => {
    globalThis.fetch = vi.fn(async () => new Response('down', { status: 503 })) as typeof fetch;
    const res = await get('/weather/howrah');
    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.text()).toContain('noindex');
  });
});

/* ---------------- Sitemaps ---------------- */

describe('sitemaps', () => {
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
    const expected = hubPaths().length + LANGS.reduce((n, lang) => n + cityPaths(lang).length, 0);
    expect(total).toBe(expected);
    expect(seen.size).toBe(total);
  });
});
