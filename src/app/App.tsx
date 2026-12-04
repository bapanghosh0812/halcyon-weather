import { lazy, Suspense, useEffect, type ComponentType } from 'react';
import { SheetHost } from '@/features/help/SheetHost.tsx';
import { Onboarding } from '@/features/onboarding/Onboarding.tsx';
import { OfflineBanner, UpdatePrompt, UpdatingOverlay } from '@/features/shell/SystemBanners.tsx';
import { AlertSync, useNotificationClicks } from '@/hooks/useAlerts.ts';
import { startUpdates } from './updates.ts';
import { TabBar } from '@/features/shell/TabBar.tsx';
import { SkyBackdrop } from '@/features/sky/SkyBackdrop.tsx';
import { TodayScreen } from '@/features/today/TodayScreen.tsx';
import { isStandalone, useResolvedTheme } from '@/hooks/useDevice.ts';
import { holdPlaceOnOpen, useAutoLocation } from '@/hooks/useLocationSync.ts';
import { chooseLanguage } from '@/features/settings/chooseLanguage.ts';
import { LANGS, type Lang } from '@shared/langs.ts';
import { TABS, useNav, type Tab } from '@/state/nav.ts';
import { usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { ToastHost } from '@/ui/Toast.tsx';
import styles from './App.module.css';
import { WeatherProvider } from './WeatherProvider.tsx';
import { useT } from '@/i18n/react.ts';

// Today ships with the app; the other tabs are their own files, fetched after Today is on screen.
const loadForecast = () => import('@/features/forecast/ForecastScreen.tsx').then((m) => ({ default: m.ForecastScreen }));
const loadAssistant = () => import('@/features/assistant/AssistantScreen.tsx').then((m) => ({ default: m.AssistantScreen }));
const loadPlaces = () => import('@/features/places/PlacesScreen.tsx').then((m) => ({ default: m.PlacesScreen }));
const loadSettings = () => import('@/features/settings/SettingsScreen.tsx').then((m) => ({ default: m.SettingsScreen }));
const ForecastScreen = lazy(loadForecast);
const AssistantScreen = lazy(loadAssistant);
const PlacesScreen = lazy(loadPlaces);
const SettingsScreen = lazy(loadSettings);

/** Once the browser is idle, fetch the other tabs too, so switching to them is instant. */
function usePreloadTabs() {
  useEffect(() => {
    const run = () => void Promise.all([loadForecast(), loadAssistant(), loadPlaces(), loadSettings()]).catch(() => undefined);
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(run, { timeout: 8000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(run, 3000);
    return () => clearTimeout(id);
  }, []);
}

const SCREENS: [Tab, ComponentType][] = [
  ['today', TodayScreen],
  ['forecast', ForecastScreen],
  ['assistant', AssistantScreen],
  ['places', PlacesScreen],
  ['settings', SettingsScreen],
];

function useDocumentPreferences() {
  const accent = usePrefs((s) => s.accent);
  const motion = usePrefs((s) => s.motion);
  const theme = useResolvedTheme();
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.accent = accent;
    root.dataset.motion = motion;
    root.dataset.theme = theme;
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme === 'day' ? 'light' : 'dark');
  }, [accent, motion, theme]);
}

function useHistorySync() {
  useEffect(() => {
    const onPop = (event: PopStateEvent) => useNav.getState().syncWithHistory(event.state);
    window.addEventListener('popstate', onPop);

    // Deep links from PWA shortcuts (/?tab=assistant) and city pages (/?lat=..&lon=..&name=..)
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('tab');
    const lat = Number(params.get('lat'));
    const lon = Number(params.get('lon'));
    // Letters with their accents and vowel signs (\p{M}: Hindi, Bengali, Tamil…), digits and plain punctuation only.
    const name = (params.get('name') ?? '').replace(/[^\p{L}\p{M}\p{N}\s.,'()-]/gu, '').trim().slice(0, 80);
    if (name && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && params.has('lat') && params.has('lon')) {
      const clean = (v: string | null) => (v ?? '').replace(/[^\p{L}\p{M}\p{N}\s.,'()-]/gu, '').trim().slice(0, 80) || undefined;
      const places = usePlaces.getState();
      const countryCode = clean(params.get('cc'))?.toUpperCase().slice(0, 2);
      places.add({
        id: `ll:${lat.toFixed(3)},${lon.toFixed(3)}`,
        name,
        region: clean(params.get('region')),
        country: clean(params.get('country')),
        countryCode,
        latitude: lat,
        longitude: lon,
      });
      // Like a first search: units follow the place's country until the user picks their own.
      if (!places.gps) usePrefs.getState().applyRegionalUnits(countryCode);
      usePrefs.getState().completeOnboarding();
      holdPlaceOnOpen();
    }
    // Arriving from a page in another language (/?lang=hi): open the app in it, unless the reader already chose a language.
    const lang = params.get('lang');
    if (lang && (LANGS as readonly string[]).includes(lang) && lang !== 'en' && usePrefs.getState().language === 'en') {
      usePrefs.getState().markLanguageOffered();
      void chooseLanguage(lang as Lang);
    }
    if (params.get('install') === '1' && !isStandalone()) {
      window.setTimeout(() => {
        const nav = useNav.getState();
        if (!nav.sheets.some((s) => s.kind === 'install')) nav.openSheet({ kind: 'install' });
      }, 800);
    }
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
    if (requested && (TABS as string[]).includes(requested)) useNav.getState().setTab(requested as Tab);

    return () => window.removeEventListener('popstate', onPop);
  }, []);
}

const WEEK = 7 * 24 * 60 * 60_000;

/** Greets visitors with the install offer shortly after the app opens in a browser. */
function useInstallOffer() {
  useEffect(() => {
    if (isStandalone()) return;
    const dismissed = usePrefs.getState().installDismissedAt;
    if (dismissed && Date.now() - dismissed < WEEK) return;
    const timer = window.setTimeout(() => {
      const nav = useNav.getState();
      if (!isStandalone() && nav.sheets.length === 0) nav.openSheet({ kind: 'install' });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, []);
}

/** Starts the update manager; the first launch after an update shows what changed. */
function useAppUpdates() {
  useEffect(() => {
    startUpdates(() => {
      window.setTimeout(() => {
        const nav = useNav.getState();
        if (usePrefs.getState().onboarded && !nav.sheets.some((s) => s.kind === 'whatsnew')) nav.openSheet({ kind: 'whatsnew' });
      }, 900);
    });
  }, []);
}

export function App() {
  const tab = useNav((s) => s.tab);
  const onboarded = usePrefs((s) => s.onboarded);
  useDocumentPreferences();
  useHistorySync();
  useInstallOffer();
  useAutoLocation();
  useAppUpdates();
  useNotificationClicks();
  usePreloadTabs();
  const w = useT();

  return (
    <WeatherProvider>
      <SkyBackdrop />
      <div className={styles.frame}>
        {/* The first stop for a keyboard or screen reader: straight past the chrome to the forecast. */}
        <a
          className={styles.skip}
          href="#main"
          onClick={(event) => {
            event.preventDefault();
            document.getElementById('main')?.focus();
          }}
        >
          {w.a11y.skip}
        </a>
        <OfflineBanner />
        <main id="main" tabIndex={-1} className={styles.stage}>
          {SCREENS.map(([id, Screen]) => (
            <div key={id} className={styles.slot} hidden={tab !== id} inert={tab !== id}>
              <Suspense fallback={null}>
                <Screen />
              </Suspense>
            </div>
          ))}
        </main>
        <TabBar />
      </div>
      <SheetHost />
      <ToastHost />
      <UpdatePrompt />
      <UpdatingOverlay />
      <AlertSync />
      {onboarded ? null : <Onboarding />}
    </WeatherProvider>
  );
}
