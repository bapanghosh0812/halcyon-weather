import type { Plugin } from 'vite';
import { SITE_URL } from '../shared/site.ts';
import { sitemapFiles } from './sitemaps.ts';

/**
 * Build-time SEO: absolute URLs in index.html, robots.txt and sitemaps that
 * list every page in every language (see dev/sitemaps.ts), all on the public
 * address (SITE_URL, or Halcyon's own address by default).
 */
export function seoFiles(): Plugin {
  const site = (process.env.SITE_URL || SITE_URL).replace(/\/$/, '');
  const verification = process.env.GOOGLE_SITE_VERIFICATION?.trim();

  return {
    name: 'halcyon:seo-files',
    transformIndexHtml(html) {
      let out = html.replaceAll('%SITE_URL%', site);
      if (verification && /^[\w-]{10,100}$/.test(verification)) {
        out = out.replace('</head>', `  <meta name="google-site-verification" content="${verification}" />\n  </head>`);
      }
      return out;
    },
    generateBundle() {
      const today = new Date().toISOString().slice(0, 10);
      for (const file of sitemapFiles(site, today)) this.emitFile({ type: 'asset', fileName: file.fileName, source: file.source });
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${site}/sitemap.xml\n`,
      });
    },
  };
}
