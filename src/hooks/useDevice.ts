import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { usePrefs } from '@/state/prefs.ts';

/* ---------- Connectivity ---------- */

function subscribeOnline(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

/* ---------- Motion preference ---------- */

const reducedQuery = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

function subscribeReduced(callback: () => void) {
  reducedQuery?.addEventListener('change', callback);
  return () => reducedQuery?.removeEventListener('change', callback);
}

export function useReducedMotion(): boolean {
  const system = useSyncExternalStore(subscribeReduced, () => reducedQuery?.matches ?? false, () => false);
  const pref = usePrefs((s) => s.motion);
  return system || pref === 'reduced';
}

/* ---------- Theme ---------- */

const lightQuery = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: light)') : null;

function subscribeScheme(callback: () => void) {
  lightQuery?.addEventListener('change', callback);
  return () => lightQuery?.removeEventListener('change', callback);
}

export type ResolvedTheme = 'day' | 'night';

/** The theme actually shown: an explicit choice, or the device's light/dark setting. */
export function useResolvedTheme(): ResolvedTheme {
  const pref = usePrefs((s) => s.theme);
  const systemLight = useSyncExternalStore(subscribeScheme, () => lightQuery?.matches ?? false, () => false);
  if (pref === 'day' || pref === 'night') return pref;
  return systemLight ? 'day' : 'night';
}

/* ---------- Haptics ---------- */

export type HapticPattern = 'tap' | 'select' | 'success' | 'warning';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 8,
  select: 12,
  success: [10, 40, 16],
  warning: [24, 60, 24],
};

export function useHaptics() {
  const enabled = usePrefs((s) => s.haptics);
  return useCallback(
    (pattern: HapticPattern = 'tap') => {
      if (!enabled || typeof navigator.vibrate !== 'function') return;
      try {
        navigator.vibrate(PATTERNS[pattern]);
      } catch {
        /* unsupported */
      }
    },
    [enabled],
  );
}

/* ---------- Install (PWA) ---------- */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    installListeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installListeners.forEach((l) => l());
  });
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** Social-app browsers and Android WebViews cannot install web apps. */
export function isInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /FBAN|FBAV|Instagram|LinkedInApp|Snapchat|musical_ly|TikTok|Twitter|MicroMessenger|Line\/|GSA\//i.test(ua) || /; wv\)/.test(ua);
}

export function isAndroid(): boolean {
  return typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
}

export function useInstall() {
  const [, force] = useState(0);
  useEffect(() => {
    const listener = () => force((n) => n + 1);
    installListeners.add(listener);
    return () => {
      installListeners.delete(listener);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return 'unavailable' as const;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    deferredPrompt = null;
    installListeners.forEach((l) => l());
    return choice.outcome;
  }, []);

  return {
    canPrompt: deferredPrompt !== null,
    installed: isStandalone(),
    ios: isIos(),
    android: isAndroid(),
    inApp: isInAppBrowser(),
    install,
  };
}
