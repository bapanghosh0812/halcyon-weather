import type { AiErrorBody, AiErrorCode } from '../../shared/ai-contract.ts';

/** An error that is safe to surface to the client (no upstream internals). */
export class GatewayError extends Error {
  readonly status: number;
  readonly code: AiErrorCode;
  readonly retryAfter: number | undefined;

  constructor(status: number, code: AiErrorCode, message: string, retryAfter?: number) {
    super(message);
    this.name = 'GatewayError';
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export const SECURITY_HEADERS: Record<string, string> = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
};

export function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...SECURITY_HEADERS, ...extra },
  });
}

export function errorResponse(error: GatewayError): Response {
  const body: AiErrorBody = { error: { code: error.code, message: error.message } };
  const extra: Record<string, string> = {};
  if (error.retryAfter) extra['retry-after'] = String(Math.ceil(error.retryAfter));
  return json(error.status, body, extra);
}
