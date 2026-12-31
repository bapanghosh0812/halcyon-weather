import { moonAltitude, moonState } from '@/core/astro/moon.ts';
import { sunAltitude, sunEvents } from '@/core/astro/sun.ts';
import type { Analysis } from '@/core/insights/analyze.ts';
import { beaufort, compassName, compassPoint, dewPointComfort, feelsLikeReason, pressureMeaning, uvLevel, visibilityLevel } from '@/core/insights/comfort.ts';
import { hoursOfDay, sum, sunRisesAndSets, type DayPoint, type HourPoint } from '@/core/weather/derive.ts';
import { formatDuration } from '@/core/weather/time.ts';
import { activeLang, capitalise, fill, inSentence, percent, shortList, t } from '@/i18n/active.ts';
import type { MetricKey } from '@/state/nav.ts';
import type { DayRow } from '@/ui/Detail.tsx';
import type { ScrubPoint } from '@/ui/ScrubChart.tsx';
import { tempColor } from '../forecast/tempColor.ts';

/** Everything the detail sheet of one reading shows, worked out from the forecast. */
export interface Detail {
  /** What it means now; the first sentence is the answer. */
  lines: string[];
  chart?: {
    label: string;
    kind: 'line' | 'bars';
    points: ScrubPoint[];
    /** The point the chart starts on. */
    start: number;
    min: number;
    max: number;
    baseline?: number;
    scale?: { top: string; bottom: string };
    ticks: { index: number; label: string }[];
    color?: string;
  };
  extremes?: { label: string; value: string; when?: string }[];
  days?: DayRow[];
}

/** Days shown in a detail sheet. */
const DAYS = 7;

/** "1,015 hPa" as its number and its unit, for a unit set smaller. */
export function splitUnit(text: string): { value: string; unit?: string } {
  const match = /^(.*\p{Nd})\s?([^\p{Nd}]+)$/u.exec(text);
  return match && !text.endsWith('°') ? { value: match[1]!, unit: match[2]!.trim() } : { value: text };
}

/** Persian, Urdu and Thai have no short compass letters of their own ("NNE"), so they get the full name. */
export const windFrom = (degrees: number): string => (['fa', 'ur', 'th'].includes(activeLang()) ? compassName(degrees) : compassPoint(degrees));

export function uvColor(uv: number): string {
  return uv < 3 ? 'var(--good)' : uv < 6 ? 'var(--fair)' : uv < 8 ? 'var(--warn)' : uv < 11 ? 'var(--danger)' : 'var(--severe)';
}

/** "Now", "5 PM", or "Tomorrow 5 PM": the 24 hours ahead hold most hours of the clock only once a day apart. */
export function moment(a: Analysis, time: number): string {
  if (a.now >= time && a.now < time + 3600) return t().common.now;
  const hour = a.fmt.hour(time);
  return a.tomorrow && time >= a.tomorrow.time ? `${t().common.tomorrow} ${hour}` : hour;
}

const dayName = (a: Analysis, d: DayPoint) => (d.index === a.todayIndex ? t().common.today : a.clock.weekdayShort(d.time));

/** The hour names under a chart of the next 24 hours. */
const hourTicks = (a: Analysis, times: readonly number[], every = 6) =>
  times.flatMap((time, index) => (index % every === 0 ? [{ index, label: index === 0 && every === 6 ? t().common.now : a.fmt.hour(time) }] : []));

interface Series {
  /** In the forecast's own units: a chart keeps its shape in any other. */
  value: (h: HourPoint) => number;
  second?: (h: HourPoint) => number;
  text: (h: HourPoint) => string;
  note?: (h: HourPoint) => string;
  color?: (h: HourPoint) => string;
}

/** The next 24 hours; the first of them is this moment, with the reading shown on the card. */
function hourly(a: Analysis, s: Series): { hours: HourPoint[]; points: ScrubPoint[] } {
  const hours = a.hours.map((h, i) => (i === 0 ? { ...h, ...a.forecast.current, time: h.time, precipProbability: h.precipProbability } : h));
  const points = hours.map((h) => ({ time: h.time, value: s.value(h), second: s.second?.(h), text: s.text(h), note: s.note?.(h), when: moment(a, h.time), color: s.color?.(h) }));
  return { hours, points };
}

/** The lowest and the highest hour of a chart, in words. */
function lowAndHigh(points: readonly ScrubPoint[], both = true): Detail['extremes'] {
  const words = t().common;
  const low = points.reduce((x, y) => (y.value < x.value ? y : x));
  const high = points.reduce((x, y) => (y.value > x.value ? y : x));
  if (low.text === high.text) return undefined;
  const item = (label: string, p: ScrubPoint) => ({ label, value: p.text, when: p.when });
  return both ? [item(words.low, low), item(words.high, high)] : [item(words.high, high)];
}

/** One row a day with the lowest and highest hour of that day on a scale all days share. */
function dayRanges(a: Analysis, value: (h: HourPoint) => number, text: (low: number, high: number) => string): DayRow[] {
  const days = a.days.slice(0, DAYS).flatMap((d) => {
    const values = hoursOfDay(a.forecast, d.index).map(value);
    return values.length ? [{ d, low: Math.min(...values), high: Math.max(...values) }] : [];
  });
  const floor = Math.min(...days.map((x) => x.low));
  const span = Math.max(1e-6, Math.max(...days.map((x) => x.high)) - floor);
  return days.map(({ d, low, high }) => ({ key: d.time, name: dayName(a, d), from: (low - floor) / span, to: (high - floor) / span, text: text(low, high) }));
}

/** Two readings as a range, "45–82%", with the unit once where it stands at the end. */
function range(low: string, high: string): string {
  const [l, h] = [splitUnit(low), splitUnit(high)];
  return l.unit && l.unit === h.unit ? `${l.value}–${high}` : `${low}–${high}`;
}

/** The curve of the air temperature and what it feels like; `main` is the one the sheet is about. */
export function temperatureDetail(a: Analysis, main: 'air' | 'feels'): Detail {
  const c = a.forecast.current;
  const w = t();
  const [first, other] = main === 'air' ? (['temperature', 'feelsLike'] as const) : (['feelsLike', 'temperature'] as const);
  const { hours, points } = hourly(a, {
    value: (h) => h[first],
    second: (h) => h[other],
    text: (h) => a.fmt.temp(h[first]),
    note: (h) => `${main === 'air' ? w.common.feelsLike : w.outlook.temperature} ${a.fmt.temp(h[other])}`,
  });
  const all = hours.flatMap((h) => [h.temperature, h.feelsLike]);
  const [lo, hi] = [Math.min(...all) - 1, Math.max(...all) + 1];
  const days = a.days.slice(0, DAYS).map((d) => ({ d, low: main === 'air' ? d.tempMin : d.feelsMin, high: main === 'air' ? d.tempMax : d.feelsMax }));
  const floor = Math.min(...days.map((x) => x.low));
  const span = Math.max(1, Math.max(...days.map((x) => x.high)) - floor);
  return {
    lines: [feelsLikeReason(c.temperature, c.feelsLike, c.humidity, c.windSpeed), fill(w.readings.feels, { feels: a.fmt.temp(c.feelsLike), temp: a.fmt.temp(c.temperature) })],
    chart: { label: w.tiles.next24, kind: 'line', points, start: 0, min: lo, max: hi, scale: { top: a.fmt.temp(hi), bottom: a.fmt.temp(lo) }, ticks: hourTicks(a, hours.map((h) => h.time)) },
    extremes: lowAndHigh(points),
    days: days.map(({ d, low, high }) => ({
      key: d.time,
      name: dayName(a, d),
      from: (low - floor) / span,
      to: (high - floor) / span,
      color: `linear-gradient(${document.documentElement.dir === 'rtl' ? 270 : 90}deg, ${tempColor(low)}, ${tempColor(high)})`,
      text: `${a.fmt.temp(low)} – ${a.fmt.temp(high)}`,
    })),
  };
}

/** How high the sun or moon stands, every half hour, with the horizon as a line. */
function skyPath(a: Analysis, from: number, altitude: (time: number) => number, point: (time: number, words: string) => Pick<ScrubPoint, 'text' | 'note' | 'when'>): Pick<Detail, 'chart'> {
  const w = t();
  const times = Array.from({ length: 49 }, (_, i) => from + i * 1800);
  const start = Math.min(48, Math.max(0, Math.round((a.now - from) / 1800)));
  const points = times.map((step, i) => {
    // The point under the finger at first is this very minute, not the nearest half hour.
    const time = i === start ? a.now : step;
    const value = altitude(time);
    return { time, value, ...point(time, value > 0 ? fill(w.tiles.aboveHorizon, { angle: `${Math.round(value)}°` }) : w.tiles.belowHorizon) };
  });
  const top = Math.max(12, ...points.map((p) => p.value));
  return {
    chart: { label: w.tiles.next24, kind: 'line', points, start, min: Math.min(...points.map((p) => p.value)) * 1.04, max: top * 1.08, baseline: 0, ticks: hourTicks(a, times, 12), color: 'var(--accent-text)' },
  };
}

/** The words about the sun now: when it sets or rises next, and the golden hour to come. */
export function sunWords(a: Analysis): { status: string; golden: string | null; rises: boolean } {
  const { sunrise, sunset, daylight } = a.today;
  const w = t().tiles;
  // Far north and south the sun may stay up or down for weeks: there is no sunrise to count down to.
  if (!sunRisesAndSets(a.today)) return { status: daylight > 43_200 ? w.sunUpAllDay : w.sunDownAllDay, golden: null, rises: false };
  const until = (time: number) => formatDuration(Math.max(0, time - a.now));
  const nextRise = a.now < sunrise ? sunrise : a.tomorrow?.sunrise;
  const up = a.now >= sunrise && a.now <= sunset;
  const status = up ? fill(w.sunsetIn, { duration: until(sunset) }) : nextRise ? fill(w.sunriseIn, { duration: until(nextRise) }) : w.sunSet;
  let golden: string | null = null;
  if (a.sun.goldenEveningStart && a.now < sunset) {
    const vars = { from: a.fmt.time(a.sun.goldenEveningStart), to: a.fmt.time(sunset) };
    golden = a.sun.dusk ? fill(w.goldenEveningBlue, { ...vars, blue: a.fmt.time(a.sun.dusk) }) : fill(w.goldenEvening, vars);
  } else if (a.tomorrow) {
    const next = sunEvents(a.tomorrow.time + 12 * 3600, a.forecast.latitude, a.forecast.longitude);
    if (next.sunrise && next.goldenMorningEnd) golden = fill(w.goldenMorning, { from: a.fmt.time(next.sunrise), to: a.fmt.time(next.goldenMorningEnd) });
  }
  return { status, golden, rises: true };
}

/** The wettest of the next 24 hours, and all their rain together. */
export function rainAhead(a: Analysis): { total: number; peak: HourPoint } {
  return { total: sum(a.hours.map((h) => h.precipitation)), peak: a.hours.reduce((x, y) => (y.precipProbability > x.precipProbability ? y : x), a.hours[0]!) };
}

export function detailFor(metric: MetricKey, a: Analysis): Detail | null {
  const c = a.forecast.current;
  const words = t();
  const w = words.readings;
  const ticks = hourTicks(a, a.hours.map((h) => h.time));
  const chart = { label: words.tiles.next24, start: 0, ticks };

  switch (metric) {
    case 'feels':
      return temperatureDetail(a, 'feels');
    case 'uv': {
      const { points } = hourly(a, { value: (h) => h.uvIndex, text: (h) => String(Math.round(h.uvIndex)), note: (h) => uvLevel(h.uvIndex).label, color: (h) => uvColor(h.uvIndex) });
      return {
        lines: [uvLevel(c.uvIndex).advice, a.uv ? fill(w.uvWindow, { from: a.fmt.hour(a.uv.start), to: a.fmt.hour(a.uv.end), peak: Math.round(a.uv.peak) }) : w.uvLow],
        chart: { ...chart, kind: 'bars', points, min: 0, max: Math.max(8, ...points.map((p) => p.value)) },
        extremes: lowAndHigh(points, false),
        days: a.days.slice(0, DAYS).map((d) => ({ key: d.time, name: dayName(a, d), from: 0, to: Math.min(1, d.uvMax / 12), color: uvColor(d.uvMax), text: `${Math.round(d.uvMax)} ${uvLevel(d.uvMax).label}` })),
      };
    }
    case 'wind': {
      const { points } = hourly(a, {
            value: (h) => h.windSpeed,
        second: (h) => h.windGusts,
        text: (h) => a.fmt.wind(h.windSpeed),
        note: (h) => fill(words.tiles.windGusts, { direction: windFrom(h.windDirection), gusts: a.fmt.wind(h.windGusts) }),
      });
      const scale = beaufort(c.windSpeed);
      const top = Math.max(20, ...points.map((p) => p.second ?? 0));
      const days = a.days.slice(0, DAYS);
      const strongest = Math.max(1, ...days.map((d) => d.gustMax));
      return {
        lines: [fill(w.wind, { speed: a.fmt.wind(c.windSpeed), direction: compassName(c.windDirection), gusts: a.fmt.wind(c.windGusts) }), fill(w.beaufort, { force: scale.force, label: inSentence(scale.label) })],
        chart: { ...chart, kind: 'line', points, min: 0, max: top, scale: { top: a.fmt.wind(top), bottom: '0' } },
        extremes: lowAndHigh(points),
        days: days.map((d) => ({ key: d.time, name: dayName(a, d), from: d.windMax / strongest, to: Math.max(d.windMax, d.gustMax) / strongest, text: range(a.fmt.wind(d.windMax), a.fmt.wind(Math.max(d.windMax, d.gustMax))) })),
      };
    }
    case 'humidity': {
      const { points } = hourly(a, { value: (h) => h.humidity, text: (h) => percent(h.humidity), note: (h) => fill(words.tiles.dewPoint, { temp: a.fmt.temp(h.dewPoint) }) });
      const comfort = dewPointComfort(c.dewPoint);
      return {
        lines: [comfort.advice, fill(w.humidity, { percent: Math.round(c.humidity), dew: a.fmt.temp(c.dewPoint), label: inSentence(comfort.label) })],
        chart: { ...chart, kind: 'line', points, min: 0, max: 100, scale: { top: percent(100), bottom: percent(0) }, color: 'var(--rain)' },
        extremes: lowAndHigh(points),
        days: dayRanges(a, (h) => h.humidity, (low, high) => range(percent(low), percent(high))),
      };
    }
    case 'pressure': {
      const { points } = hourly(a, { value: (h) => h.pressure, text: (h) => a.fmt.pressure(h.pressure) });
      const values = points.map((p) => p.value);
      const [lo, hi] = [Math.min(...values) - 2, Math.max(...values) + 2];
      return {
        lines: [pressureMeaning(c.pressure, a.pressure.trend), fill(w.pressure, { value: a.fmt.pressure(c.pressure), trend: inSentence(words.tiles.trends[a.pressure.trend]) })],
        chart: { ...chart, kind: 'line', points, min: lo, max: hi, scale: { top: a.fmt.pressure(hi), bottom: a.fmt.pressure(lo) } },
        extremes: lowAndHigh(points),
        days: dayRanges(a, (h) => h.pressure, (low, high) => range(a.fmt.pressure(low), a.fmt.pressure(high))),
      };
    }
    case 'visibility': {
      const { points } = hourly(a, { value: (h) => h.visibility, text: (h) => a.fmt.distance(h.visibility), note: (h) => visibilityLevel(h.visibility).label });
      const level = visibilityLevel(c.visibility);
      const top = Math.max(10_000, ...points.map((p) => p.value));
      return {
        lines: [level.advice, fill(w.visibility, { distance: a.fmt.distance(c.visibility), label: inSentence(level.label) })],
        chart: { ...chart, kind: 'line', points, min: 0, max: top, scale: { top: a.fmt.distance(top), bottom: '0' } },
        extremes: lowAndHigh(points),
        days: dayRanges(a, (h) => h.visibility, (low, high) => range(a.fmt.distance(low), a.fmt.distance(high))),
      };
    }
    case 'precipitation': {
      const { points } = hourly(a, { value: (h) => h.precipProbability, text: (h) => percent(h.precipProbability), note: (h) => a.fmt.precip(h.precipitation) });
      const { total, peak } = rainAhead(a);
      return {
        lines: [
          peak.precipProbability >= 20 ? fill(w.rainBest, { percent: Math.round(peak.precipProbability), time: a.fmt.hour(peak.time) }) : w.rainLow,
          fill(w.rainTotal, { amount: a.fmt.precip(total) }),
        ],
        chart: { ...chart, kind: 'bars', points, min: 0, max: 100, scale: { top: percent(100), bottom: percent(0) }, color: 'var(--rain)' },
        days: a.days.slice(0, DAYS).map((d) => ({
          key: d.time,
          name: dayName(a, d),
          from: 0,
          to: d.precipProbMax / 100,
          color: 'var(--rain)',
          text: shortList([percent(d.precipProbMax), d.precipSum > 0 ? a.fmt.precip(d.precipSum) : null]),
        })),
      };
    }
    case 'sun': {
      const { status, golden, rises } = sunWords(a);
      const { latitude, longitude } = a.forecast;
      const time = (event: number) => (rises ? a.fmt.time(event) : '–');
      return {
        lines: [status, golden ?? w.noGolden],
        ...skyPath(a, a.today.time, (at) => sunAltitude(at, latitude, longitude), (at, height) => ({
          when: at === a.now ? words.common.now : words.common.today,
          text: a.fmt.time(at),
          note: height,
        })),
        extremes: [
          { label: words.tiles.sunrise, value: time(a.today.sunrise) },
          { label: words.tiles.sunset, value: time(a.today.sunset) },
          { label: words.tiles.sunTitle, value: fill(words.tiles.ofLight, { duration: formatDuration(a.today.daylight) }) },
        ],
        days: a.days.slice(0, DAYS).map((d) => {
          const day = sunRisesAndSets(d);
          const all = d.daylight > 43_200;
          return {
            key: d.time,
            name: dayName(a, d),
            from: day ? (d.sunrise - d.time) / 86_400 : 0,
            to: day ? (d.sunset - d.time) / 86_400 : all ? 1 : 0,
            text: day ? `${a.fmt.time(d.sunrise)} – ${a.fmt.time(d.sunset)}` : fill(words.tiles.ofLight, { duration: formatDuration(d.daylight) }),
          };
        }),
      };
    }
    case 'moon': {
      const { latitude, longitude } = a.forecast;
      return {
        lines: [fill(w.moon, { phase: a.moon.name, percent: Math.round(a.moon.illumination * 100) }), fill(w.nextFull, { date: a.clock.date(a.nextFullMoon) })],
        ...skyPath(a, a.now - (a.now % 1800), (at) => moonAltitude(at, latitude, longitude), (at, height) => ({
          when: capitalise(a.moon.name),
          text: percent(a.moon.illumination * 100),
          note: `${at === a.now ? words.common.now : a.fmt.time(at)}: ${inSentence(height)}`,
        })),
      };
    }
    default:
      return null;
  }
}

/** The moon of each of the coming nights, as it is at nine in the evening. */
export function moonNights(a: Analysis): { key: number; name: string; phase: number; text: string }[] {
  return a.days.slice(0, DAYS).map((d) => {
    const moon = moonState(d.time + 21 * 3600);
    return { key: d.time, name: dayName(a, d), phase: moon.phase, text: percent(moon.illumination * 100) };
  });
}
