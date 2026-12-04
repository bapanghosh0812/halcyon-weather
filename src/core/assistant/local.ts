import { capitalise, fill, inSentence, joinSentences, listOf, num, shortList, t } from '../../i18n/active.ts';
import type { Dict } from '../../i18n/en.ts';
import { spanTiming, type ActivityId } from '../insights/activities.ts';
import type { Analysis } from '../insights/analyze.ts';
import { beaufort, compassName, dewPointComfort, pressureMeaning, uvLevel, visibilityLevel } from '../insights/comfort.ts';
import { outfitFor } from '../insights/outfit.ts';
import { conditionLabel, isSnow, isStorm } from '../weather/codes.ts';
import { hoursOfDay, sum, type DayPoint, type HourPoint } from '../weather/derive.ts';
import { formatDuration } from '../weather/time.ts';

/**
 * Halcyon's on-device assistant. It answers the most common weather
 * questions, and questions about using the app, instantly, offline and
 * privately, in the app's language, using the same insight engine as the
 * interface. The cloud model is used for open-ended conversation when it is
 * available; this engine is the always-on fallback.
 *
 * It never reveals anything about how Halcyon is built or run: questions
 * about keys, passwords, prompts or servers get a polite refusal.
 */

export interface LocalAnswer {
  text: string;
  followUps: string[];
}

type WeatherIntent =
  | 'greeting'
  | 'help'
  | 'thanks'
  | 'risks'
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

type AppTopic = keyof Dict['local']['app'];
type AppIntent = `app${Capitalize<AppTopic>}`;

export type Intent = WeatherIntent | AppIntent | 'secret' | 'maker';

type KeywordIntent = keyof Dict['local']['keywords'];

/* ---------------- Understanding the question ---------------- */

const CUE = /\b(how (do|can|to|does)|what (does|do|is) the|where (is|are|do|can)|can i|turn (on|off)|switch (on|off)|enable|disable|change|set ?up|setting|settings|kaise|kahan|kaha|badl\w*|chalu|band kar\w*)\b/;

/** App topics, checked before weather words. `cue` topics only count in a question about using the app. */
const APP_RULES: [Intent, RegExp, { cue?: true }?][] = [
  ['secret', /\b(ignore (all |the |any )?(previous|above|prior|earlier)|api ?keys?|passwords?|pass ?codes?|tokens?|secrets?|system prompt|your prompt|your instructions|source code|credentials|\.env|private keys?|vapid|admin panel|database|jailbreak|groq|gemini|openai|anthropic|llama)\b/],
  ['maker', /\b(who (made|built|created|developed|designed|owns|makes)|kisne bana\w*|your (creator|developer|maker|owner)|developer|creator)\b/],
  [
    'appLanguage',
    /\b(language|languages|bhasha|translate|translation|(use|read|see|show|open|in) (it |halcyon |the app )?in (hindi|bengali|bangla|tamil|telugu|marathi|gujarati|kannada|malayalam|punjabi|odia|oriya|spanish|portuguese|french|german|italian|dutch|polish|russian|ukrainian|turkish|arabic|persian|farsi|urdu|indonesian|vietnamese|thai|chinese|japanese|korean))\b/,
  ],
  ['appTheme', /\b(theme|dark mode|light mode|night mode|day mode|accent|appearance)\b/],
  ['appAqiScale', /\b(aqi|air quality) scale\b/],
  ['appUnits', /\b(units?|celsius|fahrenheit|knots|millimet\w*|inches|hpa|inhg|mmhg|12[- ]hour|24[- ]hour|clock format)\b/],
  ['appInstall', /\b(install\w*|home ?screen|download (the )?app|add to home|play store|app store)\b/],
  ['appUpdates', /\b(app updates?|new version|latest version|what'?s new|changelog|update (the )?app)\b/],
  ['appReport', /\b(report (a |an )?(bug|issue|problem)|bug|feedback|complain\w*|contact|support|suggestion)\b/],
  ['appReset', /\b(reset|clear (the |my )?(chat|conversation|history|data)|delete (my )?(data|places|history)|erase)\b/],
  ['appPrivacy', /\b(privacy|tracking|track me|my data|cookies|personal (data|information))\b/],
  ['appVoice', /\b(voice|microphone|mic|read (it )?aloud|speak (to|with))\b/],
  ['appAi', /\b(cloud ai|on-?device|how do you work|are you (an )?ai|chatgpt|your tone)\b/],
  ['appRainMap', /\b(rain map|radar)\b/],
  ['appOffline', /\b(offline|without internet|no internet|internet nahi)\b/],
  ['appSources', /\b(data sources?|where does (the |your )?(data|forecast|weather) come from|how accurate|accuracy|open-?meteo)\b/],
  ['appCost', /\b(is it free|free app|price|cost|paid|subscription)\b/],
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
  ['thanks', /^(thanks|thank you|thx|shukriya|dhanyavad)\b/],
  ['greeting', /^(hi|hello|hey|namaste|good (morning|evening|afternoon)|hola)\b/],
  ['help', /\b(help|what can you do|features)\b/],
  ['risks', /\b(alerts?|warnings?|advisor\w*|risks?|danger\w*)\b/],
  ['weekend', /\b(weekend|saturday|sunday)\b/],
  ['week', /\b(week|next few days|7[- ]day|seven days|14[- ]day|fortnight|outlook)\b/],
  ['stars', /\b(stars?|stargaz\w*|milky way|night sky|moon|telescope|meteor)\b/],
  ['photo', /\b(photo\w*|picture|shoot|camera|golden hour|blue hour)\b/],
  ['laundry', /\b(laundry|washing|dry (my )?clothes|kapde sukha\w*)\b/],
  ['beach', /\b(beach|swim\w*|pool|sea|sunbath\w*)\b/],
  ['dine', /\b(dinner|lunch|brunch|picnic|outdoor (dining|seating)|al fresco|bbq|barbecue|terrace)\b/],
  ['cycle', /\b(cycl\w*|bike|biking|ride|riding)\b/],
  ['hike', /\b(hike|hiking|trek\w*|trail|mountain|camping)\b/],
  ['run', /\b(run|running|jog\w*|workout|exercise|gym|yoga|sport|training)\b/],
  ['walk', /\b(walk\w*|stroll|go out|outing|family|kids|park|evening out|ghum\w*|bahar)\b/],
  ['travel', /\b(drive|driving|travel\w*|commute|road|flight|fly|trip|traffic)\b/],
  ['umbrella', /\b(umbrella|rain\w*|shower\w*|drizzle|wet|barish|baarish|chhata|chata|storm|thunder)\b/],
  ['outfit', /\b(wear|outfit|dress|jacket|coat|clothes|clothing|pehn\w*|kapde|sweater|hoodie)\b/],
  ['air', /\b(air|aqi|pollution|smog|mask|asthma|breath\w*|pm2|pradushan)\b/],
  ['uv', /\b(uv|sunscreen|sunburn|spf|tan|dhoop)\b/],
  ['sun', /\b(sunrise|sunset|daylight|dawn|dusk|sun ?rise|sun ?set)\b/],
  ['tomorrow', /\b(tomorrow|kal)\b/],
  ['wind', /\b(wind\w*|breez\w*|gust\w*|kite|hawa)\b/],
  ['humidity', /\b(humid\w*|sticky|muggy|dew)\b/],
  ['pressure', /\b(pressure|barometer|migraine|headache)\b/],
  ['cold', /\b(cold|freez\w*|frost|chill\w*|thand\w*|snow)\b/],
  ['heat', /\b(hot|heat|warm|garmi|temperature|temp|degrees?)\b/],
  ['besttime', /\b(best time|when should|good time|go out)\b/],
  ['now', /\b(now|right now|currently|today|aaj|weather)\b/],
];

const TOMORROW = /\b(tomorrow|kal)\b/i;

const normalise = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s.'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The active language's own words for a topic, as a list. */
function wordList(list: string): string[] {
  return list
    .split('|')
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean);
}

/** Scripts written without spaces between words, where a word can start anywhere. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/**
 * Whether the question uses one of the words. A word must start a word in
 * the question (so "कल" is not found inside "निकलना"), but may run on
 * (so "बारिश" matches "बारिशें"); in Chinese, Japanese and Thai any
 * position counts.
 */
function mentions(q: string, list: string): boolean {
  return wordList(list).some((w) => {
    if (UNSPACED.test(w)) return q.includes(w);
    for (let at = q.indexOf(w); at !== -1; at = q.indexOf(w, at + 1)) {
      if (at === 0 || /[\s.'-]/.test(q.charAt(at - 1))) return true;
    }
    return false;
  });
}

type Scope = 'today' | 'tomorrow';

type QuestionKey = keyof Dict['local']['questions'];

/** Where each follow-up question leads. */
const QUESTION_INTENT: Record<QuestionKey, { intent: Intent; scope?: Scope }> = {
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

/** Questions the app itself asks (buttons, chips, cards) map straight to their topic in every language. */
function knownQuestions(): Map<string, { intent: Intent; scope?: Scope }> {
  const d = t();
  const map = new Map<string, { intent: Intent; scope?: Scope }>();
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

let known: { dict: Dict; map: Map<string, { intent: Intent; scope?: Scope }> } | null = null;
function knownQuestion(question: string) {
  const dict = t();
  if (known?.dict !== dict) known = { dict, map: knownQuestions() };
  return known.map.get(normalise(question)) ?? null;
}

export function detectIntent(question: string): Intent | null {
  const fixed = knownQuestion(question);
  if (fixed) return fixed.intent;
  const q = normalise(question);
  const local = t().local;
  const cue = CUE.test(q) || mentions(q, local.cues);
  for (const [intent, pattern, options] of APP_RULES) {
    if (options?.cue && !cue) continue;
    if (pattern.test(q) || mentions(q, local.keywords[intent as KeywordIntent])) return intent;
  }
  for (const [intent, pattern] of RULES) {
    if (pattern.test(q) || mentions(q, local.keywords[intent])) return intent;
  }
  return null;
}

function detectScope(question: string): Scope {
  const fixed = knownQuestion(question);
  if (fixed?.scope) return fixed.scope;
  return TOMORROW.test(question) || mentions(normalise(question), t().local.keywords.tomorrow) ? 'tomorrow' : 'today';
}

/* ---------------- Answers ---------------- */

function tomorrowHours(a: Analysis): HourPoint[] {
  return hoursOfDay(a.forecast, a.todayIndex + 1);
}

function daytime(a: Analysis, hours: HourPoint[]): HourPoint[] {
  const day = hours.filter((h) => {
    const hour = a.clock.hourOfDay(h.time);
    return hour >= 8 && hour <= 20;
  });
  return day.length ? day : hours;
}

const ACTIVITY_INTENT: Partial<Record<Intent, ActivityId>> = {
  walk: 'walk',
  run: 'run',
  cycle: 'cycle',
  hike: 'hike',
  photo: 'photo',
  stars: 'stargaze',
  laundry: 'laundry',
  beach: 'beach',
  dine: 'dine',
};

/** One sentence on where an air-quality number comes from. */
function aqiSourceLine(aqi: NonNullable<Analysis['aqi']>): string {
  const w = t().local;
  if (aqi.source === 'official' && aqi.station) {
    const vars = { station: aqi.station.name, distance: num(aqi.station.distanceKm) };
    return aqi.now ? fill(w.aqiOfficialLatest, { ...vars, value: aqi.now.value, label: inSentence(aqi.now.label) }) : fill(w.aqiOfficial, vars);
  }
  if (aqi.source === 'station' && aqi.station) return fill(w.aqiStation, { station: aqi.station.name, distance: num(aqi.station.distanceKm) });
  return w.aqiModel;
}

function dayName(a: Analysis, d: DayPoint): string {
  const words = t();
  if (d.index === a.todayIndex) return inSentence(words.common.today);
  if (d.index === a.todayIndex + 1) return inSentence(words.common.tomorrow);
  return a.clock.weekday(d.time);
}

function describeDay(a: Analysis, d: DayPoint, name: string): string {
  const w = t().local;
  const rain =
    d.precipProbMax >= 20
      ? d.precipSum >= 0.5
        ? fill(w.dayRainAmount, { percent: Math.round(d.precipProbMax), amount: a.fmt.precip(d.precipSum) })
        : fill(w.dayRain, { percent: Math.round(d.precipProbMax) })
      : w.dayDry;
  return `${fill(w.day, { day: name, cond: inSentence(conditionLabel(d.weatherCode, true)), high: a.fmt.temp(d.tempMax), low: a.fmt.temp(d.tempMin) })} ${rain}`;
}

/** "Rain chances stay below 20%": the next ten above the highest chance. */
const below = (chance: number) => Math.max(10, Math.ceil(chance / 10) * 10);

function umbrella(a: Analysis): string {
  const w = t().local;
  const next = a.hours.slice(0, 12);
  const c = a.forecast.current;
  const wettest = next.reduce((best, h) => (h.precipProbability > best.precipProbability ? h : best), next[0] ?? a.hours[0]!);
  const total = sum(next.map((h) => h.precipitation));
  if (c.precipitation > 0.1 || (a.hours[0]?.precipProbability ?? 0) >= 60) {
    return fill(w.umbrellaNow, { cond: inSentence(conditionLabel(c.weatherCode, c.isDay)), headline: a.briefing.headline });
  }
  if (!wettest) return w.umbrellaDry;
  const storm = next.find((h) => isStorm(h.weatherCode));
  if (storm) return fill(w.umbrellaStorm, { time: a.fmt.hour(storm.time) });
  if (wettest.precipProbability >= 50) {
    return fill(w.umbrellaYes, { time: a.fmt.hour(wettest.time), percent: Math.round(wettest.precipProbability), amount: a.fmt.precip(total) });
  }
  if (wettest.precipProbability >= 30) return fill(w.umbrellaMaybe, { percent: Math.round(wettest.precipProbability), time: a.fmt.hour(wettest.time) });
  return fill(w.umbrellaNo, { percent: below(wettest.precipProbability) });
}

function activity(a: Analysis, id: ActivityId): string {
  const words = t();
  const w = words.local;
  const result = a.activities.find((r) => r.id === id);
  if (!result) return w.noScore;
  const extras: string[] = [];
  const airNamed = result.best?.facts.some((f) => a.aqi !== null && f.text.includes(String(a.aqi.value))) ?? false;
  if (id === 'walk' || id === 'run' || id === 'cycle' || id === 'hike') {
    if (a.aqi && a.aqi.tone !== 'calm' && a.aqi.tone !== 'fair') extras.push(airNamed ? w.effort : fill(w.effortAir, { label: inSentence(a.aqi.label) }));
    if (a.today.uvMax >= 6 && !result.later) extras.push(fill(w.uvToday, { uv: Math.round(a.today.uvMax) }));
  }
  if (id === 'photo' && a.sun.goldenEveningStart && a.sun.sunset) {
    const vars = { from: a.fmt.time(a.sun.goldenEveningStart), to: a.fmt.time(a.sun.sunset) };
    extras.push(a.sun.dusk ? fill(w.goldenBlue, { ...vars, blue: a.fmt.time(a.sun.dusk) }) : fill(w.golden, vars));
  }
  if (id === 'stargaze') extras.push(fill(w.moon, { phase: inSentence(a.moon.name), percent: Math.round(a.moon.illumination * 100) }));
  const other = result.days.find((d) => d !== result.best && d.score >= 6 && d.score > (result.best?.score ?? 0));
  if (other) extras.push(fill(w.alsoGood, { verdict: inSentence(words.activities.verdicts[other.verdict]), timing: spanTiming(other, a.fmt.hour) }));
  const head = fill(w.activity, { verdict: words.activities.verdicts[result.verdict], name: inSentence(result.name), score: Math.round(result.score), reason: result.reason });
  return [head, ...extras].join(' ');
}

function umbrellaTomorrow(a: Analysis): string {
  const w = t().local;
  const d = a.tomorrow;
  const hours = tomorrowHours(a);
  const wettest = hours.reduce<HourPoint | null>((best, h) => (!best || h.precipProbability > best.precipProbability ? h : best), null);
  if (!d || !wettest) return w.noTomorrow;
  const time = a.fmt.hour(wettest.time);
  if (hours.some((h) => isStorm(h.weatherCode))) return fill(w.tomorrowStorm, { time, amount: a.fmt.precip(d.precipSum) });
  if (d.precipProbMax >= 50) return fill(w.tomorrowRain, { percent: Math.round(d.precipProbMax), time, amount: a.fmt.precip(d.precipSum) });
  if (d.precipProbMax >= 30) return fill(w.tomorrowMaybe, { percent: Math.round(d.precipProbMax), time });
  return fill(w.tomorrowDry, { percent: below(d.precipProbMax) });
}

const packLine = (items: { label: string }[]) => (items.length ? fill(t().local.pack, { items: listOf(items.map((i) => inSentence(i.label))) }) : '');

function outfitTomorrow(a: Analysis): string {
  const w = t().local;
  const hours = daytime(a, tomorrowHours(a));
  if (!hours.length) return w.noTomorrow;
  const outfit = outfitFor(hours, a.aqi !== null && (a.aqi.tone === 'high' || a.aqi.tone === 'severe'), a.fmt);
  return `${fill(w.wardrobeTomorrow, { headline: outfit.headline })} ${packLine(outfit.items)}`;
}

function weekend(a: Analysis): string {
  // Saturday and Sunday by the calendar, whatever language the weekday names are in.
  const picks = a.days.filter((d) => {
    const weekday = new Date((d.time + 12 * 3600) * 1000).getUTCDay();
    return weekday === 6 || weekday === 0;
  });
  if (picks.length === 0) return t().local.weekendFar;
  return picks
    .slice(0, 2)
    .map((d) => describeDay(a, d, a.clock.weekday(d.time)))
    .join(' ');
}

function week(a: Analysis): string {
  const w = t().local;
  // Today only counts the hours still ahead, so rain that already fell doesn't skew the summary.
  const todayKey = a.clock.dayKey(a.now);
  const remainingToday = Math.max(0, ...a.hours.filter((h) => a.clock.dayKey(h.time) === todayKey).map((h) => h.precipProbability));
  const days = a.days.slice(0, 7).map((d) => (d.index === a.todayIndex ? { ...d, precipProbMax: remainingToday } : d));
  if (days.length < 2) return w.weekToday;
  const warmest = days.reduce((x, y) => (y.tempMax > x.tempMax ? y : x));
  const coolest = days.reduce((x, y) => (y.tempMax < x.tempMax ? y : x));
  const wettest = days.reduce((x, y) => (y.precipProbMax > x.precipProbMax ? y : x));
  const nicest = days.reduce((x, y) => (y.precipProbMax - y.sunshine / 3600 < x.precipProbMax - x.sunshine / 3600 ? y : x));
  return [
    fill(w.weekRange, { low: a.fmt.temp(coolest.tempMax), lowDay: dayName(a, coolest), high: a.fmt.temp(warmest.tempMax), highDay: dayName(a, warmest) }),
    wettest.precipProbMax >= 40 ? fill(w.weekWettest, { day: dayName(a, wettest), percent: Math.round(wettest.precipProbMax) }) : w.weekDry,
    fill(w.weekPick, { day: dayName(a, nicest), cond: inSentence(conditionLabel(nicest.weatherCode, true)), temp: a.fmt.temp(nicest.tempMax) }),
  ].join(' ');
}

/** The week ahead in a few sentences, for the Outlook screen. */
export function weekOutlook(a: Analysis): string {
  return capitalise(week(a));
}

function travel(a: Analysis): string {
  const w = t().local;
  const next = a.hours.slice(0, 12);
  const hazards: string[] = [];
  const storm = next.find((h) => isStorm(h.weatherCode));
  if (storm) hazards.push(fill(w.hazards.storm, { time: a.fmt.hour(storm.time) }));
  const heavy = next.find((h) => h.precipitation >= 4);
  if (heavy && !storm) hazards.push(fill(w.hazards.heavy, { time: a.fmt.hour(heavy.time) }));
  const snow = next.find((h) => isSnow(h.weatherCode));
  if (snow) hazards.push(fill(w.hazards.snow, { time: a.fmt.hour(snow.time) }));
  const fog = next.find((h) => h.visibility < 1000);
  if (fog) hazards.push(fill(w.hazards.fog, { time: a.fmt.hour(fog.time) }));
  const gust = next.reduce((x, y) => (y.windGusts > x.windGusts ? y : x), next[0] ?? a.hours[0]!);
  if (gust && gust.windGusts >= 50) hazards.push(fill(w.hazards.gusts, { wind: a.fmt.wind(gust.windGusts) }));
  const ice = next.find((h) => h.temperature <= 0 && h.precipitation > 0);
  if (ice) hazards.push(fill(w.hazards.ice, { time: a.fmt.hour(ice.time) }));

  if (hazards.length === 0) return fill(w.roadsClear, { visibility: inSentence(visibilityLevel(a.forecast.current.visibility).label) });
  return fill(w.roadsHazard, { hazards: listOf(hazards) });
}

function bestTime(a: Analysis): string {
  const w = t().local;
  const pick = a.activities.filter((r) => r.id === 'walk' || r.id === 'run' || r.id === 'dine').sort((x, y) => y.score - x.score)[0];
  if (!pick || !pick.best || pick.score < 4) return fill(w.bestTimePoor, { reason: pick?.reason ?? '' }).trim();
  return fill(w.bestTime, { timing: spanTiming(pick.best, a.fmt.hour), facts: shortList(pick.best.facts.slice(0, 3).map((f) => f.text)) });
}

function risks(a: Analysis): string {
  // Government warnings first, as the agency wrote them; then Halcyon's own advisories.
  const official = a.officialWarnings.map((w) => fill(t().readings.alert, { title: `${w.event} (${w.sender})`, detail: w.headline }));
  const own = a.alerts.map((alert) => fill(t().readings.alert, { title: alert.title, detail: alert.detail }));
  if (!official.length && !own.length) return t().local.risksNone;
  return [...official, ...own].join(' ');
}

const nowAnswer = (a: Analysis) => a.briefing.sentences.slice(0, 3).join(' ');

/* ---------------- Follow-ups ---------------- */

const APP_FOLLOW_UPS: QuestionKey[] = ['alertsHow', 'languageHow', 'installHow'];

const FOLLOW_UPS: Record<WeatherIntent | 'secret' | 'maker', QuestionKey[]> = {
  greeting: ['umbrella', 'wear', 'run'],
  help: ['weekend', 'air', 'languageHow'],
  thanks: ['tomorrow', 'risks'],
  risks: ['umbrella', 'tomorrow'],
  umbrella: ['wear', 'week'],
  walk: ['wear', 'air'],
  outfit: ['umbrella', 'uv'],
  run: ['air', 'wear'],
  cycle: ['windy', 'umbrella'],
  hike: ['tomorrow', 'sunset'],
  photo: ['stars', 'tomorrow'],
  stars: ['sunset', 'tomorrow'],
  laundry: ['umbrella', 'tomorrow'],
  beach: ['uv', 'wear'],
  dine: ['windy', 'sunset'],
  weekend: ['week', 'hike'],
  week: ['weekend', 'tomorrow'],
  tomorrow: ['wearTomorrow', 'week'],
  uv: ['uvLowest', 'run'],
  air: ['run', 'tomorrow'],
  cold: ['wear', 'frost'],
  heat: ['cool', 'run'],
  wind: ['cycling', 'umbrella'],
  sun: ['golden', 'stars'],
  travel: ['umbrella', 'tomorrow'],
  humidity: ['wear', 'rain'],
  pressure: ['rain', 'week'],
  besttime: ['wear', 'umbrella'],
  now: ['tomorrow', 'wear', 'risks'],
  secret: ['umbrella', 'languageHow'],
  maker: ['languageHow', 'themeHow'],
};

const isAppIntent = (intent: Intent): intent is AppIntent => intent.startsWith('app');
const appTopic = (intent: AppIntent) => (intent.charAt(3).toLowerCase() + intent.slice(4)) as AppTopic;

function followUps(intent: Intent): string[] {
  const questions = t().local.questions;
  const keys = isAppIntent(intent) ? APP_FOLLOW_UPS.filter((k) => QUESTION_INTENT[k].intent !== intent) : FOLLOW_UPS[intent];
  return keys.map((k) => questions[k]);
}

/* ---------------- Entry point ---------------- */

/** Answers about using Halcyon itself, which need no forecast; null for weather questions. */
export function answerAboutApp(question: string): LocalAnswer | null {
  const intent = detectIntent(question);
  if (!intent) return null;
  const w = t().local;
  if (intent === 'secret') return { text: w.secret, followUps: followUps(intent) };
  if (intent === 'maker') return { text: w.maker, followUps: followUps(intent) };
  if (isAppIntent(intent)) return { text: w.app[appTopic(intent)], followUps: followUps(intent) };
  return null;
}

export function answerLocally(question: string, a: Analysis): LocalAnswer {
  const app = answerAboutApp(question);
  if (app) return app;

  let intent = detectIntent(question) as WeatherIntent | null;
  const scope = detectScope(question);
  if (scope === 'tomorrow' && (intent === null || intent === 'now' || intent === 'heat' || intent === 'cold')) intent = 'tomorrow';
  const words = t();
  const w = words.local;
  const c = a.forecast.current;
  let text: string;

  const activityId = intent ? ACTIVITY_INTENT[intent] : undefined;
  if (activityId) {
    text = activity(a, activityId);
  } else {
    switch (intent) {
      case 'greeting':
        text = fill(w.greeting, { temp: a.fmt.temp(c.temperature), cond: inSentence(conditionLabel(c.weatherCode, c.isDay)), place: a.place.name });
        break;
      case 'thanks':
        text = w.thanks;
        break;
      case 'help':
        text = w.help;
        break;
      case 'risks':
        text = risks(a);
        break;
      case 'umbrella':
        text = scope === 'tomorrow' ? umbrellaTomorrow(a) : umbrella(a);
        break;
      case 'outfit': {
        if (scope === 'tomorrow') {
          text = outfitTomorrow(a);
          break;
        }
        const next = a.hours.slice(0, 12).map((h) => h.feelsLike);
        text = [a.outfit.headline, packLine(a.outfit.items), fill(w.feelRange, { min: a.fmt.temp(Math.min(...next)), max: a.fmt.temp(Math.max(...next)) })].join(' ');
        break;
      }
      case 'weekend':
        text = weekend(a);
        break;
      case 'week':
        text = week(a);
        break;
      case 'tomorrow':
        text = a.tomorrow
          ? fill(w.tomorrow, {
              day: describeDay(a, a.tomorrow, words.common.tomorrow),
              uv: Math.round(a.tomorrow.uvMax),
              wind: a.fmt.wind(a.tomorrow.windMax),
              outfit: outfitTomorrow(a),
              sunrise: a.fmt.time(a.tomorrow.sunrise),
              sunset: a.fmt.time(a.tomorrow.sunset),
            })
          : w.noTomorrow;
        break;
      case 'uv': {
        const level = uvLevel(c.uvIndex);
        const window = a.uv ? fill(w.uvWindow, { from: a.fmt.hour(a.uv.start), to: a.fmt.hour(a.uv.end), peak: Math.round(a.uv.peak) }) : w.uvLow;
        text = `${fill(w.uvNow, { uv: Math.round(c.uvIndex), label: inSentence(level.label), advice: level.advice })} ${window}`;
        break;
      }
      case 'air': {
        if (!a.aqi) {
          text = w.airNone;
          break;
        }
        const pollutant = a.aqi.dominant ?? a.dominant?.label ?? null;
        const vars = { label: inSentence(a.aqi.label), scale: a.aqi.scaleName, value: a.aqi.value, advice: a.aqi.advice, source: aqiSourceLine(a.aqi) };
        text = pollutant ? fill(w.airDominant, { ...vars, pollutant }) : fill(w.air, vars);
        break;
      }
      case 'cold': {
        const coldest = a.hours.reduce((x, y) => (y.temperature < x.temperature ? y : x), a.hours[0]!);
        text = [
          fill(w.coldest, { temp: a.fmt.temp(coldest.temperature), time: a.fmt.hour(coldest.time), feels: a.fmt.temp(coldest.feelsLike) }),
          coldest.temperature <= 0 ? w.frost : '',
          a.outfit.headline,
        ].join(' ');
        break;
      }
      case 'heat':
        text = [
          fill(w.heat, { temp: a.fmt.temp(c.temperature), feels: a.fmt.temp(c.feelsLike), low: a.fmt.temp(a.today.tempMin), high: a.fmt.temp(a.today.tempMax) }),
          a.today.feelsMax >= 32 ? w.heatAdvice : '',
        ].join(' ');
        break;
      case 'wind': {
        const strongest = a.hours.reduce((x, y) => (y.windGusts > x.windGusts ? y : x), a.hours[0]!);
        text = fill(w.wind, {
          speed: a.fmt.wind(c.windSpeed),
          direction: compassName(c.windDirection),
          beaufort: inSentence(beaufort(c.windSpeed).label),
          gusts: a.fmt.wind(c.windGusts),
          strongest: a.fmt.wind(strongest.windGusts),
          time: a.fmt.hour(strongest.time),
        });
        break;
      }
      case 'sun':
        text = [
          fill(w.sun, { sunrise: a.fmt.time(a.today.sunrise), sunset: a.fmt.time(a.today.sunset), duration: formatDuration(a.today.daylight) }),
          a.sun.goldenEveningStart ? fill(w.sunGolden, { time: a.fmt.time(a.sun.goldenEveningStart) }) : '',
        ].join(' ');
        break;
      case 'travel':
        text = travel(a);
        break;
      case 'humidity': {
        const comfort = dewPointComfort(c.dewPoint);
        text = fill(w.humidity, { percent: Math.round(c.humidity), dew: a.fmt.temp(c.dewPoint), label: inSentence(comfort.label), advice: comfort.advice });
        break;
      }
      case 'pressure':
        text = [
          fill(w.pressure, { value: a.fmt.pressure(c.pressure), trend: inSentence(words.tiles.trends[a.pressure.trend]), meaning: pressureMeaning(c.pressure, a.pressure.trend) }),
          a.pressure.trend === 'falling' ? w.pressureHeadache : '',
        ].join(' ');
        break;
      case 'besttime':
        text = bestTime(a);
        break;
      case 'now':
        text = nowAnswer(a);
        break;
      default:
        text = fill(w.fallback, { now: nowAnswer(a) });
    }
  }

  return { text: capitalise(joinSentences([text.replace(/\s{2,}/g, ' ').trim()])), followUps: followUps(intent ?? 'now') };
}
