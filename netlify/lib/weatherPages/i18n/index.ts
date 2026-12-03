import type { Lang } from '../../../../shared/langs.ts';
import { ar } from './ar.ts';
import { bn } from './bn.ts';
import { de } from './de.ts';
import { en } from './en.ts';
import { es } from './es.ts';
import { fa } from './fa.ts';
import { fr } from './fr.ts';
import { gu } from './gu.ts';
import { hi } from './hi.ts';
import { id } from './id.ts';
import { it } from './it.ts';
import { ja } from './ja.ts';
import { kn } from './kn.ts';
import { ko } from './ko.ts';
import { ml } from './ml.ts';
import { mr } from './mr.ts';
import { nl } from './nl.ts';
import { or } from './or.ts';
import { pa } from './pa.ts';
import { pl } from './pl.ts';
import { pt } from './pt.ts';
import { ru } from './ru.ts';
import { ta } from './ta.ts';
import { te } from './te.ts';
import { th } from './th.ts';
import { tr } from './tr.ts';
import type { PageDict } from './types.ts';
import { uk } from './uk.ts';
import { ur } from './ur.ts';
import { vi } from './vi.ts';
import { zh } from './zh.ts';

export type { PageDict } from './types.ts';

/** Every page language's words; the compiler checks that each has all of them. */
export const DICTS: Record<Lang, PageDict> = { en, hi, bn, ta, te, mr, gu, kn, ml, pa, or, es, pt, fr, de, it, nl, pl, ru, uk, tr, ar, fa, ur, id, vi, th, zh, ja, ko };

export const dictFor = (lang: Lang): PageDict => DICTS[lang];

export const escapeHtml = (value: string | number): string =>
  String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);

const PLACEHOLDER = /\{(\w+)\}/g;

/** Fills a template's {placeholders} as plain text (titles, JSON-LD). Unknown placeholders stay visible, so a mistake shows. */
export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(PLACEHOLDER, (match, key: string) => (key in vars ? String(vars[key]) : match));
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
  return out + escapeHtml(template.slice(last));
}

/** The placeholders a template uses. */
export const placeholders = (template: string): string[] => [...template.matchAll(PLACEHOLDER)].map((m) => m[1] as string);
