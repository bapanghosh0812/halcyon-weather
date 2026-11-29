/**
 * Status checks for the server features (cloud AI, alerts, reports).
 *
 * Only a real answer from Halcyon's server counts. Being offline, a timeout, a
 * redirect to another address or a server error throws StatusUnavailable, so
 * the check is retried instead of the app deciding the feature is switched
 * off and remembering that for the rest of the session.
 */
export class StatusUnavailable extends Error {
  constructor(message = 'Halcyon’s server could not be reached.') {
    super(message);
    this.name = 'StatusUnavailable';
  }
}

export async function readStatus(url: string, signal?: AbortSignal): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store', ...(signal ? { signal } : {}) });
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
    throw new StatusUnavailable('The status reply could not be read.');
  }
  if (!body || typeof body !== 'object' || typeof (body as { enabled?: unknown }).enabled !== 'boolean') {
    throw new StatusUnavailable('The status reply was not understood.');
  }
  return body as Record<string, unknown>;
}

/**
 * Shared query options: a feature that is on is trusted for an hour; "off" or
 * "unreachable" is checked again within a minute, whenever the app comes back
 * to the foreground and as soon as the connection returns.
 */
export const STATUS_QUERY = {
  staleTime: (query: { state: { data: unknown } }) => ((query.state.data as { enabled?: unknown } | undefined)?.enabled === true ? 60 * 60_000 : 60_000),
  retry: 3,
  retryDelay: (attempt: number) => Math.min(15_000, 1_000 * 2 ** attempt),
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  refetchInterval: (query: { state: { status: string } }) => (query.state.status === 'error' ? 60_000 : false),
} as const;
