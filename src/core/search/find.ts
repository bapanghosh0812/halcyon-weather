/**
 * Place search that understands a name however it is spelled: what was typed is read by sound,
 * looked up in a few small static files (/find/…) and ranked by likeness, distance and size.
 */
import { kmBetween, type Position } from './km.ts';
import { allowed, distance, heardOf, readFile, speltOf, spotsIn, type FindFile, type Group, type Spot } from './match.ts';
import { filesForQuery, keyLetters, plain, readable, sound } from './sound.ts';

export interface FindOptions {
  near?: Position | undefined;
  /** The person's country code. */
  country?: string | undefined;
  /** Reads /find/<file>.json; may fail when offline. */
  load: (file: string) => Promise<FindFile>;
}

export interface Found {
  spot: Spot;
  /** 0 for exactly this spelling. */
  cost: number;
  km: number | null;
  score: number;
  /** Close and unambiguous enough to answer a question with. */
  sure: boolean;
}

/** Old and new names that sound nothing alike. */
const ALIASES: string[][] = [
  ['kolkata', 'calcutta'], ['mumbai', 'bombay'], ['chennai', 'madras'], ['bardhaman', 'barddhaman', 'burdwan', 'bardwan'], ['bengaluru', 'bangalore'], ['gurugram', 'gurgaon'],
  ['prayagraj', 'allahabad'], ['varanasi', 'banaras', 'benares'], ['thiruvananthapuram', 'trivandrum'], ['kochi', 'cochin'], ['mysuru', 'mysore'], ['pune', 'poona'],
  ['vadodara', 'baroda'], ['kanpur', 'cawnpore'], ['dhaka', 'dacca'], ['beijing', 'peking'], ['visakhapatnam', 'vizag'], ['kozhikode', 'calicut'], ['mangaluru', 'mangalore'],
  ['hugli', 'hooghly'], ['medinipur', 'midnapore'], ['haora', 'howrah'], ['yangon', 'rangoon'], ['shimla', 'simla'], ['puducherry', 'pondicherry'], ['chuchura', 'chinsurah'],
];
/** Words people add around a name. */
const NOISE = new Set(['village', 'vill', 'gram', 'graam', 'gaon', 'gav', 'near', 'post', 'district', 'dist', 'thana', 'mein', 'me', 'ka', 'ki', 'gramo', 'gramam']);
/** States as people shorten or add them; they narrow the answer and are not part of the name. */
const STATES: Record<string, string> = {
  wb: 'West Bengal', 'west bengal': 'West Bengal', pashchimbang: 'West Bengal', paschimbanga: 'West Bengal', 'paschim banga': 'West Bengal', bengal: 'West Bengal', up: 'Uttar Pradesh', 'uttar pradesh': 'Uttar Pradesh',
  mp: 'Madhya Pradesh', 'madhya pradesh': 'Madhya Pradesh', bihar: 'Bihar', jharkhand: 'Jharkhand', odisha: 'Odisha', orissa: 'Odisha', assam: 'Assam', tripura: 'Tripura', punjab: 'Punjab', haryana: 'Haryana', rajasthan: 'Rajasthan',
  gujarat: 'Gujarat', maharashtra: 'Maharashtra', karnataka: 'Karnataka', kerala: 'Kerala', 'tamil nadu': 'Tamil Nadu', tamilnadu: 'Tamil Nadu', telangana: 'Telangana', 'andhra pradesh': 'Andhra Pradesh', chhattisgarh: 'Chhattisgarh', india: '',
};

interface Wanted {
  spelt: string;
  heard: string;
  /** The consonants, to pass over whole groups of names that cannot be it. */
  key: string;
  /** Tamil writes one letter for k and g, t and d, p and b. */
  voiceless: boolean;
  /** An old or new name of what was typed: only that very name is meant. */
  alias: boolean;
  /** A state or district named after the place. */
  within?: string | undefined;
}

/** The name in a question, without "village", "near" or the state, and its old or new name. */
export function readQuery(query: string): Wanted[] {
  const words = plain(query).split(' ').filter(Boolean);
  let rest = words.filter((w) => !NOISE.has(w) && !/^\d+$/.test(w));
  if (!rest.length) rest = words;
  let within: string | undefined;
  for (const take of [2, 1]) {
    if (rest.length <= take) continue;
    const state = STATES[rest.slice(-take).join(' ')];
    if (state === undefined) continue;
    within = state || undefined;
    rest = rest.slice(0, -take);
    break;
  }
  const voiceless = /[\u0b80-\u0bff]/.test(query);
  const make = (spelt: string, inside = within, alias = false): Wanted => {
    const heard = sound(spelt);
    return { spelt, heard, key: keyLetters(heard), voiceless, alias, within: inside };
  };
  const name = rest.join('');
  const out = [make(name)];
  const heard = out[0]!.heard;
  for (const group of ALIASES) {
    if (heard.length >= 4 && group.some((g) => distance(heard, sound(g), 0.5, false) <= 0.5)) out.push(...group.filter((g) => g !== name).map((g) => make(g, within, true)));
  }
  // "Memari Burdwan": the last word may name the district.
  if (rest.length > 1) out.push(make(rest.slice(0, -1).join(''), rest[rest.length - 1]));
  return out;
}

/** The order of answers: likeness first, then how near, how big and whose country. */
function score(cost: number, exact: boolean, size: number, km: number | null, home: boolean, length: number): number {
  const near = km === null ? 0 : 5 * Math.exp(-km / 70) + 2.5 * Math.exp(-km / 600);
  // A name spelled exactly right wins nearby; far away it must not hide the near one that sounds the same.
  const right = exact ? 0.6 + (km === null ? 4.5 : 4.5 * Math.exp(-((km / 260) ** 2))) : 0;
  const big = size >= 6 ? 3 * (size - 4) : size >= 4 ? 1.2 * (size - 3) : size * 0.25;
  // A city's size speaks for it only as far as the spelling does.
  return -6 * cost + right + near + big * Math.max(size >= 7 && length >= 5 ? 0.96 : 0.35, 1 - 1.2 * cost) + (home ? 1.5 : 0);
}

const unvoiced = (text: string) => text.replace(/[gdbj]/g, (c) => ({ g: 'k', d: 't', b: 'p', j: 's' })[c]!);

/** How many wrong consonants a whole group of names may have. */
const reach = (q: Wanted) => (q.key.length <= 2 ? 0.6 : q.key.length <= 4 ? 1 : 1.3);

/** Consonants as bits, those easily taken for one another sharing one: a cheap first look. */
const SAME: Record<string, string> = { g: 'k', c: 's', d: 't', r: 't', l: 't', b: 'p', f: 'p', v: 'p', j: 's', z: 's', n: 'm' };
const marks = new Map<string, number>();
function maskOf(key: string): number {
  let mask = marks.get(key);
  if (mask === undefined) {
    mask = 0;
    for (const c of key) if (c !== 'a' && c !== 'h') mask |= 1 << ((SAME[c] ?? c).charCodeAt(0) - 97);
    marks.set(key, mask);
  }
  return mask;
}
/** At most one kind of consonant typed that the name does not have. */
function couldBe(q: Wanted, key: string): boolean {
  const gone = maskOf(q.key) & ~maskOf(key);
  return key.length >= q.key.length - 1 && (gone & (gone - 1)) === 0;
}

/** The places worth measuring: those whose consonants are near what was typed. */
export function candidates(groups: Iterable<Group>, wanted: readonly Wanted[]): Spot[] {
  const out: Spot[] = [];
  const seen = new Map<string, boolean>();
  for (const group of groups) {
    let near = seen.get(group.key);
    if (near === undefined) {
      near = wanted.some(
        // An old or new name is one exact name: its own group only.
        (q) => q.alias ? q.key === group.key : couldBe(q, group.key) && distance(q.voiceless ? unvoiced(q.key) : q.key, q.voiceless ? unvoiced(group.key) : group.key, reach(q)) < Infinity,
      );
      seen.set(group.key, near);
    }
    if (near) for (const spot of spotsIn(group)) out.push(spot);
  }
  return out;
}

/** How one name compares with what was typed. */
function compare(spot: Spot, wanted: readonly Wanted[]) {
  const spelt = speltOf(spot);
  let cost = Infinity;
  let exact = false;
  const matched: Wanted[] = [];
  for (const q of wanted) {
    if (q.spelt.length - spelt.length > 4) continue;
    const limit = q.alias ? 0.5 : allowed(q.heard.length);
    const heard = heardOf(spot);
    if (q.heard.length - heard.length > 3) continue;
    let now = q.voiceless ? distance(unvoiced(q.heard), unvoiced(heard), limit) : distance(q.heard, heard, limit);
    // The letters as typed can be nearer than the sound made of them.
    if (now > 0 && now < Infinity) now = Math.min(now, distance(q.spelt, spelt, now));
    if (now === Infinity) continue;
    matched.push(q);
    if (now < cost) cost = now;
    if (q.spelt === spelt) exact = true;
  }
  return { cost, exact, matched };
}

export function rank(spots: Iterable<Spot>, wanted: readonly Wanted[], near?: Position, country?: string): Found[] {
  const found: Found[] = [];
  const home = country?.toUpperCase();
  // Hundreds of villages share a name: each name is measured once.
  const measured = new Map<string, ReturnType<typeof compare>>();
  for (const spot of spots) {
    let match = measured.get(spot.name);
    if (!match) measured.set(spot.name, (match = compare(spot, wanted)));
    const { cost, exact, matched } = match;
    if (cost === Infinity) continue;
    const within = matched.some((q) => q.within && `${spot.area[0]} ${spot.area[1]}`.toLowerCase().includes(q.within.toLowerCase()));
    const km = near ? kmBetween(near, spot) : null;
    found.push({ spot, cost, km, score: score(cost, exact, spot.size, km, home === spot.area[2], wanted[0]!.heard.length) + (within ? 6 : 0), sure: false });
  }
  found.sort((a, b) => b.score - a.score);
  const out: Found[] = [];
  const spelled = new Map<string, number>();
  const later: Found[] = [];
  for (const f of found) {
    // One town listed twice (or its centre and its station) is shown once.
    if (out.some((o) => speltOf(o.spot).slice(0, 5) === speltOf(f.spot).slice(0, 5) && kmBetween(o.spot, f.spot) < 6)) continue;
    // A misspelling could mean several names: one common name must not take every line.
    const times = spelled.get(speltOf(f.spot)) ?? 0;
    spelled.set(speltOf(f.spot), times + 1);
    if (f.cost > 0 && times >= 2) later.push(f);
    else out.push(f);
    if (out.length === 8) break;
  }
  out.push(...later.slice(0, 8 - out.length));
  const best = out[0];
  const typed = wanted[0]!;
  if (best && typed.spelt.length >= 4) {
    best.sure = best.cost <= 0.6 && (best.spot.size >= 5 || (best.km !== null ? best.km < 250 : home === best.spot.area[2] && best.cost === 0));
  }
  return out;
}

/** Whether the answer is good enough that no other file, and no geocoder, is needed. */
export const convincing = (found: readonly Found[], query: string): boolean => {
  const best = found[0];
  if (!best) return false;
  const length = readQuery(query)[0]!.heard.length;
  return best.cost <= Math.min(0.35, allowed(length)) && (best.km === null || best.km < 200 || best.spot.size >= 4);
};

const files = new Map<string, Promise<Group[]>>();
/** Files stay parsed while the app is open; the oldest are let go on a long search. */
function groupsOf(file: string, load: FindOptions['load']): Promise<Group[]> {
  let groups = files.get(file);
  if (!groups) {
    groups = load(file).then(readFile);
    files.set(file, groups);
    groups.catch(() => files.delete(file));
    if (files.size > 14) files.delete([...files.keys()].find((k) => k !== 'top')!);
  }
  return groups;
}
export const forgetFiles = () => files.clear();

export async function findPlaces(query: string, options: FindOptions): Promise<Found[]> {
  if (!readable(query)) return [];
  const wanted = readQuery(query);
  if (wanted[0]!.spelt.length < 2) return [];
  const groups: Group[] = [];
  let failed = 0;
  let read = 0;
  const add = async (names: string[]) => {
    for (const result of await Promise.allSettled([...new Set(names)].map((n) => groupsOf(n, options.load)))) {
      if (result.status === 'fulfilled') {
        read++;
        for (const group of result.value) groups.push(group);
      } else failed++;
    }
  };
  const keys = wanted.map((w) => filesForQuery(w.heard));
  await add(['top', ...keys.flatMap((k) => (k.first ? [k.first] : []))]);
  let found = rank(candidates(groups, wanted), wanted, options.near, options.country);
  if (!convincing(found, query)) {
    await add(keys[0]!.more);
    found = rank(candidates(groups, wanted), wanted, options.near, options.country);
  }
  if (!read && failed) throw new Error('find files unavailable');
  return found;
}
