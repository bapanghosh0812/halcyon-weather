/**
 * Halcyon's public address, used for canonical links, the sitemap, share
 * previews and the links in emails and alerts. Server functions read it from
 * here rather than from Netlify's `URL`, which is fixed at deploy time to
 * whichever domain was primary then. Set SITE_URL to serve Halcyon elsewhere.
 */
export const SITE_URL = 'https://halcyonweather.com';
