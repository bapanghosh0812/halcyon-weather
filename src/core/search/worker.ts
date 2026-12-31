/** The search runs off the main thread, so reading and ranking thousands of names never holds up typing. */
import { convincing, findPlaces, type Found } from './find.ts';
import type { Position } from './km.ts';
import type { FindFile } from './match.ts';

export interface Ask {
  id: number;
  query: string;
  near?: Position | undefined;
  country?: string | undefined;
}
export interface Answer {
  id: number;
  found: Found[];
  enough: boolean;
}

// Plain fetch: the app's helper would bring its words and checks into this small script.
const load = async (file: string) => {
  // AbortSignal.timeout would do, but older phones do not have it.
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 8000);
  const response = await fetch(`/find/${file}.json`, { signal: stop.signal }).finally(() => clearTimeout(timer));
  if (!response.ok) throw new Error(`find ${response.status}`);
  return (await response.json()) as FindFile;
};

addEventListener('message', (event: MessageEvent<Ask>) => {
  const { id, query, near, country } = event.data;
  void findPlaces(query, { near, country, load })
    .catch(() => [])
    .then((found) => postMessage({ id, found, enough: convincing(found, query) } satisfies Answer));
});
