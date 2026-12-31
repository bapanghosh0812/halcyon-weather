import {
  CRASH_ENDPOINT,
  PULSE_ENDPOINT,
  scrubMessage,
  type CrashRequest,
  type Platform,
  type PulseRequest,
  type Surface,
} from '@shared/usage-contract.ts';

/**
 * Anonymous usage counts and crash reports.
 *
 * Once a day Halcyon sends one small signal ("opened", plus where and on what
 * kind of device). Errors are sent with the message cleaned of anything
 * personal. The only thing kept on the device for this is the date of the last
 * signal, so that opening the app again does not send another; it never leaves
 * the device. Both stop when the person switches "Anonymous usage and crash
 * reports" off, or when the browser sends Global Privacy Control or Do Not
 * Track.
 */

export interface UsageContext {
  /** The person's choice in Settings. */
  enabled: () => boolean;
  alertsOn: () => boolean;
  screen: () => string;
}

let context: UsageContext = { enabled: () => true, alertsOn: () => false, screen: () => 'unknown' };
const PULSE_KEY = 'halcyon.pulseDay';
let lastPulseDay = '';
let crashesSent = 0;
const crashSeen = new Set<string>();
const MAX_CRASHES_PER_SESSION = 5;

export function configureUsage(next: UsageContext): void {
  context = next;
}

/** True when the browser asks sites not to track (Global Privacy Control or Do Not Track). */
export function browserOptsOut(nav: Partial<Navigator> & { globalPrivacyControl?: boolean } = typeof navigator === 'undefined' ? {} : navigator): boolean {
  return nav.globalPrivacyControl === true || nav.doNotTrack === '1';
}

const allowed = () => typeof window !== 'undefined' && context.enabled() && !browserOptsOut();

/** Where this copy runs: a browser tab, the installed web app, or the Play Store app. */
export function detectSurface(
  referrer = typeof document === 'undefined' ? '' : document.referrer,
  standalone = typeof window !== 'undefined' &&
    (['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some((mode) => window.matchMedia(`(display-mode: ${mode})`).matches) ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true),
): Surface {
  try {
    if (referrer.startsWith('android-app://')) sessionStorage.setItem('halcyon.surface', 'play');
    if (sessionStorage.getItem('halcyon.surface') === 'play') return 'play';
  } catch {
    if (referrer.startsWith('android-app://')) return 'play';
  }
  return standalone ? 'installed' : 'browser';
}

export function detectPlatform(userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent, touchPoints = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints): Platform {
  const ua = userAgent.toLowerCase();
  if (/android/.test(ua)) return 'android';
  if (/iphone|ipad|ipod/.test(ua) || (/macintosh/.test(ua) && touchPoints > 1)) return 'ios';
  if (/cros/.test(ua)) return 'chromeos';
  if (/windows/.test(ua)) return 'windows';
  if (/macintosh|mac os x/.test(ua)) return 'mac';
  if (/linux/.test(ua)) return 'linux';
  return 'other';
}

const language = () => {
  const primary = (typeof navigator === 'undefined' ? 'en' : (navigator.language ?? 'en')).split('-')[0]?.toLowerCase() ?? 'en';
  return /^[a-z]{2,3}$/.test(primary) ? primary : 'xx';
};

const istDay = (ms: number) => new Date(ms + 19_800_000).toISOString().slice(0, 10);

/** Sends and forgets; true when the server took it. Never lets counting get in the way. */
async function post(url: string, body: unknown): Promise<boolean> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      keepalive: true,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** Whether this device's visit was already counted today. Without storage only this running copy remembers. */
function countedToday(day: string): boolean {
  if (day === lastPulseDay) return true;
  try {
    return localStorage.getItem(PULSE_KEY) === day;
  } catch {
    return false;
  }
}

function rememberCounted(day: string): void {
  try {
    localStorage.setItem(PULSE_KEY, day);
  } catch {
    /* storage is off or full: remembered until the app is closed */
  }
}

/** "Halcyon was opened" (at most once a day per device) or "Halcyon was installed". */
export function sendPulse(kind: PulseRequest['kind'] = 'open'): void {
  if (!allowed()) return;
  const day = istDay(Date.now());
  if (kind === 'open') {
    if (countedToday(day)) return;
    lastPulseDay = day;
  }
  const pulse: PulseRequest = {
    kind,
    version: __APP_VERSION__,
    surface: detectSurface(),
    platform: detectPlatform(),
    lang: language(),
    alerts: context.alertsOn(),
  };
  void post(PULSE_ENDPOINT, pulse).then((counted) => {
    if (counted && kind === 'open') rememberCounted(day);
  });
}

/** Errors that are not Halcyon's to fix: browser extensions, lost connections, cancelled requests. */
export function isNoise(message: string, source = ''): boolean {
  if (!message || message === 'Script error.' || message === 'Script error') return true;
  if (/^(chrome|moz|safari|safari-web)-extension:\/\//.test(source)) return true;
  return /ResizeObserver loop|Failed to fetch|NetworkError|Load failed|network error|The operation was aborted|AbortError|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|QuotaExceededError|The user aborted|cancelled/i.test(
    message,
  );
}

/** The first frame inside Halcyon's own bundle, as "index-abc123.js:12:345". */
export function firstFrame(stack: string | undefined): string | undefined {
  const match = stack?.match(/\/assets\/([\w.-]+\.js):(\d+):(\d+)/);
  return match ? `${match[1]}:${match[2]}:${match[3]}`.slice(0, 120) : undefined;
}

/** Sends one crash report, at most five per session and each kind of error once. */
export function reportCrash(error: unknown, where: CrashRequest['where'], source = ''): void {
  if (!allowed() || crashesSent >= MAX_CRASHES_PER_SESSION) return;
  const raw = error instanceof Error ? `${error.name}: ${error.message}` : typeof error === 'string' ? error : 'Unknown error';
  if (isNoise(raw, source)) return;
  const message = scrubMessage(raw);
  const frame = error instanceof Error ? firstFrame(error.stack) : undefined;
  const key = `${where}|${message}|${frame ?? ''}`;
  if (!message || crashSeen.has(key)) return;
  crashSeen.add(key);
  crashesSent += 1;
  const crash: CrashRequest = {
    version: __APP_VERSION__,
    surface: detectSurface(),
    platform: detectPlatform(),
    where,
    message,
    ...(frame ? { frame } : {}),
    screen: context.screen().slice(0, 20),
  };
  void post(CRASH_ENDPOINT, crash);
}

/** Listens for uncaught errors and unhandled promise rejections, from the very start. */
export function installCrashReporter(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('error', (event) => {
    if (event.filename && !event.filename.startsWith(window.location.origin)) return;
    reportCrash(event.error ?? event.message, 'error', event.filename ?? '');
  });
  window.addEventListener('unhandledrejection', (event) => reportCrash(event.reason, 'promise'));
}

/** Counts the visit now, again after midnight (India time) if the app stays open, and installs. */
export function startUsage(): void {
  if (typeof window === 'undefined') return;
  window.setTimeout(() => sendPulse('open'), 2500);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sendPulse('open');
  });
  window.addEventListener('appinstalled', () => sendPulse('install'));
}
