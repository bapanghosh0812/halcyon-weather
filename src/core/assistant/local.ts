import { mainPollutant } from '../insights/pollutant.ts';
import { capitalise, fill, inSentence, joinSentences, listOf, num, shortList, t } from '../../i18n/active.ts';
import { spanReason, spanTiming, type ActivityId } from '../insights/activities.ts';
import type { Analysis } from '../insights/analyze.ts';
import { beaufort, compassName, dewPointComfort, pressureMeaning, uvLevel, visibilityLevel } from '../insights/comfort.ts';
import { outfitFor } from '../insights/outfit.ts';
import { conditionLabel, isSnow, isStorm, skyGroup } from '../weather/codes.ts';
import { dayAt, hoursOfDay, sum, type DayPoint, type HourPoint, sunRisesAndSets } from '../weather/derive.ts';
import { formatDuration } from '../weather/time.ts';
import { detectIntent, QUESTION_INTENT, whenAsked, type AppIntent, type AppTopic, type Intent, type QuestionKey, type WeatherIntent, type When } from './understand.ts';

export { detectIntent, type Intent } from './understand.ts';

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
  // Without a chance from the source, only a dry total may be called dry; the condition already names any rain.
  const rain =
    d.precipProbMax < 0
      ? d.precipSum >= 0.5
        ? ''
        : w.dayDry
      : d.precipProbMax >= 20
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
  if (wettest.precipProbability < 0) return total >= 0.5 ? describeDay(a, a.today, dayName(a, a.today)).trim() : w.umbrellaDry;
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
  if (d.precipProbMax < 0) return describeDay(a, d, dayName(a, d)).trim();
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

/** Countries whose weekend is not Saturday and Sunday (0 = Sunday), after Unicode's CLDR. */
const WEEKENDS: Record<string, readonly number[]> = {
  ...Object.fromEntries(['BD', 'BH', 'DZ', 'EG', 'IL', 'IQ', 'JO', 'KW', 'LY', 'MV', 'OM', 'PS', 'QA', 'SA', 'SD', 'SY', 'YE'].map((c) => [c, [5, 6]])),
  AF: [4, 5],
  IR: [4, 5],
};

/** The weekday by the place's own calendar, 0 for Sunday. */
const weekdayOf = (a: Analysis, time: number) => new Date(`${a.clock.dayKey(time)}T12:00:00Z`).getUTCDay();

function weekend(a: Analysis): string {
  const free = WEEKENDS[a.place.countryCode ?? ''] ?? [6, 0];
  const first = a.days.findIndex((d) => free.includes(weekdayOf(a, d.time)));
  if (first === -1) return t().local.weekendFar;
  // On its second day, only that day is left of this weekend.
  const picks = a.days.slice(first, first + 2).filter((d) => free.includes(weekdayOf(a, d.time)));
  return picks.map((d) => describeDay(a, d, a.clock.weekday(d.time))).join(' ');
}

function week(a: Analysis): string {
  const w = t().local;
  // Today only counts the hours still ahead, so rain that already fell doesn't skew the summary.
  const todayKey = a.clock.dayKey(a.now);
  const remainingToday = Math.max(0, ...a.hours.filter((h) => a.clock.dayKey(h.time) === todayKey).map((h) => h.precipProbability));
  const days = a.days.slice(0, 7).map((d) => (d.index === a.todayIndex && d.precipProbMax >= 0 ? { ...d, precipProbMax: remainingToday } : d));
  if (days.length < 2) return w.weekToday;
  const warmest = days.reduce((x, y) => (y.tempMax > x.tempMax ? y : x));
  const coolest = days.reduce((x, y) => (y.tempMax < x.tempMax ? y : x));
  const wettest = days.reduce((x, y) => (y.precipProbMax > x.precipProbMax ? y : x));
  // How much rain speaks against a day: its chance, or the amount where no chance is given.
  const wetness = (d: DayPoint) => (d.precipProbMax >= 0 ? d.precipProbMax : Math.min(100, d.precipSum * 20)) - Math.max(0, d.sunshine) / 3600;
  const nicest = days.reduce((x, y) => (wetness(y) < wetness(x) ? y : x));
  return [
    fill(w.weekRange, { low: a.fmt.temp(coolest.tempMax), lowDay: dayName(a, coolest), high: a.fmt.temp(warmest.tempMax), highDay: dayName(a, warmest) }),
    wettest.precipProbMax >= 40 ? fill(w.weekWettest, { day: dayName(a, wettest), percent: Math.round(wettest.precipProbMax) }) : days.some((d) => d.precipProbMax < 0 && d.precipSum >= 1) ? '' : w.weekDry,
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
  const fog = next.find((h) => (h.visibility >= 0 && h.visibility < 1000));
  if (fog) hazards.push(fill(w.hazards.fog, { time: a.fmt.hour(fog.time) }));
  const gust = next.reduce((x, y) => (y.windGusts > x.windGusts ? y : x), next[0] ?? a.hours[0]!);
  if (gust && gust.windGusts >= 50) hazards.push(fill(w.hazards.gusts, { wind: a.fmt.wind(gust.windGusts) }));
  const ice = next.find((h) => h.temperature <= 0 && h.precipitation > 0);
  if (ice) hazards.push(fill(w.hazards.ice, { time: a.fmt.hour(ice.time) }));

  // Without a figure for the view, the sentence about it shows a dash rather than a judgement.
  if (hazards.length === 0) return fill(w.roadsClear, { visibility: a.forecast.current.visibility < 0 ? '—' : inSentence(visibilityLevel(a.forecast.current.visibility).label) });
  return fill(w.roadsHazard, { hazards: listOf(hazards) });
}

const foggy = (h: HourPoint) => skyGroup(h.weatherCode) === 'fog' || (h.visibility >= 0 && h.visibility < 1000);

function fog(a: Analysis, hours: HourPoint[]): string {
  const w = t().local;
  const thickest = hours.filter(foggy).reduce<HourPoint | null>((x, y) => (!x || y.visibility >= 0 && (x.visibility < 0 || y.visibility < x.visibility) ? y : x), null);
  if (thickest) return fill(w.fogAt, { time: a.fmt.hour(thickest.time), distance: a.fmt.distance(thickest.visibility) });
  const sights = hours.map((h) => h.visibility).filter((v) => v >= 0);
  return fill(w.fogNone, { distance: a.fmt.distance(sights.length ? Math.min(...sights) : -1) });
}

function storm(a: Analysis, hours: HourPoint[]): string {
  const w = t().local;
  const official = a.officialWarnings.map((x) => fill(t().readings.alert, { title: `${x.event} (${x.sender})`, detail: x.headline })).join(' ');
  const first = hours.find((h) => isStorm(h.weatherCode));
  const own = first ? fill(w.stormAt, { time: a.fmt.hour(first.time) }) : fill(w.stormNone, { wind: a.fmt.wind(Math.max(0, ...hours.map((h) => h.windGusts))) });
  return [official, own].filter(Boolean).join(' ');
}

/** Everything about one coming day. */
function wholeDay(a: Analysis, d: DayPoint): string {
  const tomorrow = d.index === a.todayIndex + 1;
  return fill(t().local.tomorrow, {
    day: describeDay(a, d, tomorrow ? t().common.tomorrow : a.clock.weekday(d.time)),
    uv: Math.round(d.uvMax),
    wind: a.fmt.wind(d.windMax),
    outfit: tomorrow ? outfitTomorrow(a) : '',
    sunrise: sunRisesAndSets(d) ? a.fmt.time(d.sunrise) : '–',
    sunset: sunRisesAndSets(d) ? a.fmt.time(d.sunset) : '–',
  });
}

const sunTimes = (a: Analysis, d: DayPoint) =>
  !sunRisesAndSets(d) ? `${d.daylight > 43_200 ? t().tiles.sunUpAllDay : t().tiles.sunDownAllDay}${t().meta.fullStop}` : fill(t().local.sun, { sunrise: a.fmt.time(d.sunrise), sunset: a.fmt.time(d.sunset), duration: formatDuration(d.daylight) });

/** Topics that a single hour answers. */
const HOURLY_TOPICS = new Set<WeatherIntent | null>(['umbrella', 'now', 'heat', 'cold', 'tomorrow', 'storm', 'week', null]);

function atHour(a: Analysis, day: number, hour: number): string | null {
  const h = hoursOfDay(a.forecast, a.todayIndex + day).find((x) => a.clock.hourOfDay(x.time) === hour);
  if (!h) return null;
  if (h.precipProbability < 0) return `${a.fmt.hour(h.time)}: ${conditionLabel(h.weatherCode, h.isDay)}, ${a.fmt.temp(h.temperature)}`;
  return fill(t().local.atHour, {
    time: shortList([day === 0 ? null : day === 1 ? t().common.tomorrow : a.clock.weekday(h.time), a.fmt.hour(h.time)]),
    cond: inSentence(conditionLabel(h.weatherCode, h.isDay)),
    temp: a.fmt.temp(h.temperature),
    feels: a.fmt.temp(h.feelsLike),
    percent: Math.round(h.precipProbability),
  });
}

/** Answers for a day other than today; null when the topic does not depend on the day. */
function onDay(a: Analysis, intent: WeatherIntent | null, day: number): string | null {
  const words = t();
  const w = words.local;
  const index = a.todayIndex + day;
  if (day < 0) {
    if (index < 0 || !['umbrella', 'now', 'heat', 'cold', 'tomorrow', 'storm', 'week', null].includes(intent)) return null;
    const d = dayAt(a.forecast, index);
    return fill(w.yesterday, { cond: inSentence(conditionLabel(d.weatherCode, true)), high: a.fmt.temp(d.tempMax), low: a.fmt.temp(d.tempMin), amount: a.fmt.precip(d.precipSum) });
  }
  if (a.forecast.daily.time[index] === undefined) return null;
  const d = dayAt(a.forecast, index);
  const activityId = intent ? ACTIVITY_INTENT[intent] : undefined;
  if (activityId) {
    const result = a.activities.find((r) => r.id === activityId);
    const span = result?.days.find((x) => a.clock.dayKey(x.start) === a.clock.dayKey(d.time));
    if (!result || !span) return wholeDay(a, d);
    return fill(w.activity, { verdict: words.activities.verdicts[span.verdict], name: inSentence(result.name), score: Math.round(span.score), reason: spanReason(span, a.fmt.hour) });
  }
  switch (intent) {
    case 'umbrella':
      return day === 1 ? umbrellaTomorrow(a) : describeDay(a, d, a.clock.weekday(d.time));
    case 'outfit': {
      if (day === 1) return outfitTomorrow(a);
      const outfit = outfitFor(daytime(a, hoursOfDay(a.forecast, index)), false, a.fmt);
      return `${describeDay(a, d, a.clock.weekday(d.time))} ${outfit.headline} ${packLine(outfit.items)}`;
    }
    case 'air': {
      const f = a.aqiForecast;
      const ahead = f?.days.find((x) => a.clock.dayKey(x.time) === a.clock.dayKey(d.time));
      if (!f || !ahead || !a.aqi) return null;
      return fill(w.airDay, { day: day === 1 ? words.common.tomorrow : a.clock.weekday(d.time), scale: a.aqi.scaleName, value: ahead.peak.value, label: inSentence(ahead.peak.label), time: a.fmt.hour(ahead.peak.time) });
    }
    case 'sun':
      return sunTimes(a, d);
    case 'fog':
      return fog(a, hoursOfDay(a.forecast, index));
    case 'storm':
      return storm(a, hoursOfDay(a.forecast, index));
    case 'greeting':
    case 'thanks':
    case 'help':
    case 'risks':
    case 'weekend':
      return null;
    default:
      return wholeDay(a, d);
  }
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
  fog: ['tomorrow', 'air'],
  storm: ['umbrella', 'tomorrow'],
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

/** The answer when the question names a day or an hour; null when it means now or the hours ahead. */
function answerWhen(a: Analysis, intent: WeatherIntent | null, { day, hour }: When): string | null {
  if (hour !== null && HOURLY_TOPICS.has(intent) && (day ?? 0) >= 0) {
    const answer = atHour(a, day ?? 0, hour);
    if (answer) return answer;
  }
  return day ? onDay(a, intent, day) : null;
}

const finish = (text: string, intent: WeatherIntent | null): LocalAnswer => ({
  text: capitalise(joinSentences([text.replace(/\s{2,}/g, ' ').trim()])),
  followUps: followUps(intent ?? 'now'),
});

export function answerLocally(question: string, a: Analysis): LocalAnswer {
  const app = answerAboutApp(question);
  if (app) return app;

  const intent = detectIntent(question) as WeatherIntent | null;
  const when = whenAsked(question, { weekdays: a.days.slice(0, 7).map((d) => a.clock.weekday(d.time)), today: weekdayOf(a, a.now), hour: a.clock.hourOfDay(a.now) });
  const scoped = answerWhen(a, intent, when);
  if (scoped) return finish(scoped, when.day === 1 && (intent === null || intent === 'now') ? 'tomorrow' : intent);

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
      case 'fog':
        text = fog(a, a.hours);
        break;
      case 'storm':
        text = storm(a, a.hours);
        break;
      case 'umbrella':
        text = umbrella(a);
        break;
      case 'outfit': {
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
        text = a.tomorrow ? wholeDay(a, a.tomorrow) : w.noTomorrow;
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
        const pollutant = mainPollutant(a);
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
        // The backup forecast has no gusts: say the wind without them.
        text = fill(c.windGusts < 0 ? w.windPlain : w.wind, {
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
          sunTimes(a, a.today),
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

  return finish(text, intent);
}
