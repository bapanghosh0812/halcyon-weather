/**
 * MET Norway's Locationforecast (https://api.met.no, CC BY 4.0), the second
 * forecast source, written in the shape Open-Meteo answers with, so everything
 * after it (app, weather pages, alerts) reads it unchanged. Pure.
 *
 * MET gives whole UTC hours for two to three days and six-hour steps after
 * that. Readings between two steps are interpolated; six hours of rain are
 * shared evenly among their hours. What MET does not give is null, never a
 * guess: the chance of rain and gusts outside the Nordic area, visibility
 * without fog, sunshine hours, and the UV index of the far days.
 */
import { apparentTemperature } from '../insights/observe.ts';
import { sunAltitude, sunEvents } from '../astro/sun.ts';
import { codeInfo } from './codes.ts';

export const METNO_URL = 'https://api.met.no/weatherapi/locationforecast/2.0/complete';
/** MET asks every caller to say who it is; the site's name is enough. */
export const METNO_AGENT = 'halcyonweather.com/2.2';
/** Our own server's copy, for browsers (MET asks sites to go through one). */
export const FORECAST_ENDPOINT = '/api/forecast';

/** About 5 km: finer than the model's own grid needs, and one cached answer serves a neighbourhood. */
export const snapCoord = (value: number) => (Math.round(value * 20) / 20).toFixed(2);

export const metnoUrl = (latitude: number, longitude: number) => `${METNO_URL}?lat=${snapCoord(latitude)}&lon=${snapCoord(longitude)}`;
export const forecastPath = (latitude: number, longitude: number) => `${FORECAST_ENDPOINT}?lat=${snapCoord(latitude)}&lon=${snapCoord(longitude)}`;

/* ---------------- Time zones ---------------- */

function partsIn(zone: string): (seconds: number) => { day: string; offset: number } {
  const format = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  return (seconds) => {
    const p: Record<string, string> = {};
    for (const part of format.formatToParts(seconds * 1000)) p[part.type] = part.value;
    const wall = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour) % 24, Number(p.minute)) / 1000;
    return { day: `${p.year}-${p.month}-${p.day}`, offset: Math.round((wall - seconds) / 900) * 900 };
  };
}

const usable = (zone: string | undefined): zone is string => {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

/** Countries that keep one time, several of them half an hour off the longitude's own. */
const COUNTRY_ZONES: Record<string, string> = {
  IN: 'Asia/Kolkata', NP: 'Asia/Kathmandu', LK: 'Asia/Colombo', PK: 'Asia/Karachi', BD: 'Asia/Dhaka', IR: 'Asia/Tehran', AF: 'Asia/Kabul', MM: 'Asia/Yangon',
  CN: 'Asia/Shanghai', JP: 'Asia/Tokyo', AE: 'Asia/Dubai', SA: 'Asia/Riyadh', TH: 'Asia/Bangkok', PH: 'Asia/Manila', SG: 'Asia/Singapore', TR: 'Europe/Istanbul',
  GB: 'Europe/London', DE: 'Europe/Berlin', FR: 'Europe/Paris', IT: 'Europe/Rome', ES: 'Europe/Madrid', NL: 'Europe/Amsterdam', PL: 'Europe/Warsaw',
  NG: 'Africa/Lagos', EG: 'Africa/Cairo', KE: 'Africa/Nairobi', ZA: 'Africa/Johannesburg',
};
export const zoneOfCountry = (code: string | undefined): string | undefined => COUNTRY_ZONES[code?.toUpperCase() ?? ''];

/**
 * MET speaks UTC, so the place's zone comes from elsewhere: the zone the place
 * search gave; else this device's own zone when it fits the longitude (the
 * visitor's own town and its surroundings); else the nautical zone of the
 * longitude, which can be an hour or so from the clocks people keep.
 */
export function zoneFor(longitude: number, known?: string, now = Date.now() / 1000): string {
  if (usable(known) && known !== 'auto') return known;
  const own = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  const hours = Math.round(longitude / 15);
  if (usable(own) && Math.abs(partsIn(own)(now).offset / 3600 - longitude / 15) <= 2) return own;
  return hours === 0 ? 'UTC' : `Etc/GMT${hours > 0 ? '-' : '+'}${Math.abs(hours)}`;
}

/* ---------------- Reading MET ---------------- */

type Details = Record<string, unknown>;
interface Block {
  summary?: { symbol_code?: unknown };
  details?: Details;
}
interface Entry {
  time: number;
  now: Details;
  hour: Block | undefined;
  six: Block | undefined;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function entriesOf(json: unknown): Entry[] {
  const list = (json as { properties?: { timeseries?: unknown } } | null)?.properties?.timeseries;
  if (!Array.isArray(list)) return [];
  const out: Entry[] = [];
  for (const item of list as { time?: unknown; data?: { instant?: { details?: Details }; next_1_hours?: Block; next_6_hours?: Block } }[]) {
    const time = typeof item?.time === 'string' ? Date.parse(item.time) / 1000 : Number.NaN;
    const now = item?.data?.instant?.details;
    if (!Number.isFinite(time) || !now || num(now.air_temperature) === null) continue;
    out.push({ time, now, hour: item.data?.next_1_hours, six: item.data?.next_6_hours });
  }
  return out;
}

/** MET's symbol names as the WMO codes the app draws. Its "sleet" is rain mixed with snow, shown as snow. */
export function wmoFromSymbol(symbol: unknown): number | null {
  if (typeof symbol !== 'string') return null;
  const name = symbol.split('_')[0] ?? '';
  if (name.includes('thunder')) return 95;
  const plain: Record<string, number> = { clearsky: 0, fair: 1, partlycloudy: 2, cloudy: 3, fog: 45 };
  if (name in plain) return plain[name] as number;
  const force = name.startsWith('light') ? 0 : name.startsWith('heavy') ? 2 : 1;
  const showers = name.includes('showers');
  if (name.includes('rain')) return (showers ? [80, 81, 82] : [61, 63, 65])[force] as number;
  if (name.includes('snow') || name.includes('sleet')) return (showers ? [85, 85, 86] : [71, 73, 75])[force] as number;
  return null;
}

const INSTANT = {
  temperature_2m: 'air_temperature',
  relative_humidity_2m: 'relative_humidity',
  dew_point_2m: 'dew_point_temperature',
  pressure_msl: 'air_pressure_at_sea_level',
  cloud_cover: 'cloud_area_fraction',
} as const;

type Series = (number | null)[];

/** One whole UTC hour: the readings at it, and what falls in the hour that starts at it. */
interface Hour {
  time: number;
  values: Record<string, number | null>;
  rain: number | null;
  chance: number | null;
  code: number | null;
}

const between = (a: number | null, b: number | null, share: number) => (a === null || b === null ? (share < 0.5 ? a : b) : Math.round((a + (b - a) * share) * 10) / 10);

const turn = (a: number | null, b: number | null, share: number) => (a === null || b === null ? (share < 0.5 ? a : b) : Math.round((a + ((((b - a + 540) % 360) - 180) * share) + 360) % 360));

function hoursOf(entries: Entry[]): Hour[] {
  const out: Hour[] = [];
  let i = 0;
  const first = entries[0]!.time;
  const last = entries[entries.length - 1]!.time;
  for (let time = first; time <= last; time += 3600) {
    while (i + 1 < entries.length && entries[i + 1]!.time <= time) i++;
    const a = entries[i]!;
    const b = entries[i + 1] ?? a;
    const share = b.time > a.time ? (time - a.time) / (b.time - a.time) : 0;
    const read = (key: string) => between(num(a.now[key]), num(b.now[key]), share);
    const values: Record<string, number | null> = {};
    for (const [name, key] of Object.entries(INSTANT)) values[name] = read(key);
    const speed = between(num(a.now.wind_speed), num(b.now.wind_speed), share);
    const gust = between(num(a.now.wind_speed_of_gust), num(b.now.wind_speed_of_gust), share);
    values.wind_speed_10m = speed === null ? null : Math.round(speed * 36) / 10;
    values.wind_gusts_10m = gust === null ? null : Math.round(gust * 36) / 10;
    values.wind_direction_10m = turn(num(a.now.wind_from_direction), num(b.now.wind_from_direction), share);
    values.fog = read('fog_area_fraction');
    values.uv_clear = a.now.ultraviolet_index_clear_sky === undefined ? null : read('ultraviolet_index_clear_sky');

    const single = time === a.time ? a.hour : undefined;
    const block = single ?? (time < a.time + 6 * 3600 ? a.six : undefined);
    const amount = num(block?.details?.precipitation_amount);
    out.push({
      time,
      values,
      rain: amount === null ? null : single ? amount : Math.round((amount / 6) * 100) / 100,
      chance: num(block?.details?.probability_of_precipitation),
      code: wmoFromSymbol(block?.summary?.symbol_code),
    });
  }
  return out;
}

/** Clear-sky UV less what the cloud holds back (Kasten and Czeplak). */
const uvUnder = (clear: number, cloud: number) => Math.round(clear * (1 - 0.75 * (Math.min(100, cloud) / 100) ** 3.4) * 10) / 10;

const known = (values: Series) => values.filter((v): v is number => v !== null);
const most = (values: Series) => (known(values).length ? Math.max(...known(values)) : null);
const least = (values: Series) => (known(values).length ? Math.min(...known(values)) : null);

/** The day's weather: the worst of anything falling or fogging, otherwise the average sky of the daylight hours. */
export function dayCode(codes: Series, isDay: Series): number | null {
  const rank = (c: number) => codeInfo(c).severity * 100 + (codeInfo(c).wet ? 50 : 0) + c / 100;
  const marked = known(codes).filter((c) => c >= 45);
  if (marked.length) return marked.reduce((a, b) => (rank(b) > rank(a) ? b : a));
  const sky = known(codes.filter((_, i) => isDay[i] === 1));
  const all = sky.length ? sky : known(codes);
  return all.length ? Math.round(all.reduce((a, b) => a + b, 0) / all.length) : null;
}

/**
 * MET's JSON as Open-Meteo would answer for the place; null when it holds no
 * usable forecast. Hourly series keep Open-Meteo's labels (see align.ts): where
 * the zone is half an hour off UTC the labels are local whole hours, and rain
 * and weather sit under the end of their hour.
 */
export function fromMetno(json: unknown, latitude: number, longitude: number, zone: string, now = Date.now() / 1000) {
  const entries = entriesOf(json);
  if (entries.length < 2) return null;
  const at = partsIn(zone);
  const offset = at(now).offset;
  const lag = ((offset % 3600) + 3600) % 3600;
  const hours = hoursOf(entries);
  const sunUp = (time: number) => (sunAltitude(time, latitude, longitude) > -0.833 ? 1 : 0);

  const instant = (h: Hour, time: number) => {
    const v = h.values;
    const up = sunUp(time);
    const uv = v.uv_clear;
    return {
      temperature_2m: v.temperature_2m ?? null,
      apparent_temperature: v.temperature_2m == null ? null : Math.round(apparentTemperature(v.temperature_2m, v.relative_humidity_2m ?? 50, v.wind_speed_10m ?? 0) * 10) / 10,
      relative_humidity_2m: v.relative_humidity_2m ?? null,
      dew_point_2m: v.dew_point_2m ?? null,
      pressure_msl: v.pressure_msl ?? null,
      cloud_cover: v.cloud_cover ?? null,
      wind_speed_10m: v.wind_speed_10m ?? null,
      wind_gusts_10m: v.wind_gusts_10m ?? null,
      wind_direction_10m: v.wind_direction_10m ?? null,
      // Fog means less than a kilometre of sight; otherwise MET says nothing about it.
      visibility: (v.fog ?? 0) >= 50 ? 900 : null,
      uv_index: up === 0 ? 0 : uv === null || uv === undefined ? null : uvUnder(uv, v.cloud_cover ?? 0),
      is_day: up,
    };
  };

  const rows = hours.map((h, i) => {
    const before = hours[i - 1];
    const time = h.time - lag;
    return {
      time,
      ...instant(h, time),
      precipitation: before ? before.rain : h.rain,
      precipitation_probability: before ? before.chance : h.chance,
      weather_code: (before ?? h).code ?? h.code,
    };
  });
  const column = <K extends keyof (typeof rows)[number]>(key: K) => rows.map((r) => r[key]);

  // Days by the place's own calendar. A day MET only begins (the last one) is left out.
  const days = new Map<string, number[]>();
  rows.forEach((row, i) => {
    const day = at(row.time).day;
    const list = days.get(day);
    if (list) list.push(i);
    else days.set(day, [i]);
  });
  const today = at(now).day;
  const kept = [...days].filter(([day, list]) => day >= today && (day === today || list.length >= 18));
  const daily = kept.map(([day, list]) => {
    const pick = (values: Series) => list.map((i) => values[i] ?? null);
    const midnightUtc = Date.parse(`${day}T00:00:00Z`) / 1000;
    const midnight = midnightUtc - at(midnightUtc - offset).offset;
    const sun = sunEvents(midnight + 43_200, latitude, longitude);
    const rain = known(pick(column('precipitation')));
    const feels = pick(column('apparent_temperature'));
    // The wind's usual direction, weighed by its strength.
    let east = 0;
    let north = 0;
    for (const i of list) {
      const angle = ((rows[i]!.wind_direction_10m ?? 0) * Math.PI) / 180;
      east += Math.sin(angle) * (rows[i]!.wind_speed_10m ?? 0);
      north += Math.cos(angle) * (rows[i]!.wind_speed_10m ?? 0);
    }
    return {
      time: midnight,
      weather_code: dayCode(pick(column('weather_code')), pick(column('is_day'))),
      temperature_2m_max: most(pick(column('temperature_2m'))),
      temperature_2m_min: least(pick(column('temperature_2m'))),
      apparent_temperature_max: most(feels),
      apparent_temperature_min: least(feels),
      sunrise: sun.sunrise,
      sunset: sun.sunset,
      daylight_duration: sun.sunrise !== null && sun.sunset !== null ? sun.sunset - sun.sunrise : null,
      sunshine_duration: null,
      // A UV peak needs the whole day's sun; half a morning would understate it.
      uv_index_max: list.some((i) => rows[i]!.uv_index === null) ? null : most(pick(column('uv_index'))),
      precipitation_sum: rain.length ? Math.round(rain.reduce((a, b) => a + b, 0) * 10) / 10 : null,
      precipitation_probability_max: most(pick(column('precipitation_probability'))),
      precipitation_hours: rain.filter((mm) => mm >= 0.1).length,
      wind_speed_10m_max: most(pick(column('wind_speed_10m'))),
      wind_gusts_10m_max: most(pick(column('wind_gusts_10m'))),
      wind_direction_10m_dominant: Math.round((Math.atan2(east, north) * 180) / Math.PI + 360) % 360,
    };
  });
  if (!daily.length) return null;

  // "Now" is the step in hand, carried to the present minute.
  const i = Math.max(0, hours.findIndex((h) => h.time > now) - 1);
  const a = hours[i]!;
  const b = hours[i + 1] ?? a;
  const share = Math.min(1, Math.max(0, (now - a.time) / 3600));
  const mixed: Hour = { ...a, values: Object.fromEntries(Object.keys(a.values).map((k) => [k, k === 'wind_direction_10m' ? turn(a.values[k]!, b.values[k]!, share) : between(a.values[k]!, b.values[k]!, share)])) };
  const current = { time: Math.floor(now / 900) * 900, ...instant(mixed, now), precipitation: a.rain, weather_code: a.code };

  const hourlyKeys = Object.keys(rows[0]!) as (keyof (typeof rows)[number])[];
  return {
    source: 'met-norway' as const,
    latitude,
    longitude,
    timezone: zone,
    utc_offset_seconds: offset,
    elevation: num((json as { geometry?: { coordinates?: unknown[] } }).geometry?.coordinates?.[2]) ?? 0,
    current,
    hourly: Object.fromEntries(hourlyKeys.map((key) => [key, column(key)])) as Record<string, Series>,
    daily: Object.fromEntries(Object.keys(daily[0]!).map((key) => [key, daily.map((d) => d[key as keyof typeof d])])) as Record<string, Series>,
  };
}

export type MetnoForecast = NonNullable<ReturnType<typeof fromMetno>>;
