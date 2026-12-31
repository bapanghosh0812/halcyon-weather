import { t } from '../../i18n/active.ts';
import type { Analysis } from './analyze.ts';

/** Stations name their pollutants in code: "pm25", "o3". */
const POLLUTANTS: Record<string, string> = { pm25: 'PM2.5', pm10: 'PM10', no2: 'NO₂', so2: 'SO₂', co: 'CO' };

/** The pollutant that weighs most right now, by the name people know. */
export function mainPollutant(a: Analysis): string | null {
  const name = a.aqi?.dominant ?? a.dominant?.label ?? null;
  return name === 'o3' ? t().comfort.ozone : name ? (POLLUTANTS[name.toLowerCase()] ?? name) : null;
}
