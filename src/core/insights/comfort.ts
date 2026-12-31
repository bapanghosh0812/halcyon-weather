import { t } from '../../i18n/active.ts';
import type { Forecast, Pollutants } from '../weather/model.ts';

export interface Level {
  label: string;
  tone: 'calm' | 'fair' | 'notable' | 'high' | 'severe';
  advice: string;
}

const level = ([label, advice]: readonly [string, string], tone: Level['tone']): Level => ({ label, tone, advice });

export function uvLevel(uv: number): Level {
  const w = t().comfort.uv;
  if (uv < 3) return level(w.low, 'calm');
  if (uv < 6) return level(w.moderate, 'fair');
  if (uv < 8) return level(w.high, 'notable');
  if (uv < 11) return level(w.veryHigh, 'high');
  return level(w.extreme, 'severe');
}

export function dewPointComfort(dewPoint: number): Level {
  const w = t().comfort.dew;
  if (dewPoint < 10) return level(w.dry, 'calm');
  if (dewPoint < 13) return level(w.comfortable, 'calm');
  if (dewPoint < 16) return level(w.pleasant, 'fair');
  if (dewPoint < 18) return level(w.slightlyHumid, 'fair');
  if (dewPoint < 21) return level(w.humid, 'notable');
  if (dewPoint < 24) return level(w.veryHumid, 'high');
  return level(w.oppressive, 'severe');
}

export function visibilityLevel(metres: number): Level {
  const w = t().comfort.visibility;
  // No figure from the source is no verdict, never "very poor".
  if (metres < 0) return { label: '—', advice: '', tone: 'calm' };
  if (metres >= 20_000) return level(w.crystal, 'calm');
  if (metres >= 10_000) return level(w.clear, 'calm');
  if (metres >= 5_000) return level(w.moderate, 'fair');
  if (metres >= 1_000) return level(w.poor, 'notable');
  return level(w.veryPoor, 'high');
}

/** Upper wind speed (km/h) of Beaufort forces 0 to 11; anything faster is force 12. */
const BEAUFORT_LIMITS = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];

export function beaufort(kmh: number): { force: number; label: string } {
  const index = BEAUFORT_LIMITS.findIndex((limit) => kmh < limit);
  const force = index === -1 ? 12 : index;
  return { force, label: t().comfort.beaufort[force] ?? '' };
}

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const compassIndex = (degrees: number) => Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16;

/** The compass point as a fixed code ("NE"), for logic and the assistant's data. */
export function compassCode(degrees: number): string {
  return COMPASS[compassIndex(degrees)] ?? 'N';
}

/** The compass point as shown: "NE", or its local abbreviation. */
export function compassPoint(degrees: number): string {
  return t().comfort.compass[compassIndex(degrees)] ?? compassCode(degrees);
}

/** The compass point in words: "northeast". */
export function compassName(degrees: number): string {
  return t().comfort.compassNames[compassIndex(degrees)] ?? '';
}

export type PressureTrend = 'rising' | 'falling' | 'steady';

/** Compares the 3-hour change around `index`. */
export function pressureTrend(forecast: Forecast, index: number): { trend: PressureTrend; change: number } {
  const p = forecast.hourly.pressure;
  const now = p[index] ?? 1013;
  const before = p[Math.max(0, index - 3)] ?? now;
  const after = p[Math.min(p.length - 1, index + 3)] ?? now;
  const change = (after - before) / 2;
  if (change > 0.8) return { trend: 'rising', change };
  if (change < -0.8) return { trend: 'falling', change };
  return { trend: 'steady', change };
}

export function pressureMeaning(hpa: number, trend: PressureTrend): string {
  const w = t().comfort.pressure;
  if (trend === 'falling') return hpa < 1005 ? w.fallingFast : w.falling;
  if (trend === 'rising') return w.rising;
  return hpa > 1020 ? w.high : hpa < 1000 ? w.low : w.steady;
}

export function feelsLikeReason(temperature: number, feelsLike: number, humidity: number, wind: number): string {
  const diff = feelsLike - temperature;
  const w = t().comfort.feels;
  if (diff >= 2 && humidity >= 50) return w.humid;
  if (diff >= 2) return w.sun;
  if (diff <= -2 && wind >= 15) return w.wind;
  if (diff <= -2) return w.damp;
  return w.close;
}

const WHO_24H: Record<keyof Pollutants, { limit: number; label: string }> = {
  pm2_5: { limit: 15, label: 'PM2.5' },
  pm10: { limit: 45, label: 'PM10' },
  ozone: { limit: 100, label: 'ozone' },
  nitrogenDioxide: { limit: 25, label: 'NO₂' },
  sulphurDioxide: { limit: 40, label: 'SO₂' },
  carbonMonoxide: { limit: 4000, label: 'CO' },
  dust: { limit: 50, label: 'dust' },
};

export interface PollutantReading {
  key: keyof Pollutants;
  label: string;
  value: number;
  /** Concentration relative to the WHO 24-hour guideline (1 = at the guideline). */
  ratio: number;
}

export function pollutantReadings(pollutants: Pollutants): PollutantReading[] {
  return (Object.keys(WHO_24H) as (keyof Pollutants)[])
    .map((key) => {
      const value = pollutants[key];
      const meta = WHO_24H[key];
      const label = meta.label === 'ozone' ? t().comfort.ozone : meta.label === 'dust' ? t().comfort.dust : meta.label;
      return value === null ? null : { key, label, value, ratio: value / meta.limit };
    })
    .filter((r): r is PollutantReading => r !== null);
}

export function dominantPollutant(pollutants: Pollutants): PollutantReading | null {
  const readings = pollutantReadings(pollutants).filter((r) => r.key !== 'dust');
  return readings.sort((a, b) => b.ratio - a.ratio)[0] ?? null;
}

/** Window of hours where UV ≥ 3 today, for "protect between X and Y" advice. */
export function uvWindow(forecast: Forecast, dayStart: number, dayEnd: number): { start: number; end: number; peak: number } | null {
  const { time, uvIndex } = forecast.hourly;
  let start: number | null = null;
  let end: number | null = null;
  let peak = 0;
  time.forEach((t, i) => {
    if (t < dayStart || t >= dayEnd) return;
    const uv = uvIndex[i] ?? 0;
    peak = Math.max(peak, uv);
    if (uv >= 3) {
      start ??= t;
      end = t + 3600;
    }
  });
  if (start === null || end === null) return null;
  return { start, end, peak };
}
