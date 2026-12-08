import type { RainKind, RainLabel, RainReport, RainResponse } from '../shared/rain-contract.ts';
import { GatewayError, errorResponse, json } from './errors.ts';
import { distanceKm, getJson, num } from './station.ts';
import { recordServerError } from './usage.ts';
import { isPageLang, type Lang } from '../shared/langs.ts';

const METAR_URL = 'https://aviationweather.gov/api/data/metar';
/** Reports older than this are not "now" any more (most airports report hourly, some every half hour). */
const MAX_AGE_S = 100 * 60;
const MAX_REPORTS = 40;
const MAX_LABELS = 30;
/** Half the side of the square the map shows, plus a margin for labels at its edges. */
const LABEL_REACH_KM = 135;

export interface Weather {
  kind: RainKind;
  intensity: RainReport['intensity'];
  nearby: boolean;
}

const SEVERITY: Record<RainKind, number> = { thunder: 6, hail: 5, snow: 4, rain: 3, showers: 2, drizzle: 1, dry: 0 };

/**
 * Reads a METAR present-weather string ("-RA BR", "+TSRA", "VCSH", "-SHSN")
 * into the kind of precipitation, how heavy it is and whether it is over the
 * station or only in its vicinity. The most severe group wins.
 */
export function readWeather(code: unknown): Weather {
  let best: Weather = { kind: 'dry', intensity: null, nearby: false };
  if (typeof code !== 'string') return best;
  for (const raw of code.toUpperCase().split(/\s+/)) {
    if (!raw) continue;
    let group = raw;
    let intensity: Weather['intensity'] = 'moderate';
    if (group.startsWith('+')) {
      intensity = 'heavy';
      group = group.slice(1);
    } else if (group.startsWith('-')) {
      intensity = 'light';
      group = group.slice(1);
    }
    const nearby = group.startsWith('VC');
    if (nearby) group = group.slice(2);

    let kind: RainKind | null = null;
    if (group.includes('TS')) kind = 'thunder';
    else if (/GR|GS/.test(group)) kind = 'hail';
    else if (/SN|SG|PL/.test(group)) kind = 'snow';
    else if (group.includes('SH')) kind = 'showers';
    else if (/RA|UP/.test(group)) kind = 'rain';
    else if (group.includes('DZ')) kind = 'drizzle';
    if (!kind) continue;

    // A thunderstorm with no rain at the station, or weather only in the vicinity, has no intensity.
    const wet = /RA|SN|DZ|GR|GS|SG|PL|UP/.test(group);
    const candidate: Weather = { kind, intensity: nearby || (kind === 'thunder' && !wet) ? null : intensity, nearby };
    const stronger = SEVERITY[kind] > SEVERITY[best.kind];
    // At equal severity, weather over the station beats weather in its vicinity.
    const closer = SEVERITY[kind] === SEVERITY[best.kind] && best.nearby && !nearby;
    if (stronger || closer) best = candidate;
  }
  return best;
}

interface MetarJson {
  icaoId?: unknown;
  name?: unknown;
  lat?: unknown;
  lon?: unknown;
  obsTime?: unknown;
  wxString?: unknown;
}

/** The newest report from each airport within reach, nearest first. */
export function readReports(data: unknown, lat: number, lon: number, now: number): RainReport[] {
  if (!Array.isArray(data)) return [];
  const byStation = new Map<string, { report: RainReport; distance: number }>();
  for (const raw of data as (MetarJson | null)[]) {
    if (!raw || typeof raw !== 'object') continue;
    const sLat = num(raw.lat);
    const sLon = num(raw.lon);
    const observedAt = num(raw.obsTime);
    if (sLat === null || sLon === null || observedAt === null || typeof raw.icaoId !== 'string' || !raw.icaoId) continue;
    if (now - observedAt > MAX_AGE_S || observedAt > now + 600) continue;
    const id = raw.icaoId.slice(0, 8);
    const previous = byStation.get(id);
    if (previous && previous.report.observedAt >= observedAt) continue;
    const code = typeof raw.wxString === 'string' ? raw.wxString.trim().slice(0, 40) : '';
    const name = (typeof raw.name === 'string' ? raw.name.split(',')[0]?.trim() || id : id).slice(0, 80);
    byStation.set(id, {
      report: {
        id,
        name,
        latitude: Math.round(sLat * 1000) / 1000,
        longitude: Math.round(sLon * 1000) / 1000,
        observedAt,
        ...readWeather(code),
        ...(code ? { code } : {}),
      },
      distance: distanceKm(lat, lon, sLat, sLon),
    });
  }
  return [...byStation.values()]
    .sort((a, b) => a.distance - b.distance)
    .slice(0, MAX_REPORTS)
    .map((entry) => entry.report);
}

export interface LabelPlace {
  name: string;
  latitude: number;
  longitude: number;
  population: number;
}

/** The biggest towns inside the map's square, for labels. */
export function nearbyLabels(lat: number, lon: number, places: readonly LabelPlace[], nameOf: (place: LabelPlace) => string = (p) => p.name): RainLabel[] {
  const kmPerLon = 111.32 * Math.cos((lat * Math.PI) / 180);
  return places
    .filter((p) => Math.abs(p.latitude - lat) * 110.57 <= LABEL_REACH_KM && Math.abs(p.longitude - lon) * kmPerLon <= LABEL_REACH_KM)
    .sort((a, b) => b.population - a.population)
    .slice(0, MAX_LABELS)
    .map((p) => ({ name: nameOf(p).slice(0, 80), latitude: p.latitude, longitude: p.longitude, population: Math.max(0, Math.round(p.population)) }));
}

export interface LabelSource {
  places: readonly LabelPlace[];
  nameOf(place: LabelPlace, lang: Lang): string;
}

let labelSource: LabelSource | null = null;

/** The places that label the rain map: the full city catalogue where the host has it (the Free-plan Worker does not). */
export function setRainLabels(source: LabelSource | null): void {
  labelSource = source;
}

/** Airport reports in a box around the place: about 165 km north and south, and as far east and west. */
export async function rainReports(lat: number, lon: number, now = Date.now() / 1000): Promise<{ ok: boolean; reports: RainReport[] }> {
  const dLat = 1.5;
  const dLon = Math.min(6, 1.5 / Math.max(0.25, Math.cos((lat * Math.PI) / 180)));
  const clampLat = (v: number) => Math.max(-90, Math.min(90, v));
  const clampLon = (v: number) => Math.max(-180, Math.min(180, v));
  const bbox = [clampLat(lat - dLat), clampLon(lon - dLon), clampLat(lat + dLat), clampLon(lon + dLon)].map((v) => v.toFixed(2)).join(',');
  const data = await getJson(`${METAR_URL}?bbox=${bbox}&format=json&hours=2`, 8000);
  if (!Array.isArray(data)) return { ok: false, reports: [] };
  return { ok: true, reports: readReports(data, lat, lon, now) };
}

/** Coordinates are snapped to a quarter degree, so nearby visitors share one cached answer. */
const snap = (value: number) => Math.round(value * 4) / 4;

export async function handleRainRequest(request: Request): Promise<Response> {
  try {
    if (request.method !== 'GET') throw new GatewayError(405, 'method_not_allowed', 'Use GET.');
    const url = new URL(request.url);
    const lat = Number(url.searchParams.get('lat'));
    const lon = Number(url.searchParams.get('lon'));
    if (!url.searchParams.has('lat') || !url.searchParams.has('lon') || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      throw new GatewayError(400, 'bad_request', 'Provide valid lat and lon.');
    }
    const cLat = snap(lat);
    const cLon = snap(lon);
    const asked = url.searchParams.get('lang') ?? 'en';
    const lang: Lang = isPageLang(asked) ? asked : 'en';
    const { ok, reports } = await rainReports(cLat, cLon);
    const body: RainResponse = { live: ok, reports, labels: labelSource ? nearbyLabels(cLat, cLon, labelSource.places, (p) => labelSource?.nameOf(p, lang) ?? p.name) : [] };
    return json(200, body, {
      'cache-control': ok ? 'public, max-age=300' : 'public, max-age=60',
      'cdn-cache-control': ok ? 'public, s-maxage=600, stale-while-revalidate=300' : 'public, s-maxage=60',
    });
  } catch (error) {
    if (error instanceof GatewayError) return errorResponse(error);
    await recordServerError('rain', error);
    return errorResponse(new GatewayError(502, 'upstream_error', 'Rain reports are unavailable right now.'));
  }
}
