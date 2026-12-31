import { REPORT_ENDPOINT, reportResponseSchema, reportStatusSchema, type ReportRequest, type ReportResponse } from '@shared/report-contract.ts';
import { safeParse } from '@shared/schema.ts';
import { withTimeLimit } from '@/core/lib/http.ts';
import { readStatus, StatusUnavailable } from '@/core/lib/serverStatus.ts';
import { activeLang, t } from '@/i18n/active.ts';

/** Whether this deployment can deliver reports by email. Throws StatusUnavailable when the server can't be reached. */
export async function fetchReportStatus(signal?: AbortSignal): Promise<boolean> {
  const parsed = safeParse(reportStatusSchema, await readStatus(REPORT_ENDPOINT, signal));
  if (!parsed.ok) throw new StatusUnavailable(t().report.statusUnknown);
  return parsed.value.enabled;
}

export class ReportError extends Error {}

const TIME_LIMIT = 20_000;

export async function sendReport(report: ReportRequest): Promise<ReportResponse> {
  let ok: boolean;
  let data: unknown;
  let today = false;
  try {
    [ok, data] = await withTimeLimit(TIME_LIMIT, async (signal): Promise<[boolean, unknown]> => {
      const response = await fetch(REPORT_ENDPOINT, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(report),
        signal,
      });
      const body: unknown = await response.json().catch((error: unknown) => {
        // Cut off half-way is no answer at all; anything else unreadable is a bad one.
        if (signal.aborted) throw error;
        return null;
      });
      // A limit for the minute says when to come back; without that it is the limit for the day.
      today = response.status === 429 && !response.headers.has('retry-after');
      return [response.ok, body];
    });
  } catch {
    throw new ReportError(t().report.offlineError);
  }
  if (today) throw new ReportError(t().report.dailyLimit);
  if (!ok) {
    const message = (data as { error?: { message?: unknown } } | null)?.error?.message;
    // The server explains in English; other languages get the general message.
    throw new ReportError(typeof message === 'string' && activeLang() === 'en' ? message : t().report.failed);
  }
  const parsed = safeParse(reportResponseSchema, data);
  if (!parsed.ok) throw new ReportError(t().report.failed);
  return parsed.value;
}

/** A short description of this device in words that need no translation, e.g. "Chrome 131, Android 14, 412 × 915". */
export function deviceSummary(): string {
  if (typeof navigator === 'undefined') return '';
  const ua = navigator.userAgent;
  const browser =
    /Edg\/(\d+)/.exec(ua)?.[1] ? `Edge ${/Edg\/(\d+)/.exec(ua)?.[1]}`
    : /SamsungBrowser\/(\d+)/.exec(ua)?.[1] ? `Samsung Internet ${/SamsungBrowser\/(\d+)/.exec(ua)?.[1]}`
    : /Firefox\/(\d+)/.exec(ua)?.[1] ? `Firefox ${/Firefox\/(\d+)/.exec(ua)?.[1]}`
    : /(?:Chrome|CriOS)\/(\d+)/.exec(ua)?.[1] ? `Chrome ${/(?:Chrome|CriOS)\/(\d+)/.exec(ua)?.[1]}`
    : /Version\/(\d+).*Safari/.exec(ua)?.[1] ? `Safari ${/Version\/(\d+).*Safari/.exec(ua)?.[1]}`
    : '';
  const os =
    /Android (\d+)/.exec(ua)?.[1] ? `Android ${/Android (\d+)/.exec(ua)?.[1]}`
    : /(?:iPhone|iPad).*OS (\d+)/.exec(ua)?.[1] ? `iOS ${/(?:iPhone|iPad).*OS (\d+)/.exec(ua)?.[1]}`
    : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X/.test(ua) ? 'macOS'
    : /Linux/.test(ua) ? 'Linux'
    : '';
  const size = typeof window !== 'undefined' ? `${window.innerWidth} × ${window.innerHeight}` : '';
  return [browser, os, size].filter(Boolean).join(', ').slice(0, 200);
}
