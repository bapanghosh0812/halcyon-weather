import { getStore } from '@netlify/blobs';

/** A small JSON key-value store: Netlify Blobs in production, memory elsewhere. */
export interface JsonStore {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  /** Writes only when the key does not exist yet; true when this call created it. */
  setIfNew(key: string, value: unknown): Promise<boolean>;
  delete(key: string): Promise<void>;
  list(prefix?: string): Promise<string[]>;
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

/**
 * Opens a named store. Outside Netlify (local development, tests) Blobs has no
 * context, so an in-process store keeps everything working without setup.
 */
export function jsonStore(name: string, { consistency = 'strong' }: { consistency?: 'strong' | 'eventual' } = {}): JsonStore {
  let store: ReturnType<typeof getStore>;
  try {
    store = getStore({ name, consistency });
  } catch {
    return memoryStore(name);
  }
  return {
    get: async <T>(key: string) => ((await store.get(key, { type: 'json' })) as T | null) ?? null,
    set: async (key, value) => {
      await store.setJSON(key, value);
    },
    setIfNew: async (key, value) => {
      const result = await store.setJSON(key, value, { onlyIfNew: true });
      return result.modified;
    },
    delete: async (key) => {
      await store.delete(key);
    },
    list: async (prefix) => {
      const { blobs } = await store.list(prefix ? { prefix } : {});
      return blobs.map((blob) => blob.key);
    },
  };
}

/** Test hook: forget every in-memory store. */
export function resetMemoryStores(): void {
  memory.clear();
}
