import { hourAsMeasured, type Analysis } from '@/core/insights/analyze.ts';
import type { HourPoint } from '@/core/weather/derive.ts';
import { fill, percent, t } from '@/i18n/active.ts';
import type { MetricKey } from '@/state/nav.ts';
import type { ScrubPoint } from '@/ui/ScrubChart.tsx';
import { uvColor } from '../today/details.ts';

export type Measure = 'temp' | 'rain' | 'wind' | 'uv' | 'humidity';
export const MEASURES: readonly Measure[] = ['temp', 'rain', 'wind', 'uv', 'humidity'];

/** The sheet that explains each measure. */
export const EXPLAINED: Record<Measure, MetricKey> = { temp: 'feels', rain: 'precipitation', wind: 'wind', uv: 'uv', humidity: 'humidity' };

export interface HourSeries {
  points: ScrubPoint[];
  kind: 'line' | 'bars';
  min: number;
  max: number;
  scale: { top: string; bottom: string };
  color?: string;
  /** The highest point. */
  peak: number;
  /** The one thing to know about these hours. */
  summary: string;
}

/** Chances below this are not worth calling rain. */
const WET = 20;

/** Hours of any stretch of the forecast as one chart, with every reading in words for the finger on it. */
export function hourSeries(a: Analysis, stretch: readonly HourPoint[], measure: Measure, when: (time: number) => string): HourSeries {
  const hours = stretch.map((h) => hourAsMeasured(a, h));
  const words = t();
  const w = words.outlook;
  const build = (value: (h: HourPoint) => number, text: (h: HourPoint) => string, note?: (h: HourPoint) => string, second?: (h: HourPoint) => number, color?: (h: HourPoint) => string): ScrubPoint[] =>
    hours.map((h) => ({ time: h.time, when: when(h.time), value: Math.max(measure === 'temp' ? -Infinity : 0, value(h)), text: text(h), note: note?.(h), second: second?.(h), color: color?.(h) }));
  const top = (points: readonly ScrubPoint[]) => points.reduce((best, p, i) => (p.value > (points[best]?.value ?? -Infinity) ? i : best), 0);
  const highest = (value: (h: HourPoint) => number) => Math.max(...hours.map(value));

  switch (measure) {
    case 'rain': {
      // A source without chances still gives amounts, and those are drawn instead.
      if (hours.every((h) => h.precipProbability < 0)) {
        const amounts = build((h) => h.precipitation, (h) => a.fmt.precip(h.precipitation));
        const most = top(amounts);
        const max = Math.max(2, highest((h) => h.precipitation));
        const wet = (amounts[most]?.value ?? 0) >= 0.1;
        return { points: amounts, peak: most, kind: 'bars', min: 0, max, color: 'var(--rain)', scale: { top: a.fmt.precip(max), bottom: '' }, summary: wet ? `${amounts[most]?.when}: ${amounts[most]?.text}` : words.tiles.rainNone };
      }
      const points = build((h) => h.precipProbability, (h) => percent(h.precipProbability), (h) => a.fmt.precip(h.precipitation));
      const peak = top(points);
      const chance = points[peak]?.value ?? 0;
      return {
        points,
        peak,
        kind: 'bars',
        min: 0,
        max: 100,
        color: 'var(--rain)',
        // The bars stand on nought; a word there would lie across them.
        scale: { top: percent(100), bottom: '' },
        summary: chance >= WET ? fill(w.rainHighest, { percent: Math.round(chance), time: points[peak]?.when ?? '' }) : words.tiles.rainNone,
      };
    }
    case 'wind': {
      const points = build((h) => h.windSpeed, (h) => a.fmt.wind(h.windSpeed), (h) => `${w.gusts} ${a.fmt.wind(h.windGusts)}`, (h) => h.windGusts);
      const max = Math.max(10, highest((h) => h.windGusts)) * 1.08;
      const gust = hours.reduce((best, h) => (h.windGusts > best.windGusts ? h : best), hours[0]!);
      return { points, peak: top(points), kind: 'line', min: 0, max, scale: { top: a.fmt.wind(max), bottom: a.fmt.wind(0) }, summary: fill(w.windStrongest, { time: when(gust.time), wind: a.fmt.wind(gust.windGusts) }) };
    }
    case 'uv': {
      const points = build((h) => h.uvIndex, (h) => (h.uvIndex < 0 ? '—' : String(Math.round(h.uvIndex))), undefined, undefined, (h) => uvColor(h.uvIndex));
      const peak = top(points);
      const max = Math.max(6, highest((h) => h.uvIndex));
      return { points, peak, kind: 'bars', min: 0, max, scale: { top: String(Math.round(max)), bottom: '' }, summary: fill(w.uvPeaks, { uv: Math.round(points[peak]?.value ?? 0), time: points[peak]?.when ?? '' }) };
    }
    case 'humidity': {
      const points = build((h) => h.humidity, (h) => percent(h.humidity), (h) => fill(words.tiles.dewPoint, { temp: a.fmt.temp(h.dewPoint) }));
      const values = points.map((p) => p.value);
      return { points, peak: top(points), kind: 'line', min: 0, max: 100, color: 'var(--rain)', scale: { top: percent(100), bottom: percent(0) }, summary: fill(w.humidityRange, { min: Math.round(Math.min(...values)), max: Math.round(Math.max(...values)) }) };
    }
    default: {
      const points = build((h) => h.temperature, (h) => a.fmt.temp(h.temperature), (h) => `${w.feelsLike} ${a.fmt.temp(h.feelsLike)}`, (h) => h.feelsLike);
      const peak = top(points);
      const all = hours.flatMap((h) => [h.temperature, h.feelsLike]);
      const [min, max] = [Math.min(...all) - 1, Math.max(...all) + 1];
      return { points, peak, kind: 'line', min, max, scale: { top: a.fmt.temp(max), bottom: a.fmt.temp(min) }, summary: fill(w.peaksAt, { temp: points[peak]?.text ?? '', time: points[peak]?.when ?? '' }) };
    }
  }
}

/** How pleasant an hour outside is, 0 (stay in) to 100, from what it feels like, rain, gusts, sun and fog. */
function comfort(h: HourPoint): number {
  const cold = Math.max(0, 16 - h.feelsLike) * 2.2;
  const hot = Math.max(0, h.feelsLike - 27) * 5;
  const rain = h.precipProbability * 0.7 + Math.min(30, h.precipitation * 15);
  const wind = Math.max(0, h.windGusts - 30) * 1.2;
  const sun = Math.max(0, h.uvIndex - 5) * 6;
  const fog = h.visibility >= 0 && h.visibility < 1000 ? 15 : 0;
  return Math.max(0, 100 - cold - hot - rain - wind - sun - fog);
}

const STRETCH = 3;
const WORTH_GOING = 45;

/**
 * The best three hours to be outside on a day, in daylight and still ahead.
 * Null when no stretch of the day is pleasant: then there is nothing to recommend.
 */
export function bestHours(hours: readonly HourPoint[], now: number): { from: number; to: number } | null {
  const light = hours.filter((h) => h.isDay && h.time + 3600 > now);
  let best: { from: number; to: number; score: number } | null = null;
  for (let i = 0; i + STRETCH <= light.length; i += 1) {
    const run = light.slice(i, i + STRETCH);
    const first = run[0]!;
    const last = run[STRETCH - 1]!;
    if (last.time - first.time !== (STRETCH - 1) * 3600) continue;
    // A stretch is as good as its worst hour, then as its average.
    const scores = run.map(comfort);
    const score = Math.min(...scores) + scores.reduce((x, y) => x + y, 0) / STRETCH / 100;
    if (score >= WORTH_GOING && score > (best?.score ?? 0)) best = { from: first.time, to: last.time + 3600, score };
  }
  return best && { from: best.from, to: best.to };
}
