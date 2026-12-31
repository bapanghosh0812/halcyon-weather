import type { Lang } from '../../../shared/langs.ts';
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

export { escapeHtml, fill, fillHtml, placeholders } from './text.ts';
