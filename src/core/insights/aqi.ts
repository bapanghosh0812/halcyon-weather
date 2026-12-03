import type { AirQuality } from '../weather/model.ts';
import type { Level } from './comfort.ts';

/**
 * Air-quality indices differ by country. Showing US AQI to someone in India
 * makes the number disagree with every local source, so Halcyon reports the
 * scale people actually use where they are:
 *  - India: CPCB National Air Quality Index (24-hour PM/NO2/SO2, 8-hour O3/CO)
 *  - Europe: European Air Quality Index (EEA)
 *  - Elsewhere: US EPA AQI
 */
export type AqiScale = 'in' | 'eu' | 'us';

export const AQI_SCALE_NAME: Record<AqiScale, string> = {
  in: 'India AQI (CPCB)',
  eu: 'European AQI',
  us: 'US AQI',
};

const EU_COUNTRIES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO',
  'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'CH', 'GB', 'AD', 'MC', 'SM', 'VA', 'AL', 'BA', 'ME', 'MK', 'RS', 'XK',
]);

export function scaleForCountry(countryCode: string | undefined): AqiScale {
  const cc = countryCode?.toUpperCase();
  if (cc === 'IN') return 'in';
  if (cc && EU_COUNTRIES.has(cc)) return 'eu';
  return 'us';
}

interface Band extends Level {
  max: number;
  color: string;
}

const BANDS: Record<AqiScale, Band[]> = {
  in: [
    { max: 50, label: 'Good', tone: 'calm', color: '#4fbf7f', advice: 'Minimal impact. A good day to be outdoors.' },
    { max: 100, label: 'Satisfactory', tone: 'calm', color: '#a3d65c', advice: 'Minor breathing discomfort is possible for sensitive people.' },
    { max: 200, label: 'Moderate', tone: 'fair', color: '#f0d24a', advice: 'People with lung or heart conditions, children and older adults may feel breathing discomfort.' },
    { max: 300, label: 'Poor', tone: 'notable', color: '#f39a3c', advice: 'Most people may feel breathing discomfort on prolonged exposure. Keep outdoor exertion short.' },
    { max: 400, label: 'Very poor', tone: 'high', color: '#e5534b', advice: 'Prolonged exposure can cause respiratory illness. Stay indoors where possible and consider an N95 mask.' },
    { max: Infinity, label: 'Severe', tone: 'severe', color: '#a8323a', advice: 'Affects healthy people and seriously affects those with existing conditions. Avoid going outside.' },
  ],
  eu: [
    { max: 20, label: 'Good', tone: 'calm', color: '#50c8be', advice: 'Air quality is good. Enjoy your usual outdoor activities.' },
    { max: 40, label: 'Fair', tone: 'calm', color: '#58b48f', advice: 'Enjoy your usual outdoor activities.' },
    { max: 60, label: 'Moderate', tone: 'fair', color: '#e7cf4a', advice: 'Sensitive people should consider reducing intense outdoor activity.' },
    { max: 80, label: 'Poor', tone: 'notable', color: '#ef6b5d', advice: 'Consider reducing intense activities outdoors, especially if you have symptoms.' },
    { max: 100, label: 'Very poor', tone: 'high', color: '#b3315a', advice: 'Reduce physical activity outdoors; sensitive groups should avoid it.' },
    { max: Infinity, label: 'Extremely poor', tone: 'severe', color: '#7d2a7e', advice: 'Avoid physical activity outdoors.' },
  ],
  us: [
    { max: 50, label: 'Good', tone: 'calm', color: '#7fd1a0', advice: 'Air is clean; enjoy time outside.' },
    { max: 100, label: 'Moderate', tone: 'fair', color: '#f0d26e', advice: 'Fine for most; unusually sensitive people may notice it.' },
    { max: 150, label: 'Unhealthy for sensitive groups', tone: 'notable', color: '#f5a65d', advice: 'Children, older adults and people with asthma should limit long exertion outdoors.' },
    { max: 200, label: 'Unhealthy', tone: 'high', color: '#ef7470', advice: 'Reduce outdoor exercise; consider an N95 mask outside.' },
    { max: 300, label: 'Very unhealthy', tone: 'severe', color: '#b680d8', advice: 'Stay indoors with windows closed where possible.' },
    { max: Infinity, label: 'Hazardous', tone: 'severe', color: '#a2506a', advice: 'Health alert: avoid all outdoor activity.' },
  ],
};

export const SCALE_MAX: Record<AqiScale, number> = { in: 500, eu: 120, us: 300 };

export function bandFor(scale: AqiScale, value: number): Band {
  const bands = BANDS[scale];
  return bands.find((b) => value <= b.max) ?? (bands[bands.length - 1] as Band);
}

/** How far a reading sits through its band: 0 at the cleaner edge, 1 at the dirtier one. */
export function bandPosition(scale: AqiScale, value: number): number {
  const bands = BANDS[scale];
  const index = bands.findIndex((b) => value <= b.max);
  if (index === -1) return 1;
  const low = index === 0 ? 0 : (bands[index - 1] as Band).max;
  const band = bands[index] as Band;
  const high = Number.isFinite(band.max) ? band.max : SCALE_MAX[scale];
  return high > low ? Math.max(0, Math.min(1, (value - low) / (high - low))) : 0;
}

/** CSS gradient of the scale's bands, for gauges. */
export function scaleGradient(scale: AqiScale): string {
  const bands = BANDS[scale];
  const max = SCALE_MAX[scale];
  let start = 0;
  const stops = bands.map((b) => {
    const end = Math.min(100, (Math.min(b.max, max) / max) * 100);
    const stop = `${b.color} ${start.toFixed(1)}% ${end.toFixed(1)}%`;
    start = end;
    return stop;
  });
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

/* ---------------- India: CPCB National AQI ---------------- */

type Breakpoints = [number, number][]; // [concentration upper bound, index upper bound]

const INDIA_BREAKPOINTS: Record<'pm2_5' | 'pm10' | 'no2' | 'so2' | 'o3' | 'co', Breakpoints> = {
  pm2_5: [[30, 50], [60, 100], [90, 200], [120, 300], [250, 400], [380, 500]],
  pm10: [[50, 50], [100, 100], [250, 200], [350, 300], [430, 400], [510, 500]],
  no2: [[40, 50], [80, 100], [180, 200], [280, 300], [400, 400], [520, 500]],
  so2: [[40, 50], [80, 100], [380, 200], [800, 300], [1600, 400], [2400, 500]],
  o3: [[50, 50], [100, 100], [168, 200], [208, 300], [748, 400], [1000, 500]],
  // CO in mg/m3
  co: [[1, 50], [2, 100], [10, 200], [17, 300], [34, 400], [46, 500]],
};

export function indiaSubIndex(pollutant: keyof typeof INDIA_BREAKPOINTS, concentration: number): number {
  const bps = INDIA_BREAKPOINTS[pollutant];
  let lowC = 0;
  let lowI = 0;
  for (const [highC, highI] of bps) {
    if (concentration <= highC) return Math.round(lowI + ((concentration - lowC) / (highC - lowC)) * (highI - lowI));
    lowC = highC;
    lowI = highI;
  }
  return 500;
}

const POLLUTANT_LABEL = { pm2_5: 'PM2.5', pm10: 'PM10', no2: 'NO₂', so2: 'SO₂', o3: 'Ozone', co: 'CO' } as const;

function meanBefore(time: number[], values: (number | null)[], now: number, hours: number): number | null {
  let total = 0;
  let count = 0;
  for (let i = 0; i < time.length; i++) {
    const t = time[i] ?? 0;
    if (t > now || t <= now - hours * 3600) continue;
    const v = values[i];
    if (v === null || v === undefined) continue;
    total += v;
    count++;
  }
  return count >= Math.min(hours, 6) * 0.75 ? total / count : null;
}

/**
 * CPCB method: 24-hour means for PM2.5, PM10, NO2 and SO2, 8-hour means for
 * O3 and CO; the index is the highest sub-index, with at least one PM value.
 */
export function indiaAqi(air: AirQuality, now: number): { value: number; dominant: string } | null {
  const h = air.hourly;
  const subs: [keyof typeof INDIA_BREAKPOINTS, number | null][] = [
    ['pm2_5', meanBefore(h.time, h.pm2_5, now, 24)],
    ['pm10', meanBefore(h.time, h.pm10, now, 24)],
    ['no2', meanBefore(h.time, h.no2, now, 24)],
    ['so2', meanBefore(h.time, h.so2, now, 24)],
    ['o3', meanBefore(h.time, h.o3, now, 8)],
    ['co', (() => {
      const c = meanBefore(h.time, h.co, now, 8);
      return c === null ? null : c / 1000; // µg/m3 → mg/m3
    })()],
  ];
  const valid = subs.filter((s): s is [keyof typeof INDIA_BREAKPOINTS, number] => s[1] !== null);
  if (!valid.some(([p]) => p === 'pm2_5' || p === 'pm10') || valid.length < 3) return null;
  let best: { value: number; dominant: string } = { value: -1, dominant: 'PM2.5' };
  for (const [pollutant, concentration] of valid) {
    const index = indiaSubIndex(pollutant, concentration);
    if (index > best.value) best = { value: index, dominant: POLLUTANT_LABEL[pollutant] };
  }
  return best;
}

/* ---------------- US EPA inversion (for station sub-indices) ---------------- */

// The World Air Quality Index feed publishes PM2.5 on the 2012 US EPA scale
// (see aqicn.org/calculator), so station readings are inverted with that table,
// not the 2024 revision, to recover the measured concentration exactly.
const US_PM25: [number, number, number, number][] = [
  [0, 12, 0, 50],
  [12.1, 35.4, 51, 100],
  [35.5, 55.4, 101, 150],
  [55.5, 150.4, 151, 200],
  [150.5, 250.4, 201, 300],
  [250.5, 350.4, 301, 400],
  [350.5, 500.4, 401, 500],
];
const US_PM10: [number, number, number, number][] = [
  [0, 54, 0, 50],
  [55, 154, 51, 100],
  [155, 254, 101, 150],
  [255, 354, 151, 200],
  [355, 424, 201, 300],
  [425, 604, 301, 500],
];

/** Converts a US sub-index back to a concentration (µg/m³). */
export function usIndexToConcentration(pollutant: 'pm25' | 'pm10', index: number): number {
  const table = pollutant === 'pm25' ? US_PM25 : US_PM10;
  for (const [cLow, cHigh, iLow, iHigh] of table) {
    if (index <= iHigh) return cLow + ((index - iLow) / (iHigh - iLow)) * (cHigh - cLow);
  }
  const last = table[table.length - 1] as [number, number, number, number];
  return last[1];
}

/* ---------------- Resolution ---------------- */

export interface StationAir {
  name: string;
  distanceKm: number;
  observedAt: number;
  usAqi: number;
  dominant: string | null;
  pm25Index: number | null;
  pm10Index: number | null;
}

/** A CPCB monitor's published 24-hour AQI (see shared/station-contract.ts). */
export interface OfficialAir {
  name: string;
  distanceKm: number;
  observedAt: number;
  aqi: number;
  dominant: string;
}

interface Located {
  name: string;
  distanceKm: number;
  observedAt: number;
}

export interface AqiReading {
  scale: AqiScale;
  scaleName: string;
  value: number;
  label: string;
  tone: Level['tone'];
  color: string;
  advice: string;
  /** 0–1 position on the scale, for gauges. */
  position: number;
  dominant: string | null;
  /** `official`: a CPCB monitor's published AQI; `station`: a measured hourly reading; `model`: CAMS estimate. */
  source: 'official' | 'station' | 'model';
  /** What the headline number averages, where the scale defines it (India). */
  basis: '24h' | 'hourly' | null;
  /** The latest hourly level, shown beside a 24-hour headline. */
  now?: { value: number; label: string; color: string; source: 'station' | 'model' };
  station?: Located;
}

function reading(scale: AqiScale, value: number, dominant: string | null, source: AqiReading['source'], basis: AqiReading['basis'], station?: Located): AqiReading {
  const band = bandFor(scale, value);
  return {
    scale,
    scaleName: AQI_SCALE_NAME[scale],
    value: Math.round(value),
    label: band.label,
    tone: band.tone,
    color: band.color,
    advice: band.advice,
    position: Math.min(1, value / SCALE_MAX[scale]),
    dominant,
    source,
    basis,
    ...(station ? { station: { name: station.name, distanceKm: station.distanceKm, observedAt: station.observedAt } } : {}),
  };
}

function withNow(r: AqiReading, hourly: { value: number; source: 'station' | 'model' } | null): AqiReading {
  if (!hourly) return r;
  const band = bandFor(r.scale, hourly.value);
  return { ...r, now: { value: Math.round(hourly.value), label: band.label, color: band.color, source: hourly.source } };
}

/** CPCB-style sub-index from a station's latest hourly PM readings. */
function stationIndiaHourly(station: StationAir): { value: number; dominant: string } | null {
  const subs: { value: number; dominant: string }[] = [];
  if (station.pm25Index !== null) subs.push({ value: indiaSubIndex('pm2_5', usIndexToConcentration('pm25', station.pm25Index)), dominant: 'PM2.5' });
  if (station.pm10Index !== null) subs.push({ value: indiaSubIndex('pm10', usIndexToConcentration('pm10', station.pm10Index)), dominant: 'PM10' });
  return subs.sort((a, b) => b.value - a.value)[0] ?? null;
}

/** CPCB-style sub-index from the model's latest hour of PM. */
function modelIndiaHourly(air: AirQuality | null, now: number): number | null {
  if (!air) return null;
  const { time, pm2_5, pm10 } = air.hourly;
  let index = -1;
  for (let i = 0; i < time.length; i++) if ((time[i] ?? Infinity) <= now) index = i;
  if (index < 0) return null;
  const values = [pm2_5[index] != null ? indiaSubIndex('pm2_5', pm2_5[index] as number) : null, pm10[index] != null ? indiaSubIndex('pm10', pm10[index] as number) : null];
  const valid = values.filter((v): v is number => v !== null);
  return valid.length ? Math.max(...valid) : null;
}

/**
 * Picks the most trustworthy number available, on the local scale.
 * India: the nearest CPCB monitor's official 24-hour AQI, then a measured
 * hourly reading, then the CAMS model's 24-hour estimate; the latest hour is
 * shown alongside a 24-hour headline because the two can differ a lot in
 * the evening. Elsewhere: a nearby station, then the model.
 */
export function resolveAqi(air: AirQuality | null, scale: AqiScale, now: number, station: StationAir | null, official: OfficialAir | null = null): AqiReading | null {
  if (scale === 'in') {
    const measured = station ? stationIndiaHourly(station) : null;
    const modelHour = modelIndiaHourly(air, now);
    const hourly = measured ? { value: measured.value, source: 'station' as const } : modelHour !== null ? { value: modelHour, source: 'model' as const } : null;
    if (official) return withNow(reading('in', official.aqi, official.dominant, 'official', '24h', official), hourly);
    if (measured && station) return reading('in', measured.value, measured.dominant, 'station', 'hourly', station);
    if (air) {
      const daily = indiaAqi(air, now);
      if (daily) return withNow(reading('in', daily.value, daily.dominant, 'model', '24h'), hourly);
    }
  }
  if (station && scale === 'us') return reading('us', station.usAqi, station.dominant, 'station', null, station);
  if (!air) return null;
  if (scale === 'eu' && air.europeanAqi !== null) return reading('eu', air.europeanAqi, null, 'model', null);
  if (air.usAqi !== null) return reading('us', air.usAqi, null, 'model', null);
  return null;
}
