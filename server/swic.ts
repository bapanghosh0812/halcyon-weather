import type { OfficialWarning } from '../shared/station-contract.ts';
import { SWIC_SOURCES } from './swic-sources.ts';
import { cleanCapText } from './warnings.ts';

/**
 * Official warnings for the rest of the world, from the World Meteorological
 * Organization's Severe Weather Information Centre, which collects what the
 * national weather services publish. Its notes say the information is free for
 * re-use by media and websites, naming the service that issued it
 * (https://severeweather.wmo.int/note.html).
 *
 * Its map server answers "which warning areas contain this point", so a place
 * only gets a warning whose published polygon covers it. India and the United
 * States keep their own sources (see warnings.ts).
 */

const SWIC_WFS = 'https://severeweather.wmo.int/f/wfs';
const SEVERITY = ['Unknown', 'Minor', 'Moderate', 'Severe', 'Extreme'] as const;

export interface SwicFeature {
  properties?: Record<string, unknown>;
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');

const unix = (value: unknown): number | null => {
  const ms = Date.parse(str(value));
  return Number.isFinite(ms) ? Math.round(ms / 1000) : null;
};

/** The warnings of the map server's answer: in force, issued by a known service, each once. */
export function readSwic(features: readonly SwicFeature[], nowSec: number): OfficialWarning[] {
  const found = new Map<string, OfficialWarning>();
  for (const feature of features) {
    const p = feature.properties ?? {};
    const address = str(p.capurl);
    const source = address.split('/')[0] ?? '';
    const sender = SWIC_SOURCES[source];
    const expires = unix(p.expires);
    // A warning without an end cannot be shown as in force.
    if (!sender || source.startsWith('in-') || source.startsWith('us-') || !expires || expires <= nowSec) continue;
    const raw = cleanCapText(str(p.event), 160);
    if (!raw) continue;
    const event = raw.charAt(0).toUpperCase() + raw.slice(1);
    const area = cleanCapText(str(p.areadesc), 300);
    const onset = unix(p.onset) ?? unix(p.effective);
    const language = /-([a-z]{2})$/.exec(source)?.[1];
    const warning: OfficialWarning = {
      id: address.slice(-160),
      source: 'WMO',
      sender,
      event,
      headline: cleanCapText(str(p.headline) || str(p.description), 600) || area || event,
      severity: SEVERITY[Number(p.s)] ?? 'Unknown',
      expires,
      onset,
      instruction: null,
      language: !language || language === 'xx' ? 'und' : language,
      ...(area ? { area } : {}),
    };
    // One warning is often published once per district polygon.
    found.set(`${source}|${event}|${expires}|${onset}`, warning);
  }
  return [...found.values()].slice(0, 20);
}

/** Warnings whose area contains the spot; null when the service could not be asked. */
export async function swicWarnings(lat: number, lon: number, nowSec = Date.now() / 1000): Promise<OfficialWarning[] | null> {
  const now = new Date(nowSec * 1000).toISOString().slice(0, 19);
  const params = new URLSearchParams({
    service: 'WFS',
    version: '1.1.0',
    request: 'GetFeature',
    typeName: 'local_postgis:postgis_geojsons',
    outputFormat: 'application/json',
    maxFeatures: '60',
    propertyName: 'event,headline,description,areadesc,capurl,s,effective,onset,expires',
    // This layer takes latitude before longitude.
    cql_filter: `row_type NOT IN ('POINT','BOUNDARY') AND marine='0' AND expires > '${now}Z' AND INTERSECTS(wkb_geometry, POINT(${lat.toFixed(3)} ${lon.toFixed(3)}))`,
  });
  try {
    const response = await fetch(`${SWIC_WFS}?${params}`, { headers: { 'user-agent': 'Halcyon-Weather/1.0 (+https://halcyonweather.com)' }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const body = (await response.json()) as { features?: SwicFeature[] };
    return Array.isArray(body.features) ? readSwic(body.features, nowSec) : null;
  } catch {
    return null;
  }
}
