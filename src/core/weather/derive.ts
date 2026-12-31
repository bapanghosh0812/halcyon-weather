import type { Forecast } from './model.ts';

/** Index of the hourly slot that contains `t` (last slot starting at or before it). */
export function hourIndexAt(forecast: Forecast, t: number): number {
  const times = forecast.hourly.time;
  let lo = 0;
  let hi = times.length - 1;
  if (t <= (times[0] ?? 0)) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((times[mid] ?? 0) <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Index of the local calendar day that contains `t`. */
export function dayIndexAt(forecast: Forecast, t: number): number {
  const times = forecast.daily.time;
  let index = 0;
  for (let i = 0; i < times.length; i++) if ((times[i] ?? 0) <= t) index = i;
  return index;
}

export interface HourPoint {
  index: number;
  time: number;
  temperature: number;
  feelsLike: number;
  precipProbability: number;
  precipitation: number;
  weatherCode: number;
  uvIndex: number;
  isDay: boolean;
  windSpeed: number;
  windGusts: number;
  windDirection: number;
  humidity: number;
  dewPoint: number;
  visibility: number;
  pressure: number;
  cloudCover: number;
}

export function hourAt(forecast: Forecast, index: number): HourPoint {
  const h = forecast.hourly;
  return {
    index,
    time: h.time[index] ?? 0,
    temperature: h.temperature[index] ?? 0,
    feelsLike: h.feelsLike[index] ?? 0,
    precipProbability: h.precipProbability[index] ?? 0,
    precipitation: h.precipitation[index] ?? 0,
    weatherCode: h.weatherCode[index] ?? 0,
    uvIndex: h.uvIndex[index] ?? 0,
    isDay: h.isDay[index] ?? true,
    windSpeed: h.windSpeed[index] ?? 0,
    windGusts: h.windGusts[index] ?? 0,
    windDirection: h.windDirection[index] ?? 0,
    humidity: h.humidity[index] ?? 0,
    dewPoint: h.dewPoint[index] ?? 0,
    visibility: h.visibility[index] ?? 0,
    pressure: h.pressure[index] ?? 0,
    cloudCover: h.cloudCover[index] ?? 0,
  };
}

/** The next `count` hours starting with the current one. */
export function upcomingHours(forecast: Forecast, t: number, count: number): HourPoint[] {
  const start = hourIndexAt(forecast, t);
  const end = Math.min(forecast.hourly.time.length, start + count);
  const out: HourPoint[] = [];
  for (let i = start; i < end; i++) out.push(hourAt(forecast, i));
  return out;
}

/** Every hour belonging to the local day at `dayIndex`. */
export function hoursOfDay(forecast: Forecast, dayIndex: number): HourPoint[] {
  const start = forecast.daily.time[dayIndex];
  if (start === undefined) return [];
  const end = forecast.daily.time[dayIndex + 1] ?? start + 86_400;
  const out: HourPoint[] = [];
  forecast.hourly.time.forEach((time, index) => {
    if (time >= start && time < end) out.push(hourAt(forecast, index));
  });
  return out;
}

export interface DayPoint {
  index: number;
  time: number;
  weatherCode: number;
  tempMax: number;
  tempMin: number;
  feelsMax: number;
  feelsMin: number;
  sunrise: number;
  sunset: number;
  daylight: number;
  sunshine: number;
  uvMax: number;
  precipSum: number;
  precipProbMax: number;
  precipHours: number;
  windMax: number;
  gustMax: number;
  windDirection: number;
}

export function dayAt(forecast: Forecast, index: number): DayPoint {
  const d = forecast.daily;
  return {
    index,
    time: d.time[index] ?? 0,
    weatherCode: d.weatherCode[index] ?? 0,
    tempMax: d.tempMax[index] ?? 0,
    tempMin: d.tempMin[index] ?? 0,
    feelsMax: d.feelsMax[index] ?? 0,
    feelsMin: d.feelsMin[index] ?? 0,
    sunrise: d.sunrise[index] ?? 0,
    sunset: d.sunset[index] ?? 0,
    daylight: d.daylight[index] ?? 0,
    sunshine: d.sunshine[index] ?? 0,
    uvMax: d.uvMax[index] ?? 0,
    precipSum: d.precipSum[index] ?? 0,
    precipProbMax: d.precipProbMax[index] ?? 0,
    precipHours: d.precipHours[index] ?? 0,
    windMax: d.windMax[index] ?? 0,
    gustMax: d.gustMax[index] ?? 0,
    windDirection: d.windDirection[index] ?? 0,
  };
}

/** Today and the following days (yesterday, fetched via `past_days`, is excluded). */
export function upcomingDays(forecast: Forecast, t: number, count = 14): DayPoint[] {
  const start = dayIndexAt(forecast, t);
  const out: DayPoint[] = [];
  for (let i = start; i < Math.min(forecast.daily.time.length, start + count); i++) out.push(dayAt(forecast, i));
  return out;
}

export function sum(values: number[]): number {
  return values.reduce((acc, value) => acc + value, 0);
}

/** False on polar days and nights, whose "sunrise" and "sunset" are only placeholders at midnight. */
export const sunRisesAndSets = (day: Pick<DayPoint, 'daylight'>): boolean => day.daylight > 60 && day.daylight < 86_100;
