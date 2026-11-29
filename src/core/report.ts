import { REPORT_ENDPOINT, reportResponseSchema, reportStatusSchema, type ReportRequest, type ReportResponse } from '@shared/report-contract.ts';
import { safeParse } from '@shared/schema.ts';
import { readStatus, StatusUnavailable } from '@/core/lib/serverStatus.ts';

/** Whether this deployment can deliver reports by email. Throws StatusUnavailable when the server can't be reached. */
export async function fetchReportStatus(signal?: AbortSignal): Promise<boolean> {
  const parsed = safeParse(reportStatusSchema, await readStatus(REPORT_ENDPOINT, signal));
  if (!parsed.ok) throw new StatusUnavailable('The report status was not understood.');
  return parsed.value.enabled;
}

export class ReportError extends Error {}

export async function sendReport(report: ReportRequest): Promise<ReportResponse> {
  let response: Response;
  try {
    response = await fetch(REPORT_ENDPOINT, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(report),
    });
  } catch {
    throw new ReportError('You seem to be offline. Connect to the internet and try again.');
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (data as { error?: { message?: unknown } } | null)?.error?.message;
    throw new ReportError(typeof message === 'string' ? message : 'Your report could not be sent right now. Please try again in a minute.');
  }
  const parsed = safeParse(reportResponseSchema, data);
  if (!parsed.ok) throw new ReportError('Your report could not be sent right now. Please try again in a minute.');
  return parsed.value;
}

/** A short, human description of this device, e.g. "Chrome 131 on Android 14, 412 × 915". */
export function deviceSummary(): string {
  if (typeof navigator === 'undefined') return '';
  const ua = navigator.userAgent;
  const browser =
    /Edg\/(\d+)/.exec(ua)?.[1] ? `Edge ${/Edg\/(\d+)/.exec(ua)?.[1]}`
    : /SamsungBrowser\/(\d+)/.exec(ua)?.[1] ? `Samsung Internet ${/SamsungBrowser\/(\d+)/.exec(ua)?.[1]}`
    : /Firefox\/(\d+)/.exec(ua)?.[1] ? `Firefox ${/Firefox\/(\d+)/.exec(ua)?.[1]}`
    : /(?:Chrome|CriOS)\/(\d+)/.exec(ua)?.[1] ? `Chrome ${/(?:Chrome|CriOS)\/(\d+)/.exec(ua)?.[1]}`
    : /Version\/(\d+).*Safari/.exec(ua)?.[1] ? `Safari ${/Version\/(\d+).*Safari/.exec(ua)?.[1]}`
    : 'Browser';
  const os =
    /Android (\d+)/.exec(ua)?.[1] ? `Android ${/Android (\d+)/.exec(ua)?.[1]}`
    : /(?:iPhone|iPad).*OS (\d+)/.exec(ua)?.[1] ? `iOS ${/(?:iPhone|iPad).*OS (\d+)/.exec(ua)?.[1]}`
    : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X/.test(ua) ? 'macOS'
    : /Linux/.test(ua) ? 'Linux'
    : 'unknown system';
  const size = typeof window !== 'undefined' ? `, ${window.innerWidth} × ${window.innerHeight}` : '';
  return `${browser} on ${os}${size}`.slice(0, 200);
}
