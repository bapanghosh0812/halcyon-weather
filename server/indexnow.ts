/**
 * IndexNow tells Bing, Yandex and other engines which pages to (re)visit, so a
 * release reaches search results in hours instead of weeks. The key is public
 * by design: the same value is served at /<key>.txt to prove the site is ours.
 */
export const INDEXNOW_KEY = 'afffce6defe638cd52bba10a9e5ea65a';
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const BATCH = 10_000;
/** Addresses sent by the daily run. Bing asks sites not to send big batches, so this stays modest. */
export const DAILY_BATCH = 2_000;
/** The first day of the current round (UTC): set it to the day of a release that changes the pages. */
export const FIRST_DAY = Math.floor(Date.UTC(2027, 0, 2) / 86_400_000);

/**
 * The day's share of the pages: each is announced once after a release that
 * changes them, a part every day, then the daily run sends nothing more.
 */
export function dailyUrls(site: string, paths: readonly string[], day: number, size = DAILY_BATCH, firstDay = FIRST_DAY): string[] {
  const base = site.replace(/\/$/, '');
  const start = (day - firstDay) * size;
  if (start < 0 || size <= 0) return [];
  return paths.slice(start, start + size).map((path) => `${base}${path}`);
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
