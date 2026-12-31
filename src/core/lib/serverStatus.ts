import { t } from '../../i18n/active.ts';
import { withTimeLimit } from './http.ts';

/**
 * Status checks for the server features (cloud AI, alerts, reports).
 *
 * Only a real answer from Halcyon's server counts. Being offline, a timeout, a
 * redirect to another address or a server error throws StatusUnavailable, so
 * the check is retried instead of the app deciding the feature is switched
 * off and remembering that for the rest of the session.
 *
 * The answers change only with a deploy, which writes them to /status.json, a
 * file that costs the server nothing. Where that file is missing (local
 * development), the feature's own API is asked instead.
 */
export class StatusUnavailable extends Error {
  constructor(message = t().errors.server) {
    super(message);
    this.name = 'StatusUnavailable';
  }
}

const STATUS_FILE = '/status.json';
const FEATURES: Record<string, 'ai' | 'report' | 'notify'> = { '/api/ai': 'ai', '/api/report': 'report', '/api/notify': 'notify' };

let reading: Promise<Record<string, unknown> | null> | null = null;

async function fetchStatusFile(): Promise<Record<string, unknown> | null> {
  let response: Response;
  try {
    response = await fetch(STATUS_FILE, { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store' });
  } catch {
    throw new StatusUnavailable();
  }
  // Without the file the host answers 404, or with a page.
  if (!response.ok || !(response.headers.get('content-type') ?? '').includes('application/json')) return null;
  const body: unknown = await response.json().catch(() => null);
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
}

/** What the deploy wrote about a feature, in the shape of its API's own answer; null when the file does not say. */
async function deployedStatus(url: string): Promise<Record<string, unknown> | null> {
  const feature = FEATURES[url];
  if (!feature) return null;
  // Checks made at the same moment (alerts and the assistant at launch) share one request.
  reading ??= fetchStatusFile().finally(() => {
    reading = null;
  });
  const file = await reading;
  if (typeof file?.[feature] !== 'boolean') return null;
  if (feature !== 'notify' || !file.notify) return { enabled: file[feature] };
  return typeof file.vapidPublicKey === 'string' ? { enabled: true, publicKey: file.vapidPublicKey } : null;
}

/** A status check on a dead connection gives up after this long, and is tried again later. */
const TIMEOUT_MS = 15_000;

export const readStatus = (url: string, signal?: AbortSignal): Promise<Record<string, unknown>> => withTimeLimit(TIMEOUT_MS, (limited) => checkStatus(url, limited, signal), signal);

async function checkStatus(url: string, limited: AbortSignal, signal?: AbortSignal): Promise<Record<string, unknown>> {
  try {
    const deployed = await deployedStatus(url);
    if (deployed && !signal?.aborted) return deployed;
  } catch (error) {
    if (!signal?.aborted) throw error;
  }
  if (signal?.aborted) throw new DOMException('The status check was cancelled.', 'AbortError');

  let response: Response;
  try {
    response = await fetch(url, { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store', signal: limited });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new StatusUnavailable();
  }
  if (!response.ok || !(response.headers.get('content-type') ?? '').includes('application/json')) {
    throw new StatusUnavailable(`Status check failed (${response.status}).`);
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new StatusUnavailable(t().errors.statusUnreadable);
  }
  if (!body || typeof body !== 'object' || typeof (body as { enabled?: unknown }).enabled !== 'boolean') {
    throw new StatusUnavailable(t().errors.statusUnknown);
  }
  return body as Record<string, unknown>;
}

/**
 * Shared query options: a feature that is on is trusted for an hour; "off" is
 * checked again after a minute, whenever the app comes back to the foreground
 * and as soon as the connection returns. While the server cannot be reached
 * the checks come further and further apart, from two minutes up to half an
 * hour, so that open apps do not keep a struggling server busy.
 */
export const STATUS_QUERY = {
  staleTime: (query: { state: { data: unknown } }) => ((query.state.data as { enabled?: unknown } | undefined)?.enabled === true ? 60 * 60_000 : 60_000),
  retry: 1,
  retryDelay: (attempt: number) => Math.min(15_000, 1_000 * 2 ** attempt),
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  refetchInterval: (query: { state: { status: string; errorUpdateCount: number } }) =>
    query.state.status === 'error' ? Math.min(30 * 60_000, 60_000 * 2 ** Math.min(5, query.state.errorUpdateCount)) : false,
} as const;
