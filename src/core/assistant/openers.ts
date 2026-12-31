import { capitalise, fill, inSentence, t } from '../../i18n/active.ts';
import type { Analysis } from '../insights/analyze.ts';
import { conditionLabel } from '../weather/codes.ts';
import type { QuestionKey } from './understand.ts';

export type OpenerIcon = 'warning' | 'rain' | 'air' | 'heat' | 'cold' | 'wind' | 'uv' | 'light' | 'stars' | 'outfit' | 'run' | 'day' | 'week';

export interface Opener {
  icon: OpenerIcon;
  question: string;
  /** The reading that makes the question worth asking today. */
  fact: string;
}

const COUNT = 4;

/**
 * Questions to start with, each because of something in today's real weather:
 * what is dangerous first, then what changes plans, then the everyday ones.
 */
export function openers(a: Analysis): Opener[] {
  const w = t();
  const q = w.local.questions;
  const list: Opener[] = [];
  const add = (when: boolean, icon: OpenerIcon, key: QuestionKey, fact: () => string) => {
    if (when) list.push({ icon, question: q[key], fact: fact() });
  };
  const hours = a.hours.slice(0, 14);
  const peak = <K extends 'precipProbability' | 'windGusts' | 'feelsLike'>(key: K) => hours.reduce((x, y) => (y[key] > x[key] ? y : x), hours[0]!);
  const at = (time: number) => (a.tomorrow && time >= a.tomorrow.time ? `${w.activities.daysInSentence.tomorrow} ${a.fmt.hour(time)}` : a.fmt.hour(time));
  const official = a.officialWarnings.length;
  const alert = a.alerts.find((x) => x.level !== 'advisory');

  if (hours.length) {
    const rain = peak('precipProbability');
    const gust = peak('windGusts');
    const hot = peak('feelsLike');
    add(official > 0 || alert !== undefined, 'warning', 'risks', () => (official ? w.warnings.title : (alert?.title ?? '')));
    add(rain.precipProbability >= 40, 'rain', 'umbrella', () => fill(w.tiles.rainHighest, { percent: Math.round(rain.precipProbability), time: at(rain.time) }));
    add(a.aqi !== null && ['notable', 'high', 'severe'].includes(a.aqi.tone), 'air', 'air', () => capitalise(fill(w.readings.air, { scale: a.aqi!.scaleName, value: a.aqi!.value, label: inSentence(a.aqi!.label) })));
    add(hot.feelsLike >= 35, 'heat', 'cool', () => `${w.common.feelsLike} ${a.fmt.temp(hot.feelsLike)}, ${at(hot.time)}`);
    add(Math.min(...hours.map((h) => h.temperature)) <= 2, 'cold', 'frost', () => `${w.common.low} ${a.fmt.temp(Math.min(...hours.map((h) => h.temperature)))}`);
    add(gust.windGusts >= 45, 'wind', 'windy', () => fill(w.outlook.windStrongest, { time: at(gust.time), wind: a.fmt.wind(gust.windGusts) }));
    add(a.uv !== null && a.uv.end > a.now && a.uv.peak >= 6, 'uv', 'uv', () => fill(w.tiles.uvProtect, { from: a.fmt.hour(a.uv!.start), to: a.fmt.hour(a.uv!.end) }));
  }
  const best = (id: 'photo' | 'stargaze' | 'run') => a.activities.find((r) => r.id === id && (r.verdict === 'Great' || r.verdict === 'Good'));
  const [stars, light, run] = [best('stargaze'), best('photo'), best('run')];
  add(stars !== undefined, 'stars', 'stars', () => stars!.headline);
  add(run !== undefined, 'run', 'run', () => run!.headline);
  add(light !== undefined, 'light', 'golden', () => light!.headline);
  const next = a.tomorrow;
  add(next !== null, 'day', 'tomorrow', () => fill(w.push.brief, { cond: conditionLabel(next!.weatherCode, true), high: a.fmt.temp(next!.tempMax), low: a.fmt.temp(next!.tempMin) }));
  add(true, 'outfit', 'wear', () => `${w.common.feelsLike} ${a.fmt.temp(a.forecast.current.feelsLike)}`);
  const week = a.days.slice(0, 7);
  add(week.length > 1, 'week', 'week', () => `${a.fmt.temp(Math.min(...week.map((d) => d.tempMin)))} – ${a.fmt.temp(Math.max(...week.map((d) => d.tempMax)))}`);
  return list.slice(0, COUNT);
}
