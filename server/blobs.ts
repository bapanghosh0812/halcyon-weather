/**
 * A small JSON key-value store. On Cloudflare it is backed by Workers KV
 * (and, for page data that only needs to live a few hours, by the edge
 * cache, which has no write limits); in local development and tests it lives
 * in memory, so everything works without setup.
 */
export interface JsonStore {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  /** Writes only when the key does not exist yet; true when this call created it. */
  setIfNew(key: string, value: unknown): Promise<boolean>;
  delete(key: string): Promise<void>;
  list(prefix?: string): Promise<string[]>;
}

/** The parts of a Workers KV namespace the stores use. */
export interface KvNamespace {
  get(key: string, type: 'text'): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
  list(options: { prefix?: string; cursor?: string; limit?: number }): Promise<{ keys: { name: string }[]; list_complete: boolean; cursor?: string }>;
}

/** The parts of the Workers Cache API the stores use. */
export interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
  delete(request: Request): Promise<boolean>;
}

interface Backend {
  kv: KvNamespace;
  cache: EdgeCache | null;
  /** Store names kept in the edge cache instead of KV. */
  cached: ReadonlySet<string>;
}

let backend: Backend | null = null;

/**
 * Called once per request or scheduled run by the Worker: from then on every
 * store lives in KV, except the named ones, which live in the edge cache.
 */
export function connectCloudflareStores(kv: KvNamespace, cache: EdgeCache | null = null, cachedStores: readonly string[] = []): void {
  backend = { kv, cache, cached: new Set(cachedStores) };
}

const memory = new Map<string, Map<string, unknown>>();

function memoryStore(name: string): JsonStore {
  const map = memory.get(name) ?? new Map<string, unknown>();
  memory.set(name, map);
  return {
    get: async <T>(key: string) => (map.has(key) ? (structuredClone(map.get(key)) as T) : null),
    set: async (key, value) => {
      map.set(key, structuredClone(value));
    },
    setIfNew: async (key, value) => {
      if (map.has(key)) return false;
      map.set(key, structuredClone(value));
      return true;
    },
    delete: async (key) => {
      map.delete(key);
    },
    list: async (prefix) => [...map.keys()].filter((key) => !prefix || key.startsWith(prefix)),
  };
}

function kvStore(name: string, kv: KvNamespace): JsonStore {
  const full = (key: string) => `${name}/${key}`;
  const read = async <T>(key: string): Promise<T | null> => {
    const text = await kv.get(full(key), 'text');
    if (text === null) return null;
    try {
      return JSON.parse(text) as T;
    } catch {
      return null;
    }
  };
  return {
    get: read,
    set: async (key, value) => {
      await kv.put(full(key), JSON.stringify(value));
    },
    // KV has no atomic create: a rare double write only means the same value twice.
    setIfNew: async (key, value) => {
      if ((await kv.get(full(key), 'text')) !== null) return false;
      await kv.put(full(key), JSON.stringify(value));
      return true;
    },
    delete: async (key) => {
      await kv.delete(full(key));
    },
    list: async (prefix = '') => {
      const keys: string[] = [];
      let cursor: string | undefined;
      do {
        const page = await kv.list({ prefix: full(prefix), ...(cursor ? { cursor } : {}) });
        for (const k of page.keys) keys.push(k.name.slice(name.length + 1));
        cursor = page.list_complete ? undefined : page.cursor;
      } while (cursor);
      return keys;
    },
  };
}

/** Entries in the edge cache last at most this long (the page data's own stale limit). */
const CACHE_SECONDS = 6 * 60 * 60;

function cacheStore(name: string, cache: EdgeCache): JsonStore {
  const request = (key: string) => new Request(`https://store.halcyon.internal/${encodeURIComponent(name)}/${encodeURIComponent(key)}`);
  const get = async <T>(key: string): Promise<T | null> => {
    const hit = await cache.match(request(key));
    return hit ? ((await hit.json().catch(() => null)) as T | null) : null;
  };
  const set = async (key: string, value: unknown) => {
    await cache.put(request(key), new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${CACHE_SECONDS}` } }));
  };
  return {
    get,
    set,
    setIfNew: async (key, value) => {
      if ((await get(key)) !== null) return false;
      await set(key, value);
      return true;
    },
    delete: async (key) => {
      await cache.delete(request(key));
    },
    // The edge cache cannot be listed; nothing kept there needs to be.
    list: async () => [],
  };
}

/** Opens a named store. `consistency` is accepted for older callers; KV is always eventually consistent. */
export function jsonStore(name: string, _options: { consistency?: 'strong' | 'eventual' } = {}): JsonStore {
  if (!backend) return memoryStore(name);
  if (backend.cache && backend.cached.has(name)) return cacheStore(name, backend.cache);
  return kvStore(name, backend.kv);
}

/** Test hook: forget every in-memory store and any Cloudflare backend. */
export function resetMemoryStores(): void {
  memory.clear();
  backend = null;
}
