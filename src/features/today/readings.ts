import { sunEvents } from '@/core/astro/sun.ts';
import type { Analysis } from '@/core/insights/analyze.ts';
import { compassName, compassPoint } from '@/core/insights/comfort.ts';
import { sum, sunRisesAndSets, type HourPoint } from '@/core/weather/derive.ts';
import { formatDuration } from '@/core/weather/time.ts';
import { activeLang, fill, t } from '@/i18n/active.ts';

/*
 * What the cards and their detail sheets both say. Everything else about the
 * sheets lives in details.ts, which is only fetched when one is opened.
 */

/** "1,015 hPa" as its number and its unit, for a unit set smaller. */
export function splitUnit(text: string): { value: string; unit?: string } {
  const match = text.includes('°') ? null : /^(.*\p{Nd})\s?([^\p{Nd}]+)$/u.exec(text);
  return match ? { value: match[1]!, unit: match[2]!.trim() } : { value: text };
}

/** Persian, Urdu and Thai have no short compass letters of their own ("NNE"), so they get the full name. */
export const windFrom = (degrees: number): string => (['fa', 'ur', 'th'].includes(activeLang()) ? compassName(degrees) : compassPoint(degrees));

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
