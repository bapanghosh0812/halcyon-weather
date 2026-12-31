/* eslint-disable no-console -- a measuring script, run by hand. */
// How often the place search finds a misspelled name, measured on random villages and towns of India.
//
//   node --experimental-strip-types scripts/search-proof.mts [villages] [towns]
//
// Each name gets one or two realistic mistakes and is searched by someone 5 to 150 km away.
import { performance } from 'node:perf_hooks';
import { findFiles, indianPlaces, allPlaces, type SourcePlace } from '../dev/find-files.ts';
import { candidates, findPlaces, forgetFiles, rank, readQuery, type Found } from '../src/core/search/find.ts';
import { kmBetween } from '../src/core/search/km.ts';
import { readFile, type FindFile, type Group } from '../src/core/search/match.ts';
import { plain } from '../src/core/search/sound.ts';

let seed = 7;
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;

const files = findFiles();
const cache = new Map<string, FindFile>();
const load = async (name: string) => {
  let file = cache.get(name);
  if (!file) cache.set(name, (file = JSON.parse(files.get(name)!) as FindFile));
  return file;
};

const SOUNDS: [RegExp, string][] = [
  [/aa/, 'a'], [/a/, 'aa'], [/u/, 'oo'], [/oo/, 'u'], [/i/, 'ee'], [/ee/, 'i'], [/sh/, 's'], [/s(?!h)/, 'sh'], [/bh/, 'b'], [/b(?!h)/, 'v'], [/v/, 'b'], [/ph/, 'f'],
  [/dh/, 'd'], [/d(?!h)/, 'dh'], [/th/, 't'], [/t(?!h)/, 'th'], [/kh/, 'k'], [/k(?!h)/, 'c'], [/j/, 'z'], [/pur$/, 'poor'], [/pur$/, 'pore'], [/a(?=.)/, 'o'], [/o/, 'a'], [/i$/, 'y'], [/ch(?!h)/, 'chh'], [/chh/, 'ch'],
];

function mistake(word: string): string {
  for (;;) {
    const kind = Math.floor(random() * 4);
    let out = word;
    if (kind === 0) {
      const usable = SOUNDS.filter(([from]) => from.test(word));
      if (usable.length) out = word.replace(...pick(usable));
    } else {
      const at = Math.floor(random() * word.length);
      if (kind === 1 && /[aeiou]/.test(word[at]!)) out = word.slice(0, at) + word.slice(at + 1);
      if (kind === 2 && at < word.length - 1) out = word.slice(0, at) + word[at + 1] + word[at] + word.slice(at + 2);
      if (kind === 3) out = word.slice(0, at) + word[at] + word.slice(at);
    }
    if (out !== word) return out;
  }
}

/** A spot 5–150 km away in any direction. */
function away(p: SourcePlace) {
  const km = 5 + random() * 145;
  const bearing = random() * 2 * Math.PI;
  return { latitude: p.latitude + (km / 111) * Math.cos(bearing), longitude: p.longitude + (km / (111 * Math.cos((p.latitude * Math.PI) / 180))) * Math.sin(bearing) };
}

const isTarget = (f: Found, p: SourcePlace) => kmBetween(f.spot, p) < 6 && plain(f.spot.name).replace(/ /g, '') === plain(p.name).replace(/ /g, '');

const sample = <T,>(list: T[], n: number) => Array.from({ length: n }, () => pick(list));
const longEnough = (p: SourcePlace) => plain(p.name).replace(/ /g, '').length >= 4;
const villages = sample(indianPlaces().filter(longEnough), Number(process.argv[2] ?? 3000));
const towns = sample(allPlaces().filter((p) => p.city && p.cc === 'IN' && longEnough(p)), Number(process.argv[3] ?? 1000));

const times: number[] = [];
for (const [label, group] of [['villages', villages], ['towns', towns]] as const) {
  for (const mistakes of [0, 1, 2]) {
    let named = 0, one = 0, three = 0, five = 0, nearest = 0, nearestFirst = 0;
    for (const place of group) {
      let typed = plain(place.name).replace(/ /g, '');
      for (let i = 0; i < mistakes; i++) typed = mistake(typed);
      const near = away(place);
      const found = await findPlaces(typed, { near, country: 'IN', load });
      const at = found.findIndex((f) => isTarget(f, place));
      const right = found.findIndex((f) => plain(f.spot.name).replace(/ /g, '') === plain(place.name).replace(/ /g, ''));
      if (right >= 0 && right < 5) named++;
      else if (process.env.SHOW && random() < 0.15) console.log('  miss', place.name, typed, found.slice(0, 3).map((f) => f.spot.name + ' ' + f.cost.toFixed(1) + ' ' + Math.round(f.km!)).join(' | '));
      if (at === 0) one++;
      if (at >= 0 && at < 3) three++;
      if (at >= 0 && at < 5) five++;
      // Correct spelling: was it first whenever no place of the same name is nearer?
      if (mistakes === 0) {
        const same = found.filter((f) => f.cost === 0 && plain(f.spot.name).replace(/ /g, '') === typed);
        const mine = kmBetween(near, place);
        if (same.every((f) => (f.km ?? 0) >= mine - 0.5)) {
          nearest++;
          if (at === 0) nearestFirst++;
          else if (process.env.SHOW && random() < 0.3) console.log('  second', typed, Math.round(mine), found.slice(0, 3).map((f) => f.spot.name + ' ' + f.cost.toFixed(1) + ' ' + Math.round(f.km!) + ' s' + f.spot.size + ' ' + f.score.toFixed(1)).join(' | '));
        }
      }
    }
    const share = (n: number, of = group.length) => `${((100 * n) / of).toFixed(1)}%`;
    console.log(`${label}, ${mistakes} mistakes: first ${share(one)}, first three ${share(three)}, first five ${share(five)}, the name among the five ${share(named)}${mistakes ? '' : `; correct and nearest → first ${share(nearestFirst, nearest)} of ${nearest}`}`);
  }
}

// Ranking time alone, with the files already read (the heaviest case: every file of one search).
for (const place of villages.slice(0, 200)) {
  const typed = mistake(plain(place.name).replace(/ /g, ''));
  const groups: Group[] = [];
  await findPlaces(typed, { near: place, country: 'IN', load: async (n) => {
    const file = await load(n);
    for (const g of readFile(file)) groups.push(g);
    return file;
  } });
  const wanted = readQuery(typed);
  rank(candidates(groups, wanted), wanted, place, 'IN');
  const t = performance.now();
  rank(candidates(groups, wanted), wanted, place, 'IN');
  times.push(performance.now() - t);
  forgetFiles();
}
times.sort((a, b) => a - b);
console.log(`ranking ms: median ${times[100]!.toFixed(1)}, 95th ${times[190]!.toFixed(1)}`);

const HAND = ['Durgapr', 'Durgapoor', 'Memri', 'Memary', 'Bardhman', 'Burdwan', 'Satgachia', 'Satgachhiya', 'Kaksha', 'Panagad', 'Amrargad', 'Amrar gar', 'Jilmili', 'Bolpoor', 'Shantiniketan', 'Santiniketon', 'Asansole', 'Ranigunj', 'Bankuda', 'Purulya', 'দুর্গাপুর', 'মেমারি', 'दुर्गापुर', 'बर्धमान', 'Mumbay', 'Banglore', 'Dilli', 'Lucknau', 'Lodon', 'Nuyork', 'Tokio', 'newtown', 'memari wb', 'دورغابور', 'துர்காபூர்', 'mem', 'dur', 'qzxqzx'];
for (const query of HAND) {
  const found = await findPlaces(query, { near: { latitude: 23.55, longitude: 87.32 }, country: 'IN', load });
  console.log(query.padEnd(16), found.slice(0, 3).map((f) => `${f.spot.name} (${f.spot.area[0] || f.spot.area[1]}, ${f.spot.area[2]}, ${Math.round(f.km!)}km${f.sure ? ', sure' : ''})`).join(' | ') || '— nothing');
}
