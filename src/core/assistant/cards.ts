import { percent, t } from '../../i18n/active.ts';
import { hourAsMeasured, type Analysis } from '../insights/analyze.ts';
import type { AqiScale } from '../insights/aqi.ts';
import { iconFor, type IconKey } from '../weather/codes.ts';
import { hoursOfDay, type DayPoint, type HourPoint } from '../weather/derive.ts';
import { detectIntent, whenAsked, type Intent } from './understand.ts';

/**
 * A small drawing beside an answer, made of the same numbers the screens use.
 * Everything in it is written out when the question is asked, so an old
 * conversation keeps showing what was true then.
 */
export interface AnswerCard {
  /** `strip`: hours with their weather. `bars`: one reading hour by hour. `days`: days on one temperature scale. `air`: the air on its scale. */
  kind: 'strip' | 'bars' | 'days' | 'air';
  title: string;
  items: CardItem[];
  /** The country's scale an `air` card stands on. */
  scale?: AqiScale | undefined;
}

export interface CardItem {
  label: string;
  value: string;
  icon?: IconKey | undefined;
  /** Where it stands on the card's scale, 0 to 1; for a range, its upper end. */
  level?: number | undefined;
  /** The lower end of a range, 0 to 1, and its words. */
  from?: number | undefined;
  low?: string | undefined;
  color?: string | undefined;
}

type Topic = 'weather' | 'rain' | 'wind' | 'uv' | 'week' | 'air';

/** What to draw for each question. Those without an entry (sun, pressure, greetings, the app itself) are answered in words. */
const TOPICS: Partial<Record<Intent, Topic>> = {
  now: 'weather', besttime: 'weather', outfit: 'weather', tomorrow: 'weather', cold: 'weather', heat: 'weather', fog: 'weather', travel: 'weather',
  run: 'weather', walk: 'weather', cycle: 'weather', hike: 'weather', photo: 'weather', stars: 'weather', beach: 'weather', dine: 'weather',
  umbrella: 'rain', storm: 'rain', laundry: 'rain',
  wind: 'wind', uv: 'uv', weekend: 'week', week: 'week', air: 'air',
};

const SHOWN = 7;

/** Every so many hours, so that a stretch of any length fits the card. */
const thinned = (hours: readonly HourPoint[]): HourPoint[] => {
  const step = Math.max(1, Math.ceil(hours.length / SHOWN));
  return hours.filter((_, i) => i % step === 0).slice(0, SHOWN);
};

function hourCard(a: Analysis, topic: Topic, hours: readonly HourPoint[], title: string): AnswerCard | null {
  if (hours.length < 2) return null;
  const chosen = thinned(hours).map((h) => hourAsMeasured(a, h));
  const step = Math.max(1, Math.ceil(hours.length / SHOWN));
  const label = (h: HourPoint) => (a.now >= h.time && a.now < h.time + 3600 ? t().common.now : a.fmt.hour(h.time));
  /** A bar that stands for several hours shows the highest of them: rain at 5 must not hide between 4 and 6. */
  const highest = (h: HourPoint, value: (x: HourPoint) => number) => Math.max(...hours.filter((x) => x.index >= h.index && x.index < h.index + step).map(value));
  const bars = (value: (h: HourPoint) => number, text: (v: number) => string, ceiling: number, color?: (v: number) => string): AnswerCard => ({
    kind: 'bars',
    title,
    items: chosen.map((h) => {
      const v = highest(h, value);
      return { label: label(h), value: text(v), level: Math.min(1, Math.max(0, v / ceiling)), color: color?.(v) };
    }),
  });
  // Without chances from the source, the bars show the amounts.
  if (topic === 'rain' && hours.every((h) => h.precipProbability < 0))
    return bars((h) => h.precipitation, (v) => a.fmt.precip(v), Math.max(2, ...hours.map((h) => h.precipitation)), () => 'var(--rain)');
  if (topic === 'rain') return bars((h) => h.precipProbability, (v) => percent(v), 100, () => 'var(--rain)');
  if (topic === 'wind') return bars((h) => h.windGusts, (v) => a.fmt.wind(v), Math.max(40, ...hours.map((h) => h.windGusts)));
  if (topic === 'uv') return bars((h) => h.uvIndex, (v) => String(Math.round(v)), Math.max(8, ...hours.map((h) => h.uvIndex)), (v) => (v < 3 ? 'var(--good)' : v < 6 ? 'var(--fair)' : v < 8 ? 'var(--warn)' : 'var(--danger)'));
  return { kind: 'strip', title, items: chosen.map((h) => ({ label: label(h), value: a.fmt.temp(h.temperature), icon: iconFor(h.weatherCode, h.isDay) })) };
}

function dayCard(a: Analysis, days: readonly DayPoint[], title: string): AnswerCard | null {
  if (!days.length) return null;
  const low = Math.min(...days.map((d) => d.tempMin));
  const span = Math.max(1, Math.max(...days.map((d) => d.tempMax)) - low);
  return {
    kind: 'days',
    title,
    items: days.map((d) => ({
      label: d.index === a.todayIndex ? t().common.today : a.clock.weekdayShort(d.time),
      icon: iconFor(d.weatherCode, true),
      value: a.fmt.temp(d.tempMax),
      low: a.fmt.temp(d.tempMin),
      from: (d.tempMin - low) / span,
      level: (d.tempMax - low) / span,
    })),
  };
}

function airCard(a: Analysis): AnswerCard | null {
  if (!a.aqi) return null;
  const { scale, scaleName, value, label, position, color } = a.aqi;
  return { kind: 'air', scale, title: scaleName, items: [{ label, value: String(value), level: Math.min(1, Math.max(0, position)), color }] };
}

/** The card for a question, or null when words say it better. */
export function cardFor(question: string, a: Analysis): AnswerCard | null {
  const intent = detectIntent(question);
  const calendar = { weekdays: a.days.slice(0, 7).map((d) => a.clock.weekday(d.time)), today: new Date(`${a.clock.dayKey(a.now)}T12:00:00Z`).getUTCDay(), hour: a.clock.hourOfDay(a.now) };
  const { day } = whenAsked(question, calendar);
  const topic = intent ? TOPICS[intent] : day !== null ? 'weather' : undefined;
  if (!topic) return null;
  const words = t();
  if (topic === 'air') return day ? null : airCard(a);
  if (topic === 'week') {
    if (intent === 'week') return dayCard(a, a.days.slice(0, 7), words.outlook.weekTitle);
    const isWeekend = (d: DayPoint) => [0, 6].includes(new Date(`${a.clock.dayKey(d.time)}T12:00:00Z`).getUTCDay());
    const first = a.days.findIndex(isWeekend);
    const days = first < 0 ? [] : a.days.slice(first, first + 2).filter(isWeekend);
    return dayCard(a, days, days.map((d) => a.clock.weekday(d.time)).join(' – '));
  }
  const ahead = intent === 'tomorrow' ? 1 : (day ?? 0);
  if (ahead < 0) return null;
  if (ahead === 0) return hourCard(a, topic, a.hours.slice(0, topic === 'weather' ? 16 : 24), words.hourly.title);
  const d = a.days[ahead];
  if (!d) return null;
  // The night before breakfast says little about a day.
  const waking = hoursOfDay(a.forecast, d.index).filter((h) => a.clock.hourOfDay(h.time) >= 6);
  return hourCard(a, topic, waking, ahead === 1 ? words.common.tomorrow : a.clock.weekday(d.time));
}
