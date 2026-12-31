import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectCloudflareStores, COPIED_KEY, copyFromKv, hasDatabase, jsonStore, oldKvStore, resetMemoryStores } from './blobs.ts';
import { fakeD1, fakeKv } from './fakes.ts';

beforeEach(() => resetMemoryStores());
afterEach(() => {
  vi.useRealTimers();
  resetMemoryStores();
});

const NAME = 'halcyon-usage';

describe.each([
  ['memory', () => undefined],
  ['Workers KV', () => connectCloudflareStores(fakeKv())],
  ['D1', () => connectCloudflareStores(null, fakeD1())],
])('a store in %s', (_where, connect) => {
  beforeEach(() => connect());

  it('reads, writes, lists and deletes', async () => {
    const store = jsonStore(NAME);
    expect(await store.get('day/1')).toBeNull();
    await store.set('day/1', { n: 1, text: 'কলকাতা “quoted” \u2066' });
    await store.set('day/2', 'plain text');
    await store.set('dayz', 3);
    expect(await store.get('day/1')).toEqual({ n: 1, text: 'কলকাতা “quoted” \u2066' });
    expect((await store.list('day/')).sort()).toEqual(['day/1', 'day/2']);
    expect((await store.list()).sort()).toEqual(['day/1', 'day/2', 'dayz']);
    expect(Object.fromEntries(await store.entries('day/'))).toEqual({ 'day/1': { n: 1, text: 'কলকাতা “quoted” \u2066' }, 'day/2': 'plain text' });
    await store.delete(['day/1', 'day/2', 'day/never']);
    await store.delete('dayz');
    expect(await store.list()).toEqual([]);
  });

  it('creates a key once and counts exactly, also side by side', async () => {
    const store = jsonStore(NAME);
    expect(await store.setIfNew('a', 'first')).toBe(true);
    expect(await store.setIfNew('a', 'second')).toBe(false);
    expect(await store.get('a')).toBe('first');
    const counts = await Promise.all(Array.from({ length: 20 }, () => store.bump('count')));
    expect([...counts].sort((x, y) => x - y)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it('changes one field of entries that still exist, and nothing else', async () => {
    const store = jsonStore(NAME);
    await store.set('sub/a', { place: 'Kolkata', state: { day: 'x', lastSent: { rain: 1 } } });
    await store.set('sub/b', { place: 'Pune', state: null });
    await store.setField('state', [
      ['sub/a', { day: 'y', lastSent: {} }],
      ['sub/b', 'text'],
      ['sub/gone', { day: 'y' }],
    ]);
    expect(await store.get('sub/a')).toEqual({ place: 'Kolkata', state: { day: 'y', lastSent: {} } });
    expect(await store.get('sub/b')).toEqual({ place: 'Pune', state: 'text' });
    expect(await store.get('sub/gone')).toBeNull();
  });
});

describe('entries with a time limit', () => {
  it.each([
    ['memory', null],
    ['D1', fakeD1],
  ])('are forgotten in %s', async (_where, make) => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 1), toFake: ['Date'] });
    if (make) connectCloudflareStores(null, make());
    const store = jsonStore(NAME);
    await store.set('short', 1, { ttl: 60 });
    await store.set('long', 1, { ttl: 6000 });
    await store.set('always', 1);
    await store.bump('count', { ttl: 60 });
    await store.bump('count', { ttl: 60 });
    vi.setSystemTime(Date.UTC(2026, 11, 1, 0, 2));
    expect(await store.get('short')).toBeNull();
    expect((await store.list()).sort()).toEqual(['always', 'long']);
    expect(await store.entries('short')).toEqual([]);
    expect(await store.bump('count', { ttl: 60 })).toBe(1);
    expect(await store.setIfNew('short', 2)).toBe(true);
    expect(await store.get('short')).toBe(2);
    vi.setSystemTime(Date.UTC(2026, 11, 2));
    await store.purge();
    expect((await store.list()).sort()).toEqual(['always', 'short']);
  });

  it('are handed to Workers KV, which deletes them itself', async () => {
    const kv = fakeKv();
    connectCloudflareStores(kv);
    await jsonStore(NAME).set('a', 1, { ttl: 3600 });
    await jsonStore(NAME).set('b', 1);
    expect([kv.ttl.get(`${NAME}/a`), kv.ttl.get(`${NAME}/b`)]).toEqual([3600, undefined]);
  });
});

describe('Workers KV right after a write', () => {
  it('knows its own new keys while KV still answers "not there"', async () => {
    const kv = fakeKv();
    connectCloudflareStores({ ...kv, get: async () => null });
    const store = jsonStore(NAME);
    const made = await Promise.all(['one', 'two', 'three'].map((value) => store.setIfNew('salt/x', value)));
    expect(made).toEqual([true, false, false]);
    expect(await store.get('salt/x')).toBe('one');
    expect(kv.ops.put).toBe(1);
    await store.delete('salt/x');
    expect(await store.get('salt/x')).toBeNull();
  });
});

describe('the database', () => {
  it('holds only the stores that are written often', async () => {
    const kv = fakeKv();
    const db = fakeD1();
    connectCloudflareStores(kv, db);
    expect(hasDatabase()).toBe(true);
    await jsonStore('halcyon-push').set('sub/a', 1);
    await jsonStore('halcyon-cache').set('cpcb-stations', 1);
    expect([...kv.data.keys()]).toEqual(['halcyon-cache/cpcb-stations']);
    expect(db.rows('halcyon-push').map((r) => r.key)).toEqual(['sub/a']);
    connectCloudflareStores(kv);
    expect(hasDatabase()).toBe(false);
  });

  it('creates its table on first use, then needs one query per call however many entries there are', async () => {
    const db = fakeD1();
    connectCloudflareStores(null, db);
    const store = jsonStore('halcyon-push');
    expect(await store.list()).toEqual([]);
    expect(db.queries.filter((q) => q.startsWith('CREATE TABLE'))).toHaveLength(1);
    for (let i = 0; i < 300; i++) await store.set(`sub/${i}`, { state: 0 });
    db.queries.length = 0;
    const all = await store.entries<{ state: number }>('sub/');
    await store.setField('state', all.map(([key]) => [key, 1]));
    await store.delete(all.slice(0, 200).map(([key]) => key));
    expect(db.queries).toHaveLength(3);
    expect(await store.entries('sub/')).toHaveLength(100);
    // Nothing to do asks nothing.
    db.queries.length = 0;
    await store.setField('state', []);
    await store.delete([]);
    expect(db.queries).toHaveLength(0);
  });

  it('writes no row when nothing changes', async () => {
    const db = fakeD1();
    connectCloudflareStores(null, db);
    const store = jsonStore('halcyon-push');
    await store.set('a', { n: 1 });
    await store.setIfNew('b', 1);
    const before = db.written();
    await store.set('a', { n: 1 });
    await store.setIfNew('b', 2);
    await store.delete('never');
    expect(db.written()).toBe(before);
  });

  it('passes on errors other than the missing table', async () => {
    connectCloudflareStores(null, {
      prepare: () => ({
        bind() {
          return this;
        },
        all: async () => {
          throw new Error('D1_ERROR: daily row write limit');
        },
      }),
    });
    await expect(jsonStore(NAME).bump('a')).rejects.toThrow('row write limit');
  });
});

describe('moving subscriptions out of Workers KV', () => {
  it('copies them once, in several runs when there are many, and never brings back a deleted one', async () => {
    const kv = fakeKv();
    connectCloudflareStores(kv);
    for (let i = 0; i < 5; i++) await jsonStore('halcyon-push').set(`sub/${i}`, { place: i });
    const db = fakeD1();
    connectCloudflareStores(kv, db);
    const store = jsonStore('halcyon-push');
    await store.set('sub/0', { place: 'newer' });

    await copyFromKv('halcyon-push', 'sub/', 3);
    expect(await store.list('sub/')).toHaveLength(4);
    expect(await store.get(COPIED_KEY)).toBeNull();
    await copyFromKv('halcyon-push', 'sub/', 3);
    expect(Object.fromEntries(await store.entries('sub/'))).toEqual({ 'sub/0': { place: 'newer' }, 'sub/1': { place: 1 }, 'sub/2': { place: 2 }, 'sub/3': { place: 3 }, 'sub/4': { place: 4 } });
    expect(await store.get(COPIED_KEY)).toEqual(expect.any(Number));

    await store.delete('sub/4');
    const lists = kv.ops.list;
    await copyFromKv('halcyon-push', 'sub/', 3);
    expect(await store.get('sub/4')).toBeNull();
    expect(kv.ops.list).toBe(lists);
  });

  it('has nothing to do without a database', async () => {
    connectCloudflareStores(fakeKv());
    await copyFromKv('halcyon-push', 'sub/');
    expect(oldKvStore('halcyon-push')).toBeNull();
    expect(await jsonStore('halcyon-push').list()).toEqual([]);
  });
});
