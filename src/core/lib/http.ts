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
 * Runs a request with a time limit that also covers reading the answer: a
 * weak connection can deliver the headers and then nothing more.
 * (AbortSignal.timeout would do, but older phones do not have it.)
 */
export async function withTimeLimit<T>(ms: number, work: (signal: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T> {
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(new DOMException('Timed out', 'TimeoutError')), ms);
  try {
    return await work(linkSignals([signal, limit.signal]));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * JSON GET with a hard timeout, no credentials and typed failures.
 * Retries are owned by the query layer, so this function stays single-shot.
 */
export async function getJson(url: string, { signal, timeoutMs = 12_000 }: { signal?: AbortSignal; timeoutMs?: number } = {}): Promise<unknown> {
  return withTimeLimit(
    timeoutMs,
    async (limited) => {
      /** Why the request stopped, when it was stopped rather than answered badly. */
      const stopped = () =>
        signal?.aborted ? new RequestFailure('aborted', t().errors.aborted) : limited.aborted ? new RequestFailure('timeout', t().errors.timeout) : null;

      let response: Response;
      try {
        response = await fetch(url, {
          method: 'GET',
          headers: { accept: 'application/json' },
          credentials: 'omit',
          mode: 'cors',
          redirect: 'error',
          referrerPolicy: 'strict-origin-when-cross-origin',
          signal: limited,
        });
      } catch {
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        throw stopped() ?? new RequestFailure('offline', offline ? t().errors.offline : t().errors.unreachable, undefined);
      }

      if (!response.ok) {
        throw new RequestFailure('http', response.status === 429 ? t().errors.busy : fill(t().errors.httpError, { status: response.status }), response.status);
      }

      const declared = Number(response.headers.get('content-length') ?? '0');
      if (declared > MAX_RESPONSE_BYTES) throw new RequestFailure('invalid', t().errors.tooLarge);

      try {
        return (await response.json()) as unknown;
      } catch {
        throw stopped() ?? new RequestFailure('invalid', t().errors.unreadable);
      }
    },
    signal,
  );
}

export function describeFailure(error: unknown): string {
  if (error instanceof RequestFailure) return error.message;
  return t().errors.generic;
}
