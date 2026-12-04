import { useMemo } from 'react';
import { analyze, type Analysis } from '@/core/insights/analyze.ts';
import { selectActivePlace, usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { useLang } from '@/i18n/react.ts';
import { useNow } from './useNow.ts';
import { useAirQuality, useForecast, useStation } from './useWeather.ts';

export interface WeatherState {
  analysis: Analysis | null;
  isLoading: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: () => Promise<unknown>;
  updatedAt: number | null;
  hasPlace: boolean;
}

/** The single entry point screens use to read "the weather right now, interpreted". */
export function useWeatherState(): WeatherState {
  const place = usePlaces(selectActivePlace);
  const units = usePrefs((s) => s.units);
  const now = useNow();
  const forecast = useForecast(place);
  const air = useAirQuality(place);
  const station = useStation(place);
  const aqiScale = usePrefs((s) => s.aqiScale);
  // Every sentence in the analysis is written in the app's language, so a switch rewrites them.
  const lang = useLang();

  const analysis = useMemo(() => {
    if (!place || !forecast.data) return null;
    try {
      return analyze(place, forecast.data, air.data ?? null, units, now, station.data ?? null, aqiScale);
    } catch {
      return null;
    }
    // `lang` changes the words, which the analysis reads through t().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place, forecast.data, air.data, units, now, station.data, aqiScale, lang]);

  return {
    analysis,
    isLoading: forecast.isLoading,
    isFetching: forecast.isFetching || air.isFetching || station.isFetching,
    error: forecast.error,
    refetch: () => Promise.all([forecast.refetch(), air.refetch(), station.refetch()]),
    // The newest successful download of any live source.
    updatedAt: Math.max(forecast.dataUpdatedAt, air.dataUpdatedAt, station.dataUpdatedAt) || forecast.data?.fetchedAt || null,
    hasPlace: place !== null,
  };
}
