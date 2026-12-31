import { registerSW } from 'virtual:pwa-register';
import { create } from 'zustand';
import { isStandalone } from '@/hooks/useDevice.ts';
import { fill, t } from '@/i18n/active.ts';
import { useChat } from '@/state/chat.ts';
import { toast } from '@/ui/toast-store.ts';
import { firstForecast } from './firstForecast.ts';
import { isFirstLaunchOfVersion } from './versionNotes.ts';

/**
 * Keeps every installed copy of Halcyon on the latest version.
 *
 * - Checks when the app opens, whenever it returns to the foreground and
 *   every 30 minutes while it stays open.
 * - A new version found right after opening is installed straight away,
 *   before the person has started doing anything.
 * - One found mid-use waits (with a banner) and installs the next time the
 *   app goes to the background, so nobody loses what they were doing. On a
 *   desktop, where a window can stay open for hours, switching to another
 *   window for a few seconds or leaving Halcyon untouched for two minutes
 *   counts as leaving it.
 * - Settings offers a manual "Check for updates" that installs at once.
 * - When another tab or window installed the update, this one follows at its
 *   own next quiet moment.
 * - The first launch with a new version number opens "What's new"; smaller
 *   updates are silent.
 */

export type UpdateStatus = 'idle' | 'checking' | 'available' | 'updating' | 'current' | 'unsupported' | 'error';

interface UpdateState {
  status: UpdateStatus;
  available: boolean;
  /** The banner was dismissed for this session. */
  deferred: boolean;
  lastCheckedAt: number | null;
}

const CHECK_EVERY = 30 * 60_000;
const FRESH_START = 30_000;
/** A desktop window nobody has touched for this long is treated as left. */
const IDLE_INSTALL = 2 * 60_000;
/** How long another window must stay in front before an update installs. */
const AWAY_INSTALL = 3_000;
/** Automatic installs are spaced out, so a version that cannot take over never causes a reload loop. */
const AUTO_INSTALL_GAP = 2 * 60_000;
const AUTO_KEY = 'halcyon.autoInstallAt';
const CHECKED_KEY = 'halcyon.updateCheckedAt';

function readNumber(key: string): number | null {
  try {
    const value = Number(window.localStorage.getItem(key));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: nothing to remember */
  }
}

export const useUpdates = create<UpdateState>()(() => ({
  status: 'idle',
  available: false,
  deferred: false,
  lastCheckedAt: typeof window === 'undefined' ? null : readNumber(CHECKED_KEY),
}));

let registration: ServiceWorkerRegistration | undefined;
let updateSW: ((reloadPage?: boolean) => Promise<void>) | undefined;
let resumedAt = Date.now();
/** The last tap, key or scroll in this window. */
let lastActiveAt = 0;
/** Another tab already switched to the new version: only a reload is left to do here. */
let takenOver = false;
let started = false;

function markChecked(): void {
  const now = Date.now();
  write(CHECKED_KEY, String(now));
  useUpdates.setState({ lastCheckedAt: now });
}

/** Resolves true once a newly found version has finished downloading. */
function waitForInstalled(reg: ServiceWorkerRegistration, timeoutMs: number): Promise<boolean> {
  if (reg.waiting) return Promise.resolve(true);
  const worker = reg.installing;
  if (!worker) return Promise.resolve(false);
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(Boolean(reg.waiting)), timeoutMs);
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' || worker.state === 'activated') {
        window.clearTimeout(timer);
        resolve(true);
      } else if (worker.state === 'redundant') {
        window.clearTimeout(timer);
        resolve(false);
      }
    });
  });
}

/**
 * True while switching versions would lose something: an answer being written
 * or read aloud, a field being typed in, or unsent text in any box (a report,
 * a question, a search). Automatic installs wait for a quieter moment;
 * Settings can still install at once.
 */
export function busyHere(doc: Document = document): boolean {
  if (useChat.getState().messages.some((m) => m.status === 'streaming')) return true;
  if ('speechSynthesis' in window && window.speechSynthesis.speaking) return true;
  const active = doc.activeElement;
  if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || (active instanceof HTMLElement && active.isContentEditable)) return true;
  const boxes = doc.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('textarea, input[type="text"], input[type="email"], input[type="search"], input:not([type])');
  return Array.from(boxes).some((box) => box.tabIndex >= 0 && box.value.trim().length > 0);
}

/** A card or the welcome is open: nothing would be lost, but it must not close under someone's eyes. */
export const cardOpen = (): boolean => document.querySelector('[role="dialog"]') !== null;

function autoInstallAllowed(): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(AUTO_KEY));
    if (Number.isFinite(last) && last > 0 && Date.now() - last < AUTO_INSTALL_GAP) return false;
    window.sessionStorage.setItem(AUTO_KEY, String(Date.now()));
    return true;
  } catch {
    return true;
  }
}

/** An automatic install: only with a version waiting, and never in the middle of something. */
function installQuietly(): void {
  if (useUpdates.getState().available && !busyHere() && autoInstallAllowed()) void installUpdate();
}

/** Installs the waiting version and reloads into it. */
export async function installUpdate(): Promise<void> {
  if (!updateSW) return;
  useUpdates.setState({ status: 'updating' });
  if (takenOver) {
    window.location.reload();
    return;
  }
  // If the new worker is already in control (another tab took it), a reload is all that is left.
  window.setTimeout(() => window.location.reload(), 6000);
  await updateSW(true);
}

/**
 * Asks the server for a newer version. `manual` checks report their result
 * to the person; background checks stay silent.
 */
export async function checkForUpdates({ manual = false } = {}): Promise<UpdateStatus> {
  const state = useUpdates.getState();
  if (state.status === 'updating') return 'updating';
  if (!registration) {
    if (manual) useUpdates.setState({ status: 'unsupported' });
    return 'unsupported';
  }
  if (!navigator.onLine) {
    if (manual) useUpdates.setState({ status: 'error' });
    return 'error';
  }
  if (manual) useUpdates.setState({ status: 'checking' });
  try {
    await registration.update();
    const found = (await waitForInstalled(registration, 25_000)) || useUpdates.getState().available;
    markChecked();
    const status: UpdateStatus = found ? 'available' : 'current';
    useUpdates.setState({ status, available: found || useUpdates.getState().available });
    return status;
  } catch {
    if (manual) useUpdates.setState({ status: 'error' });
    return 'error';
  }
}

function onNewVersion(): void {
  useUpdates.setState({ available: true, status: 'available' });
  // Just opened or just came back, and nothing touched yet: install now, before anything is in progress.
  const untouched = Date.now() - resumedAt < FRESH_START && lastActiveAt <= resumedAt;
  if ((untouched && !cardOpen()) || document.visibilityState === 'hidden') installQuietly();
}

/** The new version is in charge of this page: at once when it was asked for here, otherwise when nobody is busy. */
function onTakenOver(): void {
  if (useUpdates.getState().status === 'updating') {
    window.location.reload();
    return;
  }
  takenOver = true;
  useUpdates.setState({ available: true, status: 'available' });
  if (document.visibilityState === 'hidden') installQuietly();
}

/** Greets the first launch with a new version number with a toast and the release notes. */
function announceNewVersion(onAnnounce: () => void): void {
  let storage: Storage;
  try {
    storage = window.localStorage;
  } catch {
    return;
  }
  if (isFirstLaunchOfVersion(storage, __APP_VERSION__, isStandalone())) {
    toast(fill(t().install.updatedTo, { version: __APP_VERSION__ }), 'success');
    onAnnounce();
  }
}

export function startUpdates(onAnnounce: () => void): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  announceNewVersion(onAnnounce);

  if (!('serviceWorker' in navigator)) {
    useUpdates.setState({ status: 'unsupported' });
    return;
  }

  // A first visit copies the app for offline use: over a megabyte that would compete with the
  // first forecast on a slow line. With a copy in place already, the check for a new version is immediate.
  if (navigator.serviceWorker.controller) register();
  else void firstForecast.then(register);

  watchForQuietMoments();
}

function register(): void {
  updateSW = registerSW({
    immediate: true,
    onNeedRefresh: onNewVersion,
    onNeedReload: onTakenOver,
    onOfflineReady() {
      toast(t().install.offlineReady, 'success');
    },
    onRegisteredSW(_url, reg) {
      registration = reg;
      markChecked();
      window.setInterval(() => void checkForUpdates(), CHECK_EVERY);
    },
    onRegisterError() {
      useUpdates.setState({ status: 'unsupported' });
    },
  });
}

function watchForQuietMoments(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      resumedAt = Date.now();
      void checkForUpdates();
    } else {
      // Leaving the app is the quietest moment to switch versions.
      installQuietly();
    }
  });

  // Desktop: coming back to the window counts as returning to the app...
  let awayTimer: number | undefined;
  window.addEventListener('focus', () => {
    window.clearTimeout(awayTimer);
    const last = useUpdates.getState().lastCheckedAt;
    if (!last || Date.now() - last > 5 * 60_000) {
      resumedAt = Date.now();
      void checkForUpdates();
    }
  });
  // ...and another window staying in front for a few seconds counts as leaving it.
  window.addEventListener('blur', () => {
    window.clearTimeout(awayTimer);
    awayTimer = window.setTimeout(() => {
      if (!document.hasFocus()) installQuietly();
    }, AWAY_INSTALL);
  });
  // A window left untouched for a while is also a quiet moment, unless someone is typing.
  const idleSince = Date.now();
  const markActive = () => {
    lastActiveAt = Date.now();
  };
  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const) window.addEventListener(type, markActive, { passive: true, capture: true });
  window.setInterval(() => {
    if (Date.now() - Math.max(lastActiveAt, idleSince) >= IDLE_INSTALL && !cardOpen()) installQuietly();
  }, 30_000);
}

export function deferUpdateBanner(): void {
  useUpdates.setState({ deferred: true });
}
