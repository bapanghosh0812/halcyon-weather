import { useEffect, useMemo, useState } from 'react';
import { analyze, type Analysis } from '@/core/insights/analyze.ts';
import { RequestFailure } from '@/core/lib/http.ts';
import { reportCrash } from '@/core/usage.ts';
import { selectActivePlace, usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { t } from '@/i18n/active.ts';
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
  /** True for the first moments at a place, while its nearest air monitor is still being asked. */
  airPending: boolean;
}

type AnalyzeInput = Parameters<typeof analyze>;

/**
 * The analysis, whatever happens in it. When live station data or air quality
 * trips it up, the plain forecast is still worth showing; and when even that
 * fails, the screens get an error to show instead of loading for ever.
 */
export function analyzeSafely(...[place, forecast, air, units, now, station, aqiScale]: AnalyzeInput): { analysis: Analysis | null; failed: unknown } {
  let failed: unknown = null;
  for (const [withAir, withStation] of [
    [air, station],
    [air, null],
    [null, null],
  ] as const) {
    try {
      return { analysis: analyze(place, forecast, withAir, units, now, withStation, aqiScale), failed: null };
    } catch (error) {
      failed = error;
      reportCrash(error, 'render');
    }
  }
  return { analysis: null, failed };
}

/** The nearest monitor's reading is worth this wait; after it, the model's estimate is shown until the reading arrives. */
const MONITOR_WAIT_MS = 7000;

/** Whether something is still being waited for, for at most `ms` per `key`. */
function useBriefWait(waiting: boolean, key: string, ms: number): boolean {
  const [over, setOver] = useState<string | null>(null);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => setOver(key), ms);
    return () => window.clearTimeout(timer);
  }, [waiting, key, ms]);
  return waiting && over !== key;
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
  // An estimate that turns from "very poor" into a measured "poor" a second later only alarms people.
  const airPending = useBriefWait(station.isLoading, place?.id ?? '', MONITOR_WAIT_MS);

  const { analysis, failed } = useMemo(() => {
    if (!place || !forecast.data) return { analysis: null, failed: null };
    return analyzeSafely(place, forecast.data, airPending ? null : (air.data ?? null), units, now, station.data ?? null, aqiScale);
    // `lang` changes the words, which the analysis reads through t().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place, forecast.data, air.data, airPending, units, now, station.data, aqiScale, lang]);

  // Offline, the retries wait for the connection without ever failing: say so instead of loading on.
  const waiting = forecast.fetchStatus === 'paused' && !forecast.data;

  return {
    analysis,
    isLoading: forecast.isLoading,
    isFetching: forecast.isFetching || air.isFetching || station.isFetching,
    error: forecast.error ?? failed ?? (waiting ? (forecast.failureReason ?? new RequestFailure('offline', t().errors.offline)) : null),
    refetch: () => Promise.all([forecast.refetch(), air.refetch(), station.refetch()]),
    // The newest successful download of any live source.
    updatedAt: Math.max(forecast.dataUpdatedAt, air.dataUpdatedAt, station.dataUpdatedAt) || forecast.data?.fetchedAt || null,
    hasPlace: place !== null,
    airPending: airPending || air.isLoading,
  };
}
