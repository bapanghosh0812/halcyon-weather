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

/** Addresses sent by the daily run. Bing asks sites not to send big batches, so this stays modest. */
export const DAILY_BATCH = 5_000;
/** The first day of this one-time round (20 Dec 2026, UTC). */
export const FIRST_DAY = Math.floor(Date.UTC(2026, 11, 20) / 86_400_000);

/**
 * The day's share of every page, India's first: each page is announced once,
 * then the daily run sends nothing more. After that only pages a release adds
 * or changes are announced, which is what IndexNow is for.
 */
export function dailyUrls(site: string, groups: { india: string[]; world: string[] }, day: number, size = DAILY_BATCH, firstDay = FIRST_DAY): string[] {
  const base = site.replace(/\/$/, '');
  const all = [...groups.india, ...groups.world];
  const start = (day - firstDay) * size;
  if (start < 0 || size <= 0) return [];
  return all.slice(start, start + size).map((path) => `${base}${path}`);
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
