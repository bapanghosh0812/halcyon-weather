import type { AqiReading } from '@/core/insights/aqi.ts';
import { relativeFromNow } from '@/core/weather/time.ts';
import { fill, num, t } from '@/i18n/active.ts';

/** Where the air quality number comes from: which monitor, how far away and how old, or that it is an estimate. */
export function airSource(aqi: AqiReading): string {
  const w = t().insights;
  const station = aqi.station ? { station: aqi.station.name, distance: num(aqi.station.distanceKm), time: relativeFromNow(aqi.station.observedAt * 1000) } : null;
  if (!station) return w.sourceModel;
  return aqi.source === 'official' ? fill(w.sourceOfficial, station) : aqi.source === 'station' ? fill(w.sourceStation, station) : w.sourceModel;
}
