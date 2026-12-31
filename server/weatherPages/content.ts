import type { City } from '../../shared/cities.ts';
import { sunEvents } from '../../src/core/astro/sun.ts';
import { scoreActivities, type ActivityResult } from '../../src/core/insights/activities.ts';
import { resolveAqi, scaleForCountry, type AqiReading } from '../../src/core/insights/aqi.ts';
import { forecastAqi, type AqiForecast } from '../../src/core/insights/aqiForecast.ts';
import { apparentTemperature, humidityFrom } from '../../src/core/insights/observe.ts';
import { planOutfit, type AirHour, type Outfit } from '../../src/core/insights/outfit.ts';
import type { HourPoint } from '../../src/core/weather/derive.ts';
import { airQuality, hourPoints, type PageData } from './pageData.ts';
import type { Pollutants } from '../../src/core/weather/model.ts';
import type { PageFormat } from './format.ts';

/**
 * Everything a weather page says, worked out from the live data with the
 * app's own logic: current conditions corrected by the nearest station, the
 * day-by-day forecast, air quality now and ahead, what to wear and the best
 * time for a walk or a run.
 */

export interface HourRow {
  t: number;
  temp: number;
  rain: number;
  code: number;
  day: boolean;
}

export interface DayRow {
  t: number;
  key: string;
  code: number;
  max: number;
  min: number;
  rain: number;
  sum: number;
  uv: number;
}

export interface PageContent {
  /** Seconds. */
  now: number;
  fetchedAt: number;
  temperature: number;
  feelsLike: number;
  humidity: number;
  wind: number;
  code: number;
  isDay: boolean;
  station: { name: string; distanceKm: number } | null;
  high: number;
  low: number;
  /** False when the forecast began too late in the day (the second source) to know the day's high and low. */
  wholeDay: boolean;
  rainToday: number;
  hours: HourRow[];
  wettest: HourRow;
  days: DayRow[];
  sunrise: number | null;
  sunset: number | null;
  aqi: AqiReading | null;
  /** Pollutant concentrations now (µg/m³), for the air quality page. */
  pollutants: Pollutants | null;
  aqiAhead: AqiForecast | null;
  outfit: Outfit;
  plans: ActivityResult[];
}

/** How long a station reading counts as "now". */
const STATION_FRESH_S = 100 * 60;

function interpolate(times: readonly number[], values: readonly number[], t: number): number | null {
  for (let i = 0; i < times.length - 1; i++) {
    const t0 = times[i] as number;
    const t1 = times[i + 1] as number;
    if (t >= t0 && t <= t1) {
      const v0 = values[i] as number;
      return v0 + ((t - t0) / (t1 - t0 || 1)) * ((values[i + 1] as number) - v0);
    }
  }
  return null;
}

export function pageContent(city: Pick<City, 'latitude' | 'longitude' | 'countryCode'>, data: PageData, fmt: PageFormat, nowMs = Date.now()): PageContent | null {
  const now = Math.floor(nowMs / 1000);
  const points = hourPoints(data.forecast);
  const times = points.map((p) => p.time);
  const current = points.findIndex((p) => p.time + 3600 > now);
  if (current === -1 || points.length - current < 12) return null;
  const here = points[current] as HourPoint;

  // Current conditions: the model, pulled toward a fresh reading from the nearest station.
  const fresh = data.station && now - data.station.observedAt < STATION_FRESH_S ? data.station : null;
  const temps = points.map((p) => p.temperature);
  const modelNow = interpolate(times, temps, now) ?? here.temperature;
  const modelAtReading = fresh ? (interpolate(times, temps, fresh.observedAt) ?? modelNow) : modelNow;
  const bias = fresh ? Math.max(-6, Math.min(6, fresh.temperature - modelAtReading)) : 0;
  const temperature = fresh ? fresh.temperature : modelNow;
  const humidity = fresh?.dewPoint != null ? humidityFrom(temperature, fresh.dewPoint) : here.humidity;
  const wind = fresh?.windSpeed ?? here.windSpeed;
  const modelFeels = interpolate(times, points.map((p) => p.feelsLike), now) ?? here.feelsLike;
  const feelsLike = fresh ? apparentTemperature(temperature, humidity, wind) : modelFeels;
  const feelsBias = Math.max(-6, Math.min(6, feelsLike - modelFeels));

  // The next 12 hours; a station's correction fades out over six hours.
  const hours: HourRow[] = points.slice(current, current + 12).map((p) => ({
    t: p.time,
    temp: p.temperature + bias * Math.max(0, 1 - Math.max(0, (p.time - now) / 3600) / 6),
    rain: p.precipProbability,
    code: p.weatherCode,
    day: p.isDay,
  }));
  const wettest = hours.reduce((a, b) => (b.rain > a.rain ? b : a), hours[0] as HourRow);

  // Days in the place's own calendar, from the hourly forecast (the most severe weather code of each day).
  const todayKey = fmt.dayKey(now);
  const days: DayRow[] = [];
  for (const p of points) {
    const key = fmt.dayKey(p.time);
    if (key < todayKey) continue;
    let day = days[days.length - 1];
    if (!day || day.key !== key) {
      if (days.length === 14) break;
      day = { t: p.time, key, code: p.weatherCode, max: p.temperature, min: p.temperature, rain: p.precipProbability, sum: 0, uv: p.uvIndex };
      days.push(day);
    }
    day.code = Math.max(day.code, p.weatherCode);
    day.max = Math.max(day.max, p.temperature);
    day.min = Math.min(day.min, p.temperature);
    day.rain = Math.max(day.rain, p.precipProbability);
    day.sum += p.precipitation;
    day.uv = Math.max(day.uv, p.uvIndex);
  }
  // A forecast that ends in the middle of a day does not know that day's high.
  const end = points[points.length - 1];
  if (days.length > 1 && days.length < 14 && end && fmt.dayKey(end.time) === days[days.length - 1]?.key && fmt.hourOfDay(end.time) < 20) days.pop();
  const today = days[0];
  if (!today || today.key !== todayKey) return null;
  // The day's range includes what the station measures now.
  today.max = Math.max(today.max, temperature);
  today.min = Math.min(today.min, temperature);

  const noon = points.find((p) => fmt.dayKey(p.time) === today.key && fmt.hourOfDay(p.time) === 12)?.time ?? now;
  const sun = sunEvents(noon, city.latitude, city.longitude);

  // Air quality now and over the next days, on the place's own scale.
  const air = airQuality(data.air, data.fetchedAt);
  const scale = scaleForCountry(city.countryCode);
  const aqi = resolveAqi(air, scale, now, data.stationAir, data.official);
  const clock = { hourOfDay: fmt.hourOfDay, dayKey: fmt.dayKey, weekday: fmt.weekday };
  const aqiAhead = forecastAqi(air, scale, now, aqi, clock, 96);
  const airAt = (t: number): AirHour | null => {
    const point = aqiAhead?.points.find((p) => t >= p.time && t < p.time + 3600);
    return point ? { value: point.value, label: point.label, tone: point.tone } : null;
  };

  // What to wear and when to go out read the same corrected temperatures as the rest of the page.
  const upcoming = points.slice(current).map((p) => {
    const fade = Math.max(0, 1 - Math.max(0, (p.time - now) / 3600) / 6);
    return fade ? { ...p, temperature: p.temperature + bias * fade, feelsLike: p.feelsLike + feelsBias * fade } : p;
  });
  const outfit = planOutfit({ hours: upcoming, fmt: { temp: fmt.temp, wind: fmt.wind, hour: fmt.hour }, clock, now, airAt });
  const plans = scoreActivities(
    {
      hours: upcoming,
      now,
      latitude: city.latitude,
      longitude: city.longitude,
      airAt,
      clock,
      fmt: { temp: fmt.temp, wind: fmt.wind, distance: (m) => fmt.distance(m / 1000), hour: fmt.hour },
    },
    ['walk', 'run'],
  );

  return {
    now,
    fetchedAt: Math.floor(data.fetchedAt / 1000),
    temperature,
    feelsLike,
    humidity,
    wind,
    code: here.weatherCode,
    isDay: here.isDay,
    station: fresh ? { name: fresh.name, distanceKm: fresh.distanceKm } : null,
    high: today.max,
    low: today.min,
    wholeDay: fmt.hourOfDay(today.t) <= 5,
    rainToday: today.rain,
    hours,
    wettest,
    days,
    sunrise: sun.sunrise,
    sunset: sun.sunset,
    aqi,
    pollutants: air?.pollutants ?? null,
    aqiAhead,
    outfit,
    plans,
  };
}
