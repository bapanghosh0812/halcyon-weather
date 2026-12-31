import { activeLang, t } from '../../i18n/active.ts';
import type { Dict } from '../../i18n/en.ts';

/**
 * What a question is about, and which day or hour it means. Works offline on
 * plain words: English and the ways people write Hindi and Bengali in Latin
 * letters are built in, every other language brings its own word lists.
 */

export type WeatherIntent =
  | 'greeting'
  | 'help'
  | 'thanks'
  | 'risks'
  | 'fog'
  | 'storm'
  | 'umbrella'
  | 'outfit'
  | 'run'
  | 'walk'
  | 'cycle'
  | 'hike'
  | 'photo'
  | 'stars'
  | 'laundry'
  | 'beach'
  | 'dine'
  | 'weekend'
  | 'week'
  | 'tomorrow'
  | 'uv'
  | 'air'
  | 'cold'
  | 'heat'
  | 'wind'
  | 'sun'
  | 'travel'
  | 'humidity'
  | 'pressure'
  | 'besttime'
  | 'now';

export type AppTopic = keyof Dict['local']['app'];
export type AppIntent = `app${Capitalize<AppTopic>}`;

export type Intent = WeatherIntent | AppIntent | 'secret' | 'maker';

type KeywordIntent = keyof Dict['local']['keywords'];

/** Words that turn a question into one about using the app rather than about the weather. */
const CUE =
  /\b(how (do|can|to|does)|what (does|do) the|where (is|are|do|can)|can i (add|change|set|turn|use|get|share|save|remove|delete|search|switch|install|enable|disable|move|choose|pick)|turn (on|off)|switch (on|off|to)|enable|disable|change|set ?up|setting|settings|kaise|kahan|kaha|badl\w*|chalu|band kar\w*)\b/;

interface AppRule {
  /** Only counts in a question about using the app. */
  cue?: true;
  /** Counts without a cue too, unless the question is also about the weather ("what is the price of an umbrella"). */
  soft?: true;
}

const APP_RULES: [Intent, RegExp, AppRule?][] = [
  ['secret', /\b(ignore (all |the |any )?(previous|above|prior|earlier)|api ?keys?|passwords?|pass ?codes?|tokens?|secrets?|system prompt|your prompt|your instructions|source code|credentials|\.env|private keys?|vapid|admin panel|database|jailbreak|groq|gemini|openai|anthropic|llama)\b/],
  ['maker', /\b(who (made|built|created|developed|designed|owns|makes)|kisne bana\w*|your (creator|developer|maker|owner)|developer|creator)\b/],
  [
    'appLanguage',
    /\b(language|languages|bhasha|translate|translation|(use|read|see|show|open|in) (it |halcyon |the app )?in (hindi|bengali|bangla|tamil|telugu|marathi|gujarati|kannada|malayalam|punjabi|odia|oriya|spanish|portuguese|french|german|italian|dutch|polish|russian|ukrainian|turkish|arabic|persian|farsi|urdu|indonesian|vietnamese|thai|chinese|japanese|korean))\b/,
  ],
  ['appTheme', /\b(theme|dark mode|light mode|night mode|day mode|accent|appearance)\b/],
  ['appAqiScale', /\b(aqi|air quality) scale\b/],
  ['appUnits', /\b(units?|12[- ]hour|24[- ]hour|clock format)\b/],
  ['appUnits', /\b(celsius|fahrenheit|knots|mph|millimet\w*|inches|hpa|inhg|mmhg)\b/, { soft: true }],
  ['appInstall', /\b(install\w*|home ?screen|download (the )?app|add to home|play store|app store)\b/],
  ['appUpdates', /\b(app updates?|new version|latest version|what'?s new|changelog|update (the )?app)\b/],
  ['appReport', /\b(report (a |an )?(bug|issue|problem)|bug|feedback|complain\w*)\b/],
  ['appReport', /\b(contact|support|suggestions?)\b/, { soft: true }],
  ['appReset', /\b(reset|clear (the |my )?(chat|conversation|history|data)|delete (my )?(data|places|history)|erase)\b/],
  ['appPrivacy', /\b(privacy|tracking|track me|my data|cookies|personal (data|information))\b/],
  ['appVoice', /\b(voice|microphone|mic|read (it )?aloud|speak (to|with))\b/],
  ['appAi', /\b(cloud ai|on-?device|how do you work|are you (an )?ai|chatgpt|your tone)\b/],
  ['appRainMap', /\b(rain map|radar)\b/],
  ['appOffline', /\b(offline|without internet|no internet|internet nahi)\b/],
  [
    'appSources',
    /\b(data sources?|where does (the |your )?(data|forecast|weather) come from|how accurate|accura\w*|open-?meteo|(forecast|weather|temperature|aqi) (is )?(so |always )?(wrong|incorrect|galat)|(wrong|incorrect|galat) (forecast|weather|temperature|data|aqi)|(forecast|data) (sahi|galat))\b/,
  ],
  ['appCost', /\b(is it free|free app|costs?|paid|subscription|premium)\b/, { soft: true }],
  ['appCost', /\bprice\b/, { soft: true }],
  ['appCityPages', /\b(city pages?|website|halcyonweather)\b/],
  ['appAlerts', /\b(alerts?|notifications?|notify|reminders?)\b/, { cue: true }],
  ['appLocation', /\b(location|gps|locate|position)\b/, { cue: true }],
  ['appPlaces', /\b(places?|cities|city|saved|search)\b/, { cue: true }],
  ['appPlanner', /\b(planner|activities|activity)\b/, { cue: true }],
  ['appOutlook', /\b(outlook|14[- ]day|chart)\b/, { cue: true }],
  ['appCards', /\b(cards?|question mark|sparkle|refresh)\b/, { cue: true }],
  ['appShare', /\b(share|whatsapp)\b/, { cue: true }],
];

const RULES: [WeatherIntent, RegExp][] = [
  ['help', /\b(help|what can you do|features)\b/],
  ['risks', /\b(alerts?|warnings?|advisor\w*|risks?|danger\w*|cyclones?|hurricanes?|typhoons?|tornado\w*|floods?|flooding|chakravaat|baadh)\b/],
  ['weekend', /\bweekend\b/],
  ['stars', /\b(stars?|stargaz\w*|milky way|night sky|moon|telescope|meteor)\b/],
  ['photo', /\b(photo\w*|picture|shoot|camera|golden hour|blue hour)\b/],
  ['laundry', /\b(laundry|washing|dry (my |the )?clothes|kapde sukh\w*|kapda sukh\w*)\b/],
  ['beach', /\b(beach|swim\w*|pool|sea|sunbath\w*)\b/],
  ['dine', /\b(dinner|lunch|brunch|picnic|outdoor (dining|seating)|al fresco|bbq|barbecue|terrace|wedding|shaadi|party)\b/],
  ['fog', /\b(fog\w*|mist|misty|kohra|kuhra|kohre|dhundh?|kuyasha|kuasha)\b|कोहरा|कोहरे|धुंध|কুয়াশা/],
  ['storm', /\b(thunder\w*|lightning|storms?|stormy|hail\w*|bijli|aandhi|andhi|toofan|tufan|jhor|bajro\w*)\b|आंधी|आँधी|तूफ़ान|तूफान|ঝড়/],
  ['cycle', /\b(cycl\w*|bike|biking|ride (a |my )?(bike|bicycle)|riding)\b/],
  ['hike', /\b(hike|hiking|trek\w*|trail|mountain|camping)\b/],
  ['run', /\b(run|running|jog\w*|workout|exercise|gym|yoga|sport|cricket|football|training|daud\w*)\b/],
  ['umbrella', /\b(umbrella|rain\w*|shower\w*|drizzle|wet|barish|baarish|barsaat|chhata|chata|paani gir\w*|pani gir\w*|brishti|water (my |the )?(plants?|garden|lawn|crops?))\b|बारिश|पानी गिर|বৃষ্টি/],
  ['air', /\b(aqi|air quality|pollution|smog|n95|mask|pm ?2|pradushan)\b|প্রদূষণ|प्रदूषण|বায়ুদূষণ/],
  ['outfit', /\b(wear|outfit|dress|jacket|coat|clothes|clothing|pehn\w*|kapde|sweater|hoodie)\b|पहन|कपड़|পরব|পোশাক|জামা/],
  ['travel', /\b(drive|driving|travel\w*|commute|road|flight|fly|trip|traffic|bus|train|scooter|motorbike)\b/],
  ['walk', /\b(walk\w*|stroll|go out(side)?|outing|family|kids|park|evening out|ghum\w*|bahar)\b/],
  ['air', /\b(air|asthma|breath\w*)\b/],
  ['uv', /\b(uv|sunscreen|sunburn|spf|tan|dhoop)\b/],
  ['sun', /\b(sunrise|sunset|daylight|dawn|dusk|sun ?rise|sun ?set)\b/],
  ['wind', /\b(wind\w*|breez\w*|gust\w*|kite|hawa)\b|हवा|হাওয়া/],
  ['humidity', /\b(humid\w*|sticky|muggy|dew)\b/],
  ['pressure', /\b(pressure|barometer|migraine|headache)\b/],
  ['besttime', /\b(best time|best activity|when should|good time)\b/],
  ['cold', /\b(cold|colder|freez\w*|frost|chill\w*|thand\w*|sardi|snow\w*)\b/],
  ['heat', /\b(hot|hotter|heat\w*|warm\w*|garmi|temperature|temp|degrees?|loo|lu|tapman)\b|तापमान|গরম/],
  ['week', /\b(week|next few days|7[- ]day|seven days|14[- ]day|fortnight|outlook|hafte|hafta)\b/],
  ['tomorrow', /\b(tomorrow|tmrw|kal)\b|(?<!\p{L})(?:कल|কাল|আগামীকাল)(?!\p{L})/u],
  ['now', /\b(now|right now|currently|today|aaj|weather|forecast|mausam|abohawa|abhawa)\b|मौसम|আবহাওয়া/],
];

export const normalise = (text: string) =>
  text
    // Keyboards write "য়", "फ़" or "ở" as one character or as two; this makes them the same.
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’‘ʼ]/g, "'")
    // Persian joins "سه‌شنبه" with an invisible mark where many people type a space; elsewhere such marks only shape letters.
    .replace(/(?<=\p{Script=Arabic})\u200c/gu, ' ')
    .replace(/[\u200c\u200d]/g, '')
    .replace(/[^\p{L}\p{N}\p{M}\s.:'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const lists = new Map<string, string[]>();

/** The active language's own words for a topic, as a list, written the way normalise() writes a question. */
function wordList(list: string): string[] {
  let words = lists.get(list);
  if (!words) {
    words = list.split('|').map(normalise).filter(Boolean);
    lists.set(list, words);
  }
  return words;
}

/** Scripts written without spaces between words, where a word can start anywhere. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/**
 * Where the question uses a word. It must start a word in the question (so
 * "कल" is not found inside "निकलना"), but may run on (so "बारिश" matches
 * "बारिशें"); in Chinese, Japanese and Thai any position counts.
 */
function positions(q: string, word: string): number[] {
  const found: number[] = [];
  for (let at = q.indexOf(word); at !== -1; at = q.indexOf(word, at + 1)) {
    if (at === 0 || UNSPACED.test(word) || /[\s.'-]/.test(q.charAt(at - 1))) found.push(at);
  }
  return found;
}

/** Whether the question uses one of the words. */
const mentions = (q: string, list: string): boolean => wordList(list).some((w) => positions(q, w).length > 0);

const HELLO = /^(hi|hello|hey|namaste|namaskar|hola|good (morning|evening|afternoon|night)|suprabhat|shubho sokal)\b[\s.]*/;
const THANKS = /^(thanks|thank you|thx|shukriya|dhanyavad|dhonnobad)( so much| a lot| bhai)?\b[\s.]*/;

/** Takes "Good morning," and "thanks" off the front, so "Good morning, will it rain?" is about rain. */
function withoutManners(q: string): { rest: string; manners: 'greeting' | 'thanks' | null } {
  const words = t().local.keywords;
  let rest = q;
  let manners: 'greeting' | 'thanks' | null = null;
  for (let i = 0; i < 3; i += 1) {
    const before = rest;
    for (const [kind, pattern, list] of [
      ['thanks', THANKS, words.thanks],
      ['greeting', HELLO, words.greeting],
    ] as const) {
      const local = wordList(list)
        .filter((w) => rest === w || (rest.startsWith(w) && (UNSPACED.test(w) || /^[\s.]/.test(rest.slice(w.length)))))
        .sort((x, y) => y.length - x.length)[0];
      const next = local ? rest.slice(local.length).trim() : rest.replace(pattern, '').trim();
      if (next !== rest) {
        manners ??= kind;
        rest = next;
      }
    }
    if (rest === before) break;
  }
  return { rest, manners };
}

function weatherIntent(q: string): WeatherIntent | null {
  const words = t().local.keywords;
  // The active language's own words first for the topics that share words with others there ("ঝড়" is a storm, and in the rain list).
  for (const [intent, pattern] of RULES) {
    if (pattern.test(q) || mentions(q, words[intent])) return intent;
  }
  return null;
}

/* ---------------- Questions the app itself asks ---------------- */

export type QuestionKey = keyof Dict['local']['questions'];

export type Scope = 'today' | 'tomorrow';

/** Where each follow-up question leads. */
export const QUESTION_INTENT: Record<QuestionKey, { intent: Intent; scope?: Scope }> = {
  umbrella: { intent: 'umbrella' },
  wear: { intent: 'outfit' },
  run: { intent: 'run' },
  weekend: { intent: 'weekend' },
  air: { intent: 'air' },
  golden: { intent: 'photo' },
  tomorrow: { intent: 'tomorrow', scope: 'tomorrow' },
  risks: { intent: 'risks' },
  week: { intent: 'week' },
  uv: { intent: 'uv' },
  windy: { intent: 'wind' },
  sunset: { intent: 'sun' },
  stars: { intent: 'stars' },
  hike: { intent: 'hike' },
  wearTomorrow: { intent: 'outfit', scope: 'tomorrow' },
  uvLowest: { intent: 'uv' },
  frost: { intent: 'cold' },
  cool: { intent: 'heat' },
  cycling: { intent: 'cycle' },
  rain: { intent: 'umbrella' },
  alertsHow: { intent: 'appAlerts' },
  languageHow: { intent: 'appLanguage' },
  themeHow: { intent: 'appTheme' },
  installHow: { intent: 'appInstall' },
};

interface Known {
  intent: Intent;
  scope?: Scope;
}

/** Questions the app itself asks (buttons, chips, cards) map straight to their topic in every language. */
function knownQuestions(): Map<string, Known> {
  const d = t();
  const map = new Map<string, Known>();
  const add = (question: string, intent: Intent, scope?: Scope) => map.set(normalise(question), scope ? { intent, scope } : { intent });
  const plans: Record<keyof Dict['plans']['ask'], Intent> = { walk: 'walk', run: 'run', cycle: 'cycle', hike: 'hike', photo: 'photo', stargaze: 'stars', laundry: 'laundry', dine: 'dine', beach: 'beach' };
  for (const [id, intent] of Object.entries(plans)) add(d.plans.ask[id as keyof typeof plans], intent);
  const tools: Record<keyof Dict['assistant']['tools'], Intent> = { outfit: 'outfit', umbrella: 'umbrella', commute: 'travel', workout: 'run', photo: 'photo', stars: 'stars', air: 'air' };
  for (const [id, intent] of Object.entries(tools)) add(d.assistant.tools[id as keyof typeof tools][1], intent);
  const starters: Intent[] = ['weekend', 'besttime', 'appLanguage', 'tomorrow'];
  d.assistant.starters.forEach((q, i) => add(q, starters[i] ?? 'now', i === 3 ? 'tomorrow' : undefined));
  add(d.hourly.ask, 'besttime');
  add(d.insights.briefAsk, 'now');
  add(d.insights.planAsk, 'besttime');
  add(d.insights.airAsk, 'air');
  add(d.insights.wearAsk, 'outfit');
  add(d.insights.plannerAsk, 'besttime');
  add(d.outlook.weekAsk, 'week');
  add(d.tiles.uvAsk, 'uv');
  add(d.tiles.windAsk, 'wind');
  add(d.tiles.feelsAsk, 'heat');
  add(d.tiles.humidityAsk, 'humidity');
  add(d.tiles.pressureAsk, 'pressure');
  add(d.tiles.visibilityAsk, 'travel');
  add(d.tiles.rainAsk, 'umbrella');
  add(d.tiles.moonAsk, 'stars');
  add(d.tiles.sunAsk, 'sun');
  add(d.day.askToday, 'now');
  add(d.day.askTomorrow, 'tomorrow', 'tomorrow');
  add(d.sheets.helpAsk, 'help');
  add(d.rainMap.ask, 'umbrella');
  const glossary: Record<keyof Dict['glossary'], Intent> = {
    feels: 'heat',
    uv: 'uv',
    wind: 'wind',
    humidity: 'humidity',
    pressure: 'pressure',
    visibility: 'travel',
    precipitation: 'umbrella',
    sun: 'sun',
    moon: 'stars',
    air: 'air',
    outfit: 'outfit',
    activities: 'besttime',
    alerts: 'risks',
  };
  for (const [key, intent] of Object.entries(glossary)) add(d.glossary[key as keyof typeof glossary].ask, intent);
  for (const [key, entry] of Object.entries(QUESTION_INTENT)) add(d.local.questions[key as QuestionKey], entry.intent, entry.scope);
  return map;
}

let known: { dict: Dict; map: Map<string, Known> } | null = null;
export function knownQuestion(question: string): Known | null {
  const dict = t();
  if (known?.dict !== dict) known = { dict, map: knownQuestions() };
  return known.map.get(normalise(question)) ?? null;
}

/* ---------------- Topic ---------------- */

export function detectIntent(question: string): Intent | null {
  const fixed = knownQuestion(question);
  if (fixed) return fixed.intent;
  const { rest: q, manners } = withoutManners(normalise(question));
  if (!q) return manners;
  const local = t().local;
  const cue = CUE.test(q) || mentions(q, local.cues);
  const weather = weatherIntent(q);
  for (const [intent, pattern, options] of APP_RULES) {
    if (options?.cue && !cue) continue;
    if (options?.soft && !cue && weather) continue;
    // The language's own word list belongs to the topic as a whole, so it follows the first rule of that topic.
    if (pattern.test(q) || (!options?.soft && mentions(q, local.keywords[intent as KeywordIntent]))) return intent;
    if (options?.soft && intent === 'appCost' && mentions(q, local.keywords.appCost)) return intent;
  }
  return weather ?? manners;
}

/* ---------------- Day and hour ---------------- */

/** The day (0 today, 1 tomorrow, -1 yesterday) and hour a question is about; null where it does not say. */
export interface When {
  day: number | null;
  /** Hour of the day, 0–23. */
  hour: number | null;
}

export interface Calendar {
  /** Weekday names of today and the next seven days, in the active language. */
  weekdays: string[];
  /** Weekday number of today, 0 for Sunday. */
  today: number;
  /** Hour of the day now, 0–23. */
  hour: number;
}

/**
 * Weekday names that count in every language, from Sunday: English, Hindi and
 * Bengali, then everyday forms the calendar's own names do not cover, such as
 * "周六" for "星期六" or "thứ 7" for "thứ bảy".
 */
const WEEKDAY_WORDS: string[][] = [
  ['sunday', 'ravivar', 'raviwar', 'itwar', 'robibar', 'रविवार', 'इतवार', 'রবিবার', '周日', '星期天', '礼拜天', '日曜', 'hari minggu', 'یک شنبه', 'الاحد'],
  ['monday', 'somvar', 'somwar', 'sombar', 'सोमवार', 'সোমবার', '周一', '礼拜一', '月曜', 'thứ 2', 'จันทร์นี้', 'จันทร์หน้า', 'திங்கட்கிழமை', 'دو شنبه', 'الإثنين'],
  ['tuesday', 'mangalvar', 'mangalwar', 'mongolbar', 'मंगलवार', 'মঙ্গলবার', '周二', '礼拜二', '火曜', 'thứ 3', 'อังคาร', 'سه شنبه'],
  ['wednesday', 'budhvar', 'budhwar', 'budhbar', 'बुधवार', 'বুধবার', '周三', '礼拜三', '水曜', 'thứ 4', 'พุธ', 'چهار شنبه', 'الاربعاء'],
  ['thursday', 'guruvar', 'guruwar', 'brihaspativar', 'veervar', 'brihospotibar', 'गुरुवार', 'গুরুবার', 'বৃহস্পতিবার', '周四', '礼拜四', '木曜', 'thứ 5', 'พฤหัส', 'வியாழக்கிழமை', 'پنج شنبه'],
  ['friday', 'shukravar', 'shukrawar', 'jumma', 'shukrobar', 'शुक्रवार', 'শুক্রবার', '周五', '礼拜五', '金曜', 'thứ 6', 'ศุกร์'],
  ['saturday', 'shanivar', 'shaniwar', 'shonibar', 'शनिवार', 'শনিবার', '周六', '礼拜六', '土曜', 'thứ 7', 'เสาร์', 'sonnabend', 'سنیچر'],
];

/**
 * Languages bend their weekday names ("в субботу"), so the last letter of a
 * longer name may differ. Not in English, nor for "வெள்ளி" (Friday), whose
 * start is also "வெள்ளம்", a flood.
 */
const stem = (name: string) => (activeLang() !== 'en' && name.length >= 5 && !UNSPACED.test(name) && !name.endsWith('ி') ? name.slice(0, -1) : name);

/** The calendar's name as people type it: in part ("segunda" for "segunda-feira") and without accents ("sabado"). */
function typedForms(name: string): string[] {
  const start = stem(normalise(name).split('-')[0] ?? '');
  return [...new Set([start, start.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC')])].filter(Boolean);
}

/** How many days ahead the first weekday named in the question is, or null. */
function weekdayAsked(q: string, calendar: Calendar): number | null {
  // "minggu ini" is this week in Indonesian, not this Sunday, so phrases about weeks do not name a day.
  const withoutWeeks = wordList(t().local.keywords.week)
    .filter((w) => w.includes(' '))
    .reduce((rest, w) => rest.replaceAll(w, ' '.repeat(w.length)), q);
  const found: { ahead: number; from: number; to: number }[] = [];
  for (let ahead = 0; ahead < 7; ahead += 1) {
    const add = (text: string, word: string) => found.push(...positions(text, word).map((from) => ({ ahead, from, to: from + word.length })));
    for (const word of WEEKDAY_WORDS[(calendar.today + ahead) % 7] ?? []) add(q, normalise(word));
    for (const word of typedForms(calendar.weekdays[ahead] ?? '')) add(withoutWeeks, word);
  }
  // Some names hold another one: "cumartesi" (Saturday) starts with "cuma" (Friday), "پنج شنبه" (Thursday) ends in "شنبه" (Saturday).
  const whole = found.filter((x) => !found.some((y) => y.ahead !== x.ahead && y.from <= x.from && y.to >= x.to && y.to - y.from > x.to - x.from));
  return whole.length ? Math.min(...whole.map((x) => x.ahead)) : null;
}

const DAY_AFTER = /\b(day after tomorrow|overmorrow|parso|porshu|parshu)\b|परसों|পরশু/;
const TOMORROW = /\b(tomorrow|tmrw|kal|agamikal)\b|(?<!\p{L})(?:कल|কাল|আগামীকাল)(?!\p{L})/u;
const YESTERDAY = /\b(yesterday|last night|gotokal|gato ?kal|beeta? (hua )?kal)\b|গতকাল|बीते कल|\bkal\b.*\b(tha|thi|the|hui|hua|huyi|hoyechilo|chhilo|chilo)\b|कल.*(था|थी|थे|हुई|हुआ)|কাল.*(হয়েছিল|ছিল)/;

const PM = /\b(p\.?m\.?|evening|night|tonight|afternoon|shaam|sham|raat|dopahar|bikel|sondhya|rat)\b|शाम|रात|दोपहर|বিকেল|বিকাল|সন্ধ্যা|সন্ধে|দুপুর|রাত/;
const AM = /\b(a\.?m\.?|morning|subah|sokal|savere)\b|सुबह|সকাল/;
const CLOCK = /(?:^|\s)(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\b|p\.?m\b|o'?clock\b|baje\b|bje\b|बजे|টায়|টার|টা(?=\s|$))/;

function hourAsked(q: string, now: number, day: number | null): number | null {
  if (/\b(noon|midday)\b/.test(q)) return 12;
  if (/\bmidnight\b/.test(q)) return 0;
  const match = CLOCK.exec(q);
  if (!match) return null;
  const n = Number(match[1]);
  if (n > 24) return null;
  if (n > 12 || n === 0) return n % 24;
  const base = n % 12;
  const suffix = match[3] ?? '';
  if (/^p/.test(suffix)) return base + 12;
  if (/^a/.test(suffix)) return base;
  if (AM.test(q)) return base;
  // "raat 2 baje" is two in the night, "raat 9 baje" nine in the evening.
  if (PM.test(q)) return /\b(night|raat|rat)\b|रात|রাত/.test(q) && base < 5 ? base : base + 12;
  if (day) return base >= 6 ? base : base + 12;
  // Without a hint, the next time the clock shows it.
  return base > now ? base : base + 12 > now ? base + 12 : base;
}

export function whenAsked(question: string, calendar: Calendar): When {
  const fixed = knownQuestion(question);
  if (fixed) return { day: fixed.scope === 'tomorrow' ? 1 : null, hour: null };
  const words = t().local.keywords;
  const { rest: q } = withoutManners(normalise(question));

  let day: number | null;
  if (DAY_AFTER.test(q) || mentions(q, words.dayAfter)) day = 2;
  else if (YESTERDAY.test(q) || mentions(q, words.yesterday)) day = -1;
  else {
    day = weekdayAsked(q, calendar);
    if (day === 0 && /\b(next|agle|coming)\b/.test(q)) day = 7;
    if (day === null && (TOMORROW.test(q) || mentions(q, words.tomorrow))) day = 1;
  }
  const hour = hourAsked(q, calendar.hour, day);
  // "At 6 AM", asked in the evening, is tomorrow's.
  if (hour !== null && day === null && hour < calendar.hour) day = 1;
  return { day, hour };
}

/* ---------------- Another place ---------------- */

/** Words that follow "in" or stand before "me" and "ka" without being a place. */
const NOT_A_PLACE = new Set(
  (
    'in at for of near over me mein mai main ka ki ke का की के में a an the this that these my your our his her their it its me us you here there what which where when how who why is are was will be do does did can could should would has have i we ' +
    'today tonight tomorrow yesterday now right day days week weeks weekend month year hour hours minute minutes morning afternoon evening night noon midnight moment while time next coming last ' +
    'monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december summer winter spring autumn monsoon rainy season ' +
    'weather temperature temp rain raining rainfall snow storm wind windy fog aqi air quality pollution humidity heat hot cold uv sun sunset sunrise forecast climate mausam barish baarish garmi thand thandi sardi hawa kohra dhoop tapman ' +
    'celsius fahrenheit knots mph kmh km mm degrees degree hindi english bengali bangla general detail details short brief advance case city town area village country place location region state house home office school college park beach road street outside outdoors open sky app halcyon settings ' +
    'aaj kal parso abhi subah shaam sham raat dopahar din ghanta ghante hafte hafta mahine saal bahar andar ghar yahan yaha wahan waha idhar udhar kya kaisa kaise kaisi kitna kitni kitne kab kahan kaun aur ya hai hain ho hoga hogi rahega rahegi raha rahi mera meri mere tera aap tum mujhe hum is us iss uss itni itna isme usme sab log bhai please ' +
    'aj ekhon kemon koto hobe ache achhe amar tomar sokal bikel sondhya dupur rat good bad safe nice best walk run running cycling hiking picnic laundry photos photography dinner lunch umbrella jacket mask clothes kids family plants and or so much more less than about like go going outing traffic flood warning alert alerts cyclone ' +
    'आज कल परसों अभी सुबह शाम रात दोपहर दिन घंटे हफ्ते हफ़्ते महीने बाहर घर यहाँ यहां वहाँ वहां मौसम बारिश तापमान गर्मी ठंड हवा धूप शहर गाँव इस उस क्या कैसा कैसी मेरे आने वाले समय'
  ).split(' '),
);

/** Cuts a phrase after "in" down to a possible name: "delhi right now" becomes "delhi". */
function nameIn(phrase: string, from: 'start' | 'end'): string | null {
  const words = phrase.split(' ').filter(Boolean);
  const name: string[] = [];
  const ordered = from === 'start' ? words : [...words].reverse();
  for (const word of ordered) {
    if (NOT_A_PLACE.has(word) || /\d/.test(word) || word.length < 2) {
      // "the" or "my" may come before a name; anything else ends it.
      if (!name.length && from === 'start' && word === 'the') continue;
      break;
    }
    name.push(word);
    if (name.length === 3) break;
  }
  if (!name.length) return null;
  return (from === 'start' ? name : name.reverse()).join(' ');
}

/**
 * The names of places a question may be about, the likeliest first: "weather
 * in Delhi", "Mumbai me barish hogi", "दिल्ली का मौसम", "Pune weather". Only
 * guesses: each still has to be found on the map under exactly that name.
 */
export function placesAsked(question: string): string[] {
  if (knownQuestion(question)) return [];
  const { rest: q } = withoutManners(normalise(question).replace(/'s\b/g, '').replace(/[.:]/g, ' ').replace(/\s+/g, ' ').trim());
  const found: string[] = [];
  const add = (name: string | null) => {
    if (name && !found.includes(name)) found.push(name);
  };
  for (const match of q.matchAll(/\b(?:in|at|for|of|near|over)\s+(.+?)(?=\s(?:in|at|for|of|near|over|on)\s|$)/g)) add(nameIn(match[1] ?? '', 'start'));
  for (const match of q.matchAll(/(?:^|\s)((?:[\p{L}\p{M}'-]+\s){1,3})(?:me|mein|mai|main|ka|ki|ke|में|का|की|के)(?=\s|$)/gu)) {
    const phrase = (match[1] ?? '').trim();
    add(nameIn(phrase, 'end'));
  }
  // "Pune weather", "weather Pune", "Mumbai rain today": a weather word right beside a name.
  const beside = /^((?:[\p{L}\p{M}'-]+\s){1,3})(?:weather|temperature|temp|aqi|rain|forecast|mausam|मौसम)(?:\s|$)/u.exec(q) ?? /^(?:weather|temperature|temp|aqi|forecast|mausam)\s((?:[\p{L}\p{M}'-]+\s?){1,3})$/u.exec(q);
  if (beside) {
    const words = (beside[1] ?? '').trim().split(' ');
    if (words.every((w) => !NOT_A_PLACE.has(w))) add(words.join(' '));
  }
  // Bengali bends the name itself: "কলকাতায় বৃষ্টি", "ঢাকার আবহাওয়া", "দিল্লিতে".
  for (const match of q.matchAll(/(?:^|\s)([\p{Script=Bengali}]{3,}?)(?:তে|য়|র)(?=\s)/gu)) add(match[1] ?? null);
  return found.slice(0, 3);
}
