/** How far one spelling is from another, and reading the /find files. */
import { plain, sound } from './sound.ts';

const VOWELS = 'aeiou';
/** Letters that are easily heard or typed for one another. */
const ALIKE = new Set('gk kg dt td bp pb rd dr rl lr nm mn sj js cs sc cj jc fp pf bv vb ck kc'.split(' '));

/** Bengali's ড় is written r by some and d by others. */
const NEAR = new Set(['rd', 'dr']);
const skip = (c: string) => (VOWELS.includes(c) ? 0.25 : c === 'h' || c === 'y' ? 0.3 : c === 'n' ? 0.75 : 1); // the nasal before a consonant is often left out
function swapOne(a: string, b: string): number {
  if (a === b) return 0;
  const va = VOWELS.includes(a) || a === 'y';
  const vb = VOWELS.includes(b) || b === 'y';
  if (va && vb) return 0.25;
  return NEAR.has(a + b) ? 0.35 : ALIKE.has(a + b) ? 0.5 : 1;
}

let rows = [new Float64Array(64), new Float64Array(64), new Float64Array(64)];

/**
 * Weighted Damerau distance from what was typed to a name: vowels are cheap, consonants dear,
 * the first letter dearest. A name that goes on after what was typed costs a little, so typing
 * finds names before they are finished. Gives Infinity as soon as it cannot stay under `limit`.
 */
export function distance(typed: string, name: string, limit: number, prefix = true): number {
  const m = typed.length;
  const n = name.length;
  if (typed === name) return 0;
  if (n + 1 > rows[0]!.length) rows = [new Float64Array(n + 8), new Float64Array(n + 8), new Float64Array(n + 8)];
  let [two, one, row] = rows as [Float64Array, Float64Array, Float64Array];
  one[0] = 0;
  for (let j = 1; j <= n; j++) one[j] = one[j - 1]! + skip(name[j - 1]!) * (j === 1 ? 1.4 : 1);
  for (let i = 1; i <= m; i++) {
    const a = typed[i - 1]!;
    row[0] = one[0]! + skip(a) * (i === 1 ? 1.4 : 1);
    let best = row[0]!;
    for (let j = 1; j <= n; j++) {
      const b = name[j - 1]!;
      const first = i === 1 || j === 1 ? 1.4 : 1;
      let cost = Math.min(one[j - 1]! + swapOne(a, b) * first, one[j]! + skip(a) * first, row[j - 1]! + skip(b) * first);
      if (i > 1 && j > 1 && a !== b && a === name[j - 2] && typed[i - 2] === b) cost = Math.min(cost, two[j - 2]! + 0.6);
      row[j] = cost;
      if (cost < best) best = cost;
    }
    if (best > limit) return Infinity;
    [two, one, row] = [one, row, two];
  }
  let found = one[n]!;
  if (prefix && m >= 2) for (let j = Math.max(1, m - 2); j < n; j++) found = Math.min(found, one[j]! + 0.2 + 0.04 * (n - j));
  return found <= limit ? found : Infinity;
}

/** How much spelling a name of this length may be wrong before nothing is offered. */
export const allowed = (length: number): number => (length <= 3 ? 0.6 : length === 4 ? 1.1 : length === 5 ? 1.6 : length <= 8 ? 2.1 : 2.8);

export interface Spot {
  name: string;
  /** District (or ''), state (or ''), country code. */
  area: readonly [string, string, string];
  latitude: number;
  longitude: number;
  /** 0 a village of unknown size … 7 a city of millions. */
  size: number;
  /** The town's page address, for its name in other languages. */
  slug?: string | undefined;
  /** Filled in when first needed. */
  spelt?: string;
  heard?: string;
}

export interface FindFile {
  a: [string, string, string][];
  /** "#key" lines, each followed by the places whose consonants are that key. */
  p: string;
}

/** Places that share their consonants; read line by line only when the consonants could be the ones meant. */
export interface Group {
  key: string;
  text: string;
  areas: FindFile['a'];
  spots?: Spot[];
}

export const readFile = (file: FindFile): Group[] =>
  file.p
    ? file.p
        .slice(1)
        .split('\n#')
        .map((text) => ({ key: text.slice(0, text.indexOf('\n')), text, areas: file.a }))
    : [];

export function spotsIn(group: Group): Spot[] {
  if (!group.spots) {
    group.spots = [];
    for (const line of group.text.split('\n').slice(1)) {
      const [name, area, lat, lon, size, slug] = line.split('|');
      const at = name && group.areas[Number(area)];
      if (at) group.spots.push({ name, area: at, latitude: parseInt(lat!, 36) / 500 - 90, longitude: parseInt(lon!, 36) / 500 - 180, size: Number(size), slug });
    }
  }
  return group.spots;
}

/** Most names are plain Latin letters already; the rest take the long way. */
const spell = (name: string) => (/^[A-Za-z ]+$/.test(name) ? name.replace(/ /g, '').toLowerCase() : plain(name).replace(/ /g, ''));

export const speltOf = (spot: Spot): string => (spot.spelt ??= spell(spot.name));
export const heardOf = (spot: Spot): string => (spot.heard ??= sound(speltOf(spot)));
