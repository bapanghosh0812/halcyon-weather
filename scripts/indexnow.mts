// Tells Bing, Yandex and the other IndexNow engines which pages to visit.
// "release" (run by hand): the main pages. "daily": the next pages not yet announced, India first.
import { SITE_URL } from '../shared/site.ts';
import { dailyUrls, releaseUrls, submitIndexNow } from '../server/indexnow.ts';
import { pathGroups } from '../dev/sitemaps.ts';

const site = process.env.SITE_URL || SITE_URL;
const mode = process.argv[2] === 'daily' ? 'daily' : 'release';
const day = Math.floor(Date.now() / 86_400_000);
const urls = mode === 'daily' ? dailyUrls(site, pathGroups(), day) : releaseUrls(site);
const result = await submitIndexNow(site, urls);
// eslint-disable-next-line no-console -- the run's log
console.log(`[indexnow] ${mode}: sent ${result.sent}, failed ${result.failed}, answers ${result.statuses.join(',') || 'none'}`);
if (result.failed && !result.sent) process.exitCode = 1;
