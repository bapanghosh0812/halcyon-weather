// After a full deploy: tells Bing, Yandex and the other IndexNow engines about the main pages.
import { SITE_URL } from '../shared/site.ts';
import { releaseUrls, submitIndexNow } from '../server/indexnow.ts';

const site = process.env.SITE_URL || SITE_URL;
const result = await submitIndexNow(site, releaseUrls(site));
// eslint-disable-next-line no-console -- the deploy log
console.log(`[indexnow] sent ${result.sent}, failed ${result.failed}, answers ${result.statuses.join(',') || 'none'}`);
