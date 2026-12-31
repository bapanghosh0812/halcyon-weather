/** Filling and escaping of the pages' templates. No dictionaries here, so the browser can load it on its own. */

export const escapeHtml = (value: string | number): string =>
  String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);

const PLACEHOLDER = /\{(\w+)\}/g;

/** A value that ends in a full stop ("9 km/godz.") at the end of a sentence must not make it two. */
const oneStop = (text: string) => text.replace(/(?<!\.)\.\.(?!\.)/g, '.');

/** Fills a template's {placeholders} as plain text (titles, JSON-LD). Unknown placeholders stay visible, so a mistake shows. */
export function fill(template: string, vars: Record<string, string | number>): string {
  return oneStop(template.replace(PLACEHOLDER, (match, key: string) => (key in vars ? String(vars[key]) : match)));
}

/**
 * Fills a template as HTML: the template's own text and every plain value are
 * escaped; values in `raw` are trusted markup (links the page itself builds).
 */
export function fillHtml(template: string, vars: Record<string, string | number>, raw: Record<string, string> = {}): string {
  let out = '';
  let last = 0;
  for (const match of template.matchAll(PLACEHOLDER)) {
    const key = match[1] as string;
    out += escapeHtml(template.slice(last, match.index));
    out += key in raw ? (raw[key] as string) : key in vars ? escapeHtml(vars[key] as string | number) : escapeHtml(match[0]);
    last = (match.index ?? 0) + match[0].length;
  }
  return oneStop(out + escapeHtml(template.slice(last)));
}

/** The placeholders a template uses. */
export const placeholders = (template: string): string[] => [...template.matchAll(PLACEHOLDER)].map((m) => m[1] as string);
