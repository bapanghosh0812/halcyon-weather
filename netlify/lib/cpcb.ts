import { jsonStore } from './blobs.ts';
import { fetchCpcbStations, lastCpcbProblem, relayToken, sanitizeStations, withBudget, type CpcbStation } from './cpcb-core.ts';

export { fetchCpcbStations, lastCpcbProblem, nearestCpcb, parseIst, relayToken, stationLabel, stationsFromRecords, withBudget, type CpcbStation } from './cpcb-core.ts';

/**
 * Shared CPCB snapshot.
 *
 * The scheduled job (cpcb-refresh) downloads the whole network every 15
 * minutes and stores it; every request (station API, city pages, alerts)
 * only reads that copy, so no visitor ever waits on data.gov.in. If the
 * download from the functions' own network fails, the job asks the edge
 * relay (netlify/edge-functions/cpcb-relay.ts), which runs on a different
 * network, and remembers which route works.
 */

const STORE = 'halcyon-cache';
const SNAPSHOT_KEY = 'cpcb-stations';
const STATUS_KEY = 'cpcb-status';
const MEMORY_FRESH_MS = 5 * 60_000;
/** Older snapshots are not used: monitors that stopped reporting would linger. */
const USABLE_MS = 3 * 3600_000;
const ROUTE_BUDGET_MS = 13_000;

export interface CpcbSnapshot {
  fetchedAt: number;
  stations: CpcbStation[];
}

export interface CpcbStatus {
  at: number;
  ok: boolean;
  via?: 'direct' | 'relay';
  count?: number;
  ms?: number;
  problem?: string;
}

let memory: { readAt: number; snapshot: CpcbSnapshot | null; status: CpcbStatus | null } | null = null;

/** Test hook. */
export function resetCpcbCache(): void {
  memory = null;
}

/** The latest stored snapshot (if recent enough) and the last refresh outcome. */
export async function readCpcb(): Promise<{ snapshot: CpcbSnapshot | null; status: CpcbStatus | null }> {
  const now = Date.now();
  if (memory && now - memory.readAt < MEMORY_FRESH_MS) return memory;
  const store = jsonStore(STORE);
  const [snapshot, status] = await Promise.all([store.get<CpcbSnapshot>(SNAPSHOT_KEY).catch(() => null), store.get<CpcbStatus>(STATUS_KEY).catch(() => null)]);
  const usable = snapshot && Array.isArray(snapshot.stations) && now - snapshot.fetchedAt < USABLE_MS ? snapshot : null;
  memory = { readAt: now, snapshot: usable, status };
  return memory;
}

async function viaRelay(relayUrl: string, apiKey: string): Promise<{ stations: CpcbStation[] | null; problem: string | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ROUTE_BUDGET_MS);
  try {
    const response = await fetch(relayUrl, { method: 'POST', headers: { 'x-halcyon-relay': await relayToken(apiKey) }, signal: controller.signal });
    const body = (await response.json().catch(() => null)) as { ok?: unknown; stations?: unknown; problem?: unknown } | null;
    const stations = response.ok && body?.ok === true ? sanitizeStations(body.stations) : null;
    if (stations) return { stations, problem: null };
    return { stations: null, problem: `relay HTTP ${response.status}${typeof body?.problem === 'string' ? ` (${body.problem.slice(0, 120)})` : ''}` };
  } catch {
    return { stations: null, problem: controller.signal.aborted ? `relay did not answer within ${ROUTE_BUDGET_MS / 1000} s` : 'relay unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Downloads the network and stores it. Tries the route that worked last
 * time first, then the other one; records the outcome either way.
 */
export async function refreshCpcb(apiKey: string, { relayUrl }: { relayUrl?: string | undefined } = {}): Promise<CpcbStatus> {
  const store = jsonStore(STORE);
  const previous = await store.get<CpcbStatus>(STATUS_KEY).catch(() => null);
  const routes: ('direct' | 'relay')[] = previous?.ok && previous.via === 'relay' ? ['relay', 'direct'] : ['direct', 'relay'];
  const problems: string[] = [];

  for (const via of routes) {
    if (via === 'relay' && !relayUrl) continue;
    const started = Date.now();
    let stations: CpcbStation[] | null;
    if (via === 'direct') {
      stations = await withBudget(fetchCpcbStations(apiKey), ROUTE_BUDGET_MS);
      if (!stations?.length) problems.push(`direct: ${lastCpcbProblem() ?? `no answer within ${ROUTE_BUDGET_MS / 1000} s`}`);
    } else {
      const result = await viaRelay(relayUrl as string, apiKey);
      stations = result.stations;
      if (!stations?.length) problems.push(result.problem ?? 'relay: no stations');
    }
    if (stations?.length) {
      const now = Date.now();
      const status: CpcbStatus = { at: now, ok: true, via, count: stations.length, ms: now - started };
      await Promise.all([store.set(SNAPSHOT_KEY, { fetchedAt: now, stations } satisfies CpcbSnapshot), store.set(STATUS_KEY, status)]).catch(() => undefined);
      memory = { readAt: now, snapshot: { fetchedAt: now, stations }, status };
      return status;
    }
  }

  const status: CpcbStatus = { at: Date.now(), ok: false, problem: problems.join('; ').slice(0, 300) || 'no route available' };
  await store.set(STATUS_KEY, status).catch(() => undefined);
  if (memory) memory = { ...memory, status };
  return status;
}

let devCache: CpcbSnapshot | null = null;

/** Local development has no scheduler: download directly and keep it in memory. */
export async function cpcbForLocalDev(apiKey: string): Promise<CpcbStation[] | null> {
  if (devCache && Date.now() - devCache.fetchedAt < 15 * 60_000) return devCache.stations;
  const stations = await withBudget(fetchCpcbStations(apiKey), 12_000);
  if (stations?.length) devCache = { fetchedAt: Date.now(), stations };
  return devCache?.stations ?? null;
}

/**
 * One line describing the official-data pipeline, sent as a response header
 * so its health can be checked from outside. Contains no secrets.
 */
export function describeCpcb(hasKey: boolean, state: { snapshot: CpcbSnapshot | null; status: CpcbStatus | null } | null, now = Date.now()): string {
  if (!hasKey) return 'off: CPCB_API_KEY is not set';
  const minutes = (t: number) => `${Math.max(0, Math.round((now - t) / 60_000))} min`;
  const snapshot = state?.snapshot ?? null;
  const status = state?.status ?? null;
  if (snapshot) {
    const route = status?.ok && status.via ? `, via ${status.via}` : '';
    const lastFailure = status && !status.ok ? `; last refresh failed ${minutes(status.at)} ago: ${status.problem ?? 'unknown'}` : '';
    return `ok: ${snapshot.stations.length} stations, ${minutes(snapshot.fetchedAt)} old${route}${lastFailure}`;
  }
  if (status && !status.ok) return `failing: ${status.problem ?? 'unknown'} (${minutes(status.at)} ago)`;
  return 'waiting for the first scheduled refresh';
}
