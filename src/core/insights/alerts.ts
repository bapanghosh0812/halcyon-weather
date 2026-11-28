import { isSnow, isStorm } from '../weather/codes.ts';
import { dayIndexAt, upcomingHours, sum } from '../weather/derive.ts';
import type { Forecast } from '../weather/model.ts';
import type { AqiReading } from './aqi.ts';

export type AlertLevel = 'advisory' | 'watch' | 'warning';
export type AlertTopic = 'storm' | 'rain' | 'snow' | 'heat' | 'cold' | 'wind' | 'uv' | 'air' | 'fog';

export interface WeatherAlert {
  id: string;
  topic: AlertTopic;
  level: AlertLevel;
  title: string;
  detail: string;
  /** First hour (Unix seconds) the condition applies, if time-bound. */
  from?: number;
}

const RANK: Record<AlertLevel, number> = { warning: 3, watch: 2, advisory: 1 };

/**
 * Derives advisories for the next 24 hours from forecast data. These are
 * Halcyon's own interpretations — the UI always points people to their
 * official meteorological service for authoritative warnings.
 */
export interface AlertFormat {
  hour: (t: number) => string;
  temp: (celsius: number) => string;
  precip: (mm: number) => string;
  wind: (kmh: number) => string;
}

export function deriveAlerts(forecast: Forecast, aqi: AqiReading | null, now: number, fmt: AlertFormat): WeatherAlert[] {
  const hourLabel = fmt.hour;
  const hours = upcomingHours(forecast, now, 24);
  const alerts: WeatherAlert[] = [];
  if (hours.length === 0) return alerts;

  const storm = hours.find((h) => isStorm(h.weatherCode));
  if (storm) {
    alerts.push({
      id: 'storm',
      topic: 'storm',
      level: 'warning',
      title: 'Thunderstorms expected',
      detail: `From around ${hourLabel(storm.time)}. Head indoors when you hear thunder and avoid open ground.`,
      from: storm.time,
    });
  }

  const rainTotal = sum(hours.map((h) => h.precipitation));
  const downpour = hours.find((h) => h.precipitation >= 7.6);
  if (rainTotal >= 30 || downpour) {
    alerts.push({
      id: 'rain',
      topic: 'rain',
      level: rainTotal >= 50 ? 'warning' : 'watch',
      title: rainTotal >= 50 ? 'Very heavy rain' : 'Heavy rain',
      detail: `${fmt.precip(rainTotal)} expected over 24 hours${downpour ? `, heaviest around ${hourLabel(downpour.time)}` : ''}. Watch for waterlogging.`,
      ...(downpour ? { from: downpour.time } : {}),
    });
  }

  const snowHour = hours.find((h) => isSnow(h.weatherCode));
  if (snowHour) {
    alerts.push({
      id: 'snow',
      topic: 'snow',
      level: hours.filter((h) => isSnow(h.weatherCode)).length >= 6 ? 'watch' : 'advisory',
      title: 'Snow on the way',
      detail: `Starting around ${hourLabel(snowHour.time)}. Roads and paths may turn slippery.`,
      from: snowHour.time,
    });
  }

  const hottest = hours.reduce((a, b) => (b.feelsLike > a.feelsLike ? b : a));
  if (hottest.feelsLike >= 35) {
    alerts.push({
      id: 'heat',
      topic: 'heat',
      level: hottest.feelsLike >= 41 ? 'warning' : 'watch',
      title: hottest.feelsLike >= 41 ? 'Dangerous heat' : 'Heat stress risk',
      detail: `Feels like ${fmt.temp(hottest.feelsLike)} around ${hourLabel(hottest.time)}. Drink water often and rest in the shade.`,
      from: hottest.time,
    });
  }

  const coldest = hours.reduce((a, b) => (b.feelsLike < a.feelsLike ? b : a));
  if (coldest.feelsLike <= -15) {
    alerts.push({
      id: 'cold',
      topic: 'cold',
      level: 'warning',
      title: 'Severe cold',
      detail: `Wind chill near ${fmt.temp(coldest.feelsLike)}. Cover exposed skin; frostbite is possible.`,
      from: coldest.time,
    });
  } else if (Math.min(...hours.map((h) => h.temperature)) <= 0) {
    const frost = hours.find((h) => h.temperature <= 0);
    alerts.push({
      id: 'frost',
      topic: 'cold',
      level: 'advisory',
      title: 'Frost likely',
      detail: `Below freezing from around ${frost ? hourLabel(frost.time) : 'tonight'}. Expect icy patches.`,
      ...(frost ? { from: frost.time } : {}),
    });
  }

  const gustiest = hours.reduce((a, b) => (b.windGusts > a.windGusts ? b : a));
  if (gustiest.windGusts >= 50) {
    alerts.push({
      id: 'wind',
      topic: 'wind',
      level: gustiest.windGusts >= 75 ? 'warning' : 'watch',
      title: gustiest.windGusts >= 75 ? 'Damaging gusts' : 'Strong gusts',
      detail: `Gusts up to ${fmt.wind(gustiest.windGusts)} around ${hourLabel(gustiest.time)}. Secure loose objects.`,
      from: gustiest.time,
    });
  }

  const today = dayIndexAt(forecast, now);
  const uvMax = forecast.daily.uvMax[today] ?? 0;
  const daylightLeft = hours.some((h) => h.isDay && h.uvIndex >= 8);
  if (uvMax >= 8 && daylightLeft) {
    alerts.push({
      id: 'uv',
      topic: 'uv',
      level: 'advisory',
      title: uvMax >= 11 ? 'Extreme UV' : 'Very high UV',
      detail: `UV peaks at ${Math.round(uvMax)} today. Use SPF 30+ and seek shade at midday.`,
    });
  }

  if (aqi && (aqi.tone === 'notable' || aqi.tone === 'high' || aqi.tone === 'severe')) {
    alerts.push({
      id: 'air',
      topic: 'air',
      level: aqi.tone === 'notable' ? 'watch' : 'warning',
      title: `Air quality: ${aqi.label.toLowerCase()}`,
      detail: `${aqi.scaleName} ${aqi.value}. ${aqi.advice}`,
    });
  }

  const foggy = hours.slice(0, 12).find((h) => h.weatherCode === 45 || h.weatherCode === 48 || h.visibility < 1000);
  if (foggy) {
    alerts.push({
      id: 'fog',
      topic: 'fog',
      level: 'advisory',
      title: 'Low visibility',
      detail: `Fog around ${hourLabel(foggy.time)}. Drive slowly with dipped headlights.`,
      from: foggy.time,
    });
  }

  return alerts.sort((a, b) => RANK[b.level] - RANK[a.level]);
}
