import { jsonStore } from './blobs.ts';
import { fetchCpcbStations, lastCpcbProblem, recordsFromRows, relayToken, stationsFromRecords, withBudget, type CpcbStation } from './cpcb-core.ts';

export { fetchCpcbStations, lastCpcbProblem, nearbyCpcb, nearestCpcb, parseIst, relayToken, stationLabel, stationsFromRecords, withBudget, type CpcbReading, type CpcbStation } from './cpcb-core.ts';

/**
 * Shared CPCB snapshot.
 *
 * data.gov.in only accepts connections from Indian networks, and the
 * Worker's scheduled jobs do not run from one. So a relay on Supabase Edge Functions, invoked in
 * Mumbai (supabase/functions/cpcb-relay), downloads the network; the
 * scheduled job (cpcb-refresh) stores it every 15 minutes, and every request
 * (station API, city pages, alerts) only reads that copy. Without a relay URL
 * the job tries data.gov.in directly, which works only from India.
 */

const STORE = 'halcyon-cache';
const SNAPSHOT_KEY = 'cpcb-stations';
const STATUS_KEY = 'cpcb-status';
const MEMORY_FRESH_MS = 5 * 60_000;
/** Older snapshots are not used: monitors that stopped reporting would linger. */
const USABLE_MS = 3 * 3600_000;
/** A request finding an older snapshot (or none) starts a refresh in the background. */
const REFRESH_AFTER_MS = 40 * 60_000;
/**
 * The job runs every 15 minutes, but an unchanged network is stored again only once the stored
 * copy is this old, and a successful status only when it differs (KV allows 1,000 writes a day).
 */
const HEARTBEAT_MS = 25 * 60_000;
const RETRY_AFTER_MS = 5 * 60_000;
/**
 * data.gov.in replaces the readings of one hour with the next about 40 minutes
 * into the following hour. Readings older than this should have been replaced.
 */
const HOUR_DUE_MS = 100 * 60_000;
/** A download with a smaller share of the stored stations than this was caught while the table was being refilled. */
const COMPLETE_SHARE = 0.6;
const ROUTE_BUDGET_MS = 20_000;
const RELAY_REGION = 'ap-south-1';

export interface CpcbSnapshot {
  fetchedAt: number;
  stations: CpcbStation[];
}

export interface CpcbStatus {
  at: number;
  ok: boolean;
  via?: 'mumbai' | 'direct';
  region?: string;
  count?: number;
  ms?: number;
  problem?: string;
}

interface CpcbState {
  snapshot: CpcbSnapshot | null;
  status: CpcbStatus | null;
}

let memory: (CpcbState & { readAt: number }) | null = null;
let refreshing: Promise<CpcbStatus> | null = null;

/** Test hook. */
export function resetCpcbCache(): void {
  memory = null;
  refreshing = null;
}

/** The latest stored snapshot (if recent enough) and the last refresh outcome. */
export async function readCpcb(): Promise<CpcbState> {
  const now = Date.now();
  if (memory && now - memory.readAt < MEMORY_FRESH_MS) return memory;
  const store = jsonStore(STORE);
  const [snapshot, status] = await Promise.all([store.get<CpcbSnapshot>(SNAPSHOT_KEY).catch(() => null), store.get<CpcbStatus>(STATUS_KEY).catch(() => null)]);
  const usable = snapshot && Array.isArray(snapshot.stations) && now - snapshot.fetchedAt < USABLE_MS ? snapshot : null;
  memory = { readAt: now, snapshot: usable, status };
  return memory;
}

async function viaMumbai(relayUrl: string, apiKey: string): Promise<{ stations: CpcbStation[] | null; region: string | null; problem: string | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ROUTE_BUDGET_MS);
  try {
    const response = await fetch(relayUrl, {
      method: 'POST',
      headers: { 'x-halcyon-relay': await relayToken(apiKey), 'x-region': RELAY_REGION },
      signal: controller.signal,
    });
    const region = response.headers.get('x-sb-edge-region');
    const body = (await response.json().catch(() => null)) as { ok?: unknown; rows?: unknown; problem?: unknown } | null;
    const stations = response.ok && body?.ok === true ? stationsFromRecords(recordsFromRows(body.rows)) : null;
    if (stations?.length) return { stations, region, problem: null };
    const detail = typeof body?.problem === 'string' ? ` (${body.problem.slice(0, 120)})` : response.status === 404 ? ' (check the relay URL, its CPCB_API_KEY secret and that "Verify JWT" is off)' : '';
    return { stations: null, region, problem: `mumbai relay HTTP ${response.status}${detail}` };
  } catch {
    return { stations: null, region: null, problem: controller.signal.aborted ? `mumbai relay did not answer within ${ROUTE_BUDGET_MS / 1000} s` : 'mumbai relay unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * data.gov.in empties and refills its table every hour, so a download in the
 * middle has only a few stations. While the stored copy can still be used it
 * is the better one: readings older than three hours are dropped one by one.
 */
export function isPartial(stored: CpcbSnapshot | null, count: number, now: number): boolean {
  return Boolean(stored && Array.isArray(stored.stations) && now - stored.fetchedAt < USABLE_MS && count < stored.stations.length * COMPLETE_SHARE);
}

async function runRefresh(apiKey: string, relayUrl: string | undefined): Promise<CpcbStatus> {
  const store = jsonStore(STORE);
  const started = Date.now();
  let stations: CpcbStation[] | null;
  let via: CpcbStatus['via'];
  let region: string | null = null;
  let problem: string | null = null;

  if (relayUrl) {
    via = 'mumbai';
    const result = await viaMumbai(relayUrl, apiKey);
    stations = result.stations;
    region = result.region;
    problem = result.problem;
  } else {
    via = 'direct';
    stations = await withBudget(fetchCpcbStations(apiKey), ROUTE_BUDGET_MS);
    if (!stations?.length) problem = `direct: ${lastCpcbProblem() ?? 'no answer'}; data.gov.in accepts only Indian networks, so set CPCB_RELAY_URL`;
  }

  const now = Date.now();
  if (stations?.length) {
    const status: CpcbStatus = { at: now, ok: true, via, ...(region ? { region } : {}), count: stations.length, ms: now - started };
    const snapshot: CpcbSnapshot = { fetchedAt: now, stations };
    const [storedSnapshot, storedStatus] = await Promise.all([store.get<CpcbSnapshot>(SNAPSHOT_KEY).catch(() => null), store.get<CpcbStatus>(STATUS_KEY).catch(() => null)]);
    if (storedSnapshot && isPartial(storedSnapshot, stations.length, now)) {
      const partial: CpcbStatus = { at: now, ok: false, ...(region ? { region } : {}), problem: `only ${stations.length} of ${storedSnapshot.stations.length} stations; kept the previous copy` };
      // Retries come every 5 minutes; the same news is not written again (KV allows 1,000 writes a day).
      if (storedStatus?.problem !== partial.problem) await store.set(STATUS_KEY, partial).catch(() => undefined);
      memory = { readAt: now, snapshot: storedSnapshot, status: partial };
      return partial;
    }
    const writes: Promise<void>[] = [];
    if (snapshotWorthStoring(storedSnapshot, snapshot)) writes.push(store.set(SNAPSHOT_KEY, snapshot));
    if (statusWorthStoring(storedStatus, status)) writes.push(store.set(STATUS_KEY, status));
    await Promise.all(writes).catch(() => undefined);
    memory = { readAt: now, snapshot, status };
    return status;
  }
  const status: CpcbStatus = { at: now, ok: false, ...(region ? { region } : {}), problem: (problem ?? 'no stations').slice(0, 300) };
  await store.set(STATUS_KEY, status).catch(() => undefined);
  if (memory) memory = { ...memory, status };
  return status;
}

/** True when a fresh snapshot should be written: the stations changed, or the stored copy is getting old. */
export function snapshotWorthStoring(stored: CpcbSnapshot | null, next: CpcbSnapshot): boolean {
  if (!stored || !Array.isArray(stored.stations)) return true;
  if (next.fetchedAt - stored.fetchedAt >= HEARTBEAT_MS) return true;
  return JSON.stringify(stored.stations) !== JSON.stringify(next.stations);
}

/** True when a successful status says something the stored one does not (a recovery, or a new route). */
export function statusWorthStoring(stored: CpcbStatus | null, next: CpcbStatus): boolean {
  if (!stored || !stored.ok) return true;
  return stored.via !== next.via || stored.region !== next.region;
}

/** Downloads the network (through the Mumbai relay when configured) and stores it. */
export function refreshCpcb(apiKey: string, { relayUrl }: { relayUrl?: string | undefined } = {}): Promise<CpcbStatus> {
  refreshing ??= runRefresh(apiKey, relayUrl?.trim() || undefined).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/**
 * True when the next 5-minute run should download again: the last download
 * failed or caught the table half filled, or the stored readings are of an hour
 * that should have been replaced by now.
 */
export function cpcbDueForRetry(state: CpcbState, now = Date.now()): boolean {
  if (state.status && !state.status.ok) return true;
  const stations = state.snapshot?.stations;
  if (!stations?.length) return true;
  let newest = 0;
  for (const station of stations) newest = Math.max(newest, station.updatedAt);
  return now - newest * 1000 > HOUR_DUE_MS;
}

/** True when a request should start a background refresh: the snapshot is old or missing and nothing was tried lately. */
export function cpcbNeedsRefresh(state: CpcbState | null, now = Date.now()): boolean {
  if (refreshing) return false;
  const fresh = state?.snapshot && now - state.snapshot.fetchedAt < REFRESH_AFTER_MS;
  const triedLately = state?.status && now - state.status.at < RETRY_AFTER_MS;
  return !fresh && !triedLately;
}

let devCache: CpcbSnapshot | null = null;

/** Local development (in India) has no scheduler: download directly and keep it in memory. */
export async function cpcbForLocalDev(apiKey: string): Promise<CpcbStation[] | null> {
  if (devCache && Date.now() - devCache.fetchedAt < 15 * 60_000) return devCache.stations;
  const stations = await withBudget(fetchCpcbStations(apiKey), 12_000);
  if (stations?.length && !isPartial(devCache, stations.length, Date.now())) devCache = { fetchedAt: Date.now(), stations };
  return devCache?.stations ?? null;
}

/**
 * One line describing the official-data pipeline, sent as a response header
 * so its health can be checked from outside. Contains no secrets.
 */
export function describeCpcb(hasKey: boolean, state: CpcbState | null, now = Date.now()): string {
  if (!hasKey) return 'off: CPCB_API_KEY is not set';
  const minutes = (t: number) => `${Math.max(0, Math.round((now - t) / 60_000))} min`;
  const snapshot = state?.snapshot ?? null;
  const status = state?.status ?? null;
  if (snapshot) {
    const route = status?.ok && status.via ? `, via ${status.via}${status.region ? ` (${status.region})` : ''}` : '';
    const lastFailure = status && !status.ok ? `; last refresh failed ${minutes(status.at)} ago: ${status.problem ?? 'unknown'}` : '';
    return `ok: ${snapshot.stations.length} stations, ${minutes(snapshot.fetchedAt)} old${route}${lastFailure}`;
  }
  if (status && !status.ok) return `failing: ${status.problem ?? 'unknown'} (${minutes(status.at)} ago)`;
  return 'waiting for the first refresh';
}
