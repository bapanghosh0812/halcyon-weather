import { LANGS } from '../shared/langs.ts';
import { CITIES, cityPath, hasLang, indexPath } from './weatherPages/catalog.ts';
import { landingPath } from './weatherPages/landing.ts';

/**
 * IndexNow tells Bing, Yandex and other engines which pages to (re)visit, so a
 * release reaches search results in hours instead of weeks. The key is public
 * by design: the same value is served at /<key>.txt to prove the site is ours.
 */
export const INDEXNOW_KEY = 'afffce6defe638cd52bba10a9e5ea65a';
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const BATCH = 10_000;
/** Cities per language sent on each release: the biggest places, where readers are. */
const CITIES_PER_LANGUAGE = 200;

/** The pages worth announcing after a release: front pages, site pages, city indexes and the biggest cities. */
export function releaseUrls(site: string): string[] {
  const base = site.replace(/\/$/, '');
  const paths = new Set<string>(['/about', '/privacy', '/terms', '/contact']);
  for (const lang of LANGS) {
    paths.add(landingPath(lang));
    paths.add(indexPath(lang));
    for (const city of CITIES.filter((c) => hasLang(c, lang)).slice(0, CITIES_PER_LANGUAGE)) paths.add(cityPath(city, lang));
  }
  return [...paths].map((path) => `${base}${path}`);
}

/** Addresses sent by the daily run: one request, the most IndexNow takes at once. */
export const DAILY_BATCH = 10_000;
/** Of those, India's pages: about a week to go through them all. */
export const DAILY_INDIA = 3_000;

/** The day's slice of a list, moving on each day and starting again at the end. */
function slice(paths: string[], day: number, size: number): string[] {
  if (!paths.length || size <= 0) return [];
  const rounds = Math.ceil(paths.length / size);
  const start = (((day % rounds) + rounds) % rounds) * size;
  return paths.slice(start, start + size);
}

/**
 * The day's share of every page: India's pages and the world's each move on
 * day by day, so India's are announced about once a week and the rest about
 * every four weeks, as their forecasts change, in one request a day.
 */
export function dailyUrls(site: string, groups: { india: string[]; world: string[] }, day: number, size = DAILY_BATCH, india = DAILY_INDIA): string[] {
  const base = site.replace(/\/$/, '');
  const share = Math.min(india, size);
  // Fixed slice sizes keep each list's place from one day to the next.
  return [...slice(groups.india, day, share), ...slice(groups.world, day, size - share)].map((path) => `${base}${path}`);
}

/** Sends the addresses in batches; returns how many each batch's answer accepted. */
export async function submitIndexNow(site: string, urls: string[]): Promise<{ sent: number; failed: number; statuses: number[] }> {
  const host = new URL(site).host;
  const statuses: number[] = [];
  let sent = 0;
  let failed = 0;
  for (let i = 0; i < urls.length; i += BATCH) {
    const urlList = urls.slice(i, i + BATCH);
    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: `${site.replace(/\/$/, '')}/${INDEXNOW_KEY}.txt`, urlList }),
        signal: AbortSignal.timeout(20_000),
      });
      statuses.push(response.status);
      // 200 and 202 both mean accepted.
      if (response.status === 200 || response.status === 202) sent += urlList.length;
      else failed += urlList.length;
    } catch {
      statuses.push(0);
      failed += urlList.length;
    }
  }
  return { sent, failed, statuses };
}
