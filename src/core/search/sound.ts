/**
 * How a place name sounds. People here write names by ear ("Durgapoor", "Jilmili") and in their
 * own script, so names and questions are both brought to the same Latin spelling and the same
 * consonant skeleton before they are compared. Used by the browser and by the build.
 */

/** The nine Indian scripts of Unicode share one layout, so one table (by offset in the block) reads them all. */
const CONSONANT: Record<number, string> = Object.fromEntries(
  'k kh g gh n ch chh j jh n t th d dh n t th d dh n n p ph b bh m y r r l l l v sh sh s h'.split(' ').map((sound, i) => [0x15 + i, sound]),
);
Object.assign(CONSONANT, { 0x58: 'k', 0x59: 'kh', 0x5a: 'g', 0x5b: 'j', 0x5c: 'r', 0x5d: 'r', 0x5e: 'f', 0x5f: 'y' });
const VOWEL: Record<number, string> = {
  0x05: 'a', 0x06: 'a', 0x07: 'i', 0x08: 'i', 0x09: 'u', 0x0a: 'u', 0x0b: 'ri', 0x0d: 'e', 0x0e: 'e', 0x0f: 'e', 0x10: 'ai', 0x11: 'o', 0x12: 'o', 0x13: 'o', 0x14: 'au',
};
const MATRA: Record<number, string> = {
  0x3e: 'a', 0x3f: 'i', 0x40: 'i', 0x41: 'u', 0x42: 'u', 0x43: 'ri', 0x45: 'e', 0x46: 'e', 0x47: 'e', 0x48: 'ai', 0x49: 'o', 0x4a: 'o', 0x4b: 'o', 0x4c: 'au', 0x57: 'au',
};
/** Arabic, Persian and Urdu letters. Short vowels are not written, so vowels weigh little anyway. */
const ARABIC: Record<string, string> = Object.fromEntries(
  'ا:a أ:a إ:i آ:a ى:a ة:a ب:b پ:p ت:t ٹ:t ث:s ج:j چ:ch ح:h خ:kh د:d ڈ:d ذ:j ر:r ڑ:r ز:j ژ:j س:s ش:sh ص:s ض:j ط:t ظ:j غ:g ف:f ق:k ک:k ك:k گ:g ڤ:v ل:l م:m ن:n ں:n و:u ؤ:u ہ:h ه:h ۃ:a ۂ:h ی:i ي:i ئ:i ے:e'
    .split(' ')
    .map((pair) => pair.split(':') as [string, string]),
);

function indic(text: string): string {
  let out = '';
  const chars = [...text.normalize('NFD')];
  for (let i = 0; i < chars.length; i++) {
    const code = chars[i]!.codePointAt(0)!;
    if (code < 0x900 || code > 0xd7f) {
      out += chars[i];
      continue;
    }
    const block = code & ~0x7f;
    const at = code & 0x7f;
    // Malayalam's final consonants.
    if (code >= 0xd7a && code <= 0xd7f) out += 'nnrllk'[code - 0xd7a];
    else if (CONSONANT[at]) {
      let sound = CONSONANT[at]!;
      const next = chars[i + 1]?.codePointAt(0) ?? 0;
      const dot = (next & 0x7f) === 0x3c && (next & ~0x7f) === block;
      if (dot) {
        i++;
        sound = at === 0x21 || at === 0x22 ? 'r' : at === 0x2f ? 'y' : at === 0x2b ? 'f' : at === 0x1c ? 'j' : sound;
      } else if (block === 0x980 && at === 0x2f) sound = 'j';
      const after = chars[i + 1]?.codePointAt(0) ?? 0;
      const rest = after & 0x7f;
      const voiced = (after & ~0x7f) === block && (MATRA[rest] !== undefined || rest === 0x4d);
      out += voiced ? sound : `${sound}a`;
    } else if (VOWEL[at]) out += VOWEL[at];
    else if (MATRA[at]) out += MATRA[at];
    else if (at === 0x01 || at === 0x02) out += block === 0xd00 ? 'm' : 'n';
    else if (block === 0xa00 && at === 0x70) out += 'n';
    else if (block === 0x980 && at === 0x4e) out += 't';
    else if (at === 0x71 && block !== 0xa00) out += 'w';
  }
  return out;
}

function arabic(text: string): string {
  return text
    .split(/(\s+)/)
    .map((word) => {
      // Persian keyboards and the joined forms: one shape per letter; the marks above and below are dropped.
      const letters = [...word.normalize('NFKC').replace(/[\u064b-\u065f\u0670\u0640]|\u200c|\u200d/g, '')];
      return letters
        .map((c, i) => {
          if (i === 0 && (c === 'ی' || c === 'ي')) return 'y';
          if (i === 0 && c === 'و') return 'w';
          if (c === 'ھ' || c === 'ع' || c === 'ء') return c === 'ھ' ? 'h' : '';
          return ARABIC[c] ?? c;
        })
        .join('');
    })
    .join('');
}

/** A name in small Latin letters and single spaces, whatever script or accents it came in. */
export function plain(text: string): string {
  let latin = text;
  if (/[\u0900-\u0d7f]/.test(latin)) latin = indic(latin);
  if (/[\u0600-\u06ff\ufb50-\ufeff]/.test(latin)) latin = arabic(latin);
  return latin
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ø/g, 'o')
    .replace(/ł/g, 'l')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Whether every letter of a question can be read here (not Cyrillic, Thai, Chinese…). */
export const readable = (text: string): boolean => !/(?![a-z])\p{L}/u.test(plain(text).replace(/ /g, '')) && /[a-z]/.test(plain(text));

/** One spelling for one sound: "Durgapoor", "Durgapore" and "Durgapur" come out alike. Takes plain() text. */
export function sound(name: string): string {
  let s = name.replace(/ /g, '');
  s = s
    .replace(/x/g, 'ks')
    .replace(/t?chh?/g, 'C')
    .replace(/ck/g, 'k')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/C/g, 'c')
    .replace(/sh/g, 's')
    .replace(/ph/g, 'f')
    .replace(/([bdtkgjr])h/g, '$1')
    .replace(/zh/g, 'l')
    .replace(/z/g, 'j')
    .replace(/q/g, 'k')
    .replace(/^y/, 'j')
    .replace(/^w/, 'b')
    .replace(/w(?=[aeiou])/g, 'b')
    .replace(/w/g, 'u')
    .replace(/v/g, 'b')
    .replace(/(?!^)h/g, '')
    .replace(/y/g, 'i')
    .replace(/oo|ou/g, 'u')
    .replace(/ee/g, 'i')
    .replace(/(.)\1+/g, '$1');
  // The endings of Indian towns, each written one way.
  return s
    .replace(/(..)(?:pore|pura|puram)$/, '$1pur')
    .replace(/(..)(?:gad|gor|gar)$/, '$1gar')
    .replace(/(..)(?:gunj|gonj)$/, '$1ganj')
    .replace(/(..)nogor$/, '$1nagar')
    .replace(/(..)(?:gachia|gacia)$/, '$1gacia');
}

/** The consonants of a sound() spelling, in order; a leading vowel is marked so "Asansol" is not "Sansol". */
export function skeleton(heard: string): string {
  const head = /^[aeiou]/.test(heard) ? 'a' : '';
  return head + heard.replace(/[aeiou0-9]/g, '');
}

/* ---------- Which files hold which names ---------- */

/** The letters a name is filed under: its consonants. */
export const keyLetters = (heard: string): string => skeleton(heard);

export const TWO_FILES = 80;
export const HEAD_FILES = 469;

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}
const headFile = (key: string) => `h${hash(key) % HEAD_FILES}`;
const twoFile = (key: string) => `s${hash(key) % TWO_FILES}`;

/** The first three key letters, and the same with one of the first four left out: one wrong letter still meets. */
function heads(key: string): string[] {
  const four = key.slice(0, 4);
  const out = [key.slice(0, 3)];
  for (let i = 0; i < Math.min(3, four.length); i++) out.push((four.slice(0, i) + four.slice(i + 1)).slice(0, 3));
  return out.filter(Boolean);
}

/** The files a place is written into; known is a town people are likely to search for (size 1 and up). */
export function filesOfPlace(heard: string, size: number): string[] {
  const key = keyLetters(heard);
  if (!key) return [];
  // Two typed letters offer only short names and towns: every village starting so would be far too many.
  const short = key.length <= 2 || size >= 1 ? [twoFile(key.slice(0, 2))] : [];
  const long = heads(key).filter((h, i) => i === 0 || h.length === 3 || size >= 1 || key.length === 3);
  return [...new Set([...short, ...long.map(headFile)])];
}

/**
 * The files to read for what was typed: the first answers a name spelled by sound, the others
 * (read only when the first has nothing convincing) a wrong, missing or extra letter.
 */
export function filesForQuery(heard: string): { first: string | null; more: string[] } {
  const key = keyLetters(heard);
  // One letter says too little: only the list of well-known places answers it.
  if (key.length < 2) return { first: null, more: [] };
  const first = key.length === 2 ? twoFile(key) : headFile(key.slice(0, 3));
  const more = heads(key).map(headFile);
  if (key.length > 2) more.push(twoFile(key.slice(0, 2)));
  return { first, more: [...new Set(more)].filter((f) => f !== first) };
}
