import { useEffect, type ComponentType } from 'react';
import { AssistantScreen } from '@/features/assistant/AssistantScreen.tsx';
import { ForecastScreen } from '@/features/forecast/ForecastScreen.tsx';
import { SheetHost } from '@/features/help/SheetHost.tsx';
import { Onboarding } from '@/features/onboarding/Onboarding.tsx';
import { PlacesScreen } from '@/features/places/PlacesScreen.tsx';
import { SettingsScreen } from '@/features/settings/SettingsScreen.tsx';
import { OfflineBanner, UpdatePrompt, UpdatingOverlay } from '@/features/shell/SystemBanners.tsx';
import { AlertSync, useNotificationClicks } from '@/hooks/useAlerts.ts';
import { startUpdates } from './updates.ts';
import { TabBar } from '@/features/shell/TabBar.tsx';
import { SkyBackdrop } from '@/features/sky/SkyBackdrop.tsx';
import { TodayScreen } from '@/features/today/TodayScreen.tsx';
import { isStandalone, useResolvedTheme } from '@/hooks/useDevice.ts';
import { useAutoLocation } from '@/hooks/useLocationSync.ts';
import { TABS, useNav, type Tab } from '@/state/nav.ts';
import { usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { ToastHost } from '@/ui/Toast.tsx';
import styles from './App.module.css';
import { WeatherProvider } from './WeatherProvider.tsx';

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
    const name = (params.get('name') ?? '').replace(/[^\p{L}\p{N}\s.,'()-]/gu, '').trim().slice(0, 80);
    if (name && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && params.has('lat') && params.has('lon')) {
      const clean = (v: string | null) => (v ?? '').replace(/[^\p{L}\p{N}\s.,'()-]/gu, '').trim().slice(0, 80) || undefined;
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

  return (
    <WeatherProvider>
      <SkyBackdrop />
      <div className={styles.frame}>
        <OfflineBanner />
        <main className={styles.stage}>
          {SCREENS.map(([id, Screen]) => (
            <div key={id} className={styles.slot} hidden={tab !== id} inert={tab !== id}>
              <Screen />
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
