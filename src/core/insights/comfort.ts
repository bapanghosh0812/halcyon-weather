import type { Forecast, Pollutants } from '../weather/model.ts';

export interface Level {
  label: string;
  tone: 'calm' | 'fair' | 'notable' | 'high' | 'severe';
  advice: string;
}

export function uvLevel(uv: number): Level {
  if (uv < 3) return { label: 'Low', tone: 'calm', advice: 'No protection needed for most people.' };
  if (uv < 6) return { label: 'Moderate', tone: 'fair', advice: 'Sunglasses and SPF 30 if you are out for long.' };
  if (uv < 8) return { label: 'High', tone: 'notable', advice: 'Seek shade around midday; SPF 30+ and a hat.' };
  if (uv < 11) return { label: 'Very high', tone: 'high', advice: 'Unprotected skin can burn in under 20 minutes.' };
  return { label: 'Extreme', tone: 'severe', advice: 'Avoid direct sun in the middle of the day.' };
}

export function dewPointComfort(dewPoint: number): Level {
  if (dewPoint < 10) return { label: 'Dry', tone: 'calm', advice: 'Crisp air; keep lips and skin moisturised.' };
  if (dewPoint < 13) return { label: 'Comfortable', tone: 'calm', advice: 'Pleasant for most activities.' };
  if (dewPoint < 16) return { label: 'Pleasant', tone: 'fair', advice: 'A touch of moisture, still comfortable.' };
  if (dewPoint < 18) return { label: 'Slightly humid', tone: 'fair', advice: 'Noticeable on a brisk walk.' };
  if (dewPoint < 21) return { label: 'Humid', tone: 'notable', advice: 'Sweat evaporates slowly; take it easy outdoors.' };
  if (dewPoint < 24) return { label: 'Very humid', tone: 'high', advice: 'Sticky and tiring; hydrate often.' };
  return { label: 'Oppressive', tone: 'severe', advice: 'Heat stress risk; limit strenuous activity.' };
}

export function visibilityLevel(metres: number): Level {
  if (metres >= 20_000) return { label: 'Crystal clear', tone: 'calm', advice: 'Distant hills and skylines are sharp.' };
  if (metres >= 10_000) return { label: 'Clear', tone: 'calm', advice: 'Good visibility for driving and views.' };
  if (metres >= 5_000) return { label: 'Moderate', tone: 'fair', advice: 'Some haze softens the distance.' };
  if (metres >= 1_000) return { label: 'Poor', tone: 'notable', advice: 'Use dipped headlights and allow extra time.' };
  return { label: 'Very poor', tone: 'high', advice: 'Fog: drive slowly with fog lights on.' };
}

const BEAUFORT: [number, string][] = [
  [1, 'Calm'],
  [6, 'Light air'],
  [12, 'Light breeze'],
  [20, 'Gentle breeze'],
  [29, 'Moderate breeze'],
  [39, 'Fresh breeze'],
  [50, 'Strong breeze'],
  [62, 'Near gale'],
  [75, 'Gale'],
  [89, 'Strong gale'],
  [103, 'Storm'],
  [118, 'Violent storm'],
];

export function beaufort(kmh: number): { force: number; label: string } {
  const index = BEAUFORT.findIndex(([limit]) => kmh < limit);
  if (index === -1) return { force: 12, label: 'Hurricane force' };
  return { force: index, label: BEAUFORT[index]?.[1] ?? 'Calm' };
}

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const COMPASS_NAMES: Record<string, string> = {
  N: 'north',
  NNE: 'north-northeast',
  NE: 'northeast',
  ENE: 'east-northeast',
  E: 'east',
  ESE: 'east-southeast',
  SE: 'southeast',
  SSE: 'south-southeast',
  S: 'south',
  SSW: 'south-southwest',
  SW: 'southwest',
  WSW: 'west-southwest',
  W: 'west',
  WNW: 'west-northwest',
  NW: 'northwest',
  NNW: 'north-northwest',
};

export function compassPoint(degrees: number): string {
  const index = Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16;
  return COMPASS[index] ?? 'N';
}

export function compassName(degrees: number): string {
  return COMPASS_NAMES[compassPoint(degrees)] ?? 'north';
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
  if (trend === 'falling') return hpa < 1005 ? 'Falling fast: unsettled weather is likely on the way.' : 'Slowly falling: clouds may build later.';
  if (trend === 'rising') return 'Rising: conditions are settling.';
  return hpa > 1020 ? 'High and steady: settled weather.' : hpa < 1000 ? 'Low and steady: changeable conditions.' : 'Steady: little change expected.';
}

export function feelsLikeReason(temperature: number, feelsLike: number, humidity: number, wind: number): string {
  const diff = feelsLike - temperature;
  if (diff >= 2 && humidity >= 50) return 'Humidity is making it feel warmer than it is.';
  if (diff >= 2) return 'Strong sun is making it feel warmer.';
  if (diff <= -2 && wind >= 15) return 'Wind is making it feel colder than it is.';
  if (diff <= -2) return 'Damp air is making it feel cooler.';
  return 'Feels close to the actual temperature.';
}

export interface AqiInfo extends Level {
  color: string;
  /** 0–1 position on a 0–300+ scale for gauges. */
  position: number;
}

export function aqiInfo(usAqi: number): AqiInfo {
  const position = Math.min(1, usAqi / 300);
  if (usAqi <= 50) return { label: 'Good', tone: 'calm', color: '#7fd1a0', position, advice: 'Air is clean; enjoy time outside.' };
  if (usAqi <= 100) return { label: 'Moderate', tone: 'fair', color: '#f0d26e', position, advice: 'Fine for most; unusually sensitive people may notice it.' };
  if (usAqi <= 150) return { label: 'Unhealthy for sensitive groups', tone: 'notable', color: '#f5a65d', position, advice: 'Children, older adults and people with asthma should limit long exertion outdoors.' };
  if (usAqi <= 200) return { label: 'Unhealthy', tone: 'high', color: '#ef7470', position, advice: 'Reduce outdoor exercise; consider an N95 mask outside.' };
  if (usAqi <= 300) return { label: 'Very unhealthy', tone: 'severe', color: '#b680d8', position, advice: 'Stay indoors with windows closed where possible.' };
  return { label: 'Hazardous', tone: 'severe', color: '#a2506a', position, advice: 'Health alert: avoid all outdoor activity.' };
}

const WHO_24H: Record<keyof Pollutants, { limit: number; label: string }> = {
  pm2_5: { limit: 15, label: 'PM2.5' },
  pm10: { limit: 45, label: 'PM10' },
  ozone: { limit: 100, label: 'Ozone' },
  nitrogenDioxide: { limit: 25, label: 'NO₂' },
  sulphurDioxide: { limit: 40, label: 'SO₂' },
  carbonMonoxide: { limit: 4000, label: 'CO' },
  dust: { limit: 50, label: 'Dust' },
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
      return value === null ? null : { key, label: meta.label, value, ratio: value / meta.limit };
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
