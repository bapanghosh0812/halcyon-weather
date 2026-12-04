import { fill, t } from '../../i18n/active.ts';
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
    if (timeout.signal.aborted) throw new RequestFailure('timeout', t().errors.timeout);
    if (signal?.aborted) throw new RequestFailure('aborted', t().errors.aborted);
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    throw new RequestFailure('offline', offline ? t().errors.offline : t().errors.unreachable, undefined);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    throw new RequestFailure('http', response.status === 429 ? t().errors.busy : fill(t().errors.httpError, { status: response.status }), response.status);
  }

  const declared = Number(response.headers.get('content-length') ?? '0');
  if (declared > MAX_RESPONSE_BYTES) throw new RequestFailure('invalid', t().errors.tooLarge);

  try {
    return await response.json();
  } catch {
    throw new RequestFailure('invalid', t().errors.unreadable);
  }
}

export function describeFailure(error: unknown): string {
  if (error instanceof RequestFailure) return error.message;
  return t().errors.generic;
}
