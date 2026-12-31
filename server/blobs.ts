/**
 * A small JSON key-value store. On Cloudflare it is backed by Workers KV; in
 * local development and tests it lives in memory, so everything works without
 * setup.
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

interface Backend {
  kv: KvNamespace;
}

let backend: Backend | null = null;

/** Called once per request or scheduled run by the Worker: from then on every store lives in KV. */
export function connectCloudflareStores(kv: KvNamespace): void {
  backend = { kv };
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

/** Opens a named store. `consistency` is accepted for older callers; KV is always eventually consistent. */
export function jsonStore(name: string, _options: { consistency?: 'strong' | 'eventual' } = {}): JsonStore {
  if (!backend) return memoryStore(name);
  return kvStore(name, backend.kv);
}

/** Test hook: forget every in-memory store and any Cloudflare backend. */
export function resetMemoryStores(): void {
  memory.clear();
  backend = null;
}
