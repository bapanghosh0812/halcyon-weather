import { moonState, nextPhase, type MoonState } from '../astro/moon.ts';
import { sunAltitude, sunAzimuth, sunEvents, type SunEvents } from '../astro/sun.ts';
import { knowsWholeDay } from '../weather/carry.ts';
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
import type { OfficialWarning, StationResponse } from '@shared/station-contract.ts';
import { activeLang } from '../../i18n/active.ts';
import { pickWarnings } from './warnings.ts';
import { bandPosition, resolveAqi, scaleForCountry, type AqiReading, type AqiScale } from './aqi.ts';
import { forecastAqi, type AqiForecast } from './aqiForecast.ts';
import { dominantPollutant, pressureTrend, uvWindow, type PollutantReading, type PressureTrend } from './comfort.ts';
import { rainSoon, type RainSoon } from './rainSoon.ts';
import { applyObservation, atPresent, type Observation } from './observe.ts';
import { planOutfit, type AirHour, type Outfit } from './outfit.ts';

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
  /** False when only the rest of today is known (see knowsWholeDay): then its high and low are not the day's. */
  todayWhole: boolean;
  tomorrow: DayPoint | null;
  hours: HourPoint[];
  hours48: HourPoint[];
  days: DayPoint[];
  alerts: WeatherAlert[];
  /** Rain in the next two hours, when there is any. */
  rainSoon: RainSoon | null;
  /** Warnings issued by government agencies for this spot, as published. */
  officialWarnings: OfficialWarning[];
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
  /** Air quality on the local scale, from a nearby station when available. */
  aqi: AqiReading | null;
  /** Air quality hour by hour for the next four days, on the same scale as `aqi`. */
  aqiForecast: AqiForecast | null;
  dominant: PollutantReading | null;
  /** Present when "now" comes from a nearby official weather station. */
  observation: Observation | null;
  /** Without a live report: the nearest weather station and when it last reported (many airports close at night). */
  nearestStation: { name: string; distanceKm: number; observedAt: number } | null;
}

/**
 * One pure pass that turns raw forecast data into everything the interface
 * and the assistant need. Memoised per (forecast, air, units, minute).
 */
export function analyze(
  place: Place,
  modelForecast: Forecast,
  air: AirQuality | null,
  units: UnitPrefs,
  now: number,
  station: StationResponse | null = null,
  aqiScale: AqiScale | 'auto' = 'auto',
): Analysis {
  const { forecast, observation } = applyObservation(atPresent(modelForecast, now), station?.weather ?? null, now);
  const scale = aqiScale === 'auto' ? scaleForCountry(place.countryCode) : aqiScale;
  const aqi = resolveAqi(air, scale, now, station?.air ?? null, station?.official ?? null);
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

  const dayEnd = forecast.daily.time[todayIndex + 1] ?? today.time + 86_400;
  const aqiForecast = forecastAqi(air, scale, now, aqi, clock);
  const airHourAt = (t: number): AirHour | null => {
    const p = aqiForecast?.points.find((point) => point.time <= t && t < point.time + 3600);
    return p ? { value: p.value, label: p.label, tone: p.tone, position: bandPosition(scale, p.value) } : null;
  };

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
    todayWhole: todayIndex > 0 || knowsWholeDay(forecast),
    tomorrow,
    hours,
    hours48,
    days,
    alerts: deriveAlerts(forecast, aqi, now, fmt),
    rainSoon: rainSoon(modelForecast, now),
    officialWarnings: pickWarnings(station?.warnings ?? [], now, activeLang()),
    briefing: composeBriefing(forecast, now, fmt),
    outfit: planOutfit({ hours, fmt, clock, now, airAt: airHourAt }),
    activities: scoreActivities({ hours: hours48, now, latitude: lat, longitude: lon, airAt: airHourAt, clock, fmt }),
    sun,
    sunAltitude: sunAltitude(now, lat, lon),
    sunAzimuth: sunAzimuth(now, lat, lon),
    moon,
    nextFullMoon: nextPhase(now, 0.5),
    pressure: pressureTrend(forecast, hourIndexAt(forecast, now)),
    uv: uvWindow(forecast, today.time, dayEnd),
    aqi,
    aqiForecast,
    dominant: air ? dominantPollutant(air.pollutants) : null,
    observation,
    nearestStation: observation || !station?.nearestWeather ? null : { name: station.nearestWeather.name, distanceKm: station.nearestWeather.distanceKm, observedAt: station.nearestWeather.observedAt },
  };
}

/** The hour we are in shows what is measured now, the same readings as the big number on Today; every other hour stays as forecast. */
export function hourAsMeasured(a: Analysis, hour: HourPoint): HourPoint {
  if (a.now < hour.time || a.now >= hour.time + 3600) return hour;
  return { ...hour, ...a.forecast.current, time: hour.time, precipProbability: hour.precipProbability, precipitation: hour.precipitation };
}
