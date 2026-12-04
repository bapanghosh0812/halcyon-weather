import type { Dict } from '@/i18n/en.ts';
import { t } from '@/i18n/active.ts';

export interface FaqEntry {
  q: string;
  a: string;
}

/** The help centre's questions and answers, in the active language. */
export function faqEntries(): FaqEntry[] {
  return t().faq.map(([q, a]) => ({ q, a }));
}

/** One-time tips on Today, in the order they are shown; the text is in the dictionary. */
export const TIPS: { id: string; key: keyof Dict['tips'] }[] = [
  { id: 'language', key: 'language' },
  { id: 'ask-sparkle', key: 'askSparkle' },
  { id: 'explain', key: 'explain' },
  { id: 'pull', key: 'pull' },
  { id: 'day-detail', key: 'dayDetail' },
  { id: 'offline', key: 'offline' },
  { id: 'install', key: 'install' },
];
