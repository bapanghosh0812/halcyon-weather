import { AI_LIMITS, type WeatherContext } from '@shared/ai-contract.ts';
import { compassPoint } from '../insights/comfort.ts';
import type { Analysis } from '../insights/analyze.ts';
import { conditionLabel } from '../weather/codes.ts';
import { convert, round, UNIT_LABELS } from '../weather/units.ts';

/** A compact, unit-converted snapshot the AI gateway can validate and reason over. */
export function buildWeatherContext(a: Analysis): WeatherContext {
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
      condition: conditionLabel(c.weatherCode, c.isDay),
      isDay: c.isDay,
      temperature: t(c.temperature),
      feelsLike: t(c.feelsLike),
      humidity: round(c.humidity),
      dewPoint: t(c.dewPoint),
      windSpeed: w(c.windSpeed),
      windGusts: w(c.windGusts),
      windFrom: compassPoint(c.windDirection),
      uv: round(c.uvIndex, 1),
      pressure: round(convert.pressure(c.pressure, u.pressure), u.pressure === 'inhg' ? 2 : 0),
      pressureTrend: a.pressure.trend,
      visibility: round(convert.distance(c.visibility, u.distance), 1),
      cloudCover: round(c.cloudCover),
    },
    air:
      a.aqi
        ? {
            index: a.aqi.value,
            scale: a.aqi.scaleName as 'India AQI (CPCB)' | 'European AQI' | 'US AQI',
            category: a.aqi.label.slice(0, 40),
            dominant: (a.aqi.dominant ?? a.dominant?.label ?? 'PM2.5').slice(0, 24),
            source: (a.aqi.source === 'official' && a.aqi.station
              ? `official CPCB 24-hour AQI at ${a.aqi.station.name}${a.aqi.now ? `; latest hour ${a.aqi.now.value}` : ''}`
              : a.aqi.source === 'station' && a.aqi.station
                ? `latest hourly reading at ${a.aqi.station.name}`
                : 'CAMS model estimate'
            ).slice(0, 80),
          }
        : null,
    sun: {
      sunrise: a.fmt.time(a.today.sunrise),
      sunset: a.fmt.time(a.today.sunset),
      ...(a.sun.goldenEveningStart && a.sun.sunset
        ? { goldenHour: `${a.fmt.time(a.sun.goldenEveningStart)}–${a.fmt.time(a.sun.sunset)}` }
        : {}),
    },
    moon: `${a.moon.name}, ${Math.round(a.moon.illumination * 100)}% lit`,
    hours: a.hours.slice(0, AI_LIMITS.maxHours).map((h) => ({
      time: a.fmt.hour(h.time).slice(0, 12),
      condition: conditionLabel(h.weatherCode, h.isDay),
      temperature: t(h.temperature),
      precipChance: round(h.precipProbability),
      wind: w(h.windSpeed),
      uv: round(h.uvIndex, 1),
    })),
    days: a.days.slice(0, AI_LIMITS.maxDays).map((d, i) => ({
      day: (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : a.clock.weekday(d.time)).slice(0, 16),
      condition: conditionLabel(d.weatherCode, true),
      high: t(d.tempMax),
      low: t(d.tempMin),
      precipChance: round(d.precipProbMax),
      precipTotal: p(d.precipSum),
      uvMax: round(d.uvMax, 1),
      windMax: w(d.windMax),
    })),
    alerts: a.alerts.slice(0, AI_LIMITS.maxAlerts).map((alert) => `${alert.title}: ${alert.detail}`.slice(0, 140)),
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
