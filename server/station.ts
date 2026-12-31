import type { StationAirReading, StationResponse, StationWeather, WeatherStationInfo } from '../shared/station-contract.ts';
import { cpcbForLocalDev, cpcbNeedsRefresh, describeCpcb, nearbyCpcb, nearestCpcb, readCpcb, refreshCpcb } from './cpcb.ts';
import { GatewayError, errorResponse, json } from './errors.ts';
import type { Env } from './guard.ts';
import { cached, within, type Ready } from './lookup.ts';
import { isYoung, readMetarSnapshot, refreshMetarForVisitor, reportsInBox } from './metar.ts';
import { swicWarnings } from './swic.ts';
import { recordServerError } from './usage.ts';
import { describeSachet, inIndia, inUnitedStates, nwsWarnings, readSachetIndex, refreshSachet, refreshSachetForVisitor, sachetNeedsRefresh, warningsAt } from './warnings.ts';

const METAR_URL = 'https://aviationweather.gov/api/data/metar';
const WAQI_URL = 'https://api.waqi.info';
const MAX_WEATHER_KM = 30;
const MAX_WEATHER_AGE_S = 100 * 60;
const MAX_AIR_KM = 25;
const MAX_AIR_AGE_S = 3 * 3600;
/**
 * How long a visitor waits. What is not ready by then finishes behind the
 * answer, which says it is incomplete, and the app asks once more.
 */
const BUDGET_MS = 2300;
/** WAQI is the slowest and the air has other sources, so it gets less. */
const AIR_BUDGET_MS = 1400;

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
  const snapshot = await readMetarSnapshot(now * 1000);
  // Longitude narrows with latitude: the box always reaches 30 km to each side.
  const dLon = d / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  let data: unknown = snapshot ? reportsInBox(snapshot, lat - d, lon - dLon, lat + d, lon + dLon) : null;
  // No airport here: there may be one that closed before the table began, and people want to know when it last reported.
  if (!snapshot || (Array.isArray(data) && data.length === 0 && isYoung(snapshot, now * 1000))) {
    const asked = await getJson(`${METAR_URL}?bbox=${[lat - d, lon - dLon, lat + d, lon + dLon].map((v) => v.toFixed(3)).join(',')}&format=json&hours=12`, 8000);
    data = Array.isArray(asked) || !snapshot ? asked : data;
  }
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
    // Production reads the snapshots the scheduled jobs keep fresh; local development downloads directly.
    const india = inIndia(rLat, rLon);
    const unitedStates = inUnitedStates(rLat, rLon);
    // Warnings from the rest of the world are only sent to apps that know their source ("all=1").
    const world = url.searchParams.get('all') === '1';
    const relay = { relayUrl: env.CPCB_RELAY_URL, relayKey: cpcbKey };
    const spot = `${rLat},${rLon}`;
    const soon = <T>(work: Promise<T | null> | null, ms = BUDGET_MS): Promise<Ready<T>> => (work ? within(work, ms, waitUntil) : Promise.resolve({ done: true, value: null }));
    // Without the job's copy, or while that is young, the airport service may be asked, which is slow: its answer is kept for the follow-up request.
    const airports = async () => {
      const table = await readMetarSnapshot();
      if (table && !isYoung(table, Date.now())) return metarReports(rLat, rLon);
      const fetched = await cached(`metar/${spot}`, 300, async () => {
        const reports = await metarReports(rLat, rLon);
        return reports.ok ? reports : null;
      });
      return fetched ?? { ok: false, live: null, latest: null };
    };
    const [cpcb, metar, air, devStations, sachetReady, nws, abroad] = await Promise.all([
      soon(cpcbKey && !localDev ? readCpcb() : null),
      soon<MetarReports>(airports()),
      soon(token ? cached(`waqi/${spot}`, 300, async () => waqiReport(rLat, rLon, token).then((r) => (r.ok ? r : null))) : null, AIR_BUDGET_MS),
      cpcbKey && localDev ? cpcbForLocalDev(cpcbKey) : Promise.resolve(null),
      // Official warnings: India's index is kept by a scheduled job (built on the spot in local development).
      soon(india ? readSachetIndex().then((index) => (!localDev || (index && !sachetNeedsRefresh(index)) ? index : refreshSachet(relay))) : null, localDev ? 25_000 : BUDGET_MS),
      soon(unitedStates ? cached(`nws/${spot}`, 300, () => nwsWarnings(rLat, rLon)) : null),
      soon(world ? cached(`swic/${spot}`, 600, () => swicWarnings(rLat, rLon)) : null),
    ]);
    const cpcbState = cpcb.value;
    const sachet = sachetReady.value;
    // The scheduled jobs normally keep the copies fresh; if one is old or missing, this request starts a refresh.
    if (waitUntil && !localDev) {
      if (cpcbKey && cpcbNeedsRefresh(cpcbState)) waitUntil(refreshCpcb(cpcbKey, { relayUrl: env.CPCB_RELAY_URL }).catch(() => undefined));
      const sachetRefresh = india && sachetNeedsRefresh(sachet) ? refreshSachetForVisitor(relay) : null;
      if (sachetRefresh) waitUntil(sachetRefresh.catch(() => undefined));
    }
    // Also in local development, which has no scheduled job and would otherwise never have the world's reports.
    if ((waitUntil || localDev) && !(await readMetarSnapshot())) {
      const refresh = refreshMetarForVisitor();
      if (refresh) waitUntil?.(refresh);
    }
    const stations = cpcbState?.snapshot?.stations ?? devStations;
    const official = nearestCpcb(rLat, rLon, stations);
    const weather = metar.value?.live ?? null;
    const nowSec = Date.now() / 1000;
    const warnings = [...warningsAt(sachet, rLat, rLon, nowSec), ...[...(nws.value ?? []), ...(abroad.value ?? [])].filter((w) => w.expires > nowSec)].slice(0, 40);
    const incomplete = [cpcb, metar, air, sachetReady, nws, abroad].some((lookup) => !lookup.done);
    const body: StationResponse = {
      weather,
      air: air.value?.reading ?? null,
      official,
      nearestWeather: weather ? null : (metar.value?.latest ?? null),
      warnings,
      // Every official monitor around, worst air first, for screens that list them.
      ...(url.searchParams.get('monitors') === '1' ? { monitors: nearbyCpcb(rLat, rLon, stations) } : {}),
      ...(incomplete ? { incomplete } : {}),
    };
    // An answer with a lookup missing (a service unreachable, no snapshot yet) is kept only briefly, so the
    // next visitor gets the full one, and "no official warnings" is never cached because nobody could be asked.
    const partial =
      !metar.value?.ok || (Boolean(cpcbKey) && !localDev && !cpcbState?.snapshot) || (Boolean(token) && !air.value) || (india && !sachet) || (unitedStates && nws.value === null) || (world && abroad.value === null);
    return json(200, body, {
      // An incomplete answer is not kept at all: the app asks again in a few seconds.
      ...(incomplete
        ? { 'cache-control': 'no-store' }
        : {
            'cache-control': partial ? 'public, max-age=60' : 'public, max-age=300',
            'cdn-cache-control': partial ? 'public, s-maxage=60' : 'public, s-maxage=600, stale-while-revalidate=600',
          }),
      'x-halcyon-cpcb': headerSafe(localDev ? `local: ${devStations ? `${devStations.length} stations` : 'unavailable'}` : describeCpcb(Boolean(cpcbKey), cpcbState)),
      ...(india ? { 'x-halcyon-warnings': headerSafe(describeSachet(sachet)) } : {}),
    });
  } catch (error) {
    if (error instanceof GatewayError) return errorResponse(error);
    await recordServerError('station', error);
    return errorResponse(new GatewayError(502, 'upstream_error', 'Station data is unavailable right now.'));
  }
}
