import type { Plugin } from 'vite';
import { CITIES } from '../shared/cities.ts';

/**
 * Build-time SEO: absolute URLs in index.html, robots.txt and a sitemap that
 * lists every city page. The site URL comes from Netlify's `URL` variable, so
 * a custom domain is picked up automatically on the next deploy.
 */
export function seoFiles(): Plugin {
  const site = (process.env.SITE_URL || process.env.URL || 'https://halcyon-weather.netlify.app').replace(/\/$/, '');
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
      const urls = [
        { loc: `${site}/`, priority: '1.0', changefreq: 'daily' },
        { loc: `${site}/weather`, priority: '0.9', changefreq: 'daily' },
        ...CITIES.map((c) => ({ loc: `${site}/weather/${c.slug}`, priority: c.population > 1_000_000 ? '0.8' : '0.7', changefreq: 'hourly' })),
      ];
      const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
        .map((u) => `  <url><loc>${u.loc}</loc><lastmod>${today}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`)
        .join('\n')}\n</urlset>\n`;
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap });
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${site}/sitemap.xml\n`,
      });
    },
  };
}
