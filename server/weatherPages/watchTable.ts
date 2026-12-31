import type { Lang } from '../../shared/langs.ts';
import { pageFormat, type PageFormat } from './format.ts';
import { escapeHtml as esc, fill } from './i18n/text.ts';
import type { PageDict } from './i18n/types.ts';
import type { LiveWatch } from './live.ts';

/** The live table of a heat, cold or rain page: the country's biggest towns ranked by the next seven days. */

export const watchUrl = (towns: LiveWatch['towns']) =>
  `https://api.open-meteo.com/v1/forecast?latitude=${towns.map((c) => c.lat).join(',')}&longitude=${towns.map((c) => c.lon).join(',')}` +
  `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto&timeformat=unixtime&forecast_days=7`;

export interface TownWeek {
  timezone: string;
  /** Local midnight of each day, unix seconds. */
  time: number[];
  max: (number | null)[];
  min: (number | null)[];
  rain: (number | null)[];
}

const isSeries = (value: unknown, length: number): value is (number | null)[] =>
  Array.isArray(value) && value.length === length && value.every((v) => v === null || (typeof v === 'number' && Number.isFinite(v)));

/** Reads Open-Meteo's answer for several places (an array, or one object for a single place). */
export function readWatch(raw: unknown, count: number): TownWeek[] | null {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  if (list.length !== count) return null;
  const out: TownWeek[] = [];
  for (const item of list) {
    const d = (item as { daily?: Record<string, unknown> } | null)?.daily;
    const time = d?.time;
    if (!Array.isArray(time) || !time.length || !time.every((t) => typeof t === 'number')) return null;
    const [max, min, rain] = [d?.temperature_2m_max, d?.temperature_2m_min, d?.precipitation_sum];
    if (!isSeries(max, time.length) || !isSeries(min, time.length) || !isSeries(rain, time.length)) return null;
    const zone = (item as { timezone?: unknown }).timezone;
    out.push({ timezone: typeof zone === 'string' ? zone : 'UTC', time: time as number[], max, min, rain });
  }
  return out;
}

interface Row {
  town: LiveWatch['towns'][number];
  today: number;
  peak: number;
  peakDay: number;
  timezone: string;
}

/** Each town's today and its most extreme day of the week, most extreme town first. */
export function rankTowns(kind: LiveWatch['kind'], towns: LiveWatch['towns'], weeks: TownWeek[]): Row[] {
  const rows: Row[] = [];
  towns.forEach((town, i) => {
    const week = weeks[i];
    if (!week) return;
    const series = kind === 'heat' ? week.max : kind === 'cold' ? week.min : week.rain;
    const today = series[0];
    let peak = -1;
    series.forEach((v, day) => {
      if (typeof v !== 'number') return;
      const best = peak < 0 ? null : (series[peak] as number);
      if (best === null || (kind === 'cold' ? v < best : v > best)) peak = day;
    });
    if (typeof today !== 'number' || peak < 0) return;
    rows.push({ town, today, peak: series[peak] as number, peakDay: week.time[peak] as number, timezone: week.timezone });
  });
  return rows.sort((a, b) => (kind === 'cold' ? a.peak - b.peak : b.peak - a.peak));
}

function toneOf(kind: LiveWatch['kind'], v: number, limit: number): string {
  if (kind === 'heat') return v >= limit + 5 ? 'severe' : v >= limit ? 'high' : v >= limit - 5 ? 'notable' : 'calm';
  if (kind === 'cold') return v <= limit - 5 ? 'severe' : v <= limit ? 'high' : v <= limit + 5 ? 'notable' : 'calm';
  return v >= 115.6 ? 'severe' : v >= limit ? 'high' : v >= 15.6 ? 'notable' : 'calm';
}

export function liveWatch(place: LiveWatch, weeks: TownWeek[], t: PageDict, now = Date.now()): string {
  const { kind, lang, limit } = place;
  const rows = rankTowns(kind, place.towns, weeks);
  const fmt = pageFormat(lang, place.cc, weeks[0]?.timezone ?? 'UTC');
  // Days are named in each town's own time zone: a country can span several.
  const zones = new Map<string, PageFormat>();
  const dayIn = (zone: string, time: number) => {
    const known = zones.get(zone) ?? pageFormat(lang as Lang, place.cc, zone);
    zones.set(zone, known);
    return known.day(time);
  };
  const shown = (v: number) => (kind === 'rain' ? fmt.rain(v) : fmt.tempWithUnit(v));
  const count = fmt.number(rows.filter((r) => (kind === 'cold' ? r.peak <= limit : r.peak >= limit)).length);
  const n = fmt.number(rows.length);
  const line = kind === 'rain' ? fill(t.rainCount, { count, n, amount: fmt.rain(limit) }) : fill(kind === 'heat' ? t.heatCount : t.coldCount, { count, n, temp: fmt.tempWithUnit(limit) });
  return `<p class="sub">${esc(fill(t.updated, { place: place.name, time: fmt.full(Math.floor(now / 1000)) }))}</p>
<p class="lead"><strong>${esc(line)}</strong></p>
<div class="table"><table><thead><tr><th scope="col">${esc(t.thPlace)}</th><th scope="col">${esc(t.thToday)}</th><th scope="col">${esc(t.thWeek)}</th></tr></thead><tbody>${rows
    .map(
      (r) =>
        `<tr><th scope="row"><a href="${esc(r.town.path)}">${esc(r.town.name)}</a></th><td>${esc(shown(r.today))}</td><td><span class="dot tone-${toneOf(kind, r.peak, limit)}"></span>${esc(shown(r.peak))} <span class="muted">${esc(dayIn(r.timezone, r.peakDay))}</span></td></tr>`,
    )
    .join('')}</tbody></table></div>
<p class="source">${esc(t.fromModel)}</p>`;
}
