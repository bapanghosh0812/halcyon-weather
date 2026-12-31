import { normalise, placesAsked } from './understand.ts';
import type { Place } from '../weather/model.ts';

/**
 * Finding the place a question names ("weather in Delhi"), so the answer comes
 * from that place's live forecast instead of the one on screen.
 */

const plain = (text: string) =>
  normalise(text)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[\s.'-]+/g, ' ')
    .trim();

const same = (place: Pick<Place, 'name'>, name: string) => plain(place.name) === plain(name);

export interface Elsewhere {
  /** The place to answer for, or null when the name could not be looked up. */
  place: Place | null;
  /** The name as it was asked. */
  name: string;
}

/**
 * The other place a question is about; null when it is about the current one.
 * A guess only counts when a place of exactly that name exists, so "in shorts"
 * never sends anyone to a village called Short.
 */
export async function findElsewhere(question: string, current: Place, saved: readonly Place[], search: (name: string) => Promise<Place[]>): Promise<Elsewhere | null> {
  const names = placesAsked(question);
  if (!names.length) return null;
  const here = [current.name, current.region, current.country].filter((x): x is string => Boolean(x)).flatMap((x) => [x, ...x.split(',')]).map(plain);
  let failed: string | null = null;
  for (const name of names) {
    if (here.includes(plain(name))) return null;
    const own = saved.find((p) => same(p, name));
    if (own) return { place: own, name };
    try {
      const found = await search(name);
      const match = found.find((p) => same(p, name)) ?? found.find((p) => plain(p.name).startsWith(`${plain(name)} `));
      // A geocoder answers in the app's language, so a name typed in another script never looks the same: trust its first hit.
      const other = /[^\p{ASCII}]/u.test(name) || /[^\p{ASCII}]/u.test(found[0]?.name ?? '') ? found[0] : undefined;
      // A misspelled village ("Memri") is taken only when the search is sure of it.
      const meant = found[0]?.sure ? found[0] : undefined;
      if (match ?? meant ?? other) return { place: (match ?? meant ?? other) as Place, name };
    } catch {
      failed ??= name;
    }
  }
  return failed ? { place: null, name: failed } : null;
}
