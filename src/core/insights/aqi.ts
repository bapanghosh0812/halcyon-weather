import type { Dict } from '../../i18n/en.ts';
import { t } from '../../i18n/active.ts';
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

/** The scale's full name in the active language. */
export const aqiScaleName = (scale: AqiScale): string => t().aqi.scale[scale];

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

type BandId = keyof Dict['aqi']['in'] | keyof Dict['aqi']['eu'] | keyof Dict['aqi']['us'];

interface BandSpec {
  id: BandId;
  max: number;
  tone: Level['tone'];
  color: string;
}

interface Band extends Level {
  /** Stable name of the band, the same in every language. */
  id: BandId;
  max: number;
  color: string;
}

const BANDS: Record<AqiScale, BandSpec[]> = {
  in: [
    { id: 'good', max: 50, tone: 'calm', color: '#4fbf7f' },
    { id: 'satisfactory', max: 100, tone: 'calm', color: '#a3d65c' },
    { id: 'moderate', max: 200, tone: 'fair', color: '#f0d24a' },
    { id: 'poor', max: 300, tone: 'notable', color: '#f39a3c' },
    { id: 'veryPoor', max: 400, tone: 'high', color: '#e5534b' },
    { id: 'severe', max: Infinity, tone: 'severe', color: '#a8323a' },
  ],
  eu: [
    { id: 'good', max: 20, tone: 'calm', color: '#50c8be' },
    { id: 'fair', max: 40, tone: 'calm', color: '#58b48f' },
    { id: 'moderate', max: 60, tone: 'fair', color: '#e7cf4a' },
    { id: 'poor', max: 80, tone: 'notable', color: '#ef6b5d' },
    { id: 'veryPoor', max: 100, tone: 'high', color: '#b3315a' },
    { id: 'extremelyPoor', max: Infinity, tone: 'severe', color: '#7d2a7e' },
  ],
  us: [
    { id: 'good', max: 50, tone: 'calm', color: '#7fd1a0' },
    { id: 'moderate', max: 100, tone: 'fair', color: '#f0d26e' },
    { id: 'sensitive', max: 150, tone: 'notable', color: '#f5a65d' },
    { id: 'unhealthy', max: 200, tone: 'high', color: '#ef7470' },
    { id: 'veryUnhealthy', max: 300, tone: 'severe', color: '#b680d8' },
    { id: 'hazardous', max: Infinity, tone: 'severe', color: '#a2506a' },
  ],
};

/** A band's words in the active language: [label, advice]. */
function bandWords(scale: AqiScale, id: BandId): readonly [string, string] {
  const words = t().aqi[scale] as Record<string, readonly [string, string]>;
  return words[id] ?? ['', ''];
}

export const SCALE_MAX: Record<AqiScale, number> = { in: 500, eu: 120, us: 300 };

export function bandFor(scale: AqiScale, value: number): Band {
  const bands = BANDS[scale];
  const spec = bands.find((b) => value <= b.max) ?? (bands[bands.length - 1] as BandSpec);
  const [label, advice] = bandWords(scale, spec.id);
  return { ...spec, label, advice };
}

/** How far a reading sits through its band: 0 at the cleaner edge, 1 at the dirtier one. */
export function bandPosition(scale: AqiScale, value: number): number {
  const bands = BANDS[scale];
  const index = bands.findIndex((b) => value <= b.max);
  if (index === -1) return 1;
  const low = index === 0 ? 0 : (bands[index - 1] as BandSpec).max;
  const band = bands[index] as BandSpec;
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

const POLLUTANT_LABEL = { pm2_5: 'PM2.5', pm10: 'PM10', no2: 'NO₂', so2: 'SO₂', o3: 'O₃', co: 'CO' } as const;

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

/** The 2024 revision, which the US itself and the forecast use. */
const US_PM25_2024: [number, number, number, number][] = [
  [0, 9, 0, 50],
  [9.1, 35.4, 51, 100],
  [35.5, 55.4, 101, 150],
  [55.5, 125.4, 151, 200],
  [125.5, 225.4, 201, 300],
  [225.5, 325.4, 301, 500],
];

/** A station's index on today's US scale: its PM2.5 is re-read with the 2024 table, anything else stands. */
export function currentUsIndex(station: Pick<StationAir, 'usAqi' | 'dominant' | 'pm25Index' | 'pm10Index'>): number {
  if (station.pm25Index === null) return station.usAqi;
  const pm25 = usIndexToConcentration('pm25', station.pm25Index);
  const row = US_PM25_2024.find(([, high]) => pm25 <= high);
  const index = row ? row[2] + ((Math.max(pm25, row[0]) - row[0]) / (row[1] - row[0])) * (row[3] - row[2]) : 500;
  const other = /pm2?5/i.test((station.dominant ?? 'pm25').replace('.', '')) ? (station.pm10Index ?? 0) : station.usAqi;
  return Math.round(Math.max(index, other));
}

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
  /** Stable band name, the same in every language. */
  band: BandId;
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
    scaleName: aqiScaleName(scale),
    value: Math.round(value),
    band: band.id,
    label: band.label,
    tone: band.tone,
    color: band.color,
    advice: band.advice,
    position: Math.min(1, value / SCALE_MAX[scale]),
    dominant: dominant === 'Ozone' ? 'O₃' : dominant,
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

/** Saved readings (offline, or the first moment of a launch) stop counting as the air of now after this many hours. */
const HOURLY_GOOD_FOR = 5;
const DAILY_GOOD_FOR = 14;
const within = <T extends { observedAt: number }>(reading: T | null, hours: number, now: number): T | null => (reading && now - reading.observedAt <= hours * 3600 ? reading : null);

/**
 * Picks the most trustworthy number available, on the local scale.
 * India: the nearest CPCB monitor's official 24-hour AQI, then a measured
 * hourly reading, then the CAMS model's 24-hour estimate; the latest hour is
 * shown alongside a 24-hour headline because the two can differ a lot in
 * the evening. Elsewhere: a nearby station, then the model.
 */
export function resolveAqi(air: AirQuality | null, scale: AqiScale, now: number, anyStation: StationAir | null, anyOfficial: OfficialAir | null = null): AqiReading | null {
  const station = within(anyStation, HOURLY_GOOD_FOR, now);
  const official = within(anyOfficial, DAILY_GOOD_FOR, now);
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
  if (station && scale === 'us') return reading('us', currentUsIndex(station), station.dominant, 'station', null, station);
  if (!air) return null;
  if (scale === 'eu' && air.europeanAqi !== null) return reading('eu', air.europeanAqi, null, 'model', null);
  if (air.usAqi !== null) return reading('us', air.usAqi, null, 'model', null);
  return null;
}
