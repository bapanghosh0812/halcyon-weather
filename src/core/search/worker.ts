/** The search runs off the main thread, so reading and ranking thousands of names never holds up typing. */
import { getJson } from '../lib/http.ts';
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

const load = async (file: string) => (await getJson(`/find/${file}.json`, { timeoutMs: 8000 })) as FindFile;

addEventListener('message', (event: MessageEvent<Ask>) => {
  const { id, query, near, country } = event.data;
  void findPlaces(query, { near, country, load })
    .catch(() => [])
    .then((found) => postMessage({ id, found, enough: convincing(found, query) } satisfies Answer));
});
