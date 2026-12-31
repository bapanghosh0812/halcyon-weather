import { relativeFromNow } from './time.ts';
import { describe, expect, it } from 'vitest';
import { createClock } from './time.ts';
import { inLanguage } from '@/i18n/active.ts';
import { en } from '@/i18n/en.ts';
import type { Lang } from '@shared/langs.ts';

describe('clock', () => {
  // 4 Dec 2026, 09:00 UTC is 14:30 in Kolkata.
  const t = Date.UTC(2026, 11, 4, 9, 0) / 1000;

  // Languages whose own calendar or hour format would break the app's sums.
  it.each<Lang>(['en', 'th', 'fa', 'zh', 'ja', 'ko', 'vi', 'ar'])('%s keeps Gregorian day keys and numeric hours', (lang) => {
    inLanguage(lang, en, () => {
      for (const format of ['12h', '24h'] as const) {
        const clock = createClock('Asia/Kolkata', format);
        expect(clock.dayKey(t)).toBe('2026-12-04');
        expect(clock.hourOfDay(t)).toBe(14);
      }
    });
  });
});

describe('the age of a reading', () => {
  it('is exact between one and three hours', () => {
    const at = (minutes: number) => relativeFromNow(0, minutes * 60_000);
    expect(at(90)).toBe('1 h 30 min ago');
    expect(at(96)).toBe('1 h 36 min ago');
    expect(at(120)).toBe('2 h ago');
    expect(at(179)).toBe('2 h 59 min ago');
    expect(at(200)).not.toContain('min');
  });
});
