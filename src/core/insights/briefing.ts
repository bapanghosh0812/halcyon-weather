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

const WET_WORDS: Record<string, string> = {
  drizzle: 'drizzle',
  rain: 'rain',
  'heavy-rain': 'heavy rain',
  storm: 'thunderstorms',
  snow: 'snow',
  sleet: 'freezing rain',
};

function precipWord(code: number): string {
  return WET_WORDS[conditionKind(code)] ?? 'showers';
}

const isPrecip = (group: SkyGroup) => group === 'wet' || group === 'storm' || group === 'snow';

/** True when an hour is genuinely expected to be wet (not just a coded drizzle at 10%). */
const likelyWet = (h: HourPoint) => isPrecip(skyGroup(h.weatherCode)) && (h.precipProbability >= 40 || h.precipitation >= 0.3);

export function headline(forecast: Forecast, now: number, fmt: BriefingFormat): string {
  const hours = upcomingHours(forecast, now, 13);
  const current = forecast.current;
  const label = conditionLabel(current.weatherCode, current.isDay);
  const first = hours[0];
  if (!first) return `${label}.`;

  const nowWet = isPrecip(skyGroup(current.weatherCode)) || likelyWet(first);
  if (nowWet) {
    const ends = hours.findIndex((h, i) => i > 0 && !likelyWet(h) && !isPrecip(skyGroup(h.weatherCode)));
    const word = precipWord(isPrecip(skyGroup(current.weatherCode)) ? current.weatherCode : first.weatherCode);
    const capital = word.charAt(0).toUpperCase() + word.slice(1);
    if (ends === -1) return `${capital} continuing for the next several hours.`;
    return `${capital} easing around ${fmt.hour(hours[ends]?.time ?? now)}.`;
  }

  const wetIndex = hours.findIndex((h, i) => i > 0 && likelyWet(h));
  if (wetIndex !== -1) {
    const wetHour = hours[wetIndex] as HourPoint;
    return `${label} until ${fmt.hour(wetHour.time)}, then ${precipWord(wetHour.weatherCode)} likely.`;
  }

  const startGroup = skyGroup(current.weatherCode);
  const change = hours.findIndex((h, i) => i > 1 && skyGroup(h.weatherCode) !== startGroup && skyGroup(hours[i + 1]?.weatherCode ?? h.weatherCode) !== startGroup);
  if (change !== -1) {
    const next = hours[change] as HourPoint;
    const nextGroup = skyGroup(next.weatherCode);
    if (startGroup === 'dry-clear' && nextGroup === 'dry-cloudy') return `${label}, with clouds building after ${fmt.hour(next.time)}.`;
    if (startGroup === 'dry-cloudy' && nextGroup === 'dry-clear') return `${label}, clearing around ${fmt.hour(next.time)}.`;
    if (nextGroup === 'fog') return `${label}, turning foggy around ${fmt.hour(next.time)}.`;
    if (startGroup === 'fog') return `Fog lifting around ${fmt.hour(next.time)}.`;
  }

  const lastHour = hours[hours.length - 1] as HourPoint;
  const nightAhead = hours.some((h) => !h.isDay);
  if (current.isDay && nightAhead) return `${label} for the rest of the day.`;
  if (!current.isDay && lastHour.isDay) return `${label} through the night.`;
  return `${label} for the next 12 hours.`;
}

export function composeBriefing(forecast: Forecast, now: number, fmt: BriefingFormat): Briefing {
  const c = forecast.current;
  const label = conditionLabel(c.weatherCode, c.isDay).toLowerCase();
  const todayIndex = dayIndexAt(forecast, now);
  const today = dayAt(forecast, todayIndex);
  const tomorrow = forecast.daily.time[todayIndex + 1] !== undefined ? dayAt(forecast, todayIndex + 1) : null;
  const yesterday = todayIndex > 0 ? dayAt(forecast, todayIndex - 1) : null;
  const hours = upcomingHours(forecast, now, 13);
  const sentences: string[] = [];

  const feelsGap = Math.abs(c.feelsLike - c.temperature) >= 2;
  sentences.push(
    feelsGap
      ? `It's ${fmt.temp(c.temperature)} and ${label}, though it feels like ${fmt.temp(c.feelsLike)}. ${feelsLikeReason(c.temperature, c.feelsLike, c.humidity, c.windSpeed)}`
      : `It's ${fmt.temp(c.temperature)} and ${label} right now.`,
  );

  const peak = hours.reduce<HourPoint | null>((best, h) => (!best || h.temperature > best.temperature ? h : best), null);
  const low = hours.reduce<HourPoint | null>((best, h) => (!best || h.temperature < best.temperature ? h : best), null);
  if (peak && peak.temperature - c.temperature >= 1.5 && peak.isDay) {
    sentences.push(`Expect a high of ${fmt.temp(peak.temperature)} around ${fmt.hour(peak.time)}.`);
  } else if (low && c.temperature - low.temperature >= 2) {
    sentences.push(`Cooling to ${fmt.temp(low.temperature)} by ${fmt.hour(low.time)}.`);
  }

  const wettest = hours.reduce<HourPoint | null>((best, h) => (!best || h.precipProbability > best.precipProbability ? h : best), null);
  if (wettest && wettest.precipProbability >= 30) {
    sentences.push(`Rain chances peak at ${Math.round(wettest.precipProbability)}% around ${fmt.hour(wettest.time)}.`);
  } else {
    sentences.push('No meaningful rain expected over the next 12 hours.');
  }

  if (tomorrow) {
    const delta = tomorrow.tempMax - today.tempMax;
    const tomorrowLabel = conditionLabel(tomorrow.weatherCode, true).toLowerCase();
    if (Math.abs(delta) >= 2.5) {
      sentences.push(`Tomorrow turns ${delta > 0 ? 'warmer' : 'cooler'}, ${fmt.tempDelta(delta)} ${delta > 0 ? 'above' : 'below'} today, and ${tomorrowLabel}.`);
    } else if (codeInfo(tomorrow.weatherCode).severity >= 1 || tomorrow.precipProbMax >= 50) {
      sentences.push(`Tomorrow looks ${tomorrowLabel}, with a ${Math.round(tomorrow.precipProbMax)}% chance of rain.`);
    } else {
      sentences.push(`Tomorrow looks similar: ${tomorrowLabel}, up to ${fmt.temp(tomorrow.tempMax)}.`);
    }
  } else if (yesterday) {
    const delta = today.tempMax - yesterday.tempMax;
    if (Math.abs(delta) >= 2) sentences.push(`Today runs ${fmt.tempDelta(delta)} ${delta > 0 ? 'warmer' : 'cooler'} than yesterday.`);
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
