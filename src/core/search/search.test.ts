import { beforeEach, describe, expect, it } from 'vitest';
import { findPlaces, forgetFiles, readQuery } from './find.ts';
import type { FindFile } from './match.ts';
import { filesOfPlace, keyLetters, plain, readable, skeleton, sound } from './sound.ts';

const heard = (name: string) => sound(plain(name));

/** The files a build would write for a handful of places. */
function files(places: [string, string, number, number, number][]) {
  const drafts = new Map<string, Map<string, string[]>>();
  const areas = places.map(([, district]) => [district, 'West Bengal', 'IN'] as [string, string, string]);
  places.forEach(([name, , lat, lon, size], i) => {
    const code = (v: number) => Math.round(v * 500).toString(36);
    for (const file of [...filesOfPlace(heard(name), size), ...(size >= 4 ? ['top'] : [])]) {
      const groups = drafts.get(file) ?? new Map<string, string[]>();
      drafts.set(file, groups);
      const key = keyLetters(heard(name));
      groups.set(key, [...(groups.get(key) ?? []), `${name}|${i}|${code(lat + 90)}|${code(lon + 180)}|${size}`]);
    }
  });
  return async (file: string): Promise<FindFile> => ({ a: areas, p: [...(drafts.get(file) ?? [])].map(([key, lines]) => `#${key}\n${lines.join('\n')}`).join('\n') });
}

const load = files([
  ['Durgapur', 'Paschim Bardhaman', 23.52, 87.31, 5],
  ['Durgapur', 'Murshidabad', 24.3, 87.9, 0],
  ['Memari', 'Purba Bardhaman', 23.17, 88.1, 3],
  ['Memri', 'Kasganj', 27.8, 78.6, 0],
  ['Jhilimili', 'Bankura', 22.8, 86.6, 0],
  ['Bardhaman', 'Purba Bardhaman', 23.23, 87.86, 5],
  ['Panagarh', 'Paschim Bardhaman', 23.45, 87.43, 2],
  ['Mumbai', 'Maharashtra', 19.07, 72.88, 7],
]);
const near = { latitude: 23.55, longitude: 87.32 };
const first = async (query: string) => (await findPlaces(query, { near, country: 'IN', load }))[0];

describe('how a name sounds', () => {
  it('reads Indian scripts and Arabic letters', () => {
    expect(heard('दुर्गापुर')).toBe(heard('Durgapur'));
    expect(heard('দুর্গাপুর')).toBe(heard('Durgapoor'));
    expect(skeleton(heard('دورغابور'))).toBe('drgbr');
    expect(readable('Москва')).toBe(false);
  });

  it('writes one spelling for one sound', () => {
    expect(heard('Santiniketon')).toContain('santinik');
    expect(skeleton(heard('Satgachhiya'))).toBe(skeleton(heard('Satgachia')));
  });

  it('drops the words around a name', () => {
    expect(readQuery('Memari village, West Bengal')[0]!.spelt).toBe('memari');
    expect(readQuery('memari wb')[0]!.within).toBe('West Bengal');
  });
});

describe('finding places', () => {
  beforeEach(forgetFiles);

  it.each([
    ['Durgapr', 'Durgapur'],
    ['दुर्गापुर', 'Durgapur'],
    ['துர்காபூர்', 'Durgapur'],
    ['Memri', 'Memari'],
    ['mem', 'Memari'],
    ['Jilmili', 'Jhilimili'],
    ['Bardhman', 'Bardhaman'],
    ['Burdwan', 'Bardhaman'],
    ['Panagad', 'Panagarh'],
    ['Mumbay', 'Mumbai'],
    ['Drugapur', 'Durgapur'],
    ['Jhilmili', 'Jhilimili'],
  ])('%s is understood as %s', async (typed, meant) => {
    expect((await first(typed))?.spot.name).toBe(meant);
  });

  it('puts the near one of two namesakes first', async () => {
    expect((await first('Durgapur'))?.spot.area[0]).toBe('Paschim Bardhaman');
  });

  it('offers nothing for a wild guess', async () => {
    expect(await findPlaces('qzxqzx', { near, load })).toEqual([]);
  });

  it('says so when no file can be read', async () => {
    await expect(findPlaces('Memari', { load: () => Promise.reject(new Error('offline')) })).rejects.toThrow();
  });
});
