import { LANG_INFO, type Lang } from '../../shared/langs.ts';
import { CITIES, indexPath } from './catalog.ts';
import { dictFor, escapeHtml as esc, fill, fillHtml } from './i18n/index.ts';

export interface Alternate {
  lang: Lang;
  path: string;
}

export interface ShellOptions {
  site: string;
  lang: Lang;
  path: string;
  title: string;
  description: string;
  body: string;
  ld: unknown[];
  /** False for error pages: noindex, no canonical. */
  index?: boolean;
  /** The same page in every language it exists in, this one included. */
  alternates?: Alternate[];
  /** Loads the live weather into the page (src/page/main.ts). */
  live?: boolean;
  /** 404.html: the address may still be a town's, so the page looks before it says there is nothing. */
  lookup?: boolean;
}

const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

/** The app, opened in the page's language. */
export function appHome(lang: Lang, install = false): string {
  const query = [install ? 'install=1' : '', lang === 'en' ? '' : `lang=${lang}`].filter(Boolean).join('&');
  return query ? `/?${query}` : '/';
}

/** The front page in the page's language: the app itself in English. */
export const frontPath = (lang: Lang): string => (lang === 'en' ? '/' : `/${lang}`);

const link = (href: string, text: string) => `<a href="${esc(href)}" rel="noopener">${esc(text)}</a>`;

/** Search results show about 60 characters of a title and Bing flags more than 70: long titles drop their last " | …" part. */
export const TITLE_MAX = 65;
const MIN_KEPT = 30;
export function fitTitle(title: string, max = TITLE_MAX): string {
  let out = title;
  while ([...out].length > max && out.includes(' | ')) out = out.slice(0, out.lastIndexOf(' | '));
  // Still too long: drop the last item of a list ("…, rain alerts, air quality"), but never down to a bare name.
  for (const sep of [', ', '، ', '，', '、']) {
    while ([...out].length > max && out.lastIndexOf(sep) >= MIN_KEPT) out = out.slice(0, out.lastIndexOf(sep));
  }
  // Still too long: a country with a long name keeps only what comes before the colon.
  if ([...out].length > max && out.lastIndexOf(': ') > 20) out = out.slice(0, out.lastIndexOf(': '));
  // A town with a very long name: end at the last whole word.
  if ([...out].length > max) {
    const head = [...out].slice(0, max).join('');
    out = head.slice(0, head.lastIndexOf(' ') > MIN_KEPT ? head.lastIndexOf(' ') : head.length).replace(/[\s,;:–—-]+$/u, '');
  }
  return out;
}

/** Search results show about 160 characters of a description: longer ones end at the last whole sentence, or word, that fits. */
export const DESCRIPTION_MAX = 160;
export function fitDescription(text: string, max = DESCRIPTION_MAX): string {
  const chars = [...text];
  if (chars.length <= max) return text;
  const head = chars.slice(0, max).join('');
  // A full stop in any of the pages' scripts, followed by a space or the end (so 23.5° is never cut).
  let cut = -1;
  for (const m of head.matchAll(/[.!?।۔。！？]/g)) {
    const next = head[m.index + m[0].length];
    if (next === undefined || /\s/.test(next) || /[。！？]/.test(m[0])) cut = m.index + m[0].length;
  }
  if (cut >= 60) return head.slice(0, cut).trim();
  const space = head.lastIndexOf(' ', max - 2);
  const words = space >= 60 ? head.slice(0, space) : chars.slice(0, max - 1).join('');
  return `${words.replace(/[\s,;:–—-]+$/u, '')}…`;
}

export function shell(input: ShellOptions): string {
  const o = { ...input, title: fitTitle(input.title), description: fitDescription(input.description) };
  const t = dictFor(o.lang);
  const info = LANG_INFO[o.lang];
  const url = `${o.site}${o.path}`;
  const indexable = o.index !== false;
  const alternates = indexable ? (o.alternates ?? []) : [];
  const english = alternates.find((a) => a.lang === 'en');
  const others = alternates.filter((a) => a.lang !== o.lang);
  const count = new Intl.NumberFormat(`${info.tag}-u-nu-latn`).format(CITIES.length);

  return `<!doctype html>
<html lang="${info.tag}"${info.rtl ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
<meta name="robots" content="${indexable ? 'index, follow, max-image-preview:large, max-snippet:-1' : 'noindex, follow'}">
${indexable ? `<link rel="canonical" href="${esc(url)}">` : ''}
${alternates.map((a) => `<link rel="alternate" hreflang="${LANG_INFO[a.lang].tag}" href="${esc(`${o.site}${a.path}`)}">`).join('\n')}
${english ? `<link rel="alternate" hreflang="x-default" href="${esc(`${o.site}${english.path}`)}">` : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Halcyon Weather">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(o.site)}/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(o.title)}">
<meta name="twitter:description" content="${esc(o.description)}">
<meta name="twitter:image" content="${esc(o.site)}/og-image.png">
<meta name="theme-color" content="#0b1430">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/pwa-192x192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="preload" href="/display.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/seo.css">
${o.lookup ? '<script src="/lookup.js"></script>\n' : ''}${o.live ? '<link rel="preconnect" href="https://api.open-meteo.com" crossorigin>\n<script type="module" src="/page.js"></script>' : ''}
${others.length ? '<script src="/lang-hint.js" defer></script>' : ''}
<script src="/page-pulse.js" defer></script>
${o.ld.length ? `<script type="application/ld+json">${jsonLd(o.ld)}</script>` : ''}
</head>
<body>
<header class="top">
  <a class="brand" href="${frontPath(o.lang)}"><img src="/logo-mark.png" alt="" width="36" height="36"> Halcyon Weather</a>
  <a class="cta" href="${esc(appHome(o.lang, true))}" rel="nofollow">${esc(t.getApp)}</a>
</header>
<main>${o.body}</main>
${
  others.length
    ? `<nav class="langs" aria-label="${esc(t.languages)}"><h2>${esc(t.languages)}</h2><ul>${others
        .map((a) => {
          const own = dictFor(a.lang);
          // The offer shown by /lang-hint.js comes in the language it offers.
          const hint = `data-hint="${esc(fill(own.readIn, { language: LANG_INFO[a.lang].name }))}" data-close="${esc(own.close)}"`;
          return `<li><a href="${esc(a.path)}" hreflang="${LANG_INFO[a.lang].tag}" lang="${LANG_INFO[a.lang].tag}" ${hint}>${esc(LANG_INFO[a.lang].name)}</a></li>`;
        })
        .join('')}</ul></nav>`
    : ''
}
<footer class="foot">
  <p>${fillHtml(t.credits, {}, { openMeteo: `${link('https://open-meteo.com/', 'Open-Meteo.com')}, ${link('https://www.met.no/', 'MET Norway')}`, geonames: link('https://www.geonames.org/', 'GeoNames'), wikidata: link('https://www.wikidata.org/', 'Wikidata') })}</p>
  <p><a href="${esc(indexPath(o.lang))}">${esc(t.byCity)}</a> (${esc(count)})  <a href="${esc(appHome(o.lang))}">${esc(t.appName)}</a></p>
  <p><a href="/about" hreflang="en">${esc(t.footAbout)}</a>  <a href="/privacy" hreflang="en">${esc(t.footPrivacy)}</a>  <a href="/terms" hreflang="en">${esc(t.footTerms)}</a>  <a href="/contact" hreflang="en">${esc(t.footContact)}</a></p>
</footer>
<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "34da82a7a0844b4ea1281b496ca28613"}'></script><!-- End Cloudflare Web Analytics -->
</body>
</html>`;
}
