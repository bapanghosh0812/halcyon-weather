import type { OfficialWarning } from '@shared/station-contract.ts';
import { activeLang, t } from '../../i18n/active.ts';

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
  const chosen = [...groups.values()].flatMap((copies) => {
    const languages = [lang, 'en', base((copies[0] as OfficialWarning).language)];
    const tag = languages.find((l) => copies.some((w) => base(w.language) === l));
    const own = copies.filter((w) => base(w.language) === tag);
    // One office may have a flood watch and a wind advisory end together: both stay, each once.
    return own.filter((w, i) => own.findIndex((x) => x.event === w.event) === i);
  });
  return chosen.sort((a, b) => RANK[a.severity] - RANK[b.severity] || (a.onset ?? 0) - (b.onset ?? 0)).slice(0, 8);
}

/**
 * The plain names agencies give a danger in English, which most of the world's
 * warnings come with, and the same thing in the app's words. Anything more
 * particular ("Coastal flood advisory") stays as the agency wrote it.
 */
const NAMES: [RegExp, () => string][] = [
  [/^thunder ?storms?$/i, () => t().cond.thunderstorm],
  [/^(heavy )?rain(fall)?$/i, () => t().cond.rain],
  [/^snow(fall)?$/i, () => t().cond.snow],
  [/^heavy snow(fall)?$/i, () => t().cond.heavySnow],
  [/^((strong |high )?winds?|(strong )?gale)$/i, () => t().alerts.windTitle],
  [/^(dense )?fog$/i, () => t().cond.fog],
  [/^(extreme )?(heat|high temperatures?)( ?wave)?$/i, () => t().alerts.heatTitle],
  [/^(extreme )?(cold|low temperatures?)( ?wave)?$/i, () => t().alerts.coldTitle],
];

/** What a warning is about, in the reader's language where it is one of the plain dangers; `lang` says which language that is. */
export function warningName({ event, language }: OfficialWarning): { text: string; lang: string } {
  const plain = activeLang() === 'en' ? undefined : NAMES.find(([pattern]) => pattern.test(event.trim()));
  return plain ? { text: plain[1](), lang: activeLang() } : { text: event, lang: language };
}
