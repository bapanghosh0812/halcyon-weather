import type { OfficialWarning } from '@shared/station-contract.ts';

const RANK: Record<OfficialWarning['severity'], number> = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3, Unknown: 4 };

const base = (tag: string) => tag.toLowerCase().split('-')[0] ?? '';

/**
 * The official warnings to show: still in force, one copy of each (agencies
 * often publish the same warning in English and a local language, so the app's
 * language wins, then English), most severe first.
 */
export function pickWarnings(list: readonly OfficialWarning[], nowSec: number, lang: string): OfficialWarning[] {
  const live = list.filter((w) => w.expires > nowSec);
  const groups = new Map<string, OfficialWarning[]>();
  for (const w of live) {
    const key = `${w.source}|${w.sender}|${w.expires}`;
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }
  const chosen = [...groups.values()].map(
    (copies) => copies.find((w) => base(w.language) === lang) ?? copies.find((w) => base(w.language) === 'en') ?? (copies[0] as OfficialWarning),
  );
  return chosen.sort((a, b) => RANK[a.severity] - RANK[b.severity] || (a.onset ?? 0) - (b.onset ?? 0)).slice(0, 8);
}
