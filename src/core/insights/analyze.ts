import { moonState, nextPhase, type MoonState } from '../astro/moon.ts';
import { sunAltitude, sunAzimuth, sunEvents, type SunEvents } from '../astro/sun.ts';
import { dayAt, dayIndexAt, hourIndexAt, upcomingDays, upcomingHours, type DayPoint, type HourPoint } from '../weather/derive.ts';
import type { AirQuality, Forecast, Place } from '../weather/model.ts';
import { createClock, type Clock } from '../weather/time.ts';
import {
  fmtDistance,
  fmtPrecip,
  fmtPressure,
  fmtTemp,
  fmtTempDelta,
  fmtWind,
  type UnitPrefs,
} from '../weather/units.ts';
import { scoreActivities, type ActivityResult } from './activities.ts';
import { deriveAlerts, type WeatherAlert } from './alerts.ts';
import { composeBriefing, type Briefing } from './briefing.ts';
import {
  aqiInfo,
  dominantPollutant,
  pressureTrend,
  uvWindow,
  type AqiInfo,
  type PollutantReading,
  type PressureTrend,
} from './comfort.ts';
import { outfitFor, type Outfit } from './outfit.ts';

export interface Formatters {
  temp: (celsius: number) => string;
  tempDelta: (celsius: number) => string;
  wind: (kmh: number) => string;
  precip: (mm: number) => string;
  pressure: (hpa: number) => string;
  distance: (metres: number) => string;
  hour: (t: number) => string;
  time: (t: number) => string;
}

export function makeFormatters(units: UnitPrefs, clock: Clock): Formatters {
  return {
    temp: (c) => fmtTemp(c, units.temperature),
    tempDelta: (c) => fmtTempDelta(c, units.temperature),
    wind: (kmh) => fmtWind(kmh, units.wind),
    precip: (mm) => fmtPrecip(mm, units.precipitation),
    pressure: (hpa) => fmtPressure(hpa, units.pressure),
    distance: (m) => fmtDistance(m, units.distance),
    hour: clock.hour,
    time: clock.time,
  };
}

export interface Analysis {
  now: number;
  place: Place;
  forecast: Forecast;
  air: AirQuality | null;
  units: UnitPrefs;
  clock: Clock;
  fmt: Formatters;
  todayIndex: number;
  today: DayPoint;
  tomorrow: DayPoint | null;
  hours: HourPoint[];
  hours48: HourPoint[];
  days: DayPoint[];
  alerts: WeatherAlert[];
  briefing: Briefing;
  outfit: Outfit;
  activities: ActivityResult[];
  sun: SunEvents;
  sunAltitude: number;
  sunAzimuth: number;
  moon: MoonState;
  nextFullMoon: number;
  pressure: { trend: PressureTrend; change: number };
  uv: { start: number; end: number; peak: number } | null;
  aqi: AqiInfo | null;
  dominant: PollutantReading | null;
}

/**
 * One pure pass that turns raw forecast data into everything the interface
 * and the assistant need. Memoised per (forecast, air, units, minute).
 */
export function analyze(place: Place, forecast: Forecast, air: AirQuality | null, units: UnitPrefs, now: number): Analysis {
  const clock = createClock(forecast.timezone, units.timeFormat);
  const fmt = makeFormatters(units, clock);
  const todayIndex = dayIndexAt(forecast, now);
  const today = dayAt(forecast, todayIndex);
  const tomorrow = forecast.daily.time[todayIndex + 1] !== undefined ? dayAt(forecast, todayIndex + 1) : null;
  const hours48 = upcomingHours(forecast, now, 48);
  const hours = hours48.slice(0, 24);
  const days = upcomingDays(forecast, now, 14);

  const lat = forecast.latitude;
  const lon = forecast.longitude;
  const moon = moonState(now);
  const sun = sunEvents(today.time + 12 * 3600, lat, lon);

  const aqiAt = (t: number): number | null => {
    if (!air) return null;
    const idx = air.hourly.time.findIndex((time) => time <= t && t < time + 3600);
    return idx === -1 ? air.usAqi : (air.hourly.usAqi[idx] ?? air.usAqi);
  };

  const dayEnd = forecast.daily.time[todayIndex + 1] ?? today.time + 86_400;

  return {
    now,
    place,
    forecast,
    air,
    units,
    clock,
    fmt,
    todayIndex,
    today,
    tomorrow,
    hours,
    hours48,
    days,
    alerts: deriveAlerts(forecast, air, now, fmt),
    briefing: composeBriefing(forecast, now, fmt),
    outfit: outfitFor(hours.slice(0, 12), air?.usAqi ?? null),
    activities: scoreActivities({
      hours: hours.slice(0, 18),
      latitude: lat,
      longitude: lon,
      moonIllumination: moon.illumination,
      aqiAt,
      localHour: clock.hourOfDay,
      isLater: (t) => clock.dayKey(t) !== clock.dayKey(now),
      fmt,
    }),
    sun,
    sunAltitude: sunAltitude(now, lat, lon),
    sunAzimuth: sunAzimuth(now, lat, lon),
    moon,
    nextFullMoon: nextPhase(now, 0.5),
    pressure: pressureTrend(forecast, hourIndexAt(forecast, now)),
    uv: uvWindow(forecast, today.time, dayEnd),
    aqi: air?.usAqi != null ? aqiInfo(air.usAqi) : null,
    dominant: air ? dominantPollutant(air.pollutants) : null,
  };
}
