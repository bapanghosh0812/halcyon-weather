import type { ActivityId } from '../insights/activities.ts';
import type { Analysis } from '../insights/analyze.ts';
import { beaufort, compassName, dewPointComfort, pressureMeaning, uvLevel, visibilityLevel } from '../insights/comfort.ts';
import { outfitFor } from '../insights/outfit.ts';
import { conditionLabel, isSnow, isStorm } from '../weather/codes.ts';
import { hoursOfDay, sum, type DayPoint, type HourPoint } from '../weather/derive.ts';
import { formatDuration } from '../weather/time.ts';

/**
 * Halcyon's on-device assistant. It answers the most common weather
 * questions instantly, offline and privately, using the same insight engine
 * as the interface. The cloud model is used for open-ended conversation when
 * it is available; this engine is the always-on fallback.
 */

export interface LocalAnswer {
  text: string;
  followUps: string[];
}

type Intent =
  | 'greeting'
  | 'help'
  | 'thanks'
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

const RULES: [Intent, RegExp][] = [
  ['thanks', /^(thanks|thank you|thx|shukriya|dhanyavad)\b/],
  ['greeting', /^(hi|hello|hey|namaste|good (morning|evening|afternoon)|hola)\b/],
  ['help', /\b(help|what can you do|how do you work|features)\b/],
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

/** One sentence on where an air-quality number comes from. */
function aqiSourceLine(aqi: NonNullable<Analysis['aqi']>): string {
  if (aqi.source === 'official' && aqi.station) {
    return `That is the official 24-hour figure from the CPCB monitor at ${aqi.station.name}, ${aqi.station.distanceKm} km away${aqi.now ? `; the latest hour reads ${aqi.now.value} (${aqi.now.label.toLowerCase()})` : ''}.`;
  }
  if (aqi.source === 'station' && aqi.station) return `Latest hourly reading at ${aqi.station.name}, ${aqi.station.distanceKm} km away.`;
  return 'Estimated from the CAMS air-quality model.';
}

export function detectIntent(question: string): Intent | null {
  const q = question.toLowerCase().replace(/[^\p{L}\p{N}\s.-]/gu, ' ');
  for (const [intent, pattern] of RULES) if (pattern.test(q)) return intent;
  return null;
}

type Scope = 'today' | 'tomorrow';

function detectScope(question: string): Scope {
  return /\b(tomorrow|kal)\b/i.test(question) ? 'tomorrow' : 'today';
}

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
  run: 'run',
  cycle: 'cycle',
  hike: 'hike',
  photo: 'photo',
  stars: 'stargaze',
  laundry: 'laundry',
  beach: 'beach',
  dine: 'dine',
};

function describeDay(a: Analysis, d: DayPoint, name: string): string {
  const label = conditionLabel(d.weatherCode, true).toLowerCase();
  const rain = d.precipProbMax >= 20 ? ` Rain chance ${Math.round(d.precipProbMax)}%${d.precipSum >= 0.5 ? `, around ${a.fmt.precip(d.precipSum)}` : ''}.` : ' Staying dry.';
  return `${name}: ${label}, ${a.fmt.temp(d.tempMax)} / ${a.fmt.temp(d.tempMin)}.${rain}`;
}

function umbrella(a: Analysis): string {
  const next = a.hours.slice(0, 12);
  const c = a.forecast.current;
  const wettest = next.reduce((best, h) => (h.precipProbability > best.precipProbability ? h : best), next[0] ?? a.hours[0]!);
  const total = sum(next.map((h) => h.precipitation));
  if (c.precipitation > 0.1 || (a.hours[0]?.precipProbability ?? 0) >= 60) {
    return `Yes. It's ${conditionLabel(c.weatherCode, c.isDay).toLowerCase()} right now, and ${a.briefing.headline.charAt(0).toLowerCase()}${a.briefing.headline.slice(1)}`;
  }
  if (!wettest) return 'The next few hours look dry.';
  const storm = next.find((h) => isStorm(h.weatherCode));
  if (storm) return `Yes, and plan around it: thunderstorms are possible from about ${a.fmt.hour(storm.time)}. Avoid open ground if you hear thunder.`;
  if (wettest.precipProbability >= 50) {
    return `Yes, take an umbrella. Rain is likely around ${a.fmt.hour(wettest.time)} (${Math.round(wettest.precipProbability)}%), with about ${a.fmt.precip(total)} over the next 12 hours.`;
  }
  if (wettest.precipProbability >= 30) {
    return `A compact umbrella is a smart call: there's a ${Math.round(wettest.precipProbability)}% chance of rain around ${a.fmt.hour(wettest.time)}.`;
  }
  return `You can leave it at home. Rain chances stay below ${Math.max(10, Math.ceil(wettest.precipProbability / 10) * 10)}% for the next 12 hours.`;
}

function activity(a: Analysis, id: ActivityId): string {
  const result = a.activities.find((r) => r.id === id);
  if (!result) return 'I could not score that activity right now.';
  const extras: string[] = [];
  const airLimited = result.reason.startsWith('Air quality');
  if (id === 'run' || id === 'cycle' || id === 'hike') {
    if (a.aqi && a.aqi.tone !== 'calm' && a.aqi.tone !== 'fair' && !airLimited) extras.push(`Air quality is ${a.aqi.label.toLowerCase()}, so keep the effort moderate.`);
    if (a.today.uvMax >= 6) extras.push(`UV reaches ${Math.round(a.today.uvMax)} today; go early or late and wear SPF.`);
  }
  if (id === 'photo' && a.sun.goldenEveningStart && a.sun.sunset) {
    extras.push(`Evening golden hour runs ${a.fmt.time(a.sun.goldenEveningStart)}–${a.fmt.time(a.sun.sunset)}${a.sun.dusk ? `, with blue hour until about ${a.fmt.time(a.sun.dusk)}` : ''}.`);
  }
  if (id === 'stargaze') extras.push(`The moon is a ${a.moon.name.toLowerCase()} (${Math.round(a.moon.illumination * 100)}% lit).`);
  return `${result.verdict} for ${result.name.toLowerCase()} (${Math.round(result.score)}/10). ${result.reason}${extras.length ? ` ${extras.join(' ')}` : ''}`;
}

function umbrellaTomorrow(a: Analysis): string {
  const d = a.tomorrow;
  if (!d) return 'Tomorrow isn’t in the forecast yet.';
  const hours = tomorrowHours(a);
  const wettest = hours.reduce<HourPoint | null>((best, h) => (!best || h.precipProbability > best.precipProbability ? h : best), null);
  const when = wettest ? ` around ${a.fmt.hour(wettest.time)}` : '';
  if (hours.some((h) => isStorm(h.weatherCode))) return `Yes, pack a waterproof tomorrow: thunderstorms are possible${when}, with about ${a.fmt.precip(d.precipSum)} in total.`;
  if (d.precipProbMax >= 50) return `Yes, take an umbrella tomorrow. There's a ${Math.round(d.precipProbMax)}% chance of rain, most likely${when}, adding up to about ${a.fmt.precip(d.precipSum)}.`;
  if (d.precipProbMax >= 30) return `Possibly. Tomorrow has a ${Math.round(d.precipProbMax)}% chance of rain${when}; a compact umbrella is a sensible backup.`;
  return `Tomorrow looks dry: rain chances stay below ${Math.max(10, Math.ceil(d.precipProbMax / 10) * 10)}% all day.`;
}

function outfitTomorrow(a: Analysis): string {
  const hours = daytime(a, tomorrowHours(a));
  if (!hours.length) return 'Tomorrow isn’t in the forecast yet.';
  const outfit = outfitFor(hours, a.aqi !== null && (a.aqi.tone === 'high' || a.aqi.tone === 'severe'));
  return `Wardrobe for tomorrow: ${outfit.headline.charAt(0).toLowerCase()}${outfit.headline.slice(1)} ${outfit.items.length ? `Pack ${outfit.items.map((i) => i.label.toLowerCase()).join(', ')}.` : ''}`;
}

function walk(a: Analysis): string {
  const evening = a.hours.filter((h) => {
    const hour = a.clock.hourOfDay(h.time);
    return hour >= 16 && hour <= 21;
  });
  const pool = (evening.length ? evening : a.hours).slice(0, 8);
  const score = (h: HourPoint) => -h.precipProbability - Math.abs(h.feelsLike - 22) * 3 - Math.max(0, h.windSpeed - 25);
  const best = pool.reduce((x, y) => (score(y) > score(x) ? y : x), pool[0] ?? a.hours[0]!);
  const pleasant = best.precipProbability < 20 && best.feelsLike >= 12 && best.feelsLike <= 30;
  const parts = [
    `${pleasant ? 'A lovely' : 'A reasonable'} time for a stroll is around ${a.fmt.hour(best.time)}: ${conditionLabel(best.weatherCode, best.isDay).toLowerCase()}, feeling like ${a.fmt.temp(best.feelsLike)}${best.precipProbability >= 20 ? `, with a ${Math.round(best.precipProbability)}% chance of rain` : ''}.`,
  ];
  if (a.aqi && a.aqi.tone !== 'calm' && a.aqi.tone !== 'fair') parts.push(`Air quality is ${a.aqi.label.toLowerCase()} (${a.aqi.scaleName} ${a.aqi.value}), so keep it short and gentle, and skip it for anyone with asthma.`);
  if (best.isDay && best.uvIndex >= 6) parts.push('Bring sunglasses and sunscreen.');
  if (!best.isDay && best.feelsLike < 12) parts.push('Take a warm layer for after dark.');
  return parts.join(' ');
}

function weekend(a: Analysis): string {
  const picks = a.days.filter((d) => {
    const name = a.clock.weekday(d.time);
    return name === 'Saturday' || name === 'Sunday';
  });
  if (picks.length === 0) return 'The weekend is beyond the forecast range right now.';
  return picks.slice(0, 2).map((d) => describeDay(a, d, a.clock.weekday(d.time))).join(' ');
}

function week(a: Analysis): string {
  // Today only counts the hours still ahead, so rain that already fell doesn't skew the summary.
  const todayKey = a.clock.dayKey(a.now);
  const remainingToday = Math.max(0, ...a.hours.filter((h) => a.clock.dayKey(h.time) === todayKey).map((h) => h.precipProbability));
  const days = a.days.slice(0, 7).map((d) => (d.index === a.todayIndex ? { ...d, precipProbMax: remainingToday } : d));
  if (days.length < 2) return 'I only have today’s forecast right now.';
  const warmest = days.reduce((x, y) => (y.tempMax > x.tempMax ? y : x));
  const coolest = days.reduce((x, y) => (y.tempMax < x.tempMax ? y : x));
  const wettest = days.reduce((x, y) => (y.precipProbMax > x.precipProbMax ? y : x));
  const nicest = days.reduce((x, y) => (y.precipProbMax - y.sunshine / 3600 < x.precipProbMax - x.sunshine / 3600 ? y : x));
  const name = (d: DayPoint) => (d.index === a.todayIndex ? 'today' : d.index === a.todayIndex + 1 ? 'tomorrow' : a.clock.weekday(d.time));
  const parts = [
    `Over the next 7 days, highs range from ${a.fmt.temp(coolest.tempMax)} (${name(coolest)}) to ${a.fmt.temp(warmest.tempMax)} (${name(warmest)}).`,
    wettest.precipProbMax >= 40
      ? `The wettest day looks like ${name(wettest)}, with a ${Math.round(wettest.precipProbMax)}% chance of rain.`
      : 'No day looks especially wet.',
    `For time outdoors, ${name(nicest)} is the pick: ${conditionLabel(nicest.weatherCode, true).toLowerCase()} and ${a.fmt.temp(nicest.tempMax)}.`,
  ];
  return parts.join(' ');
}

function travel(a: Analysis): string {
  const next = a.hours.slice(0, 12);
  const hazards: string[] = [];
  const storm = next.find((h) => isStorm(h.weatherCode));
  if (storm) hazards.push(`thunderstorms from around ${a.fmt.hour(storm.time)}`);
  const heavy = next.find((h) => h.precipitation >= 4);
  if (heavy && !storm) hazards.push(`heavy rain around ${a.fmt.hour(heavy.time)}`);
  const snow = next.find((h) => isSnow(h.weatherCode));
  if (snow) hazards.push(`snow from ${a.fmt.hour(snow.time)}`);
  const fog = next.find((h) => h.visibility < 1000);
  if (fog) hazards.push(`low visibility around ${a.fmt.hour(fog.time)}`);
  const gust = next.reduce((x, y) => (y.windGusts > x.windGusts ? y : x), next[0] ?? a.hours[0]!);
  if (gust && gust.windGusts >= 50) hazards.push(`gusts up to ${a.fmt.wind(gust.windGusts)}`);
  const ice = next.find((h) => h.temperature <= 0 && h.precipitation > 0);
  if (ice) hazards.push(`possible ice from ${a.fmt.hour(ice.time)}`);

  if (hazards.length === 0) {
    return `Roads should be straightforward for the next 12 hours: ${visibilityLevel(a.forecast.current.visibility).label.toLowerCase()} visibility and no significant rain or wind expected.`;
  }
  return `Allow extra time. Watch for ${hazards.join(', ')}. Check local traffic and weather services before you set off.`;
}

function bestTime(a: Analysis): string {
  const run = a.activities.find((r) => r.id === 'run');
  const dine = a.activities.find((r) => r.id === 'dine');
  const pick = [run, dine].filter(Boolean).sort((x, y) => (y?.score ?? 0) - (x?.score ?? 0))[0];
  if (!pick || !pick.best || pick.score < 4) return `The next 18 hours aren't great for being outside. ${pick?.reason ?? ''}`.trim();
  return `The most comfortable stretch outdoors is ${a.fmt.hour(pick.best.start)}–${a.fmt.hour(pick.best.end)}. ${pick.reason}`;
}

function nowAnswer(a: Analysis): string {
  return a.briefing.sentences.slice(0, 3).join(' ');
}

const FOLLOW_UPS: Record<Intent, string[]> = {
  greeting: ['Do I need an umbrella?', 'What should I wear?', 'Best time for a run?'],
  help: ['Plan my weekend', 'Is the air safe today?', 'When is golden hour?'],
  thanks: ['What about tomorrow?', 'Any weather alerts?'],
  umbrella: ['What should I wear?', 'How does the week look?'],
  walk: ['What should I wear?', 'Is the air safe today?'],
  outfit: ['Do I need an umbrella?', 'How strong is the UV?'],
  run: ['Is the air safe today?', 'What should I wear?'],
  cycle: ['How windy will it get?', 'Do I need an umbrella?'],
  hike: ['What about tomorrow?', 'When is sunset?'],
  photo: ['Good night for stars?', 'What about tomorrow?'],
  stars: ['When is sunset?', 'What about tomorrow?'],
  laundry: ['Do I need an umbrella?', 'What about tomorrow?'],
  beach: ['How strong is the UV?', 'What should I wear?'],
  dine: ['How windy will it get?', 'When is sunset?'],
  weekend: ['How does the week look?', 'Best day for a hike?'],
  week: ['Plan my weekend', 'What about tomorrow?'],
  tomorrow: ['What should I wear tomorrow?', 'How does the week look?'],
  uv: ['When is the UV lowest?', 'Best time for a run?'],
  air: ['Best time for a run?', 'What about tomorrow?'],
  cold: ['What should I wear?', 'Will there be frost?'],
  heat: ['How do I stay cool?', 'Best time for a run?'],
  wind: ['Good for cycling?', 'Do I need an umbrella?'],
  sun: ['When is golden hour?', 'Good night for stars?'],
  travel: ['Do I need an umbrella?', 'What about tomorrow?'],
  humidity: ['What should I wear?', 'Will it rain?'],
  pressure: ['Will it rain?', 'How does the week look?'],
  besttime: ['What should I wear?', 'Do I need an umbrella?'],
  now: ['What about tomorrow?', 'What should I wear?', 'Any weather alerts?'],
};

export function answerLocally(question: string, a: Analysis): LocalAnswer {
  let intent = detectIntent(question);
  const scope = detectScope(question);
  if (scope === 'tomorrow' && (intent === null || intent === 'now' || intent === 'heat' || intent === 'cold')) intent = 'tomorrow';
  const c = a.forecast.current;
  const place = a.place.name;
  let text: string;

  const activityId = intent ? ACTIVITY_INTENT[intent] : undefined;
  if (activityId) {
    text = activity(a, activityId);
  } else {
    switch (intent) {
      case 'greeting':
        text = `Hello. It's ${a.fmt.temp(c.temperature)} and ${conditionLabel(c.weatherCode, c.isDay).toLowerCase()} in ${place}. Ask me about rain, what to wear, or the best time to head out.`;
        break;
      case 'thanks':
        text = 'Any time. I will keep an eye on the sky for you.';
        break;
      case 'help':
        text = 'I can tell you whether you need an umbrella, what to wear, the best window for running, cycling or photography, how the weekend and week look, UV and air quality advice, golden hour and stargazing conditions, and road hazards for your commute.';
        break;
      case 'umbrella':
        text = scope === 'tomorrow' ? umbrellaTomorrow(a) : umbrella(a);
        break;
      case 'walk':
        text = walk(a);
        break;
      case 'outfit': {
        if (scope === 'tomorrow') {
          text = outfitTomorrow(a);
          break;
        }
        text = `${a.outfit.headline} ${a.outfit.items.length ? `Pack ${a.outfit.items.map((i) => i.label.toLowerCase()).join(', ')}.` : ''} It will feel between ${a.fmt.temp(Math.min(...a.hours.slice(0, 12).map((h) => h.feelsLike)))} and ${a.fmt.temp(Math.max(...a.hours.slice(0, 12).map((h) => h.feelsLike)))} over the next 12 hours.`;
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
          ? `${describeDay(a, a.tomorrow, 'Tomorrow')} UV up to ${Math.round(a.tomorrow.uvMax)}, wind up to ${a.fmt.wind(a.tomorrow.windMax)}. ${outfitTomorrow(a)} Sunrise ${a.fmt.time(a.tomorrow.sunrise)}, sunset ${a.fmt.time(a.tomorrow.sunset)}.`
          : 'Tomorrow isn’t in the forecast yet.';
        break;
      case 'uv': {
        const level = uvLevel(c.uvIndex);
        const window = a.uv ? ` Protection matters from ${a.fmt.hour(a.uv.start)} to ${a.fmt.hour(a.uv.end)}, peaking at ${Math.round(a.uv.peak)}.` : ' UV stays low all day.';
        text = `The UV index is ${Math.round(c.uvIndex)} right now (${level.label.toLowerCase()}). ${level.advice}${window}`;
        break;
      }
      case 'air':
        text =
          a.aqi
            ? `Air quality is ${a.aqi.label.toLowerCase()}: ${a.aqi.scaleName} ${a.aqi.value}${a.aqi.dominant ? `, driven mostly by ${a.aqi.dominant}` : a.dominant ? `, driven mostly by ${a.dominant.label}` : ''}. ${a.aqi.advice} ${aqiSourceLine(a.aqi)}`
            : 'Air quality data isn’t available for this location right now.';
        break;
      case 'cold': {
        const coldest = a.hours.reduce((x, y) => (y.temperature < x.temperature ? y : x), a.hours[0]!);
        text = `The coldest point in the next 24 hours is ${a.fmt.temp(coldest.temperature)} around ${a.fmt.hour(coldest.time)}, feeling like ${a.fmt.temp(coldest.feelsLike)}.${coldest.temperature <= 0 ? ' Expect frost and icy patches.' : ''} ${a.outfit.headline}`;
        break;
      }
      case 'heat':
        text = `It's ${a.fmt.temp(c.temperature)} now, feeling like ${a.fmt.temp(c.feelsLike)}. Today ranges from ${a.fmt.temp(a.today.tempMin)} to ${a.fmt.temp(a.today.tempMax)}.${a.today.feelsMax >= 32 ? ' Drink water regularly, favour shade and keep strenuous plans for the cooler hours.' : ''}`;
        break;
      case 'wind': {
        const strongest = a.hours.reduce((x, y) => (y.windGusts > x.windGusts ? y : x), a.hours[0]!);
        text = `Wind is ${a.fmt.wind(c.windSpeed)} from the ${compassName(c.windDirection)} (${beaufort(c.windSpeed).label.toLowerCase()}), gusting ${a.fmt.wind(c.windGusts)}. The strongest gusts, up to ${a.fmt.wind(strongest.windGusts)}, arrive around ${a.fmt.hour(strongest.time)}.`;
        break;
      }
      case 'sun':
        text = `Sunrise is at ${a.fmt.time(a.today.sunrise)} and sunset at ${a.fmt.time(a.today.sunset)}, giving ${formatDuration(a.today.daylight)} of daylight.${a.sun.goldenEveningStart ? ` Evening golden hour begins at ${a.fmt.time(a.sun.goldenEveningStart)}.` : ''}`;
        break;
      case 'travel':
        text = travel(a);
        break;
      case 'humidity': {
        const comfort = dewPointComfort(c.dewPoint);
        text = `Humidity is ${Math.round(c.humidity)}% with a dew point of ${a.fmt.temp(c.dewPoint)}, which feels ${comfort.label.toLowerCase()}. ${comfort.advice}`;
        break;
      }
      case 'pressure':
        text = `Pressure is ${a.fmt.pressure(c.pressure)} and ${a.pressure.trend}. ${pressureMeaning(c.pressure, a.pressure.trend)}${a.pressure.trend === 'falling' ? ' Some people notice headaches when pressure drops quickly.' : ''}`;
        break;
      case 'besttime':
        text = bestTime(a);
        break;
      case 'now':
        text = nowAnswer(a);
        break;
      default:
        text = `${nowAnswer(a)} I can also help with what to wear, rain timing, activities, air quality and the week ahead.`;
    }
  }

  return { text: text.replace(/\s{2,}/g, ' ').trim(), followUps: FOLLOW_UPS[intent ?? 'now'] };
}
