import type { OfficialWarning } from '../shared/station-contract.ts';
import { jsonStore } from './blobs.ts';
import { relayToken } from './cpcb-core.ts';

/**
 * Official warnings for a spot, from the agencies that issue them:
 *
 * - India: NDMA's SACHET system publishes every IMD and state disaster
 *   authority alert as CAP, each with the polygon it covers. The polygons are
 *   large (about half a megabyte each), so a scheduled job keeps a compact
 *   index (alerts with thinned polygons) and each request only tests a point.
 *   SACHET is hosted by NIC, which may refuse foreign servers; when
 *   CPCB_RELAY_URL is set the download goes through the Mumbai relay.
 * - United States: the National Weather Service answers point queries directly.
 *
 * Every text is cleaned and capped before it leaves this module. A failure is
 * never an error for the visitor, but it is told apart from "no warnings", so
 * that a gap is not cached as if all were quiet.
 */

const SACHET = 'https://sachet.ndma.gov.in';
const FEED_PATH = '/cap_public_website/rss/rss_india.xml';
const CAP_PATH = '/cap_public_website/FetchXMLFile?identifier=';
const POLYGON_PATH = '/cap_public_website/FetchPolygonXMLFile?identifier=';
const NWS = 'https://api.weather.gov/alerts/active';
const USER_AGENT = 'HalcyonWeather/2.0 (+https://halcyonweather.com; support@halcyonweather.com)';

const MAX_FEED_IDS = 250;
const MAX_NEW_PER_RUN = 60;
/** Straight from SACHET each alert costs two requests (text and shape), and the Free plan allows 50 per run. */
const MAX_NEW_DIRECT = 20;
const MAX_RING_POINTS = 240;
const STORE_KEY = 'sachet-index';
/** The job runs every 10 minutes but stores an unchanged index only every 20, so this allows for one skipped write. */
const STALE_MS = 30 * 60_000;
/** An index with no news is stored again only once the stored copy is this old (KV allows 1,000 writes a day). */
const HEARTBEAT_MS = 15 * 60_000;
const MEMORY_MS = 60_000;
/** Visitors' requests start a refresh at most this often per instance. */
const VISITOR_REFRESH_MS = 5 * 60_000;

export interface CompactAlert extends Omit<OfficialWarning, 'source'> {
  /** CAP identifiers this alert replaces or cancels. */
  references: string[];
  /** Thinned rings, flattened [lat, lon, lat, lon, …], 3 decimals. */
  rings: number[][];
  /** [south, west, north, east] around every ring. */
  bbox: [number, number, number, number];
}

export interface SachetIndex {
  updatedAt: number;
  via: 'direct' | 'relay';
  alerts: CompactAlert[];
  /** Feed numbers already read (kept or not), so they are not downloaded again. */
  seen: string[];
  problem: string | null;
}

/* ---------------- Text helpers ---------------- */

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Decodes entities, drops markup and control characters, collapses spaces, caps the length. */
export function cleanCapText(value: string | null | undefined, max: number): string {
  if (!value) return '';
  const text = value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
      if (code[0] === '#') {
        const n = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(n) && n > 31 && n < 0x110000 ? String.fromCodePoint(n) : ' ';
      }
      return ENTITIES[code.toLowerCase()] ?? whole;
    })
    // eslint-disable-next-line no-control-regex -- strips control and bidi-override characters on purpose
    .replace(/[\u0000-\u001f\u007f‪-‮⁦-⁩]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** The text of the first `<tag>` (with or without the cap: prefix). */
function tag(xml: string, name: string): string | null {
  const match = new RegExp(`<(?:cap:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:cap:)?${name}>`, 'i').exec(xml);
  return match ? (match[1] ?? '') : null;
}

const toUnix = (iso: string | null): number | null => {
  if (!iso) return null;
  const ms = Date.parse(iso.trim());
  return Number.isFinite(ms) ? Math.round(ms / 1000) : null;
};

const SEVERITIES = ['Extreme', 'Severe', 'Moderate', 'Minor'] as const;
const severityOf = (value: string | null | undefined): OfficialWarning['severity'] =>
  SEVERITIES.find((s) => s.toLowerCase() === (value ?? '').trim().toLowerCase()) ?? 'Unknown';

const languageOf = (value: string | null | undefined): string => {
  const tagValue = (value ?? '').trim();
  return /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(tagValue) ? tagValue.slice(0, 16) : 'en';
};

/* ---------------- SACHET parsing ---------------- */

/** Alert numbers listed in the public feed, newest first. */
export function feedIdentifiers(feed: string): string[] {
  const ids = new Set<string>();
  for (const match of feed.matchAll(/FetchXMLFile\?identifier=(\d{6,24})/g)) {
    if (match[1]) ids.add(match[1]);
    if (ids.size >= MAX_FEED_IDS) break;
  }
  return [...ids];
}

export interface ParsedCap {
  alert: Omit<CompactAlert, 'rings' | 'bbox'>;
  msgType: string;
}

/** One CAP alert from SACHET; null for anything unusable. */
export function parseCap(xml: string): ParsedCap | null {
  const id = cleanCapText(tag(xml, 'identifier'), 160);
  const info = tag(xml, 'info');
  if (!id || !info) return null;
  const msgType = cleanCapText(tag(xml, 'msgType'), 20) || 'Alert';
  const status = cleanCapText(tag(xml, 'status'), 20);
  if (status && status !== 'Actual') return null;
  const expires = toUnix(tag(info, 'expires'));
  const headline = cleanCapText(tag(info, 'headline'), 600) || cleanCapText(tag(info, 'description'), 600);
  const event = cleanCapText(tag(info, 'event'), 160);
  if (!expires || !headline || !event) return null;
  const references = (cleanCapText(tag(xml, 'references'), 2000).match(/[A-Za-z]{2}-\d{6,24}(?:_\d+)?/g) ?? []).slice(0, 20);
  return {
    msgType,
    alert: {
      id,
      sender: cleanCapText(tag(xml, 'sender'), 160) || 'NDMA',
      event,
      headline,
      severity: severityOf(tag(info, 'severity')),
      expires,
      onset: toUnix(tag(info, 'onset')) ?? toUnix(tag(info, 'effective')),
      instruction: cleanCapText(tag(info, 'instruction'), 800) || null,
      language: languageOf(tag(info, 'language')),
      references,
    },
  };
}

/** Keeps at most `max` points of a ring, evenly spread, and closes it. */
export function thinRing(points: number[], max = MAX_RING_POINTS): number[] {
  const count = Math.floor(points.length / 2);
  if (count <= max) return points;
  const step = count / max;
  const out: number[] = [];
  for (let i = 0; i < max; i++) {
    const at = Math.floor(i * step) * 2;
    out.push(points[at] as number, points[at + 1] as number);
  }
  out.push(points[0] as number, points[1] as number);
  return out;
}

/** Every `<polygon>` in a SACHET polygon file ("lat,lon lat,lon …"), thinned. */
export function parsePolygons(xml: string): number[][] {
  const rings: number[][] = [];
  for (const match of xml.matchAll(/<(?:cap:)?polygon>([\s\S]*?)<\/(?:cap:)?polygon>/gi)) {
    const points: number[] = [];
    for (const pair of (match[1] ?? '').trim().split(/\s+/)) {
      const [lat, lon] = pair.split(',').map(Number);
      if (lat === undefined || lon === undefined || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
      points.push(Math.round(lat * 1000) / 1000, Math.round(lon * 1000) / 1000);
    }
    if (points.length >= 6) rings.push(thinRing(points));
    if (rings.length >= 60) break;
  }
  return rings;
}

export function boundsOf(rings: number[][]): [number, number, number, number] {
  let south = 90;
  let west = 180;
  let north = -90;
  let east = -180;
  for (const ring of rings) {
    for (let i = 0; i + 1 < ring.length; i += 2) {
      const lat = ring[i] as number;
      const lon = ring[i + 1] as number;
      south = Math.min(south, lat);
      north = Math.max(north, lat);
      west = Math.min(west, lon);
      east = Math.max(east, lon);
    }
  }
  return [south, west, north, east];
}

/** Ray casting on one flattened ring. */
export function inRing(lat: number, lon: number, ring: number[]): boolean {
  let inside = false;
  const n = Math.floor(ring.length / 2);
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const yi = ring[i * 2] as number;
    const xi = ring[i * 2 + 1] as number;
    const yj = ring[j * 2] as number;
    const xj = ring[j * 2 + 1] as number;
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Alerts in force at a spot, newest instruction first, without the geometry. */
export function warningsAt(index: SachetIndex | null, lat: number, lon: number, nowSec: number): OfficialWarning[] {
  if (!index) return [];
  return index.alerts
    .filter((a) => a.expires > nowSec)
    .filter((a) => lat >= a.bbox[0] && lat <= a.bbox[2] && lon >= a.bbox[1] && lon <= a.bbox[3] && a.rings.some((ring) => inRing(lat, lon, ring)))
    .slice(0, 40)
    .map(({ rings: _rings, bbox: _bbox, references: _references, ...rest }) => ({ ...rest, source: 'NDMA' as const }));
}

/* ---------------- Downloading ---------------- */

/** Fetches SACHET paths, returning the text of each (null when it failed). */
export type SachetFetch = (paths: string[]) => Promise<Record<string, string | null>>;

async function fetchText(url: string, timeoutMs: number): Promise<string | null> {
  try {
    const response = await fetch(url, { headers: { 'user-agent': USER_AGENT, accept: 'application/xml, text/xml, text/html' }, signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) return null;
    const text = await response.text();
    return text.length > 8_000_000 ? null : text;
  } catch {
    return null;
  }
}

/** Straight from SACHET, a few at a time. */
export const directSachet: SachetFetch = async (paths) => {
  const out: Record<string, string | null> = {};
  const queue = [...paths];
  const worker = async () => {
    for (let path = queue.shift(); path !== undefined; path = queue.shift()) out[path] = await fetchText(`${SACHET}${path}`, 20_000);
  };
  await Promise.all(Array.from({ length: Math.min(6, paths.length) }, worker));
  return out;
};

/** Through the Mumbai relay, which also thins polygons before sending them. */
export function relaySachet(relayUrl: string, token: string): SachetFetch {
  return async (paths) => {
    try {
      const response = await fetch(relayUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-halcyon-relay': token, 'x-region': 'ap-south-1' },
        body: JSON.stringify({ sachet: paths }),
        signal: AbortSignal.timeout(55_000),
      });
      if (!response.ok) return {};
      const body = (await response.json()) as { texts?: Record<string, unknown> };
      const out: Record<string, string | null> = {};
      for (const path of paths) {
        const value = body.texts?.[path];
        out[path] = typeof value === 'string' ? value : null;
      }
      return out;
    } catch {
      return {};
    }
  };
}

/**
 * Brings the index up to date: reads the feed, downloads only alerts not seen
 * before (a bounded number per run), drops expired, cancelled and replaced ones.
 */
export async function buildSachetIndex(previous: SachetIndex | null, fetchSachet: SachetFetch, via: SachetIndex['via'], nowMs = Date.now()): Promise<SachetIndex> {
  const nowSec = nowMs / 1000;
  const keep = (alerts: CompactAlert[]) => alerts.filter((a) => a.expires > nowSec);
  const feed = (await fetchSachet([FEED_PATH]))[FEED_PATH];
  if (!feed) return { updatedAt: previous?.updatedAt ?? 0, via, alerts: keep(previous?.alerts ?? []), seen: previous?.seen ?? [], problem: 'feed unreachable' };

  const ids = feedIdentifiers(feed);
  const listed = new Set(ids);
  const seen = new Set((previous?.seen ?? []).filter((id) => listed.has(id)));
  const fresh = ids.filter((id) => !seen.has(id)).slice(0, via === 'direct' ? MAX_NEW_DIRECT : MAX_NEW_PER_RUN);

  const caps = fresh.length ? await fetchSachet(fresh.map((id) => `${CAP_PATH}${id}`)) : {};
  // Every new alert listed but none downloadable: the site is refusing this network, not quiet.
  // Said as a problem, so the caller can try the Mumbai relay instead of storing an empty index.
  if (fresh.length && fresh.every((id) => !caps[`${CAP_PATH}${id}`])) {
    return { updatedAt: previous?.updatedAt ?? 0, via, alerts: keep(previous?.alerts ?? []), seen: previous?.seen ?? [], problem: `${fresh.length} alerts could not be downloaded` };
  }
  const parsed = new Map<string, ParsedCap>();
  for (const id of fresh) {
    const xml = caps[`${CAP_PATH}${id}`];
    if (xml === undefined || xml === null) continue; // not marked seen: tried again next run
    seen.add(id);
    const cap = parseCap(xml);
    if (cap && cap.alert.expires > nowSec) parsed.set(id, cap);
  }

  const wanted = [...parsed.entries()].filter(([, cap]) => cap.msgType !== 'Cancel');
  const shapes = wanted.length ? await fetchSachet(wanted.map(([id]) => `${POLYGON_PATH}${id}`)) : {};
  const added: CompactAlert[] = [];
  for (const [id, cap] of wanted) {
    const xml = shapes[`${POLYGON_PATH}${id}`];
    if (!xml) {
      seen.delete(id); // the shape failed to download: try the whole alert again next run
      continue;
    }
    const rings = parsePolygons(xml);
    if (rings.length) added.push({ ...cap.alert, rings, bbox: boundsOf(rings) });
  }

  // Cancellations retire the alerts they reference, and so do updates that made it into the index:
  // while an update's shape is missing, the alert it replaces is still the best warning there is.
  const retired = new Set([...added.flatMap((alert) => alert.references), ...[...parsed.values()].filter((cap) => cap.msgType === 'Cancel').flatMap((cap) => cap.alert.references)]);
  const alerts = [...added, ...keep(previous?.alerts ?? [])].filter((a, i, all) => !retired.has(a.id) && all.findIndex((b) => b.id === a.id) === i).slice(0, MAX_FEED_IDS);
  return { updatedAt: nowMs, via, alerts, seen: [...seen], problem: null };
}

/* ---------------- Storage and refresh ---------------- */

let memory: { index: SachetIndex | null; at: number } | null = null;
let refreshing: Promise<SachetIndex> | null = null;

export async function readSachetIndex(): Promise<SachetIndex | null> {
  if (memory && Date.now() - memory.at < MEMORY_MS) return memory.index;
  const index = await jsonStore('warnings', { consistency: 'eventual' })
    .get<SachetIndex>(STORE_KEY)
    .catch(() => null);
  memory = { index, at: Date.now() };
  return index;
}

export const sachetNeedsRefresh = (index: SachetIndex | null, nowMs = Date.now()) => !index || nowMs - index.updatedAt > STALE_MS;

/** True when the new index should be written: something in it changed, or the stored copy is getting old. */
export function sachetWorthStoring(previous: SachetIndex | null, index: SachetIndex, nowMs = Date.now()): boolean {
  if (!previous) return true;
  const sameContent = previous.via === index.via && previous.problem === index.problem && JSON.stringify(previous.alerts) === JSON.stringify(index.alerts) && JSON.stringify(previous.seen) === JSON.stringify(index.seen);
  if (!sameContent) return true;
  return index.updatedAt > previous.updatedAt && nowMs - previous.updatedAt >= HEARTBEAT_MS;
}

/** One refresh at a time per instance; the result is stored for every other instance. */
export function refreshSachet({
  relayUrl,
  relayKey,
  relayFirst = false,
}: { relayUrl?: string | undefined; relayKey?: string | undefined; relayFirst?: boolean } = {}): Promise<SachetIndex> {
  refreshing ??= (async () => {
    const store = jsonStore('warnings', { consistency: 'strong' });
    const previous = await store.get<SachetIndex>(STORE_KEY).catch(() => null);
    const relay = relayUrl && relayKey ? async () => buildSachetIndex(previous, relaySachet(relayUrl, await relayToken(relayKey)), 'relay') : null;
    // relayFirst: the relay thins the polygon files, so building the index takes far less CPU.
    let index = relayFirst && relay ? await relay() : await buildSachetIndex(previous, directSachet, 'direct');
    if (index.problem && relay && index.via === 'direct') index = await relay();
    if (index.problem && relayFirst && relay) index = await buildSachetIndex(previous, directSachet, 'direct');
    if (sachetWorthStoring(previous, index)) await store.set(STORE_KEY, index).catch(() => undefined);
    memory = { index, at: Date.now() };
    return index;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

let visitorRefreshAt = 0;

/** A refresh started by a visitor's request because the stored index is old; null when one was started lately. */
export function refreshSachetForVisitor(relay: { relayUrl?: string | undefined; relayKey?: string | undefined }, nowMs = Date.now()): Promise<SachetIndex> | null {
  if (nowMs - visitorRefreshAt < VISITOR_REFRESH_MS) return null;
  visitorRefreshAt = nowMs;
  // The relay thins the shapes, which spares this request most of the work.
  return refreshSachet({ ...relay, relayFirst: true });
}

/** Test hook. */
export function resetSachetCache(): void {
  memory = null;
  refreshing = null;
  visitorRefreshAt = 0;
}

/* ---------------- United States ---------------- */

/** Rough boxes around the 50 states, Puerto Rico and the US Pacific territories. */
const US_BOXES: [number, number, number, number][] = [
  [24.4, -125, 49.5, -66.8],
  [51, -180, 71.6, -129.9],
  [18.8, -160.3, 22.3, -154.7],
  [17.8, -67.4, 18.6, -65.2],
  [13.2, 144.6, 20.6, 146.1],
];
export const inUnitedStates = (lat: number, lon: number) => US_BOXES.some(([s, w, n, e]) => lat >= s && lat <= n && lon >= w && lon <= e);
export const inIndia = (lat: number, lon: number) => lat >= 6 && lat <= 37.6 && lon >= 68 && lon <= 97.5;

interface NwsFeature {
  properties?: Record<string, unknown>;
}

const str = (value: unknown): string | null => (typeof value === 'string' ? value : null);

/** Active NWS alerts at a point; null when the service could not be asked. */
export async function nwsWarnings(lat: number, lon: number, nowSec = Date.now() / 1000): Promise<OfficialWarning[] | null> {
  try {
    const response = await fetch(`${NWS}?point=${lat.toFixed(4)},${lon.toFixed(4)}&status=actual`, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/geo+json' },
      signal: AbortSignal.timeout(5000),
    });
    // The boxes above reach into Canada and Mexico, where the service answers that it has no such point.
    if (response.status === 400 || response.status === 404) return [];
    if (!response.ok) return null;
    const body = (await response.json()) as { features?: NwsFeature[] };
    const out: OfficialWarning[] = [];
    for (const feature of (body.features ?? []).slice(0, 40)) {
      const p = feature.properties ?? {};
      const expires = toUnix(str(p.ends) ?? str(p.expires));
      const headline = cleanCapText(str(p.headline) ?? str(p.description), 600);
      const event = cleanCapText(str(p.event), 160);
      const id = cleanCapText(str(p.id), 160);
      if (!expires || expires <= nowSec || !headline || !event || !id) continue;
      out.push({
        id,
        source: 'NWS',
        sender: cleanCapText(str(p.senderName), 160) || 'National Weather Service',
        event,
        headline,
        severity: severityOf(str(p.severity)),
        expires,
        onset: toUnix(str(p.onset) ?? str(p.effective)),
        instruction: cleanCapText(str(p.instruction), 800) || null,
        language: 'en-US',
      });
    }
    return out;
  } catch {
    return null;
  }
}

/** A one-line health summary for the x-halcyon-warnings response header. */
export function describeSachet(index: SachetIndex | null, nowMs = Date.now()): string {
  if (!index) return 'no index yet';
  const age = Math.round((nowMs - index.updatedAt) / 60_000);
  return `${index.problem ? `problem: ${index.problem}; ` : 'ok: '}${index.alerts.length} alerts, ${age} min old, via ${index.via}`;
}
