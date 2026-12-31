import { capitalise, fill, inSentence, t } from '../../i18n/active.ts';
import { knowsWholeDay } from '../weather/carry.ts';
import { codeInfo, conditionKind, conditionLabel, skyGroup, type SkyGroup } from '../weather/codes.ts';
import { dayAt, dayIndexAt, upcomingHours, type HourPoint } from '../weather/derive.ts';
import type { Forecast } from '../weather/model.ts';
import { feelsLikeReason } from './comfort.ts';

export interface BriefingFormat {
  temp: (celsius: number) => string;
  tempDelta: (celsius: number) => string;
  hour: (t: number) => string;
}

export interface Briefing {
  /** One sentence describing how the sky evolves — shown under the hero temperature. */
  headline: string;
  /** Two to four sentences: now, the day's arc, rain, tomorrow. */
  sentences: string[];
}

const WET_WORDS = {
  drizzle: 'drizzle',
  rain: 'rain',
  'heavy-rain': 'heavyRain',
  storm: 'storm',
  snow: 'snow',
  sleet: 'sleet',
} as const;

/** "rain", "snow", "thunderstorms"… for a weather code, in the active language. */
export function precipWord(code: number): string {
  const key = WET_WORDS[conditionKind(code) as keyof typeof WET_WORDS] ?? 'showers';
  return t().briefing.wet[key];
}

const isPrecip = (group: SkyGroup) => group === 'wet' || group === 'storm' || group === 'snow';

/** True when an hour is genuinely expected to be wet (not just a coded drizzle at 10%). */
const likelyWet = (h: HourPoint) => isPrecip(skyGroup(h.weatherCode)) && (h.precipProbability >= 40 || h.precipitation >= 0.3);

export function headline(forecast: Forecast, now: number, fmt: BriefingFormat): string {
  const hours = upcomingHours(forecast, now, 13);
  const current = forecast.current;
  const b = t().briefing;
  const label = conditionLabel(current.weatherCode, current.isDay);
  const first = hours[0];
  if (!first) return fill(b.condOnly, { cond: label });

  const nowWet = isPrecip(skyGroup(current.weatherCode)) || likelyWet(first);
  if (nowWet) {
    const ends = hours.findIndex((h, i) => i > 0 && !likelyWet(h) && !isPrecip(skyGroup(h.weatherCode)));
    const word = precipWord(isPrecip(skyGroup(current.weatherCode)) ? current.weatherCode : first.weatherCode);
    if (ends === -1) return capitalise(fill(b.wetContinuing, { wet: word }));
    return capitalise(fill(b.wetEasing, { wet: word, time: fmt.hour(hours[ends]?.time ?? now) }));
  }

  const wetIndex = hours.findIndex((h, i) => i > 0 && likelyWet(h));
  if (wetIndex !== -1) {
    const wetHour = hours[wetIndex] as HourPoint;
    return fill(b.dryUntilWet, { cond: label, time: fmt.hour(wetHour.time), wet: precipWord(wetHour.weatherCode) });
  }

  const startGroup = skyGroup(current.weatherCode);
  const change = hours.findIndex((h, i) => i > 1 && skyGroup(h.weatherCode) !== startGroup && skyGroup(hours[i + 1]?.weatherCode ?? h.weatherCode) !== startGroup);
  if (change !== -1) {
    const next = hours[change] as HourPoint;
    const nextGroup = skyGroup(next.weatherCode);
    const vars = { cond: label, time: fmt.hour(next.time) };
    if (startGroup === 'dry-clear' && nextGroup === 'dry-cloudy') return fill(b.cloudsBuilding, vars);
    if (startGroup === 'dry-cloudy' && nextGroup === 'dry-clear') return fill(b.clearing, vars);
    if (nextGroup === 'fog') return fill(b.turningFoggy, vars);
    if (startGroup === 'fog') return fill(b.fogLifting, vars);
  }

  const lastHour = hours[hours.length - 1] as HourPoint;
  const nightAhead = hours.some((h) => !h.isDay);
  if (current.isDay && nightAhead) return fill(b.restOfDay, { cond: label });
  if (!current.isDay && lastHour.isDay) return fill(b.throughNight, { cond: label });
  return fill(b.next12, { cond: label });
}

export function composeBriefing(forecast: Forecast, now: number, fmt: BriefingFormat): Briefing {
  const c = forecast.current;
  const b = t().briefing;
  const label = inSentence(conditionLabel(c.weatherCode, c.isDay));
  const todayIndex = dayIndexAt(forecast, now);
  const today = dayAt(forecast, todayIndex);
  const tomorrow = forecast.daily.time[todayIndex + 1] !== undefined ? dayAt(forecast, todayIndex + 1) : null;
  const yesterday = todayIndex > 0 ? dayAt(forecast, todayIndex - 1) : null;
  const hours = upcomingHours(forecast, now, 13);
  const sentences: string[] = [];

  const feelsGap = Math.abs(c.feelsLike - c.temperature) >= 2;
  sentences.push(
    feelsGap
      ? fill(b.nowFeels, { temp: fmt.temp(c.temperature), cond: label, feels: fmt.temp(c.feelsLike), reason: feelsLikeReason(c.temperature, c.feelsLike, c.humidity, c.windSpeed) })
      : fill(b.now, { temp: fmt.temp(c.temperature), cond: label }),
  );

  const peak = hours.reduce<HourPoint | null>((best, h) => (!best || h.temperature > best.temperature ? h : best), null);
  const low = hours.reduce<HourPoint | null>((best, h) => (!best || h.temperature < best.temperature ? h : best), null);
  if (peak && peak.temperature - c.temperature >= 1.5 && peak.isDay) {
    sentences.push(fill(b.highAround, { temp: fmt.temp(peak.temperature), time: fmt.hour(peak.time) }));
  } else if (low && c.temperature - low.temperature >= 2) {
    sentences.push(fill(b.coolingTo, { temp: fmt.temp(low.temperature), time: fmt.hour(low.time) }));
  }

  const wettest = hours.reduce<HourPoint | null>((best, h) => (!best || h.precipProbability > best.precipProbability ? h : best), null);
  if (wettest && wettest.precipProbability >= 30) {
    sentences.push(fill(b.rainPeak, { percent: Math.round(wettest.precipProbability), time: fmt.hour(wettest.time) }));
  } else {
    sentences.push(b.noRain);
  }

  const whole = knowsWholeDay(forecast);
  if (tomorrow && (whole || tomorrow.precipProbMax >= 50)) {
    const delta = whole ? tomorrow.tempMax - today.tempMax : 0;
    const tomorrowLabel = inSentence(conditionLabel(tomorrow.weatherCode, true));
    if (Math.abs(delta) >= 2.5) {
      sentences.push(fill(delta > 0 ? b.tomorrowWarmer : b.tomorrowCooler, { delta: fmt.tempDelta(delta), cond: tomorrowLabel }));
    } else if (tomorrow.precipProbMax >= 0 && (codeInfo(tomorrow.weatherCode).severity >= 1 || tomorrow.precipProbMax >= 50)) {
      sentences.push(fill(b.tomorrowRain, { cond: tomorrowLabel, percent: Math.round(tomorrow.precipProbMax) }));
    } else {
      sentences.push(fill(b.tomorrowSame, { cond: tomorrowLabel, temp: fmt.temp(tomorrow.tempMax) }));
    }
  } else if (yesterday && whole) {
    const delta = today.tempMax - yesterday.tempMax;
    if (Math.abs(delta) >= 2) sentences.push(fill(delta > 0 ? b.todayWarmer : b.todayCooler, { delta: fmt.tempDelta(delta) }));
  }

  return { headline: headline(forecast, now, fmt), sentences };
}

/** Today vs yesterday, for a small comparative note in the hero. */
export function versusYesterday(forecast: Forecast, now: number): number | null {
  const index = dayIndexAt(forecast, now);
  if (index === 0) return null;
  const today = forecast.daily.tempMax[index];
  const yesterday = forecast.daily.tempMax[index - 1];
  if (today === undefined || yesterday === undefined) return null;
  return today - yesterday;
}
