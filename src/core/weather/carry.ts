import type { Forecast } from './model.ts';

const HIGHEST = ['tempMax', 'feelsMax', 'uvMax', 'windMax', 'gustMax'] as const;
const LOWEST = ['tempMin', 'feelsMin'] as const;
const HOURS = { tempMax: 'temperature', tempMin: 'temperature', feelsMax: 'feelsLike', feelsMin: 'feelsLike', uvMax: 'uvIndex', windMax: 'windSpeed', gustMax: 'windGusts' } as const;

/** A day's low falls around sunrise; a forecast that begins later than this knows neither the low nor, later still, the high. */
const DAWN = 5 * 3600;

/**
 * Whether the forecast covers today from its early hours. The backup service
 * begins at the present hour, so in the evening its highest number for today is
 * not the day's high; such a number is left out rather than shown.
 */
export function knowsWholeDay(forecast: Forecast): boolean {
  if (forecast.source !== 'met-norway') return true;
  return (forecast.hourly.time[0] ?? 0) - (forecast.daily.time[0] ?? 0) <= DAWN;
}

/**
 * The backup service only looks ahead, so its "today" would lose the afternoon's
 * high by the evening. The hours that have passed are taken from the forecast
 * this device already had for the same place and day.
 */
export function withEarlierHours(next: Forecast, before: Forecast | undefined): Forecast {
  const today = next.daily.time[0];
  const from = next.hourly.time[0];
  if (next.source !== 'met-norway' || !before || today === undefined || from === undefined) return next;
  const passed = before.hourly.time.flatMap((time, i) => (time >= today && time < from ? [i] : []));
  if (!passed.length) return next;

  const hourly = Object.fromEntries(
    Object.entries(next.hourly).map(([key, series]) => {
      const earlier = before.hourly[key as keyof Forecast['hourly']];
      return [key, [...passed.map((i) => earlier[i]), ...(series as unknown[])]];
    }),
  ) as unknown as Forecast['hourly'];
  const daily = { ...next.daily };
  const values = (key: keyof typeof HOURS) => passed.map((i) => before.hourly[HOURS[key]][i]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const first = (key: keyof typeof HOURS | 'precipSum', value: number) => {
    daily[key] = [value, ...next.daily[key].slice(1)];
  };
  // A figure the backup does not know (NaN) stays unknown unless the earlier hours have it.
  const known = (value: number | undefined) => (typeof value === 'number' && Number.isFinite(value) ? [value] : []);
  for (const key of HIGHEST) {
    const all = [...known(next.daily[key][0]), ...values(key)];
    if (all.length) first(key, Math.max(...all));
  }
  for (const key of LOWEST) {
    const all = [...known(next.daily[key][0]), ...values(key)];
    if (all.length) first(key, Math.min(...all));
  }
  const rain = passed.reduce((sum, i) => sum + (before.hourly.precipitation[i] || 0), 0);
  first('precipSum', (next.daily.precipSum[0] || 0) + rain);
  return { ...next, hourly, daily };
}
