import { sunRisesAndSets } from '../weather/derive.ts';
import { AI_LIMITS, type WeatherContext } from '@shared/ai-contract.ts';
import { inEnglish } from '../../i18n/active.ts';
import { moonState } from '../astro/moon.ts';
import { scoreActivities } from '../insights/activities.ts';
import { deriveAlerts } from '../insights/alerts.ts';
import { bandFor, bandPosition } from '../insights/aqi.ts';
import { compassCode } from '../insights/comfort.ts';
import { makeFormatters, type Analysis } from '../insights/analyze.ts';
import type { AirHour } from '../insights/outfit.ts';
import { conditionLabel } from '../weather/codes.ts';
import { createClock } from '../weather/time.ts';
import { convert, round, UNIT_LABELS } from '../weather/units.ts';

/**
 * A compact, unit-converted snapshot the AI gateway can validate and reason
 * over. It is always written in English with fixed formats, whatever language
 * the app is in; the assistant replies in the user's language.
 */
export function buildWeatherContext(analysis: Analysis): WeatherContext {
  return inEnglish(() => {
    const clock = createClock(analysis.forecast.timezone, analysis.units.timeFormat);
    const fmt = makeFormatters(analysis.units, clock);
    const english = (aqi: NonNullable<Analysis['aqi']>) => {
      const band = bandFor(aqi.scale, aqi.value);
      return { ...aqi, label: band.label, advice: band.advice, scaleName: SCALE_NAMES[aqi.scale] };
    };
    const aqi = analysis.aqi ? english(analysis.aqi) : null;
    const airAt = (t: number): AirHour | null => {
      const f = analysis.aqiForecast;
      const p = f?.points.find((point) => point.time <= t && t < point.time + 3600);
      return f && p ? { value: p.value, label: bandFor(f.scale, p.value).label, tone: p.tone, position: bandPosition(f.scale, p.value) } : null;
    };
    const a: Analysis = {
      ...analysis,
      clock,
      fmt,
      aqi,
      moon: moonState(analysis.now),
      alerts: deriveAlerts(analysis.forecast, aqi, analysis.now, fmt),
      activities: scoreActivities({ hours: analysis.hours48, now: analysis.now, latitude: analysis.forecast.latitude, longitude: analysis.forecast.longitude, airAt, clock, fmt }),
    };
    return compose(a);
  });
}

const SCALE_NAMES = { in: 'India AQI (CPCB)', eu: 'European AQI', us: 'US AQI' } as const;

function compose(a: Analysis): WeatherContext {
  const u = a.units;
  const t = (c: number) => round(convert.temperature(c, u.temperature));
  const w = (kmh: number) => round(convert.wind(kmh, u.wind), u.wind === 'ms' ? 1 : 0);
  const p = (mm: number) => round(convert.precipitation(mm, u.precipitation), u.precipitation === 'in' ? 2 : 1);
  const c = a.forecast.current;
  const place = [a.place.name, a.place.region, a.place.country].filter(Boolean).join(', ');

  return {
    place: place.slice(0, 100) || 'Selected location',
    localTime: a.clock.full(a.now).slice(0, 48),
    units: {
      temperature: UNIT_LABELS.temperature[u.temperature],
      wind: UNIT_LABELS.wind[u.wind],
      precipitation: UNIT_LABELS.precipitation[u.precipitation],
      pressure: UNIT_LABELS.pressure[u.pressure],
      distance: UNIT_LABELS.distance[u.distance],
    },
    current: {
      condition: conditionLabel(c.weatherCode, c.isDay).slice(0, 40),
      isDay: c.isDay,
      temperature: t(c.temperature),
      feelsLike: t(c.feelsLike),
      humidity: round(c.humidity),
      dewPoint: t(c.dewPoint),
      windSpeed: w(c.windSpeed),
      windGusts: c.windGusts < 0 ? -1 : w(c.windGusts),
      windFrom: compassCode(c.windDirection),
      uv: round(c.uvIndex, 1),
      pressure: round(convert.pressure(c.pressure, u.pressure), u.pressure === 'inhg' ? 2 : 0),
      pressureTrend: a.pressure.trend,
      visibility: c.visibility < 0 ? -1 : round(convert.distance(c.visibility, u.distance), 1),
      cloudCover: round(c.cloudCover),
    },
    air:
      a.aqi
        ? {
            index: a.aqi.value,
            scale: SCALE_NAMES[a.aqi.scale],
            category: a.aqi.label.slice(0, 40),
            dominant: (a.aqi.dominant ?? a.dominant?.label ?? 'PM2.5').slice(0, 24),
            source: (a.aqi.source === 'official' && a.aqi.station
              ? `${a.aqi.now ? `latest hour ${a.aqi.now.value} (${bandFor(a.aqi.scale, a.aqi.now.value).label.toLowerCase()}); ` : ''}24-hour official CPCB figure at ${a.aqi.station.name}`
              : a.aqi.source === 'station' && a.aqi.station
                ? `latest hourly reading at ${a.aqi.station.name}`
                : 'CAMS model estimate'
            ).slice(0, 80),
          }
        : null,
    sun: {
      sunrise: sunRisesAndSets(a.today) ? a.fmt.time(a.today.sunrise).slice(0, 12) : 'none today',
      sunset: sunRisesAndSets(a.today) ? a.fmt.time(a.today.sunset).slice(0, 12) : 'none today',
      ...(a.sun.goldenEveningStart && a.sun.sunset
        ? { goldenHour: `${a.fmt.time(a.sun.goldenEveningStart)}–${a.fmt.time(a.sun.sunset)}`.slice(0, 32) }
        : {}),
    },
    moon: `${a.moon.name}, ${Math.round(a.moon.illumination * 100)}% lit`.slice(0, 40),
    hours: a.hours.slice(0, AI_LIMITS.maxHours).map((h) => ({
      time: a.fmt.hour(h.time).slice(0, 12),
      condition: conditionLabel(h.weatherCode, h.isDay).slice(0, 40),
      temperature: t(h.temperature),
      precipChance: round(h.precipProbability),
      wind: w(h.windSpeed),
      uv: round(h.uvIndex, 1),
    })),
    days: a.days.slice(0, AI_LIMITS.maxDays).map((d, i) => ({
      day: (i === 0 ? (a.todayWhole ? 'Today' : 'Rest of today') : i === 1 ? 'Tomorrow' : a.clock.weekday(d.time)).slice(0, 16),
      condition: conditionLabel(d.weatherCode, true).slice(0, 40),
      high: t(d.tempMax),
      low: t(d.tempMin),
      precipChance: round(d.precipProbMax),
      precipTotal: p(d.precipSum),
      uvMax: round(d.uvMax, 1),
      windMax: w(d.windMax),
    })),
    // Official warnings first (the agency's words), then Halcyon's own advisories.
    alerts: [
      ...a.officialWarnings.map((w) => `OFFICIAL, ${w.sender}: ${w.event}. ${w.headline}`),
      ...a.alerts.map((alert) => `${alert.title}: ${alert.detail}`),
    ]
      .slice(0, AI_LIMITS.maxAlerts)
      .map((line) => line.slice(0, 240)),
    plans: a.activities.slice(0, AI_LIMITS.maxPlans).map((r) => `${r.name}: ${r.verdict}. ${r.reason}`.slice(0, 220)),
    ...(airOutlook(a) ? { airOutlook: airOutlook(a) as string } : {}),
  };
}

/** "Cleanest 1 PM–4 PM, around 85. Worst around 9 PM, 160 (moderate). Daily worst: today 180, Thu 160." */
function airOutlook(a: Analysis): string | null {
  const f = a.aqiForecast;
  if (!f) return null;
  const parts: string[] = [];
  if (f.cleanest) parts.push(`Cleanest ${a.fmt.hour(f.cleanest.start)}–${a.fmt.hour(f.cleanest.end)}, around ${f.cleanest.value}.`);
  if (f.peak) parts.push(`Worst in the next 24 hours around ${a.fmt.hour(f.peak.time)}, ${f.peak.value} (${f.peak.label.toLowerCase()}).`);
  if (f.days.length > 1) parts.push(`Daily worst: ${f.days.map((d, i) => `${i === 0 ? 'today' : a.clock.weekdayShort(d.time)} ${d.peak.value}`).join(', ')}.`);
  return parts.length ? parts.join(' ').slice(0, 240) : null;
}
