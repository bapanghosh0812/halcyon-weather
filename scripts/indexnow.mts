// Tells Bing, Yandex and the other IndexNow engines about the next pages not yet announced since the last release.
import { SITE_URL } from '../shared/site.ts';
import { dailyUrls, submitIndexNow } from '../server/indexnow.ts';
import { publishedPages } from '../server/weatherPages/pages.ts';
import { orderedPaths } from '../dev/sitemaps.ts';

const site = process.env.SITE_URL || SITE_URL;
const day = Math.floor(Date.now() / 86_400_000);
const urls = dailyUrls(site, orderedPaths(publishedPages()), day);
const result = await submitIndexNow(site, urls);
// eslint-disable-next-line no-console -- the run's log
console.log(`[indexnow] sent ${result.sent}, failed ${result.failed}, answers ${result.statuses.join(',') || 'none'}`);
if (result.failed && !result.sent) process.exitCode = 1;
