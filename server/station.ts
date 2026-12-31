import type { StationAirReading, StationResponse, StationWeather, WeatherStationInfo } from '../shared/station-contract.ts';
import { cpcbForLocalDev, cpcbNeedsRefresh, describeCpcb, nearbyCpcb, nearestCpcb, readCpcb, refreshCpcb, withBudget } from './cpcb.ts';
import { GatewayError, errorResponse, json } from './errors.ts';
import type { Env } from './guard.ts';
import { recordServerError } from './usage.ts';
import { describeSachet, inIndia, inUnitedStates, nwsWarnings, readSachetIndex, refreshSachet, refreshSachetForVisitor, sachetNeedsRefresh, warningsAt } from './warnings.ts';

const METAR_URL = 'https://aviationweather.gov/api/data/metar';
const WAQI_URL = 'https://api.waqi.info';
const MAX_WEATHER_KM = 30;
const MAX_WEATHER_AGE_S = 100 * 60;
const MAX_AIR_KM = 25;
const MAX_AIR_AGE_S = 3 * 3600;
/** The other lookups are ready in a second or two; a slow WAQI must not hold them back. */
const AIR_BUDGET_MS = 6000;

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** GET a JSON document; null when the service fails, answers with an error or takes longer than `timeoutMs`. */
export async function getJson(url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json', 'user-agent': 'Halcyon-Weather/1.0' } });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

interface MetarJson {
  icaoId?: unknown;
  name?: unknown;
  lat?: unknown;
  lon?: unknown;
  elev?: unknown;
  obsTime?: unknown;
  temp?: unknown;
  dewp?: unknown;
  wdir?: unknown;
  wspd?: unknown;
  wgst?: unknown;
  visib?: unknown;
  altim?: unknown;
  wxString?: unknown;
}

export interface MetarReports {
  /** False when the airport weather service could not be reached. */
  ok: boolean;
  /** The closest report recent enough to correct the forecast with. */
  live: StationWeather | null;
  /** The closest station that reported in the last 12 hours, with its latest report time. */
  latest: WeatherStationInfo | null;
}

/** Latest report from the nearest airport weather station (METAR), if recent and close. */
export async function nearestMetar(lat: number, lon: number, now = Date.now() / 1000): Promise<StationWeather | null> {
  return (await metarReports(lat, lon, now)).live;
}

/**
 * The nearest airport weather station's reports. Many airports only report by
 * day, so besides the live report this also names the closest station and
 * when it last reported, which the app shows when there is no live report.
 */
export async function metarReports(lat: number, lon: number, now = Date.now() / 1000): Promise<MetarReports> {
  const d = 0.35;
  const bbox = [lat - d, lon - d, lat + d, lon + d].map((v) => v.toFixed(3)).join(',');
  const data = await getJson(`${METAR_URL}?bbox=${bbox}&format=json&hours=12`, 8000);
  if (!Array.isArray(data)) return { ok: false, live: null, latest: null };

  let best: StationWeather | null = null;
  let latest: WeatherStationInfo | null = null;
  for (const raw of data as (MetarJson | null)[]) {
    if (!raw || typeof raw !== 'object') continue;
    const sLat = num(raw.lat);
    const sLon = num(raw.lon);
    const temp = num(raw.temp);
    const obsTime = num(raw.obsTime);
    if (sLat === null || sLon === null || temp === null || obsTime === null || typeof raw.icaoId !== 'string') continue;
    const distance = distanceKm(lat, lon, sLat, sLon);
    if (distance > MAX_WEATHER_KM || now - obsTime > 12 * 3600 || obsTime > now + 600) continue;
    const name = (typeof raw.name === 'string' ? raw.name.split(',')[0]?.trim() || raw.icaoId : raw.icaoId).slice(0, 80);
    const rounded = Math.round(distance * 10) / 10;
    if (!latest || rounded < latest.distanceKm - 0.01 || (Math.abs(rounded - latest.distanceKm) <= 0.01 && obsTime > latest.observedAt)) {
      latest = { id: raw.icaoId.slice(0, 8), name, distanceKm: rounded, observedAt: obsTime };
    }
    if (now - obsTime > MAX_WEATHER_AGE_S) continue;
    // Prefer the closest station, then its newest report.
    if (best && (distance > best.distanceKm + 0.01 || (Math.abs(distance - best.distanceKm) <= 0.01 && obsTime <= best.observedAt))) continue;

    const visibMiles = typeof raw.visib === 'string' && raw.visib.startsWith('10') ? 10 : num(raw.visib);
    const knots = (v: unknown) => {
      const n = num(v);
      return n === null ? null : Math.round(n * 1.852 * 10) / 10;
    };
    const elevation = num(raw.elev);
    best = {
      id: raw.icaoId.slice(0, 8),
      name,
      distanceKm: Math.round(distance * 10) / 10,
      observedAt: obsTime,
      // The app leaves out a station far above or below the place, where the air is another one.
      ...(elevation !== null && elevation >= -500 && elevation <= 9000 ? { elevation } : {}),
      temperature: temp,
      dewPoint: num(raw.dewp),
      windSpeed: knots(raw.wspd),
      windDirection: num(raw.wdir),
      windGusts: knots(raw.wgst),
      visibility: visibMiles === null ? null : Math.round(visibMiles * 1609.344),
      pressure: num(raw.altim),
      ...(typeof raw.wxString === 'string' && raw.wxString ? { conditions: raw.wxString.slice(0, 40) } : {}),
    };
  }
  return { ok: true, live: best, latest };
}

interface WaqiFeedJson {
  status?: unknown;
  data?: {
    aqi?: unknown;
    dominentpol?: unknown;
    city?: { geo?: unknown; name?: unknown };
    iaqi?: Record<string, { v?: unknown } | undefined>;
    time?: { iso?: unknown };
  };
}

interface WaqiBoundsJson {
  status?: unknown;
  data?: { lat?: unknown; lon?: unknown; uid?: unknown; aqi?: unknown; station?: { time?: unknown } }[];
}

function readFeed(json: unknown, lat: number, lon: number, now: number): StationAirReading | null {
  const data = json as WaqiFeedJson | null;
  if (!data || data.status !== 'ok' || !data.data) return null;
  const d = data.data;
  const aqi = num(d.aqi);
  const geo = Array.isArray(d.city?.geo) ? d.city.geo : null;
  const sLat = num(geo?.[0]);
  const sLon = num(geo?.[1]);
  const observedAt = typeof d.time?.iso === 'string' ? Date.parse(d.time.iso) / 1000 : Number.NaN;
  if (aqi === null || sLat === null || sLon === null || !Number.isFinite(observedAt)) return null;
  const distance = distanceKm(lat, lon, sLat, sLon);
  if (distance > MAX_AIR_KM || now - observedAt > MAX_AIR_AGE_S) return null;
  const index = (key: string) => num(d.iaqi?.[key]?.v);
  return {
    name: (typeof d.city?.name === 'string' ? d.city.name : 'Monitoring station').slice(0, 120),
    distanceKm: Math.round(distance * 10) / 10,
    observedAt,
    usAqi: aqi,
    dominant: typeof d.dominentpol === 'string' ? d.dominentpol.slice(0, 12) : null,
    pm25Index: index('pm25'),
    pm10Index: index('pm10'),
  };
}

export interface WaqiReport {
  /** False when the service did not answer, so "no reading" is not taken for "no station". */
  ok: boolean;
  reading: StationAirReading | null;
}

/** The nearest monitoring station's current reading, or null. */
export async function nearestWaqi(lat: number, lon: number, token: string, now = Date.now() / 1000): Promise<StationAirReading | null> {
  return (await waqiReport(lat, lon, token, now)).reading;
}

/**
 * Nearest monitoring station with a current reading (World Air Quality Index
 * project, which relays official networks such as CPCB in India). Monitors
 * often pause for hours, so every station within 25 km is considered and the
 * closest one that reported in the last three hours wins.
 */
export async function waqiReport(lat: number, lon: number, token: string, now = Date.now() / 1000): Promise<WaqiReport> {
  const key = encodeURIComponent(token);
  const d = 0.25;
  const box = [lat - d, lon - d, lat + d, lon + d].map((v) => v.toFixed(3)).join(',');
  const bounds = (await getJson(`${WAQI_URL}/v2/map/bounds?latlng=${box}&networks=all&token=${key}`, 8000)) as WaqiBoundsJson | null;

  const candidates =
    bounds?.status === 'ok' && Array.isArray(bounds.data)
      ? bounds.data
          .map((s) => {
            const sLat = num(s.lat);
            const sLon = num(s.lon);
            const uid = num(s.uid);
            const at = typeof s.station?.time === 'string' ? Date.parse(s.station.time) / 1000 : Number.NaN;
            const live = typeof s.aqi === 'number' || (typeof s.aqi === 'string' && /^\d+$/.test(s.aqi));
            if (sLat === null || sLon === null || uid === null || !live || !(now - at <= MAX_AIR_AGE_S)) return null;
            return { uid, distance: distanceKm(lat, lon, sLat, sLon) };
          })
          .filter((s): s is { uid: number; distance: number } => s !== null && s.distance <= MAX_AIR_KM)
          .sort((a, b) => a.distance - b.distance)
      : [];

  // The two closest at the same time; the closer one wins when both have a reading.
  const feeds = await Promise.all(candidates.slice(0, 2).map((station) => getJson(`${WAQI_URL}/feed/@${station.uid}/?token=${key}`, 8000)));
  for (const feed of feeds) {
    const reading = readFeed(feed, lat, lon, now);
    if (reading) return { ok: true, reading };
  }
  // Fallback: the service's own nearest-station lookup.
  const nearest = await getJson(`${WAQI_URL}/feed/geo:${lat.toFixed(3)};${lon.toFixed(3)}/?token=${key}`, 8000);
  const reading = readFeed(nearest, lat, lon, now);
  return { ok: reading !== null || (bounds !== null && nearest !== null && !feeds.includes(null)), reading };
}

export interface StationDeps {
  env: Env;
  /** Keeps a background refresh running after the response (the platform's waitUntil). */
  waitUntil?: (promise: Promise<unknown>) => void;
}

/** HTTP header values must be plain ASCII. */
const headerSafe = (value: string) => value.replace(/[^ -~]/g, '?').slice(0, 400);

export async function handleStationRequest(request: Request, { env, waitUntil }: StationDeps): Promise<Response> {
  try {
    if (request.method !== 'GET') throw new GatewayError(405, 'method_not_allowed', 'Use GET.');
    const url = new URL(request.url);
    const lat = Number(url.searchParams.get('lat') || Number.NaN);
    const lon = Number(url.searchParams.get('lon') || Number.NaN);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      throw new GatewayError(400, 'bad_request', 'Provide valid lat and lon.');
    }
    const rLat = Math.round(lat * 100) / 100;
    const rLon = Math.round(lon * 100) / 100;
    const token = env.WAQI_TOKEN?.trim();
    const cpcbKey = env.CPCB_API_KEY?.trim();
    const localDev = env.HALCYON_LOCAL_DEV === 'true';
    // Production reads the snapshot the scheduled job keeps fresh (alongside the other lookups, with time
    // for a cold start); local development downloads directly.
    const india = inIndia(rLat, rLon);
    const unitedStates = inUnitedStates(rLat, rLon);
    const relay = { relayUrl: env.CPCB_RELAY_URL, relayKey: cpcbKey };
    const [cpcbState, metar, air, devStations, sachet, nws] = await Promise.all([
      cpcbKey && !localDev ? withBudget(readCpcb(), 6000) : Promise.resolve(null),
      metarReports(rLat, rLon),
      token ? withBudget(waqiReport(rLat, rLon, token), AIR_BUDGET_MS) : Promise.resolve(null),
      cpcbKey && localDev ? cpcbForLocalDev(cpcbKey) : Promise.resolve(null),
      // Official warnings: India's index is kept by a scheduled job (built on the spot in local development).
      india ? withBudget(readSachetIndex().then((index) => (!localDev || (index && !sachetNeedsRefresh(index)) ? index : refreshSachet(relay))), localDev ? 25_000 : 4000) : Promise.resolve(null),
      unitedStates ? withBudget(nwsWarnings(rLat, rLon), 5000) : Promise.resolve(null),
    ]);
    // The scheduled job normally keeps the snapshot fresh; if it is old or missing, this request starts a refresh.
    if (cpcbKey && !localDev && waitUntil && cpcbNeedsRefresh(cpcbState)) {
      waitUntil(refreshCpcb(cpcbKey, { relayUrl: env.CPCB_RELAY_URL }).catch(() => undefined));
    }
    if (india && !localDev && waitUntil && sachetNeedsRefresh(sachet)) {
      const refresh = refreshSachetForVisitor(relay);
      if (refresh) waitUntil(refresh.catch(() => undefined));
    }
    const stations = cpcbState?.snapshot?.stations ?? devStations;
    const official = nearestCpcb(rLat, rLon, stations);
    const weather = metar.live;
    const warnings = [...warningsAt(sachet, rLat, rLon, Date.now() / 1000), ...(nws ?? [])];
    const body: StationResponse = {
      weather,
      air: air?.reading ?? null,
      official,
      nearestWeather: weather ? null : metar.latest,
      warnings,
      // Every official monitor around, worst air first, for screens that list them.
      ...(url.searchParams.get('monitors') === '1' ? { monitors: nearbyCpcb(rLat, rLon, stations) } : {}),
    };
    // An answer with a lookup missing (a service unreachable or slow, no snapshot yet) is kept only briefly, so the
    // next visitor gets the full one, and "no official warnings" is never cached because nobody could be asked.
    const partial =
      !metar.ok || (Boolean(cpcbKey) && !localDev && !cpcbState?.snapshot) || (Boolean(token) && !air?.ok) || (india && !sachet) || (unitedStates && nws === null);
    return json(200, body, {
      'cache-control': partial ? 'public, max-age=60' : 'public, max-age=300',
      'cdn-cache-control': partial ? 'public, s-maxage=60' : 'public, s-maxage=600, stale-while-revalidate=600',
      'x-halcyon-cpcb': headerSafe(localDev ? `local: ${devStations ? `${devStations.length} stations` : 'unavailable'}` : describeCpcb(Boolean(cpcbKey), cpcbState)),
      ...(india ? { 'x-halcyon-warnings': headerSafe(describeSachet(sachet)) } : {}),
    });
  } catch (error) {
    if (error instanceof GatewayError) return errorResponse(error);
    await recordServerError('station', error);
    return errorResponse(new GatewayError(502, 'upstream_error', 'Station data is unavailable right now.'));
  }
}
