/**
 * Slow sources and impatient visitors: an answer goes out with what is ready,
 * the slow lookup finishes behind it, and what it found waits for the next
 * request, in this instance's memory and in the data centre's cache.
 */

const memory = new Map<string, { value: unknown; until: number }>();
const MAX_ENTRIES = 2000;

interface EdgeCache {
  match(key: string): Promise<Response | undefined>;
  put(key: string, response: Response): Promise<void>;
}

const edge = (): EdgeCache | null => (globalThis as { caches?: { default?: EdgeCache } }).caches?.default ?? null;

/** Test hook. */
export const resetLookups = () => memory.clear();

/** The stored result of a lookup, or a new one. A lookup that failed (null) is not stored. */
export async function cached<T>(key: string, seconds: number, produce: () => Promise<T | null>): Promise<T | null> {
  const here = memory.get(key);
  if (here && here.until > Date.now()) return here.value as T;
  const address = `https://halcyonweather.com/__lookup/${encodeURIComponent(key)}`;
  const shared = await edge()
    ?.match(address)
    .catch(() => undefined);
  // Only values are shared between requests: a Worker must not wait for another request's download.
  const value = shared ? ((await shared.json().catch(() => null)) as T | null) : await produce();
  if (value === null) return null;
  if (memory.size >= MAX_ENTRIES) memory.clear();
  memory.set(key, { value, until: Date.now() + seconds * 1000 });
  if (!shared) {
    await edge()
      ?.put(address, new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${seconds}` } }))
      .catch(() => undefined);
  }
  return value;
}

export interface Ready<T> {
  /** False when the lookup is still running. */
  done: boolean;
  value: T | null;
}

/** Waits at most `ms` for a lookup; one that takes longer keeps running behind the response. */
export async function within<T>(work: Promise<T | null>, ms: number, waitUntil?: (promise: Promise<unknown>) => void): Promise<Ready<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const settled = work.then(
    (value): Ready<T> => ({ done: true, value }),
    (): Ready<T> => ({ done: true, value: null }),
  );
  const late = new Promise<Ready<T>>((resolve) => {
    timer = setTimeout(() => resolve({ done: false, value: null }), ms);
  });
  const first = await Promise.race([settled, late]);
  clearTimeout(timer);
  if (!first.done) waitUntil?.(settled);
  return first;
}
