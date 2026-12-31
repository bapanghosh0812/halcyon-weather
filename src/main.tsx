import '@fontsource-variable/bodoni-moda/opsz.css';
import '@fontsource-variable/instrument-sans/index.css';
import '@fontsource-variable/manrope/index.css';
import './styles/tokens.css';
import './styles/base.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { ErrorBoundary } from './app/ErrorBoundary.tsx';
import { findFirstPlace } from './app/firstPlace.ts';
import { AppProviders } from './app/providers.tsx';
import { configureUsage, installCrashReporter, startUsage } from './core/usage.ts';
import { switchLanguage, switchLanguageWithin } from './i18n/load.ts';
import { useNav } from './state/nav.ts';
import { usePrefs } from './state/prefs.ts';
import { noteVisit } from './state/visit.ts';

configureUsage({
  enabled: () => usePrefs.getState().usageStats !== false,
  alertsOn: () => usePrefs.getState().alerts.enabled && typeof Notification !== 'undefined' && Notification.permission === 'granted',
  screen: () => useNav.getState().tab,
});
installCrashReporter();
startUsage();
noteVisit();
void findFirstPlace();

const container = document.getElementById('root');
if (!container) throw new Error('Root element missing');
const root = container;

function render() {
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary>
        <AppProviders>
          <App />
        </AppProviders>
      </ErrorBoundary>
    </StrictMode>,
  );
}

// The chosen language's words load before the first paint (they are cached
// after the first time), so the app never flashes English first. A slow
// network gets English after a moment and switches as soon as they arrive.
const language = usePrefs.getState().language;
if (language === 'en') render();
else {
  void switchLanguageWithin(language, 2500).then((ready) => {
    render();
    if (ready) return;
    // Not saved on this phone and no connection: try again each time the connection returns.
    const again = () => {
      if (usePrefs.getState().language !== language) window.removeEventListener('online', again);
      else void switchLanguage(language).then((done) => done && window.removeEventListener('online', again));
    };
    window.addEventListener('online', again);
    again();
  });
}
