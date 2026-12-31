/** Talks to the search worker; answers nothing where there are no workers or no files to read. */
import type { Position } from './km.ts';
import type { Answer, Ask } from './worker.ts';

let worker: Worker | null = null;
let last = 0;
const waiting = new Map<number, (answer: Answer) => void>();

export function askSearch(query: string, near?: Position, country?: string): Promise<Answer> {
  const none: Answer = { id: 0, found: [], enough: false };
  if (typeof window === 'undefined' || typeof Worker === 'undefined') return Promise.resolve(none);
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<Answer>) => {
      waiting.get(event.data.id)?.(event.data);
      waiting.delete(event.data.id);
    };
    // A worker that cannot start leaves the geocoders to answer.
    worker.onerror = () => {
      for (const done of waiting.values()) done(none);
      waiting.clear();
      worker = null;
    };
  }
  const ask: Ask = { id: ++last, query, near: near && { latitude: near.latitude, longitude: near.longitude }, country };
  return new Promise((resolve) => {
    waiting.set(ask.id, resolve);
    worker!.postMessage(ask);
  });
}
