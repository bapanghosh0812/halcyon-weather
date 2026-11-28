import type { OfficialAir } from '../../shared/station-contract.ts';
import { jsonStore } from './blobs.ts';

/**
 * India's official air-quality network: the Central Pollution Control Board's
 * real-time dataset on data.gov.in. Each record is one pollutant at one
 * station, carrying the 24-hour average sub-index CPCB uses for its AQI.
 */
const RESOURCE = 'https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69';
const PAGE_SIZE = 1000;
const MAX_PAGES = 10;
// Only the columns Halcyon uses: about a third of the full rows' size.
const FIELDS = 'station,last_update,latitude,longitude,pollutant_id,avg_value';
const MAX_KM = 25;
const MAX_AGE_S = 3 * 3600;
const MEMORY_FRESH_MS = 15 * 60_000;
/** The scheduled refresh rewrites the shared copy every 15 minutes. */
const SHARED_FRESH_MS = 40 * 60_000;
const USABLE_MS = 3 * 3600_000;
const CACHE_KEY = 'cpcb-stations';

const POLLUTANT_LABEL: Record<string, string> = {
  'PM2.5': 'PM2.5',
  PM10: 'PM10',
  NO2: 'NO₂',
  SO2: 'SO₂',
  OZONE: 'Ozone',
  CO: 'CO',
  NH3: 'NH₃',
};

export interface CpcbStation {
  name: string;
  latitude: number;
  longitude: number;
  updatedAt: number;
  aqi: number;
  dominant: string;
}

interface Snapshot {
  fetchedAt: number;
  stations: CpcbStation[];
}

/** "28-11-2026 18:00:00" in India Standard Time → Unix seconds. */
export function parseIst(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const m = /^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [d, mo, y, h, mi, s] = m.slice(1).map(Number) as [number, number, number, number, number, number];
  return Date.UTC(y, mo - 1, d, h, mi, s) / 1000 - 19_800;
}

const toNumber = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** "Womens College_City Center, Durgapur - WBPCB" → "Womens College, City Center, Durgapur (WBPCB)". */
export function stationLabel(raw: string): string {
  return raw
    .replace(/_/g, ', ')
    .replace(/\s+-\s+([A-Za-z]+)$/, ' ($1)')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

/**
 * Groups pollutant rows into stations and applies the CPCB rule: the AQI is
 * the highest sub-index, reported only when at least three pollutants are
 * available and one of them is PM2.5 or PM10.
 */
export function stationsFromRecords(records: unknown[]): CpcbStation[] {
  const byStation = new Map<string, { lat: number; lon: number; updatedAt: number; subs: Map<string, number> }>();
  for (const raw of records) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const name = typeof r.station === 'string' ? r.station : null;
    const pollutant = typeof r.pollutant_id === 'string' ? r.pollutant_id.toUpperCase() : null;
    const lat = toNumber(r.latitude);
    const lon = toNumber(r.longitude);
    const updatedAt = parseIst(r.last_update);
    const avg = toNumber(r.avg_value ?? r.pollutant_avg);
    if (!name || !pollutant || !(pollutant in POLLUTANT_LABEL) || lat === null || lon === null || updatedAt === null || avg === null || avg < 0) continue;
    const entry = byStation.get(name) ?? { lat, lon, updatedAt, subs: new Map<string, number>() };
    entry.updatedAt = Math.max(entry.updatedAt, updatedAt);
    entry.subs.set(pollutant, avg);
    byStation.set(name, entry);
  }

  const stations: CpcbStation[] = [];
  for (const [name, entry] of byStation) {
    if (entry.subs.size < 3 || !(entry.subs.has('PM2.5') || entry.subs.has('PM10'))) continue;
    let aqi = -1;
    let dominant = 'PM2.5';
    for (const [pollutant, value] of entry.subs) {
      if (value > aqi) {
        aqi = value;
        dominant = POLLUTANT_LABEL[pollutant] ?? pollutant;
      }
    }
    stations.push({ name: stationLabel(name), latitude: entry.lat, longitude: entry.lon, updatedAt: entry.updatedAt, aqi: Math.round(aqi), dominant });
  }
  return stations;
}

async function getJson(url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json', 'user-agent': 'Halcyon-Weather/1.0' } });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

type Page = { records?: unknown; total?: unknown } | null;

const pageUrl = (apiKey: string, page: number) =>
  `${RESOURCE}?api-key=${encodeURIComponent(apiKey)}&format=json&fields=${FIELDS}&limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}`;

/**
 * Downloads every station in the network (about 4,000 rows). The first page
 * reports the total; the remaining pages are fetched in parallel, so the
 * whole download takes about as long as two requests.
 */
export async function fetchCpcbStations(apiKey: string): Promise<CpcbStation[] | null> {
  const first = (await getJson(pageUrl(apiKey, 0), 15_000)) as Page;
  if (!first || !Array.isArray(first.records)) return null;
  const total = toNumber(first.total) ?? first.records.length;
  const pages = Math.min(MAX_PAGES, Math.ceil(total / PAGE_SIZE));
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => getJson(pageUrl(apiKey, i + 1), 15_000) as Promise<Page>));
  const records = [first, ...rest].flatMap((page) => (page && Array.isArray(page.records) ? page.records : []));
  return stationsFromRecords(records);
}

let memoryCache: Snapshot | null = null;
let inflight: Promise<CpcbStation[] | null> | null = null;

async function download(apiKey: string, shared: Snapshot | null): Promise<CpcbStation[] | null> {
  const live = await fetchCpcbStations(apiKey);
  if (live && live.length) {
    memoryCache = { fetchedAt: Date.now(), stations: live };
    await jsonStore('halcyon-cache')
      .set(CACHE_KEY, memoryCache)
      .catch(() => undefined);
    return live;
  }
  const now = Date.now();
  const fallback = [memoryCache, shared].find((s): s is Snapshot => !!s && now - s.fetchedAt < USABLE_MS);
  return fallback?.stations ?? null;
}

/**
 * The network snapshot. A scheduled job (cpcb-refresh) downloads it every
 * 15 minutes into shared storage, so requests normally just read that copy;
 * they download it themselves only when it is missing or stale, and
 * concurrent requests in one instance share a single download.
 */
export async function cpcbStations(apiKey: string, { refresh = false } = {}): Promise<CpcbStation[] | null> {
  const now = Date.now();
  if (!refresh && memoryCache && now - memoryCache.fetchedAt < MEMORY_FRESH_MS) return memoryCache.stations;

  let shared: Snapshot | null;
  try {
    shared = await jsonStore('halcyon-cache').get<Snapshot>(CACHE_KEY);
  } catch {
    shared = null;
  }
  if (!refresh && shared && Array.isArray(shared.stations) && now - shared.fetchedAt < SHARED_FRESH_MS) {
    memoryCache = shared;
    return shared.stations;
  }

  inflight ??= download(apiKey, shared).finally(() => {
    inflight = null;
  });
  return inflight;
}

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Closest official monitor within 25 km that reported in the last three hours. */
export function nearestCpcb(lat: number, lon: number, stations: CpcbStation[] | null, now = Date.now() / 1000): OfficialAir | null {
  if (!stations) return null;
  let best: OfficialAir | null = null;
  for (const s of stations) {
    // Too old, or stamped in the future by a station clock that is off.
    if (now - s.updatedAt > MAX_AGE_S || s.updatedAt - now > 3600) continue;
    const d = distanceKm(lat, lon, s.latitude, s.longitude);
    if (d > MAX_KM || (best && d >= best.distanceKm)) continue;
    best = { name: s.name, distanceKm: Math.round(d * 10) / 10, observedAt: s.updatedAt, aqi: s.aqi, dominant: s.dominant };
  }
  return best;
}

/** Runs a lookup with a time budget, so a slow upstream never delays a page. */
export async function withBudget<T>(work: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  try {
    return await Promise.race([work.catch(() => null), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
