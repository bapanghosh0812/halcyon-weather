import { describe, expect, it } from 'vitest';
import { CHANGELOG } from './changelog.ts';

const parts = (version: string) => version.split('.').map(Number);
const newer = (a: string, b: string) => {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i += 1) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};

describe('release notes', () => {
  it('describe the version being shipped, so every update opens with its own notes', () => {
    expect(CHANGELOG[0]?.version).toBe(__APP_VERSION__);
  });

  it('list each release once, newest first, with a date and at least one change', () => {
    CHANGELOG.forEach((release, i) => {
      expect(release.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(release.date).toMatch(/^\d{1,2} (January|February|March|April|May|June|July|August|September|October|November|December) \d{4}$/);
      expect(release.items.length).toBeGreaterThan(0);
      const next = CHANGELOG[i + 1];
      if (next) expect(newer(release.version, next.version)).toBe(true);
    });
  });
});
