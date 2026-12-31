/**
 * A small JSON key-value store. On Cloudflare, what is written often (daily
 * counts, alert subscriptions, report limits) lives in a D1 database and the
 * two shared snapshots (CPCB, official warnings) in Workers KV, which allows
 * only 1,000 writes a day for the whole account. Without a database everything
 * uses KV; in local development and tests it lives in memory, so everything
 * works without setup.
 */
export interface JsonStore {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, options?: Keep): Promise<void>;
  /** Writes only when the key does not exist yet; true when this call created it. */
  setIfNew(key: string, value: unknown, options?: Keep): Promise<boolean>;
  /** Adds one to a counter and answers its new value. Throws when the count could not be saved. */
  bump(key: string, options?: Keep): Promise<number>;
  /** Replaces one top-level field of the entries that still exist; the rest of each stays as it is at that moment. */
  setField(field: string, values: [key: string, value: unknown][]): Promise<void>;
  delete(keys: string | string[]): Promise<void>;
  list(prefix?: string): Promise<string[]>;
  /** Keys with their values. */
  entries<T>(prefix?: string): Promise<[key: string, value: T][]>;
  /** Removes entries past their time (Workers KV does this on its own). */
  purge(): Promise<void>;
}

/** How long an entry is kept, in seconds; for good without it. */
export interface Keep {
  ttl?: number;
}

/** The parts of a Workers KV namespace the stores use. */
export interface KvNamespace {
  get(key: string, type: 'text'): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
  list(options: { prefix?: string; cursor?: string; limit?: number }): Promise<{ keys: { name: string }[]; list_complete: boolean; cursor?: string }>;
}

/** The parts of a D1 database the stores use. */
export interface D1Statement {
  bind(...values: (string | number | null)[]): D1Statement;
  all<T>(): Promise<{ results: T[] }>;
}
export interface D1Database {
  prepare(sql: string): D1Statement;
}

interface Backend {
  kv: KvNamespace | null;
  db: D1Database | null;
}

let backend: Backend | null = null;

/** The stores that live in the database once it is bound. */
const DATABASE_STORES = new Set(['halcyon-usage', 'halcyon-push', 'halcyon-reports']);

/** Called once per request or scheduled run by the Worker: from then on the stores live in D1 and KV. */
export function connectCloudflareStores(kv: KvNamespace | null, db: D1Database | null = null): void {
  backend = kv || db ? { kv, db } : null;
}

/** True when counters are exact and cheap (D1): a KV counter would cost one of its 1,000 daily writes each time. */
export const hasDatabase = (): boolean => Boolean(backend?.db);

const asList = (keys: string | string[]) => (typeof keys === 'string' ? [keys] : keys);

/* ---------------- In memory ---------------- */

interface MemoryEntry {
  value: unknown;
  expires: number | null;
}

const memory = new Map<string, Map<string, MemoryEntry>>();

function memoryStore(name: string): JsonStore {
  const map = memory.get(name) ?? new Map<string, MemoryEntry>();
  memory.set(name, map);
  const live = (key: string) => {
    const entry = map.get(key);
    return entry && (entry.expires === null || entry.expires > Date.now()) ? entry : undefined;
  };
  const write = (key: string, value: unknown, { ttl }: Keep = {}) => void map.set(key, { value: structuredClone(value), expires: ttl ? Date.now() + ttl * 1000 : null });
  const keys = (prefix = '') => [...map.keys()].filter((key) => key.startsWith(prefix) && live(key));
  return {
    get: async <T>(key: string) => structuredClone((live(key)?.value ?? null) as T | null),
    set: async (key, value, options) => write(key, value, options),
    setIfNew: async (key, value, options) => {
      if (live(key)) return false;
      write(key, value, options);
      return true;
    },
    bump: async (key, options) => {
      const next = (Number(live(key)?.value) || 0) + 1;
      write(key, next, options);
      return next;
    },
    setField: async (field, values) => {
      for (const [key, value] of values) {
        const entry = live(key);
        if (entry) entry.value = { ...(entry.value as object), [field]: structuredClone(value) };
      }
    },
    delete: async (gone) => {
      for (const key of asList(gone)) map.delete(key);
    },
    list: async (prefix) => keys(prefix),
    entries: async <T>(prefix?: string) => keys(prefix).map((key): [string, T] => [key, structuredClone(live(key)?.value) as T]),
    purge: async () => {
      for (const key of [...map.keys()]) if (!live(key)) map.delete(key);
    },
  };
}

/* ---------------- Workers KV ---------------- */

/** Counts made by this instance: KV has no atomic counter, so requests handled side by side are told apart here. */
const localCounts = new Map<string, number>();
/**
 * Keys this instance created in the last two minutes, with their values. KV can go on answering "not there" for up to
 * a minute after a write; without this, the first visitors of a day would each make their own salt.
 */
const justCreated = new Map<string, { value: unknown; until: number }>();
const CREATED_MS = 2 * 60_000;

const createdHere = (fullKey: string) => {
  const entry = justCreated.get(fullKey);
  return entry && entry.until > Date.now() ? entry : undefined;
};

function kvStore(name: string, kv: KvNamespace): JsonStore {
  const full = (key: string) => `${name}/${key}`;
  const put = async (key: string, value: unknown, { ttl }: Keep = {}) => {
    await kv.put(full(key), JSON.stringify(value), ttl ? { expirationTtl: Math.max(60, Math.round(ttl)) } : undefined);
  };
  const read = async <T>(key: string): Promise<T | null> => {
    const text = await kv.get(full(key), 'text');
    if (text === null) return structuredClone((createdHere(full(key))?.value ?? null) as T | null);
    try {
      return JSON.parse(text) as T;
    } catch {
      return null;
    }
  };
  const list = async (prefix = '') => {
    const keys: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await kv.list({ prefix: full(prefix), ...(cursor ? { cursor } : {}) });
      for (const k of page.keys) keys.push(k.name.slice(name.length + 1));
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
    return keys;
  };
  return {
    get: read,
    set: (key, value, options) => {
      justCreated.delete(full(key));
      return put(key, value, options);
    },
    // KV has no atomic create: two instances may both think they were first, and the later write stays.
    setIfNew: async (key, value, options) => {
      if ((await kv.get(full(key), 'text')) !== null || createdHere(full(key))) return false;
      if (justCreated.size > 5000) justCreated.clear();
      justCreated.set(full(key), { value: structuredClone(value), until: Date.now() + CREATED_MS });
      try {
        await put(key, value, options);
      } catch (error) {
        justCreated.delete(full(key));
        throw error;
      }
      return true;
    },
    bump: async (key, options) => {
      const here = (localCounts.get(full(key)) ?? 0) + 1;
      if (localCounts.size > 5000) localCounts.clear();
      localCounts.set(full(key), here);
      const next = Math.max(here, (Number(await read<number>(key)) || 0) + 1);
      await put(key, next, options);
      return next;
    },
    setField: async (field, values) => {
      for (const [key, value] of values) {
        const current = await read<object>(key);
        if (current) await put(key, { ...current, [field]: value });
      }
    },
    delete: async (keys) => {
      for (const key of asList(keys)) {
        justCreated.delete(full(key));
        await kv.delete(full(key));
      }
    },
    list,
    entries: async <T>(prefix?: string) => {
      const keys = await list(prefix);
      const found: [string, T][] = [];
      for (let i = 0; i < keys.length; i += 25) {
        const values = await Promise.all(keys.slice(i, i + 25).map(async (key) => [key, await read<T>(key)] as const));
        for (const [key, value] of values) if (value !== null) found.push([key, value]);
      }
      return found;
    },
    purge: async () => undefined,
  };
}

/* ---------------- D1 ---------------- */

const CREATE_TABLE =
  'CREATE TABLE IF NOT EXISTS kv (store TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, expires INTEGER, PRIMARY KEY (store, key)) WITHOUT ROWID';

/** Runs one statement; a new, empty database gets its table on the first one. */
async function query<T>(db: D1Database, sql: string, ...values: (string | number | null)[]): Promise<T[]> {
  const run = async () => (await db.prepare(sql).bind(...values).all<T>()).results;
  try {
    return await run();
  } catch (error) {
    if (!/no such table/i.test(String(error))) throw error;
    await db.prepare(CREATE_TABLE).all();
    return run();
  }
}

const nowSec = () => Math.floor(Date.now() / 1000);

/**
 * Every call is one query, however many entries it touches: the Free plan
 * allows 50 queries per request or scheduled run and 100,000 written rows a
 * day, and a write that changes nothing costs none of them.
 */
function d1Store(name: string, db: D1Database): JsonStore {
  const until = ({ ttl }: Keep = {}) => (ttl ? nowSec() + Math.round(ttl) : null);
  /** Every key that starts with the prefix, as a range the primary key can answer. */
  const range = (prefix = ''): [string, string] => [prefix, prefix ? prefix.slice(0, -1) + String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1) : '\uffff'];
  const parse = <T>(text: string): T | null => {
    try {
      return JSON.parse(text) as T;
    } catch {
      return null;
    }
  };
  return {
    get: async <T>(key: string) => {
      const [row] = await query<{ value: string }>(db, 'SELECT value FROM kv WHERE store = ?1 AND key = ?2 AND (expires IS NULL OR expires > ?3)', name, key, nowSec());
      return row ? parse<T>(row.value) : null;
    },
    set: async (key, value, options) => {
      await query(
        db,
        'INSERT INTO kv (store, key, value, expires) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (store, key) DO UPDATE SET value = excluded.value, expires = excluded.expires WHERE kv.value IS NOT excluded.value',
        name,
        key,
        JSON.stringify(value),
        until(options),
      );
    },
    setIfNew: async (key, value, options) => {
      const created = await query(
        db,
        'INSERT INTO kv (store, key, value, expires) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (store, key) DO UPDATE SET value = excluded.value, expires = excluded.expires WHERE kv.expires <= ?5 RETURNING key',
        name,
        key,
        JSON.stringify(value),
        until(options),
        nowSec(),
      );
      return created.length === 1;
    },
    bump: async (key, options) => {
      const [row] = await query<{ value: string }>(
        db,
        "INSERT INTO kv (store, key, value, expires) VALUES (?1, ?2, '1', ?3) ON CONFLICT (store, key) DO UPDATE SET value = CASE WHEN kv.expires <= ?4 THEN 1 ELSE CAST(kv.value AS INTEGER) + 1 END, expires = excluded.expires RETURNING value",
        name,
        key,
        until(options),
        nowSec(),
      );
      if (!row) throw new Error('the count was not saved');
      return Number(row.value);
    },
    setField: async (field, values) => {
      if (!values.length) return;
      // The last condition lets the primary key find the rows, instead of reading the whole store.
      await query(
        db,
        "UPDATE kv SET value = json_set(kv.value, ?2, json(change.value)) FROM (SELECT value ->> '$[0]' AS key, value -> '$[1]' AS value FROM json_each(?3)) AS change WHERE kv.store = ?1 AND kv.key = change.key AND kv.key IN (SELECT value ->> '$[0]' FROM json_each(?3))",
        name,
        `$.${field}`,
        JSON.stringify(values),
      );
    },
    delete: async (keys) => {
      const gone = asList(keys);
      if (gone.length) await query(db, 'DELETE FROM kv WHERE store = ?1 AND key IN (SELECT value FROM json_each(?2))', name, JSON.stringify(gone));
    },
    list: async (prefix) => {
      const rows = await query<{ key: string }>(db, 'SELECT key FROM kv WHERE store = ?1 AND key >= ?2 AND key < ?3 AND (expires IS NULL OR expires > ?4) ORDER BY key', name, ...range(prefix), nowSec());
      return rows.map((row) => row.key);
    },
    entries: async <T>(prefix?: string) => {
      const rows = await query<{ key: string; value: string }>(
        db,
        'SELECT key, value FROM kv WHERE store = ?1 AND key >= ?2 AND key < ?3 AND (expires IS NULL OR expires > ?4) ORDER BY key',
        name,
        ...range(prefix),
        nowSec(),
      );
      return rows.flatMap((row): [string, T][] => {
        const value = parse<T>(row.value);
        return value === null ? [] : [[row.key, value]];
      });
    },
    purge: async () => {
      await query(db, 'DELETE FROM kv WHERE store = ?1 AND key IN (SELECT key FROM kv WHERE store = ?1 AND expires <= ?2 LIMIT 20000)', name, nowSec());
    },
  };
}

/* ---------------- Opening a store ---------------- */

/** Opens a named store. `consistency` is accepted for older callers; KV is always eventually consistent. */
export function jsonStore(name: string, _options: { consistency?: 'strong' | 'eventual' } = {}): JsonStore {
  if (backend?.db && DATABASE_STORES.has(name)) return d1Store(name, backend.db);
  return backend?.kv ? kvStore(name, backend.kv) : memoryStore(name);
}

/** The Workers KV copy of a store that now lives in the database; null when there is none. */
export function oldKvStore(name: string): JsonStore | null {
  return backend?.db && backend.kv && DATABASE_STORES.has(name) ? kvStore(name, backend.kv) : null;
}

/** When a store's entries were copied out of Workers KV (milliseconds). */
export const COPIED_KEY = 'copied-from-kv';
const copied = new Set<string>();

/**
 * Copies a store's entries from Workers KV into the database, once; entries the
 * database already has are left alone. A long list takes several scheduled runs.
 */
export async function copyFromKv(name: string, prefix: string, max = 400): Promise<void> {
  const old = oldKvStore(name);
  if (!old || !backend?.db || copied.has(name)) return;
  const store = jsonStore(name);
  if ((await store.get(COPIED_KEY)) === null) {
    const have = new Set(await store.list(prefix));
    const missing = (await old.list(prefix)).filter((key) => !have.has(key));
    const rows: [string, unknown][] = [];
    for (let i = 0; i < Math.min(max, missing.length); i += 25) {
      const values = await Promise.all(missing.slice(i, Math.min(max, i + 25)).map(async (key) => [key, await old.get(key)] as [string, unknown]));
      rows.push(...values.filter(([, value]) => value !== null));
    }
    if (rows.length) {
      await query(
        backend.db,
        "INSERT INTO kv (store, key, value) SELECT ?1, value ->> '$[0]', value -> '$[1]' FROM json_each(?2) WHERE true ON CONFLICT (store, key) DO NOTHING",
        name,
        JSON.stringify(rows),
      );
    }
    if (missing.length > max) return;
    await store.set(COPIED_KEY, Date.now());
  }
  copied.add(name);
}

/** Test hook: forget every in-memory store and any Cloudflare backend. */
export function resetMemoryStores(): void {
  memory.clear();
  localCounts.clear();
  justCreated.clear();
  copied.clear();
  backend = null;
}
