import { DatabaseSync } from 'node:sqlite';
import type { D1Database, D1Statement, KvNamespace } from './blobs.ts';

/** Stand-ins for Cloudflare's storage, for tests only. They count what the Free plan counts. */

export interface FakeKv extends KvNamespace {
  data: Map<string, string>;
  ttl: Map<string, number | undefined>;
  ops: { get: number; put: number; delete: number; list: number };
}

/** Workers KV in memory, with the same list() paging. */
export function fakeKv(): FakeKv {
  const data = new Map<string, string>();
  const ttl = new Map<string, number | undefined>();
  const ops = { get: 0, put: 0, delete: 0, list: 0 };
  return {
    data,
    ttl,
    ops,
    get: async (key) => {
      ops.get += 1;
      return data.get(key) ?? null;
    },
    put: async (key, value, options) => {
      ops.put += 1;
      data.set(key, value);
      ttl.set(key, options?.expirationTtl);
    },
    delete: async (key) => {
      ops.delete += 1;
      data.delete(key);
    },
    list: async ({ prefix = '', cursor, limit = 2 }) => {
      ops.list += 1;
      const keys = [...data.keys()].filter((k) => k.startsWith(prefix)).sort();
      const start = cursor ? Number(cursor) : 0;
      const page = keys.slice(start, start + limit);
      const done = start + limit >= keys.length;
      return { keys: page.map((name) => ({ name })), list_complete: done, ...(done ? {} : { cursor: String(start + limit) }) };
    },
  };
}

export interface FakeD1 extends D1Database {
  /** Every statement run, in order. */
  queries: string[];
  /** Rows written so far. */
  written(): number;
  rows(store: string): { key: string; value: string; expires: number | null }[];
}

/** A real SQLite database (D1 is SQLite), without any table at first. */
export function fakeD1(): FakeD1 {
  const db = new DatabaseSync(':memory:');
  const queries: string[] = [];
  const statement = (sql: string, values: (string | number | null)[]): D1Statement => ({
    bind: (...next) => statement(sql, next),
    all: async <T>() => {
      queries.push(sql);
      return { results: db.prepare(sql).all(...values) as T[] };
    },
  });
  return {
    queries,
    prepare: (sql) => statement(sql, []),
    written: () => (db.prepare('SELECT total_changes() AS n').get() as { n: number }).n,
    rows: (store) => db.prepare('SELECT key, value, expires FROM kv WHERE store = ? ORDER BY key').all(store) as unknown as { key: string; value: string; expires: number | null }[],
  };
}
