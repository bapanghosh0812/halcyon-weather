import { useEffect, type ComponentType } from 'react';
import { AssistantScreen } from '@/features/assistant/AssistantScreen.tsx';
import { ForecastScreen } from '@/features/forecast/ForecastScreen.tsx';
import { SheetHost } from '@/features/help/SheetHost.tsx';
import { Onboarding } from '@/features/onboarding/Onboarding.tsx';
import { PlacesScreen } from '@/features/places/PlacesScreen.tsx';
import { SettingsScreen } from '@/features/settings/SettingsScreen.tsx';
import { OfflineBanner, UpdatePrompt } from '@/features/shell/SystemBanners.tsx';
import { TabBar } from '@/features/shell/TabBar.tsx';
import { SkyBackdrop } from '@/features/sky/SkyBackdrop.tsx';
import { TodayScreen } from '@/features/today/TodayScreen.tsx';
import { TABS, useNav, type Tab } from '@/state/nav.ts';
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
  useEffect(() => {
    document.documentElement.dataset.accent = accent;
    document.documentElement.dataset.motion = motion;
  }, [accent, motion]);
}

function useHistorySync() {
  useEffect(() => {
    const onPop = (event: PopStateEvent) => useNav.getState().syncWithHistory(event.state);
    window.addEventListener('popstate', onPop);

    // Deep links from PWA shortcuts, e.g. /?tab=assistant
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('tab');
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
    if (requested && (TABS as string[]).includes(requested)) useNav.getState().setTab(requested as Tab);

    return () => window.removeEventListener('popstate', onPop);
  }, []);
}

export function App() {
  const tab = useNav((s) => s.tab);
  const onboarded = usePrefs((s) => s.onboarded);
  useDocumentPreferences();
  useHistorySync();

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
      {onboarded ? null : <Onboarding />}
    </WeatherProvider>
  );
}
