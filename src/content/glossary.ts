import type { MetricKey } from '@/state/nav.ts';
import { t } from '@/i18n/active.ts';

export interface GlossaryEntry {
  title: string;
  summary: string;
  read: readonly string[];
  why: string;
  ask: string;
  /** Extra questions people ask about this reading. */
  faq?: { q: string; a: string }[];
}

/** A reading explained in plain words, in the active language. */
export function glossaryEntry(metric: MetricKey): GlossaryEntry {
  const entry = t().glossary[metric];
  const faq = 'faq' in entry ? entry.faq.map(([q, a]) => ({ q, a })) : undefined;
  return { title: entry.title, summary: entry.summary, read: entry.read, why: entry.why, ask: entry.ask, ...(faq ? { faq } : {}) };
}

/** Every reading, in the glossary's order. */
export const GLOSSARY_KEYS: MetricKey[] = ['feels', 'uv', 'wind', 'humidity', 'pressure', 'visibility', 'precipitation', 'sun', 'moon', 'air', 'outfit', 'activities', 'alerts'];
