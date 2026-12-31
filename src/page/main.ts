import { STATION_ENDPOINT, type StationResponse } from '../../shared/station-contract.ts';
import { isPageLang, type Lang } from '../../shared/langs.ts';
import { pageContent } from '../../server/weatherPages/content.ts';
import { pageFormat } from '../../server/weatherPages/format.ts';
import { escapeHtml as esc, fill, fillHtml } from '../../server/weatherPages/i18n/text.ts';
import type { ClimateDict } from '../../server/weatherPages/i18n/climate/types.ts';
import type { PageDict } from '../../server/weatherPages/i18n/types.ts';
import type { Monitor } from '../../server/weatherPages/indiaAir.ts';
import { shardOf, type LivePlace, type LiveWatch, type TownRow } from '../../server/weatherPages/live.ts';
import { openMeteoRests, withBackup } from '../core/weather/fallback.ts';
import { forecastPath, fromMetno, zoneFor, zoneOfCountry } from '../core/weather/metno.ts';
import { airUrl, forecastUrl, readAir, readForecast, type PageData } from '../../server/weatherPages/pageData.ts';
import { liveAir, liveWeather } from '../../server/weatherPages/sections.ts';
import { liveWatch, readWatch, watchUrl } from '../../server/weatherPages/watchTable.ts';

/**
 * Puts the live weather into a weather page. The pages are files, so opening
 * one costs the server nothing; the visitor's own browser asks the weather
 * services and draws the result with the same code the daily build uses.
 */

const DICTS = import.meta.glob<Record<string, PageDict>>(['../../server/weatherPages/i18n/*.ts', '!**/index.ts', '!**/text.ts', '!**/types.ts']);
const CLIMATE = import.meta.glob<Record<string, ClimateDict>>(['../../server/weatherPages/i18n/climate/*.ts', '!**/index.ts', '!**/types.ts']);

async function words(lang: Lang): Promise<{ t: PageDict; d: ClimateDict }> {
  const [t, d] = await Promise.all([DICTS[`../../server/weatherPages/i18n/${lang}.ts`]?.(), CLIMATE[`../../server/weatherPages/i18n/climate/${lang}.ts`]?.()]);
  if (!t || !d) throw new Error(`no words for ${lang}`);
  return { t: t[lang] as PageDict, d: d[lang] as ClimateDict };
}

async function getJson(url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const REFRESH_MS = 10 * 60_000;
const live = document.getElementById('live');

type Station = StationResponse & { monitors?: Monitor[] };

/** The live sections of a town's page, or null when the forecast can't be had. */
/** The forecast from our own server's copy of MET Norway, in Open-Meteo's shape. */
async function metno(latitude: number, longitude: number, cc: string) {
  const json = await getJson(forecastPath(latitude, longitude), 10_000);
  return json ? fromMetno(json, latitude, longitude, zoneFor(longitude, zoneOfCountry(cc))) : null;
}

/** An Open-Meteo answer, or a failure that names its status so a used-up limit is remembered. */
async function openMeteo(url: string, timeoutMs: number): Promise<unknown> {
  if (openMeteoRests()) throw Object.assign(new Error('resting'), { status: 429 });
  const response = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : null });
  if (!response.ok) throw Object.assign(new Error('unavailable'), { status: response.status });
  return response.json();
}

const forecastOf = (place: LivePlace) =>
  withBackup(
    async () => {
      const read = readForecast(await openMeteo(forecastUrl([{ latitude: place.lat, longitude: place.lon }]), 6000));
      if (!read) throw new Error('unusable');
      return read;
    },
    async () => {
      const read = readForecast(await metno(place.lat, place.lon, place.cc));
      if (!read) throw new Error('unavailable');
      return read;
    },
  ).catch(() => null);

async function town(place: LivePlace, t: PageDict): Promise<((s: Station | null) => string | null) | null> {
  const spot = [{ latitude: place.lat, longitude: place.lon }];
  const [forecast, airRaw] = await Promise.all([forecastOf(place), openMeteoRests() ? null : getJson(airUrl(spot), 9000)]);
  if (!forecast) return null;
  const air = readAir(airRaw);
  const fetchedAt = Date.now();
  const fmt = pageFormat(place.lang, place.cc, forecast.timezone);
  return (s) => {
    const data: PageData = { fetchedAt, forecast, air, station: s?.weather ?? null, stationAir: s?.air ?? null, official: s?.official ?? null };
    const c = pageContent({ latitude: place.lat, longitude: place.lon, countryCode: place.cc }, data, fmt);
    if (!c) return null;
    const input = { lang: place.lang, t, fmt, c, name: place.name, place: place.place, airPath: place.air };
    return place.kind === 'aqi' ? liveAir(input, s?.monitors ?? [], place.cc === 'IN') : liveWeather(input);
  };
}

const stationUrl = (place: LivePlace) => `${STATION_ENDPOINT}?lat=${place.lat.toFixed(2)}&lon=${place.lon.toFixed(2)}${place.kind === 'aqi' && place.cc === 'IN' ? '&monitors=1' : ''}`;

function show(html: string, busy = false): void {
  if (!live) return;
  live.innerHTML = html;
  live.toggleAttribute('data-state', false);
  live.setAttribute('aria-busy', String(busy));
}

function failed(place: { name: string }, d: ClimateDict, again: () => void): void {
  if (!live || (!live.dataset.state && live.childElementCount > 0)) return; // the build's own forecast is still there
  show(`<p class="sub" role="status">${fillHtml(d.failed, { city: place.name }, { retry: `<button type="button" class="again">${esc(d.retry)}</button>` })}</p>`);
  live.querySelector('button')?.addEventListener('click', again, { once: true });
}

async function runTown(place: LivePlace): Promise<void> {
  const { t, d } = await words(place.lang);
  let drawnAt = 0;
  const draw = async () => {
    // The nearest stations answer through Halcyon's own server; the forecast shows without waiting for them.
    const stations = getJson(stationUrl(place), 8000) as Promise<Station | null>;
    const render = await town(place, t);
    if (!render) return failed(place, d, () => void draw());
    const first = render(null);
    if (first && !drawnAt) show(first, true);
    const html = render(await stations);
    if (html) show(html);
    drawnAt = Date.now();
  };
  await draw();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && drawnAt && Date.now() - drawnAt > REFRESH_MS) void draw();
  });
}

async function runWatch(place: LiveWatch): Promise<void> {
  const { t, d } = await words(place.lang);
  const draw = async () => {
    const weeks = await withBackup(
      async () => {
        const read = readWatch(await openMeteo(watchUrl(place.towns), 8000), place.towns.length);
        if (!read) throw new Error('unusable');
        return read;
      },
      async () => readWatch(await Promise.all(place.towns.map((c) => metno(c.lat, c.lon, place.cc))), place.towns.length),
    ).catch(() => null);
    if (weeks) show(liveWatch(place, weeks, t));
    else failed(place, d, () => void draw());
  };
  await draw();
}

/* ---------------- Towns without a file (404.html) ---------------- */

async function runFallback(): Promise<void> {
  const parts = location.pathname.toLowerCase().split('/').filter(Boolean);
  let lang: Lang = 'en';
  if (parts[0] && isPageLang(parts[0])) lang = parts.shift() as Lang;
  const [section, slug] = parts;
  if ((section !== 'weather' && section !== 'aqi') || !slug || parts.length !== 2 || !/^[a-z0-9-]{1,80}$/.test(slug)) return;
  const rows = (await getJson(`/towns/${shardOf(slug)}.json`, 9000)) as TownRow[] | null;
  const row = rows?.find((r) => r[0] === slug);
  if (!row) return;
  const { t, d } = await words(lang);
  document.documentElement.removeAttribute('data-lookup');
  const [, english, region, country, cc, lat, lon, names] = row;
  const name = names?.[lang] ?? english;
  const heading = fill(section === 'aqi' ? t.aqiH1 : t.h1, { city: name });
  const main = document.querySelector('main');
  if (!main || !live) return;
  document.documentElement.lang = lang;
  document.documentElement.dir = ['ar', 'fa', 'ur'].includes(lang) ? 'rtl' : 'ltr';
  document.title = `${fill(t.cityWeather, { city: name })} | Halcyon Weather`;
  main.insertAdjacentHTML('afterbegin', `<h1>${esc(heading)}</h1>`);
  show(`<p class="sub" role="status">${esc(fill(d.loading, { city: name }))}</p>`, true);
  live.dataset.state = 'loading';
  const open = new URLSearchParams({ lat: String(lat), lon: String(lon), name: english, region, country, cc, ...(lang === 'en' ? {} : { lang }) });
  main.insertAdjacentHTML('beforeend', `<section class="get"><p><strong>${esc(fill(t.pitchLead, { city: name }))}</strong> ${esc(fill(t.pitch, { city: name }))}</p><p class="open"><a class="cta big" href="/?${esc(open.toString())}">${esc(t.openApp)}</a></p></section>`);
  await runTown({ kind: section === 'aqi' ? 'aqi' : 'city', lang, name, place: [region, country].filter(Boolean).join(', '), lat, lon, cc });
}

function start(): void {
  const raw = document.getElementById('place')?.textContent;
  if (!raw) return void runFallback().catch(() => undefined).finally(() => document.documentElement.removeAttribute('data-lookup'));
  const place = JSON.parse(raw) as LivePlace | LiveWatch;
  void ('towns' in place ? runWatch(place) : runTown(place)).catch(() => undefined);
}

start();
