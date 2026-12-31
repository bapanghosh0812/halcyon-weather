import { Suspense, useEffect, useState, type ComponentType } from 'react';
import { SheetHost } from '@/features/help/SheetHost.tsx';
import { Onboarding } from '@/features/onboarding/Onboarding.tsx';
import { OfflineBanner, UpdatePrompt, UpdatingOverlay } from '@/features/shell/SystemBanners.tsx';
import { AlertSync, useNotificationClicks } from '@/hooks/useAlerts.ts';
import { useFirstPlace } from './firstPlace.ts';
import { firstForecast, markFirstForecast } from './firstForecast.ts';
import { lazyRetry } from './lazyRetry.ts';
import { PartBoundary } from './PartBoundary.tsx';
import { busyHere, cardOpen, startUpdates } from './updates.ts';
import { ScreenSkeleton } from '@/features/shell/States.tsx';
import { TabBar } from '@/features/shell/TabBar.tsx';
import { SkyBackdrop } from '@/features/sky/SkyBackdrop.tsx';
import { TodayScreen } from '@/features/today/TodayScreen.tsx';
import { isInAppBrowser, isStandalone, useResolvedTheme } from '@/hooks/useDevice.ts';
import { holdPlaceOnOpen, useAutoLocation } from '@/hooks/useLocationSync.ts';
import { chooseLanguage } from '@/features/settings/chooseLanguage.ts';
import { LANGS, type Lang } from '@shared/langs.ts';
import { startHistory, TABS, useNav, type Tab } from '@/state/nav.ts';
import { usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { knownSinceEarlierDay, takeOffer } from '@/state/visit.ts';
import { ToastHost } from '@/ui/Toast.tsx';
import styles from './App.module.css';
import { useWeather, WeatherProvider } from './WeatherProvider.tsx';
import { useT } from '@/i18n/react.ts';

// Today ships with the app; the other tabs are their own files, fetched once the first forecast is here.
const loadForecast = () => import('@/features/forecast/ForecastScreen.tsx').then((m) => ({ default: m.ForecastScreen }));
const loadAssistant = () => import('@/features/assistant/AssistantScreen.tsx').then((m) => ({ default: m.AssistantScreen }));
const loadPlaces = () => import('@/features/places/PlacesScreen.tsx').then((m) => ({ default: m.PlacesScreen }));
const loadSettings = () => import('@/features/settings/SettingsScreen.tsx').then((m) => ({ default: m.SettingsScreen }));
const ForecastScreen = lazyRetry(loadForecast);
const AssistantScreen = lazyRetry(loadAssistant);
const PlacesScreen = lazyRetry(loadPlaces);
const SettingsScreen = lazyRetry(loadSettings);

/** Once the first forecast is here and the browser is idle, fetch the other tabs too, so switching to them is instant. */
function usePreloadTabs() {
  useEffect(() => {
    let cancelled = false;
    const run = () => {
      // One that fails here is asked for again when its tab is opened.
      if (!cancelled) void Promise.allSettled([loadForecast(), loadAssistant(), loadPlaces(), loadSettings()]);
    };
    void firstForecast.then(() => {
      if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 5000 });
      else setTimeout(run, 1000);
    });
    return () => {
      cancelled = true;
    };
  }, []);
}

/** Tells the downloads that waited for it that the first forecast is on screen. */
function FirstForecastSignal(): null {
  const { analysis } = useWeather();
  const here = analysis !== null;
  useEffect(() => {
    if (here) markFirstForecast();
  }, [here]);
  return null;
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

  const title = useT().shell.documentTitle;
  useEffect(() => {
    document.title = title;
  }, [title]);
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
      const firstPlace = !places.gps && places.saved.length === 0;
      places.add({
        id: `ll:${lat.toFixed(3)},${lon.toFixed(3)}`,
        name,
        region: clean(params.get('region')),
        country: clean(params.get('country')),
        countryCode,
        latitude: lat,
        longitude: lon,
      });
      // Like a first search: units follow the first place's country until the user picks their own.
      if (firstPlace) usePrefs.getState().applyRegionalUnits(countryCode);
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
    startHistory();
    if (requested && (TABS as string[]).includes(requested)) useNav.getState().setTab(requested as Tab);

    return () => window.removeEventListener('popstate', onPop);
  }, []);
}

const WEEK = 7 * 24 * 60 * 60_000;
const INSTALL_OFFER_AFTER = 20_000;

/**
 * Offers the installed app to people who came back on another day, once they
 * have had time to read the weather. First visits only see the banner on
 * Today, and social apps' built-in browsers cannot install anything.
 */
function useInstallOffer() {
  useEffect(() => {
    if (isStandalone() || isInAppBrowser() || !knownSinceEarlierDay()) return;
    const dismissed = usePrefs.getState().installDismissedAt;
    if (dismissed && Date.now() - dismissed < WEEK) return;
    const timer = window.setInterval(() => {
      const prefs = usePrefs.getState();
      // Never over the welcome, another card, or something being written: look again later.
      if (document.visibilityState !== 'visible' || !prefs.onboarded || cardOpen() || busyHere()) return;
      window.clearInterval(timer);
      if (isStandalone() || !takeOffer('install')) return;
      // Counted when it opens: most people close it with Back, which tells the sheet nothing.
      prefs.dismissInstall();
      useNav.getState().openSheet({ kind: 'install' });
    }, INSTALL_OFFER_AFTER);
    return () => window.clearInterval(timer);
  }, []);
}

/** Starts the update manager; the first launch with a new version number shows what changed. */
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
  const asking = useFirstPlace((s) => s.asking);
  const welcome = !usePrefs((s) => s.onboarded) && !asking;
  const tour = useNav((s) => s.tour);
  // A tab starts working (and asking the server for things) the first time it is opened, then stays as it was left.
  const [opened, setOpened] = useState<ReadonlySet<Tab>>(() => new Set<Tab>(['today']));
  if (!opened.has(tab)) setOpened(new Set(opened).add(tab));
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
              {opened.has(id) ? (
                <PartBoundary>
                  <Suspense fallback={<ScreenSkeleton label={w.tabs[id]} />}>
                    <Screen />
                  </Suspense>
                </PartBoundary>
              ) : null}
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
      <FirstForecastSignal />
      {welcome || tour ? <Onboarding /> : null}
    </WeatherProvider>
  );
}
