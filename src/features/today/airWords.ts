import type { Analysis } from '@/core/insights/analyze.ts';
import { fill, inSentence, t } from '@/i18n/active.ts';

/** When the air ahead is cleanest and when it is worst, one sentence each. */
export function airSummary(a: Analysis): string[] {
  const forecast = a.aqiForecast;
  const w = t();
  const midnight = a.tomorrow?.time ?? Infinity;
  /** "10 AM", or "tomorrow 10 AM": the 24 hours ahead hold the same hour of the day twice. */
  const at = (time: number) => (time >= midnight ? `${w.activities.daysInSentence.tomorrow} ${a.fmt.hour(time)}` : a.fmt.hour(time));
  const { cleanest, peak } = forecast ?? {};
  return [
    ...(cleanest ? [fill(w.insights.cleanest, { from: at(cleanest.start), to: a.fmt.hour(cleanest.end), value: cleanest.value })] : []),
    ...(peak ? [fill(w.insights.worst, { time: at(peak.time), value: peak.value, label: inSentence(peak.label) })] : []),
  ];
}
