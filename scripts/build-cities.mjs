// Builds the city catalogue behind Halcyon's weather pages: every town and city
// of 5,000 people or more in GeoNames (about 65,000), each with its state or
// province and its names in the languages its pages are written in.
//
// Every city gets an English page; pages in the languages of its own country or
// state (Bangla for West Bengal, Japanese for Japan…); and, when it is a capital
// or has half a million people, pages in every language Halcyon writes. A page
// in a language with its own script needs the city's name in that script.
//
//   node scripts/build-cities.mjs --geonames <folder> [--wikidata] [--legacy <old shared/cities.ts>]
//
// The folder holds these GeoNames files (CC BY 4.0, https://download.geonames.org/export/dump/):
// cities5000.txt, countryInfo.txt, admin1CodesASCII.txt and alternateNamesV2.txt (unzipped).
//
// GeoNames lacks many local names (most Indian towns have no Hindi name there), so
// names also come from Wikidata (CC0), matched by GeoNames id: --wikidata fetches
// what scripts/.cache/wikidata.json doesn't have yet; without it the cache is used as is.
//
// Writes shared/cities-data.js and shared/city-names-data.js. Addresses never change:
// a city keeps the slug it has in shared/cities-data.js (or, with --legacy, in the
// catalogue from before 1.6.0).
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PAGE_LANGS, bitsFromLangs } from '../shared/langs.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};
const dir = arg('--geonames');
const legacy = arg('--legacy');
if (!dir) {
  console.error('Usage: node scripts/build-cities.mjs --geonames <folder> [--wikidata] [--legacy <old shared/cities.ts>]');
  process.exit(1);
}

const DATA_FILE = join(root, 'shared', 'cities-data.js');
const NAMES_FILE = join(root, 'shared', 'city-names-data.js');
const CACHE_DIR = join(root, 'scripts', '.cache');
const WIKIDATA_CACHE = join(CACHE_DIR, 'wikidata.json');

/** Capitals and cities this big get pages in every language. */
const BIG = 500_000;
/** The population ranked for a town whose (implausibly large) GeoNames figure nothing confirms. */
const UNVERIFIED_TOWN = 20_000;
/** Historical, abandoned or destroyed places, and settlements GeoNames files apart. */
const GONE = new Set(['PPLH', 'PPLQ', 'PPLW', 'PPLCH', 'STLMT']);

const round3 = (n) => Math.round(n * 1000) / 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const distanceKm = (a, b) => {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

const slugify = (s) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[øØ]/g, 'o')
    .replace(/[łŁ]/g, 'l')
    .replace(/[đĐ]/g, 'd')
    .replace(/[ıİ]/g, 'i')
    .replace(/[æÆ]/g, 'ae')
    .replace(/[œŒ]/g, 'oe')
    .replace(/[þÞ]/g, 'th')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

function editDistance(a, b) {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = keep;
    }
  }
  return prev[b.length];
}

/* ---------------- GeoNames files ---------------- */

const lines = (file) => readFileSync(join(dir, file), 'utf8').split('\n');

/** English country names as GeoNames spells them, with a few put the way they're usually written. */
const COUNTRY_NAME_FIX = {
  NL: 'Netherlands',
  RE: 'Réunion',
  CW: 'Curaçao',
  BL: 'Saint Barthélemy',
  AX: 'Åland Islands',
  ST: 'São Tomé and Príncipe',
  PS: 'Palestine',
};

const countries = new Map();
for (const line of lines('countryInfo.txt')) {
  if (!line || line.startsWith('#')) continue;
  const c = line.split('\t');
  countries.set(c[0], { code: c[0], name: (COUNTRY_NAME_FIX[c[0]] ?? c[4]).trim() });
}

/** "Ho Chi Minh City (HCMC)" → "Ho Chi Minh City". */
const withoutAside = (name) => name.replace(/\s*[(（][^)）]*[)）]/g, '').replace(/\s+/g, ' ').trim();

const admin1 = new Map();
for (const line of lines('admin1CodesASCII.txt')) {
  if (!line) continue;
  const [key, name, , id] = line.split('\t');
  admin1.set(key, { key, name: withoutAside(name), id: Number(id) });
}

const rows = [];
for (const line of lines('cities5000.txt')) {
  if (!line) continue;
  const c = line.split('\t');
  if (!countries.has(c[8])) continue;
  rows.push({
    id: Number(c[0]),
    name: c[1].trim(),
    ascii: c[2].trim(),
    latitude: Number(c[4]),
    longitude: Number(c[5]),
    feature: c[7],
    countryCode: c[8],
    admin1: `${c[8]}.${c[10]}`,
    population: Number(c[14]) || 0,
  });
}
rows.sort((a, b) => b.population - a.population || a.id - b.id);
const byId = new Map(rows.map((r) => [r.id, r]));
/** Towns whose own name has a part in brackets (Frankfurt (Oder), Hennef (Sieg)): in their names it isn't an aside. */
const OFFICIAL_BRACKETS = new Set(rows.filter((r) => r.name.includes('(')).map((r) => r.id));

/* ---------------- Addresses already in use ---------------- */

/**
 * Places with a page that GeoNames' list doesn't have (too small, or not a town of
 * its own there), kept as they are. Bali sits at Denpasar, in the lowlands where
 * people stay, rather than among the island's mountains.
 */
const MANUAL = {
  digha: { id: -1, name: 'Digha', region: 'IN.28', latitude: 21.628, longitude: 87.52, population: 3667, names: { hi: 'दीघा', bn: 'দিঘা' } },
  vasai: { id: -2, name: 'Vasai', region: 'IN.16', latitude: 19.361, longitude: 72.796, population: 0, names: { hi: 'वसई', mr: 'वसई' } },
  bali: {
    id: -3,
    name: 'Bali',
    region: 'ID.02',
    latitude: -8.65,
    longitude: 115.217,
    population: 4225384,
    big: true,
    names: {
      hi: 'बाली', bn: 'বালি', ta: 'பாலி', te: 'బాలి', mr: 'बाली', gu: 'બાલી', kn: 'ಬಾಲಿ', ml: 'ബാലി', pa: 'ਬਾਲੀ', or: 'ବାଲି',
      ru: 'Бали', uk: 'Балі', ar: 'بالي', fa: 'بالی', ur: 'بالی', th: 'บาหลี', zh: '巴厘岛', ja: 'バリ島', ko: '발리',
    },
  },
  bidhannagar: { id: -4, name: 'Bidhannagar', region: 'IN.28', latitude: 22.58, longitude: 88.42, population: 632107, names: { hi: 'बिधाननगर', bn: 'বিধাননগর' } },
};

/** Listed cities the old geocoder placed wrongly: Panaji had landed in Gujarat, Vancouver on Vancouver Island. */
const CORRECT = { panaji: 1260607, vancouver: 6173331 };

/** Finds a listed city's GeoNames entry: same country, close by, and the same name (or failing that, very close). */
function matchRow(city) {
  if (CORRECT[city.slug]) return byId.get(CORRECT[city.slug]) ?? null;
  const lower = city.name.toLowerCase();
  const near = rows.filter((r) => r.countryCode === city.countryCode && distanceKm(r, city) <= 25);
  const named = near.filter((r) => r.name.toLowerCase() === lower || r.ascii.toLowerCase() === lower);
  if (named.length) return named[0];
  const close = near.filter((r) => distanceKm(r, city) <= 6).sort((a, b) => distanceKm(a, city) - distanceKm(b, city));
  return close[0] ?? null;
}

/** GeoNames id → slug, and the English names listed cities already show. */
const pins = new Map();
const pinnedNames = new Map();
if (!legacy && existsSync(DATA_FILE)) {
  const { CITY_ROWS } = await import(pathToFileURL(DATA_FILE).href);
  for (const r of CITY_ROWS) {
    if (r[0] <= 0) continue;
    pins.set(r[0], r[1]);
    pinnedNames.set(r[0], r[2]);
  }
} else {
  const source = readFileSync(legacy ?? join(root, 'shared', 'cities.ts'), 'utf8');
  const listed = JSON.parse(source.slice(source.indexOf('= [', source.indexOf('export const CITIES')) + 2, source.lastIndexOf(']') + 1).replace(/,\s*\]$/, ']'));
  for (const city of listed) {
    if (MANUAL[city.slug]) continue;
    const row = matchRow(city);
    if (!row) throw new Error(`No GeoNames entry for the listed city ${city.name}: add it to MANUAL.`);
    if (pins.has(row.id)) throw new Error(`Two listed cities match ${row.name} (${row.id}).`);
    pins.set(row.id, city.slug);
    pinnedNames.set(row.id, city.name);
  }
}

/* ---------------- Choosing the places ---------------- */

// Every town that exists today, without neighbourhoods of a bigger city (GeoNames' PPLX),
// except the ones that already have a page. The same town listed twice keeps its bigger entry.
const candidates = rows
  .filter((r) => pins.has(r.id) || (!GONE.has(r.feature) && r.feature !== 'PPLX'))
  .sort((a, b) => Number(pins.has(b.id)) - Number(pins.has(a.id)) || b.population - a.population || a.id - b.id);
const seen = new Map();
const chosen = [];
let duplicates = 0;
for (const r of candidates) {
  const key = `${r.countryCode}|${slugify(r.ascii) || r.id}`;
  const same = seen.get(key) ?? [];
  if (!pins.has(r.id) && same.some((o) => distanceKm(o, r) < 3)) {
    duplicates++;
    continue;
  }
  same.push(r);
  seen.set(key, same);
  chosen.push(r);
}

const usedRegions = new Set([...chosen.map((r) => r.admin1), ...Object.values(MANUAL).map((m) => m.region)].filter((key) => admin1.has(key)));
const wanted = new Set(chosen.map((r) => r.id));
for (const key of usedRegions) wanted.add(admin1.get(key).id);

/* ---------------- GeoNames' alternate names ---------------- */

const TAGS = new Set([...PAGE_LANGS, 'en', 'zh-CN', 'zh-Hans', 'zh-SG', 'wkdt', '']);
/** GeoNames id → its current names: { lang, name, pref, short } in file order. */
const alt = new Map();
{
  const input = createReadStream(join(dir, 'alternateNamesV2.txt'), 'utf8');
  const reader = createInterface({ input, crlfDelay: Infinity });
  let read = 0;
  for await (const line of reader) {
    if (++read % 5_000_000 === 0) console.log(`  ${read / 1_000_000}M alternate names read`);
    const t1 = line.indexOf('\t');
    const t2 = line.indexOf('\t', t1 + 1);
    const id = Number(line.slice(t1 + 1, t2));
    if (!wanted.has(id)) continue;
    const c = line.split('\t');
    const lang = c[2] ?? '';
    // Colloquial and historic names, and names that stopped being used, don't count.
    if (!TAGS.has(lang) || c[6] === '1' || c[7] === '1' || (c[9] ?? '').trim()) continue;
    const name = (c[3] ?? '').trim();
    if (!name || name.length > 80) continue;
    const list = alt.get(id) ?? [];
    list.push({ lang, name, pref: c[4] === '1', short: c[5] === '1' });
    alt.set(id, list);
  }
}

/* ---------------- Wikidata (cached) ---------------- */

const WD_LANGS = ['en', ...PAGE_LANGS, 'zh-hans', 'zh-cn'];
/**
 * labels: GeoNames id → { q: item, l: { lang: label } } or 0 (no item linked to the id);
 * geo: the same for towns matched by name and place instead; pop: GeoNames id → population or 0.
 */
const wd = existsSync(WIKIDATA_CACHE) ? JSON.parse(readFileSync(WIKIDATA_CACHE, 'utf8')) : { labels: {}, pop: {} };
const saveWikidata = () => {
  if (!existsSync(CACHE_DIR)) mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(WIKIDATA_CACHE, JSON.stringify(wd));
};

async function sparql(query, attempts = 6) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    let res;
    try {
      res = await fetch('https://query.wikidata.org/sparql', {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          accept: 'application/sparql-results+json',
          'user-agent': 'city-names-builder/1.0 (offline catalogue build)',
        },
        body: new URLSearchParams({ query }),
        signal: AbortSignal.timeout(90_000),
      });
    } catch {
      await sleep(20_000 * (attempt + 1));
      continue;
    }
    if (res.ok) return (await res.json()).results.bindings;
    if (res.status === 429 || res.status >= 500) {
      if (attempt === attempts - 1) break;
      const wait = Number(res.headers.get('retry-after')) || 20 * (attempt + 1);
      console.warn(`  Wikidata busy (${res.status}); waiting ${wait} s`);
      await sleep(wait * 1000);
      continue;
    }
    throw new Error(`Wikidata answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  throw new Error('Wikidata kept refusing; run again later (finished batches are cached).');
}

if (args.includes('--wikidata')) {
  const ids = [...wanted].filter((id) => !(id in wd.labels));
  console.log(`Wikidata: names for ${ids.length} places`);
  const size = 200;
  for (let i = 0; i < ids.length; i += size) {
    const batch = ids.slice(i, i + size);
    const bindings = await sparql(
      `SELECT ?gn ?item ?lang ?label WHERE { VALUES ?gn { ${batch.map((id) => `"${id}"`).join(' ')} } ?item wdt:P1566 ?gn ; rdfs:label ?label . BIND(LANG(?label) AS ?lang) FILTER(?lang IN (${WD_LANGS.map((l) => `"${l}"`).join(',')})) }`,
    );
    const found = new Map();
    for (const b of bindings) {
      const items = found.get(b.gn.value) ?? new Map();
      const q = b.item.value.split('/').pop();
      const labels = items.get(q) ?? {};
      labels[b.lang.value] = b.label.value;
      items.set(q, labels);
      found.set(b.gn.value, items);
    }
    for (const id of batch) {
      const items = found.get(String(id));
      // When several items carry the same GeoNames id, the one with the most names.
      const best = items ? [...items.entries()].sort((a, b) => Object.keys(b[1]).length - Object.keys(a[1]).length)[0] : null;
      wd.labels[id] = best ? { q: best[0], l: best[1] } : 0;
    }
    if ((i / size) % 10 === 9) {
      saveWikidata();
      console.log(`  ${Math.min(i + size, ids.length)} of ${ids.length}`);
    }
    await sleep(400);
  }
  // Populations, to catch the GeoNames towns that carry their whole district's population.
  const big = chosen.filter((r) => r.population >= BIG && !(r.id in wd.pop)).map((r) => r.id);
  for (let i = 0; i < big.length; i += size) {
    const batch = big.slice(i, i + size);
    const bindings = await sparql(`SELECT ?gn (MAX(?p) AS ?pop) WHERE { VALUES ?gn { ${batch.map((id) => `"${id}"`).join(' ')} } ?item wdt:P1566 ?gn ; wdt:P1082 ?p . } GROUP BY ?gn`);
    const pops = new Map(bindings.map((b) => [b.gn.value, Math.round(Number(b.pop.value))]));
    for (const id of batch) wd.pop[id] = pops.get(String(id)) ?? 0;
    await sleep(400);
  }
  saveWikidata();
}

/* ---------------- Picking names ---------------- */

const SCRIPT = {
  hi: /[ऀ-ॿ]/,
  mr: /[ऀ-ॿ]/,
  bn: /[ঀ-৿]/,
  pa: /[਀-੿]/,
  gu: /[઀-૿]/,
  or: /[଀-୿]/,
  ta: /[஀-௿]/,
  te: /[ఀ-౿]/,
  kn: /[ಀ-೿]/,
  ml: /[ഀ-ൿ]/,
  th: /[฀-๿]/,
  ru: /[Ѐ-ӿ]/,
  uk: /[Ѐ-ӿ]/,
  ar: /[؀-ۿ]/,
  fa: /[؀-ۿ]/,
  ur: /[؀-ۿ]/,
  zh: /[一-鿿]/,
  ja: /[぀-ヿ一-鿿]/,
  ko: /[가-힯]/,
};
const NON_LATIN = /[Ͱ-ϿЀ-ӿ԰-׿؀-ۿ܀-ࣿऀ-෿฀-࿿က-႟Ⴀ-ჿᄀ-ᇿሀ-፿぀-ヿ㐀-鿿가-힯]/;
const isLatin = (name) => /[A-Za-z]/.test(name) && !NON_LATIN.test(name);
const inScript = (lang) => (name) => SCRIPT[lang].test(name) && !/[A-Za-z0-9]/.test(name);
const words = (name) => name.trim().split(/\s+/).length;

/** Korean, Chinese and Japanese administrative titles that everyday names leave off (서울특별시 → 서울). */
const TITLE = /(特別自治市|特别自治市|特別市|特别市|広域市|广域市|特别行政区|特別行政區|특별자치시|특별자치도|특별시|광역시)$/;

/**
 * A name as a page would show it: without asides in brackets, without the region
 * some sources add after a comma ("Durgapur, West Bengal"), without a Korean,
 * Chinese or Japanese administrative title, without Chinese 市 (上海市 → 上海) or
 * Indonesian "Kota" ("Kota Bandung" → Bandung), and with Persian and Urdu written
 * in their own letters (ی, ک) rather than Arabic ones.
 */
function clean(name, lang, keepBrackets = false) {
  let n = keepBrackets ? name.replace(/\s+/g, ' ').trim() : withoutAside(name);
  if (lang !== 'en') n = n.split(/[,،，、]/)[0];
  n = n.replace(TITLE, '').replace(/\s+/g, ' ').trim();
  if (lang === 'zh' && n.length > 2 && n.endsWith('市')) n = n.slice(0, -1);
  if (lang === 'id') n = n.replace(/^Kota\s+/, '');
  if (lang === 'fa' || lang === 'ur') n = n.replace(/ي/g, 'ی').replace(/ك/g, 'ک');
  return n;
}

/** Characters only Traditional Chinese uses, to prefer Simplified spellings. */
const TRADITIONAL = /[臺灣東區縣鄉鎮龍島廣國華蘭爾蘇陽頓維亞羅薩達濱門內黃樂聖瑪麗馬來紐約倫傑納烏貝漢瀋鹽寧齊衛鄭開長雲臨慶遼濟興賓灘莊嶺豐會鳳溝礦與為萬]/;

/** How un-Hindi a Devanagari spelling looks: Marathi ळ, Sanskrit endings, Nepali habits. */
const hindiPenalty = (v) =>
  (/ळ/.test(v) ? 3 : 0) + (/्$/.test(v) ? 3 : 0) + (/ॅ/.test(v) ? 2 : 0) + (/ूर$/.test(v) ? 2 : 0) + (/ञ्/.test(v) ? 1 : 0) + (/[ङञणनम]्[कखगघचछजझटठडढतथदधपफबभ]/.test(v) ? 1 : 0);

/** Spelling preferences between languages that share a script. */
const RANK = {
  hi: hindiPenalty,
  bn: (v) => (/[ৰৱ]/.test(v) ? 9 : 0),
  ru: (v) => (/[іїєґІЇЄҐ]/.test(v) ? 3 : 0),
  uk: (v) => (/[ыэъёЫЭЪЁ]/.test(v) ? 3 : /[іїєґІЇЄҐ]/.test(v) ? 0 : 0.5),
  ar: (v) => (/[پچژگکیٹڈڑںے]/.test(v) ? 3 : 0),
  fa: (v) => (/[يكة]/.test(v) ? 1.5 : 0) + (/[ٹڈڑںے]/.test(v) ? 3 : 0),
  ur: (v) => (/[يك]/.test(v) ? 1.5 : 0) + (/[ٹڈڑںےھ]/.test(v) ? -0.5 : 0),
  zh: (v) => (TRADITIONAL.test(v) ? 2 : 0) + (/[぀-ヿ]/.test(v) ? 9 : 0),
  ja: (v) => (/[぀-ヿ]/.test(v) ? -0.2 : 0),
};

/**
 * The best of a place's GeoNames names in the given tags: preferred first, then
 * short, then a name the others merely extend (東京 over 東京都), then the order
 * GeoNames lists them.
 */
function pick(list, tags, lang, ok, rank = () => 0, keepBrackets = false) {
  const found = [];
  list.forEach((a, i) => {
    const t = tags.indexOf(a.lang);
    if (t === -1) return;
    const name = clean(a.name, lang, keepBrackets);
    if (name && ok(name)) found.push({ name, score: (a.pref ? 0 : 2) + (a.short ? 0 : 0.5) + t * 0.75 + rank(name) + i * 0.0001 });
  });
  for (const f of found) if (found.some((o) => o.name !== f.name && f.name.includes(o.name))) f.score += 0.6;
  found.sort((a, b) => a.score - b.score);
  return found[0]?.name ?? null;
}

/**
 * Words that make a name an area's rather than a town's (Patna district, जिला,
 * Municipio de…): GeoNames sometimes points a town at its district's Wikidata item.
 */
const AREA_WORDS = [
  'district', 'tehsil', 'taluka', 'taluk', 'mandal', 'municipality', 'subdivision', 'county', 'prefecture', 'governorate', 'oblast', 'raion',
  'powiat', 'gmina', 'landkreis', 'verbandsgemeinde', 'samtgemeinde', 'kabupaten', 'regency', 'municipio', 'município', 'partido',
  'departamento', 'provincia', 'cantón', 'concelho', 'freguesia', 'gemeente', 'comune', 'huyện', 'tỉnh', 'ilçesi', 'İlçesi',
  'जिला', 'ज़िला', 'तहसील', 'प्रखंड', 'प्रखण्ड', 'मंडल', 'मण्डल', 'जिल्हा', 'तालुका', 'জেলা', 'মহকুমা', 'ব্লক', 'மாவட்டம்', 'வட்டம்',
  'జిల్లా', 'మండలం', 'જિલ્લો', 'તાલુકો', 'ಜಿಲ್ಲೆ', 'ತಾಲ್ಲೂಕು', 'ತಾಲೂಕು', 'ജില്ല', 'താലൂക്ക്', 'ਜ਼ਿਲ੍ਹਾ', 'ਜ਼ਿਲਾ', 'ਤਹਿਸੀਲ', 'ଜିଲ୍ଲା', 'ବ୍ଲକ',
  'ضلع', 'تحصیل', 'محافظة', 'مركز', 'قضاء', 'ناحية', 'بلدية', 'منطقة', 'شهرستان', 'بخش', 'دهستان', 'استان',
  'район', 'область', 'округ', 'поселение', 'громада',
].map((w) => w.normalize('NFC'));
const AREA_SOURCE = `(?:^|[\\s\\u200c\\u200d-])(?:${AREA_WORDS.join('|')})(?=$|[\\s\\u200c\\u200d-])`;
const AREA = new RegExp(AREA_SOURCE, 'i');
const AREA_ALL = new RegExp(AREA_SOURCE, 'gi');
/** Thai writes districts and provinces as a prefix: อำเภอเมืองเชียงใหม่. */
const THAI_AREA = /^(อำเภอ|จังหวัด|ตำบล)/;
const notATown = (name) => AREA.test(name.normalize('NFC')) || THAI_AREA.test(name);
/** "निजामाबाद जिला" → निजामाबाद */
const withoutArea = (name) => name.normalize('NFC').replace(AREA_ALL, ' ').replace(THAI_AREA, '').replace(/\s+/g, ' ').trim();

/**
 * Labels a page shouldn't use even though Wikidata tags them with the language:
 * Sanskrit-style endings (तदेपल्लिगुदेम्) and Marathi or Dravidian letters in Hindi,
 * Traditional characters in Simplified Chinese, the neighbouring language's
 * letters in Russian, Ukrainian, Arabic, Persian and Urdu.
 */
function unusable(lang, name) {
  if (lang === 'hi') return /्$|[ळॆॊऴऱ]/.test(name);
  if (lang === 'mr') return /्$|[ॆॊऴऱ]/.test(name);
  if (lang === 'zh') return TRADITIONAL.test(name) || RANK.zh(name) >= 3;
  return (RANK[lang]?.(name) ?? 0) >= 3;
}

const fits = new Map();
/**
 * Whether a town's Wikidata item is the town itself: its English name must be one
 * of the town's names in GeoNames. GeoNames sometimes points a town at a quarter
 * or district (Halle (Saale) at its "Altstadt"), whose names and population would
 * otherwise be taken for the town's.
 */
function itemFits(id) {
  let ok = fits.get(id);
  if (ok !== undefined) return ok;
  const entry = wd.labels[id] || wd.geo?.[id];
  const row = byId.get(id);
  ok = true;
  if (entry && row && entry.l.en) {
    // Its English name without the state some labels add ("Vita, Maharashtra") or an area word.
    const english = withoutArea(clean(entry.l.en, 'en', OFFICIAL_BRACKETS.has(id))).split(',')[0].trim();
    const known = [row.name, row.ascii, ...(alt.get(id) ?? []).map((a) => a.name).filter(isLatin)];
    ok = known.some((n) => spelledAlike(english, n));
  }
  fits.set(id, ok);
  return ok;
}

/**
 * The same name in another spelling (Virudhachalam and Vriddhachalam), never a
 * longer one: "Madrid city" is not Madrid, nor Udaipurwati Udaipur.
 */
function spelledAlike(a, b) {
  const x = loose(a);
  const y = loose(b);
  if (!x || !y) return false;
  if (x === y) return true;
  return Math.abs(x.length - y.length) <= 3 && editDistance(x, y) <= Math.max(1, Math.floor(Math.max(x.length, y.length) * 0.3));
}

/**
 * A place's Wikidata label in a language, cleaned, or null. For a town,
 * `townNames` are its English names: a label of the district or block the town
 * gives its name to is kept, without the area word, only when the item's
 * English name is the town's too.
 */
function wikidataName(id, lang, ok, townNames) {
  const entry = wd.labels[id] || wd.geo?.[id];
  if (!entry || (townNames && !itemFits(id))) return null;
  for (const key of lang === 'zh' ? ['zh-hans', 'zh-cn', 'zh'] : [lang]) {
    const raw = entry.l[key];
    if (!raw) continue;
    let name = clean(raw, lang, OFFICIAL_BRACKETS.has(id));
    if (townNames && notATown(name)) {
      const english = entry.l.en ? withoutArea(clean(entry.l.en, 'en')) : '';
      name = english && townNames.some((n) => closeName(english, n)) ? withoutArea(name) : '';
    }
    if (!name || !ok(name) || unusable(lang, name)) continue;
    return name;
  }
  return null;
}

const FALLBACK_TAGS = { hi: ['', 'mr'], mr: ['', 'hi'] };
const SIBLING = { hi: 'mr', mr: 'hi' };

/**
 * A place's name in a page language, or null: Wikidata's (Wikipedia's) name, then
 * GeoNames' name in the language, then for a script of its own an untagged name in
 * that script; for a town in a country that speaks the language, its own name.
 * `townNames` (a town's English names) is null for states and provinces.
 */
function localName(id, lang, english, local, ownName, townNames) {
  const script = SCRIPT[lang];
  const ok = script ? inScript(lang) : isLatin;
  const fromWikidata = wikidataName(id, lang, ok, townNames);
  if (fromWikidata) return fromWikidata;
  const list = alt.get(id) ?? [];
  const keep = OFFICIAL_BRACKETS.has(id);
  const tagged = pick(list, lang === 'zh' ? ['zh-CN', 'zh-Hans', 'zh-SG', 'zh'] : [lang], lang, ok, RANK[lang], keep);
  if (tagged) return tagged;
  // Hindi and Marathi write place names alike in Devanagari: one stands in for the other.
  const sibling = SIBLING[lang];
  const borrowed = sibling ? wikidataName(id, sibling, ok, townNames) : null;
  if (borrowed && !unusable(lang, borrowed)) return borrowed;
  if (script) {
    const spaced = !['zh', 'ja', 'ko', 'th'].includes(lang);
    return pick(list, FALLBACK_TAGS[lang] ?? [''], lang, (n) => ok(n) && (!spaced || words(n) === words(english)), RANK[lang], keep);
  }
  // GeoNames' own name, without the doubled form some Swiss entries carry ("Dietlikon / Dietlikon (Dorf)").
  const own = ownName?.includes(' / ') ? ownName.slice(0, ownName.indexOf(' / ')) : ownName;
  return local && own && isLatin(own) ? own : null;
}

/** Countries whose places GeoNames spells with transliteration marks (Rāmpur): English drops them. */
const TRANSLITERATED = new Set([
  'IN', 'PK', 'BD', 'NP', 'LK', 'BT', 'MV', 'AF', 'IR', 'IQ', 'SA', 'YE', 'OM', 'AE', 'QA', 'BH', 'KW', 'JO', 'SY', 'LB', 'PS', 'IL', 'EG', 'LY', 'SD', 'SS',
  'TN', 'DZ', 'MA', 'MR', 'EH', 'ER', 'ET', 'SO', 'DJ', 'RU', 'BY', 'UA', 'KZ', 'KG', 'TJ', 'UZ', 'TM', 'MN', 'GE', 'AM', 'AZ', 'CN', 'TW', 'HK', 'MO', 'JP',
  'KR', 'KP', 'TH', 'LA', 'KH', 'MM', 'GR', 'BG', 'MK', 'RS', 'CY',
]);

function loose(s) {
  return slugify(s).replace(/-/g, '');
}
/** Two spellings of the same place: Dam Dam and Dum Dum, Shrirampur and Serampore. */
function sameName(a, b) {
  const x = loose(a);
  const y = loose(b);
  if (!x || !y) return false;
  if (x.includes(y) || y.includes(x)) return true;
  return editDistance(x, y) <= Math.max(2, Math.floor(Math.max(x.length, y.length) * 0.45));
}
/** The same name give or take a letter or two: Ambattur and Ambathur, not Ambur and Ambur Taluk. */
function closeName(a, b) {
  const x = loose(a);
  const y = loose(b);
  if (!x || !y) return false;
  return x === y || editDistance(x, y) <= Math.max(1, Math.floor(Math.max(x.length, y.length) * 0.2));
}

/**
 * English name: the English Wikipedia's (Dum Dum, not GeoNames' Dam Dam), then
 * GeoNames' preferred English name, then its name without transliteration marks.
 * A listed city keeps the name it shows unless the new one only adds accents.
 */
function englishName(row) {
  let fromWikidata = wikidataName(row.id, 'en', isLatin, []);
  // "Portland, Oregon" → Portland; "Washington, D.C." stays whole.
  if (fromWikidata?.includes(',') && fromWikidata.slice(fromWikidata.indexOf(',') + 1).trim().length > 4) {
    fromWikidata = fromWikidata.slice(0, fromWikidata.indexOf(',')).trim();
  }
  const list = alt.get(row.id) ?? [];
  const preferred = list.find((a) => a.lang === 'en' && a.pref && isLatin(a.name));
  const plain = TRANSLITERATED.has(row.countryCode) && row.ascii ? row.ascii : row.name;
  const name = fromWikidata && sameName(fromWikidata, row.ascii || row.name) ? fromWikidata : preferred ? clean(preferred.name, 'en', OFFICIAL_BRACKETS.has(row.id)) : plain;
  const listed = pinnedNames.get(row.id);
  if (listed) return slugify(listed) === slugify(name) ? name : listed;
  return name;
}

/* ---------------- Which languages a place's pages are in ---------------- */

const COUNTRY_LANGS = {
  ES: ['es'], MX: ['es'], AR: ['es'], CO: ['es'], PE: ['es'], VE: ['es'], CL: ['es'], EC: ['es'], GT: ['es'], CU: ['es'], BO: ['es'],
  DO: ['es'], HN: ['es'], PY: ['es'], SV: ['es'], NI: ['es'], CR: ['es'], PA: ['es'], UY: ['es'], PR: ['es'], GQ: ['es'],
  BR: ['pt'], PT: ['pt'], AO: ['pt'], MZ: ['pt'], CV: ['pt'], GW: ['pt'], ST: ['pt'],
  FR: ['fr'], MC: ['fr'], HT: ['fr'], SN: ['fr'], CI: ['fr'], ML: ['fr'], BF: ['fr'], NE: ['fr'], GN: ['fr'], BJ: ['fr'], TG: ['fr'],
  CD: ['fr'], CG: ['fr'], GA: ['fr'], CF: ['fr'], MG: ['fr'], BI: ['fr'], RE: ['fr'], GP: ['fr'], MQ: ['fr'], GF: ['fr'], YT: ['fr'],
  PF: ['fr'], NC: ['fr'], PM: ['fr'], WF: ['fr'], BL: ['fr'], MF: ['fr'], CM: ['fr'],
  TD: ['fr', 'ar'], DJ: ['fr', 'ar'], KM: ['ar', 'fr'], MA: ['ar', 'fr'], DZ: ['ar', 'fr'], TN: ['ar', 'fr'], LB: ['ar', 'fr'], LU: ['fr', 'de'],
  DE: ['de'], AT: ['de'], LI: ['de'], IT: ['it'], SM: ['it'], VA: ['it'],
  NL: ['nl'], SR: ['nl'], AW: ['nl'], CW: ['nl'], SX: ['nl'], BQ: ['nl'],
  PL: ['pl'], RU: ['ru'], BY: ['ru'], KZ: ['ru'], KG: ['ru'], UA: ['uk'], TR: ['tr'],
  SA: ['ar'], EG: ['ar'], IQ: ['ar'], SY: ['ar'], YE: ['ar'], JO: ['ar'], AE: ['ar'], LY: ['ar'], KW: ['ar'], OM: ['ar'], QA: ['ar'],
  BH: ['ar'], SD: ['ar'], PS: ['ar'], MR: ['ar'], EH: ['ar'],
  IR: ['fa'], AF: ['fa'], PK: ['ur'], ID: ['id'], VN: ['vi'], TH: ['th'], CN: ['zh'], JP: ['ja'], KR: ['ko'], BD: ['bn'],
  IN: ['hi'],
};

/** States and provinces with a language of their own (or two). */
const REGION_LANGS = {
  'IN.28': ['bn'], 'IN.26': ['bn'], 'IN.25': ['ta'], 'IN.22': ['ta'], 'IN.02': ['te'], 'IN.40': ['te'], 'IN.16': ['mr'],
  'IN.09': ['gu'], 'IN.52': ['gu'], 'IN.19': ['kn'], 'IN.13': ['ml'], 'IN.14': ['ml'], 'IN.23': ['pa'], 'IN.05': ['pa'],
  'IN.21': ['or'], 'IN.12': ['ur'],
  'BE.BRU': ['fr', 'nl'], 'BE.WAL': ['fr'], 'BE.VLG': ['nl'],
  'CA.10': ['fr'], 'CA.04': ['fr'],
  'IT.17': ['de'], 'IT.19': ['fr'],
  'LK.38': ['ta'], 'LK.37': ['ta'],
  'CH.ZH': ['de'], 'CH.ZG': ['de'], 'CH.UR': ['de'], 'CH.TG': ['de'], 'CH.SO': ['de'], 'CH.SZ': ['de'], 'CH.SH': ['de'], 'CH.SG': ['de'],
  'CH.OW': ['de'], 'CH.NW': ['de'], 'CH.LU': ['de'], 'CH.GL': ['de'], 'CH.BS': ['de'], 'CH.BL': ['de'], 'CH.AR': ['de'], 'CH.AI': ['de'],
  'CH.AG': ['de'], 'CH.BE': ['de', 'fr'], 'CH.FR': ['fr', 'de'], 'CH.VS': ['fr', 'de'], 'CH.VD': ['fr'], 'CH.NE': ['fr'], 'CH.JU': ['fr'],
  'CH.GE': ['fr'], 'CH.TI': ['it'], 'CH.GR': ['de', 'it'],
};
/** Cameroon's two English-speaking regions. */
const NO_COUNTRY_LANGS = new Set(['CM.07', 'CM.09']);

function localLangs(countryCode, regionKey) {
  const out = new Set(NO_COUNTRY_LANGS.has(regionKey) ? [] : COUNTRY_LANGS[countryCode] ?? []);
  for (const lang of REGION_LANGS[regionKey] ?? []) out.add(lang);
  return out;
}

/* ---------------- Towns Wikidata knows by name and place ---------------- */

// GeoNames doesn't link every town to Wikidata (most Indian census towns aren't).
// For a town still missing its name in a script its pages need, look for a
// Wikidata item with the town's English name, in the same country, close by.
const GEO_KM = 10;

/** Country code → Wikidata item, filled on first use. */
let countryItems = null;

/**
 * Looks up a batch of towns in two light queries: items with one of the town's
 * English names in its country (with their coordinates), then the names of the
 * items close enough. A batch Wikidata can't answer in time is split; what still
 * fails stays uncached for the next run.
 */
async function geoBatch(rows) {
  countryItems ??= new Map((await sparql('SELECT ?c ?cc WHERE { ?c wdt:P297 ?cc . }')).map((b) => [b.cc.value, b.c.value.split('/').pop()]));
  const pairs = new Set();
  for (const row of rows) {
    const country = countryItems.get(row.countryCode);
    if (!country) continue;
    for (const n of new Set([row.name, row.ascii, englishName(row)])) if (n && isLatin(n)) pairs.add(`(${JSON.stringify(n)}@en wd:${country})`);
  }
  let found;
  try {
    found = pairs.size ? await sparql(`SELECT ?item ?en ?coord WHERE { VALUES (?en ?country) { ${[...pairs].join(' ')} } ?item rdfs:label ?en ; wdt:P17 ?country ; wdt:P625 ?coord . }`, 2) : [];
  } catch (error) {
    if (rows.length <= 3) {
      console.warn(`  skipped ${rows.map((r) => r.name).join(', ')}: ${error.message.slice(0, 80)}`);
      return;
    }
    const half = Math.ceil(rows.length / 2);
    await geoBatch(rows.slice(0, half));
    await geoBatch(rows.slice(half));
    return;
  }
  const items = new Map();
  for (const b of found) {
    const q = b.item.value.split('/').pop();
    const point = /Point\(([-\d.eE]+) ([-\d.eE]+)\)/.exec(b.coord.value);
    if (!point) continue;
    const item = items.get(q) ?? { q, en: new Set(), latitude: Number(point[2]), longitude: Number(point[1]), l: {} };
    item.en.add(b.en.value);
    items.set(q, item);
  }
  const matches = new Map();
  for (const row of rows) {
    const names = new Set([row.name, row.ascii, englishName(row)].map(loose));
    matches.set(
      row.id,
      [...items.values()].filter((it) => [...it.en].some((n) => names.has(loose(n))) && distanceKm(it, row) <= GEO_KM),
    );
  }
  const wantedItems = [...new Set([...matches.values()].flat().map((it) => it.q))];
  if (wantedItems.length) {
    const labels = await sparql(
      `SELECT ?item ?lang ?label WHERE { VALUES ?item { ${wantedItems.map((q) => `wd:${q}`).join(' ')} } ?item rdfs:label ?label . BIND(LANG(?label) AS ?lang) FILTER(?lang IN (${WD_LANGS.map((l) => `"${l}"`).join(',')})) }`,
    );
    for (const b of labels) {
      const item = items.get(b.item.value.split('/').pop());
      if (item) item.l[b.lang.value] = b.label.value;
    }
    const pops = await sparql(`SELECT ?item (MAX(?p) AS ?pop) WHERE { VALUES ?item { ${wantedItems.map((q) => `wd:${q}`).join(' ')} } ?item wdt:P1082 ?p . } GROUP BY ?item`);
    for (const b of pops) {
      const item = items.get(b.item.value.split('/').pop());
      if (item) item.p = Math.round(Number(b.pop.value)) || 0;
    }
  }
  for (const row of rows) {
    // Of the items with the town's name nearby, the best-known (most names), then the closest.
    const near = (matches.get(row.id) ?? []).sort((a, b) => Object.keys(b.l).length - Object.keys(a.l).length || distanceKm(a, row) - distanceKm(b, row));
    wd.geo[row.id] = near[0] ? { q: near[0].q, l: near[0].l, p: near[0].p ?? 0 } : 0;
  }
}

if (args.includes('--wikidata')) {
  wd.geo ??= {};
  // Towns missing a name their pages need, and every bigger town (100,000+), to check its population too.
  const missing = chosen.filter((row) => {
    if (wd.labels[row.id]) return false;
    const seen = wd.geo[row.id];
    if (seen !== undefined) return row.population >= 100_000 && seen !== 0 && !('p' in seen);
    return row.population >= 100_000 || [...localLangs(row.countryCode, row.admin1)].some((lang) => SCRIPT[lang] && !localName(row.id, lang, englishName(row), true, row.name, [row.name, row.ascii]));
  });
  console.log(`Wikidata: looking up ${missing.length} towns by name and place`);
  const size = 60;
  for (let i = 0; i < missing.length; i += size) {
    await geoBatch(missing.slice(i, i + size));
    if ((i / size) % 10 === 9) {
      saveWikidata();
      console.log(`  ${Math.min(i + size, missing.length)} of ${missing.length}`);
    }
    await sleep(400);
  }
  saveWikidata();
}

/* ---------------- Assembling the catalogue ---------------- */

const regionList = [...usedRegions].sort((a, b) => a.localeCompare(b));
const regionIndex = new Map(regionList.map((key, i) => [key, i]));

/** Local pages left out for want of a name in the language's script, per language. */
const unnamed = Object.fromEntries(PAGE_LANGS.map((l) => [l, 0]));
let corrected = 0;
const cities = [];
for (const row of chosen) {
  const name = englishName(row);
  const local = localLangs(row.countryCode, row.admin1);
  // GeoNames gives some towns their whole district's population; Wikidata says otherwise.
  const item = itemFits(row.id) ? wd.labels[row.id] || null : null;
  const geo = wd.geo?.[row.id] || null;
  const checked = (item ? wd.pop[row.id] : 0) || geo?.p || 0;
  let population = checked && row.population > checked * 3 ? checked : row.population;
  // An Indian "town" of 300,000+ whose figure no Wikidata entry confirms is a district's: rank it as a town.
  if (row.countryCode === 'IN' && !item && !checked && !pins.has(row.id) && row.population >= 300_000) population = UNVERIFIED_TOWN;
  if (population !== row.population) corrected++;
  const known = item || geo;
  const named = PAGE_LANGS.filter((l) => known?.l[l] || (alt.get(row.id) ?? []).some((a) => a.lang === l)).length;
  // Half a million people and known around the world (a Wikidata entry, or names in several languages).
  const big = row.feature === 'PPLC' || (population >= BIG && (Boolean(known) || named >= 5));
  const langs = new Set(big ? PAGE_LANGS : local);
  const names = {};
  for (const lang of PAGE_LANGS) {
    if (!langs.has(lang)) continue;
    const localized = localName(row.id, lang, name, local.has(lang), row.name, [row.name, row.ascii, name]);
    if (localized) {
      if (localized !== name) names[lang] = localized;
    } else if (SCRIPT[lang]) {
      langs.delete(lang);
      if (local.has(lang)) unnamed[lang]++;
    }
  }
  // A match by name and place is trusted as the town's own item only for a sizeable town (no same-named villages to mix up).
  const wikidata = item?.q ?? (alt.get(row.id) ?? []).find((a) => a.lang === 'wkdt' && /^Q\d+$/.test(a.name))?.name ?? (geo && population >= 100_000 ? geo.q : '');
  cities.push({
    id: row.id,
    name,
    countryCode: row.countryCode,
    latitude: row.latitude,
    longitude: row.longitude,
    population,
    ascii: row.ascii,
    regionKey: usedRegions.has(row.admin1) ? row.admin1 : null,
    capital: row.feature === 'PPLC',
    big,
    langs,
    names,
    wikidata,
  });
}

for (const [slug, m] of Object.entries(MANUAL)) {
  const countryCode = m.region.split('.')[0];
  const langs = new Set([...(m.big ? PAGE_LANGS : localLangs(countryCode, m.region))].filter((lang) => !SCRIPT[lang] || m.names[lang]));
  cities.push({
    id: m.id,
    slug,
    name: m.name,
    countryCode,
    latitude: m.latitude,
    longitude: m.longitude,
    population: m.population,
    ascii: m.name,
    regionKey: m.region,
    capital: false,
    big: Boolean(m.big),
    langs,
    names: Object.fromEntries(Object.entries(m.names).filter(([lang]) => langs.has(lang))),
    wikidata: '',
  });
}

// Addresses: the ones in use stay; then the biggest place of a name gets the plain
// slug, and the next ones add their state, then their country, to tell them apart.
const used = new Set(['country', 'en', ...PAGE_LANGS]);
const forms = { plain: 0, region: 0, country: 0, both: 0, id: 0 };
for (const city of cities) {
  if (!city.slug && pins.has(city.id)) city.slug = pins.get(city.id);
  if (city.slug) used.add(city.slug);
}
for (const city of cities.filter((c) => !c.slug).sort((a, b) => b.population - a.population || a.id - b.id)) {
  const base = slugify(city.name) || slugify(city.ascii) || String(city.id);
  const reg = city.regionKey ? slugify(admin1.get(city.regionKey).name) : '';
  const cc = city.countryCode.toLowerCase();
  const options = [
    ['plain', base],
    ['region', reg && reg !== base ? `${base}-${reg}` : null],
    ['country', `${base}-${cc}`],
    ['both', reg && reg !== base ? `${base}-${reg}-${cc}` : null],
    ['id', `${base}-${city.id}`],
  ];
  const [form, slug] = options.find(([, s]) => s && !used.has(s));
  forms[form]++;
  city.slug = slug;
  used.add(slug);
}

// Region names, in the languages its cities' pages use.
const regionLangs = new Map();
for (const city of cities) {
  if (!city.regionKey) continue;
  const set = regionLangs.get(city.regionKey) ?? new Set();
  for (const lang of city.langs) set.add(lang);
  regionLangs.set(city.regionKey, set);
}
const regionNames = regionList.map((key) => {
  const a = admin1.get(key);
  const out = {};
  for (const lang of PAGE_LANGS) {
    if (!regionLangs.get(key)?.has(lang)) continue;
    const localized = localName(a.id, lang, a.name, false, null, null);
    if (localized && localized !== a.name) out[lang] = localized;
  }
  return out;
});

/* ---------------- Writing ---------------- */

cities.sort((a, b) => b.population - a.population || a.id - b.id);
const countryCodes = [...new Set(cities.map((c) => c.countryCode))].sort();
const countryRows = Object.fromEntries(countryCodes.map((cc) => [cc, [countries.get(cc).name, slugify(countries.get(cc).name)]]));
if (new Set(Object.values(countryRows).map((r) => r[1])).size !== countryCodes.length) throw new Error('Two countries share a slug.');

const regionSlugs = new Set();
const regionRows = regionList.map((key) => {
  const a = admin1.get(key);
  const cc = key.split('.')[0];
  const code = key.slice(key.indexOf('.') + 1);
  let slug = slugify(a.name) || slugify(code);
  if (regionSlugs.has(`${cc}/${slug}`)) slug = `${slug}-${slugify(code)}`;
  regionSlugs.add(`${cc}/${slug}`);
  return [cc, code, a.name, slug];
});

const cityRows = cities.map((c) => [
  c.id,
  c.slug,
  c.name,
  c.regionKey ? regionIndex.get(c.regionKey) : -1,
  c.countryCode,
  round3(c.latitude),
  round3(c.longitude),
  c.population,
  (c.capital ? 1 : 0) | (c.big ? 2 : 0),
  bitsFromLangs(c.langs),
  c.wikidata,
]);

const header = '// Generated by scripts/build-cities.mjs from GeoNames (CC BY 4.0) and Wikidata (CC0). Do not edit by hand.\n';
writeFileSync(
  DATA_FILE,
  `${header}
/** Country code: [English name, slug]. */
export const COUNTRIES = ${JSON.stringify(countryRows)};

/** [country code, GeoNames admin1 code, English name, slug] */
export const REGIONS = [
${regionRows.map((r) => JSON.stringify(r)).join(',\n')},
];

/** [GeoNames id, slug, English name, region index (-1: none), country code, latitude, longitude, population, flags (1 capital, 2 big), page languages (bits in PAGE_LANGS order), Wikidata id] */
export const CITY_ROWS = [
${cityRows.map((r) => JSON.stringify(r)).join(',\n')},
];
`,
);
const nameEntries = cities.filter((c) => Object.keys(c.names).length).map((c) => `${JSON.stringify(String(c.id))}:${JSON.stringify(c.names)}`);
writeFileSync(
  NAMES_FILE,
  `${header}
/** GeoNames id: the city's names in its page languages, where they differ from the English one. */
export const CITY_NAMES = {
${nameEntries.join(',\n')},
};

/** Region names in the page languages, in REGIONS order. */
export const REGION_NAMES = [
${regionNames.map((r) => JSON.stringify(r)).join(',\n')},
];
`,
);

/* ---------------- Report ---------------- */

const slugs = new Set(cities.map((c) => c.slug));
if (slugs.size !== cities.length) throw new Error('Duplicate slugs.');
const missingPins = [...pins.values()].filter((slug) => !slugs.has(slug));
if (missingPins.length) throw new Error(`Listed cities left out: ${missingPins.join(', ')}`);
const pages = Object.fromEntries(PAGE_LANGS.map((l) => [l, cities.filter((c) => c.langs.has(l)).length]));
const totalPages = cities.length + Object.values(pages).reduce((a, b) => a + b, 0);
const withItem = chosen.filter((r) => wd.labels[r.id]).length;
console.log(`${cities.length} cities in ${countryCodes.length} countries, ${regionList.length} regions; ${duplicates} duplicate entries skipped`);
console.log(`Wikidata: ${withItem} of ${chosen.length} towns found, ${Object.keys(wd.labels).length} lookups cached; ${corrected} populations corrected; ${cities.filter((c) => c.big).length} big`);
console.log(`slugs: ${JSON.stringify(forms)}; ${pins.size} kept from the current catalogue`);
console.log(`pages: ${totalPages} in all; English ${cities.length};`, Object.entries(pages).map(([l, n]) => `${l} ${n}`).join(', '));
console.log('local pages left out without a name in the script:', Object.entries(unnamed).filter(([, n]) => n).map(([l, n]) => `${l} ${n}`).join(', '));
console.log(`wrote ${DATA_FILE} and ${NAMES_FILE}`);
