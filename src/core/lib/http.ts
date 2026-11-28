export type FailureKind = 'offline' | 'timeout' | 'http' | 'invalid' | 'aborted';

/** A typed, user-presentable failure. */
export class RequestFailure extends Error {
  readonly kind: FailureKind;
  readonly status: number | undefined;

  constructor(kind: FailureKind, message: string, status?: number) {
    super(message);
    this.name = 'RequestFailure';
    this.kind = kind;
    this.status = status;
  }

  get retryable(): boolean {
    return this.kind === 'offline' || this.kind === 'timeout' || (this.kind === 'http' && (this.status === 429 || (this.status ?? 0) >= 500));
  }
}

const MAX_RESPONSE_BYTES = 3_000_000;

function linkSignals(signals: (AbortSignal | undefined)[]): AbortSignal {
  const controller = new AbortController();
  for (const signal of signals) {
    if (!signal) continue;
    if (signal.aborted) {
      controller.abort(signal.reason);
      break;
    }
    signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true });
  }
  return controller.signal;
}

/**
 * JSON GET with a hard timeout, no credentials and typed failures.
 * Retries are owned by the query layer, so this function stays single-shot.
 */
export async function getJson(url: string, { signal, timeoutMs = 12_000 }: { signal?: AbortSignal; timeoutMs?: number } = {}): Promise<unknown> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(new DOMException('Timed out', 'TimeoutError')), timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: { accept: 'application/json' },
      credentials: 'omit',
      mode: 'cors',
      redirect: 'error',
      referrerPolicy: 'strict-origin-when-cross-origin',
      signal: linkSignals([signal, timeout.signal]),
    });
  } catch {
    if (timeout.signal.aborted) throw new RequestFailure('timeout', 'The weather service took too long to respond.');
    if (signal?.aborted) throw new RequestFailure('aborted', 'Request cancelled.');
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    throw new RequestFailure('offline', offline ? 'You appear to be offline.' : 'Could not reach the weather service.', undefined);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    throw new RequestFailure('http', response.status === 429 ? 'The weather service is busy. Retrying shortly.' : `The weather service answered with an error (${response.status}).`, response.status);
  }

  const declared = Number(response.headers.get('content-length') ?? '0');
  if (declared > MAX_RESPONSE_BYTES) throw new RequestFailure('invalid', 'The weather service sent an unexpectedly large response.');

  try {
    return await response.json();
  } catch {
    throw new RequestFailure('invalid', 'The weather service sent data Halcyon could not read.');
  }
}

export function describeFailure(error: unknown): string {
  if (error instanceof RequestFailure) return error.message;
  return 'Something went wrong while loading the forecast.';
}
