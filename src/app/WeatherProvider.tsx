import { createContext, useContext, type ReactNode } from 'react';
import { useWeatherState, type WeatherState } from '@/hooks/useAnalysis.ts';

const WeatherContext = createContext<WeatherState | null>(null);

/** Computes the interpreted weather once for the whole app. */
export function WeatherProvider({ children }: { children: ReactNode }) {
  const state = useWeatherState();
  return <WeatherContext.Provider value={state}>{children}</WeatherContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWeather(): WeatherState {
  const value = useContext(WeatherContext);
  if (!value) throw new Error('useWeather must be used inside <WeatherProvider>');
  return value;
}
