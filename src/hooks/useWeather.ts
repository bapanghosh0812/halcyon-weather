import { keepPreviousData, useQuery, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { fetchAirQuality, fetchForecast, fetchSnapshots, roundCoord, findNearby, mergePlaces, searchWorld } from '@/core/weather/api.ts';
import { withEarlierHours } from '@/core/weather/carry.ts';
import { fetchUsual } from '@/core/weather/usual.ts';
import { cellOf } from '@shared/map-cells.ts';
import { fetchStation } from '@/core/weather/station.ts';
import type { Forecast, Place } from '@/core/weather/model.ts';
import { useLang } from '@/i18n/react.ts';

const MINUTE = 60_000;
/** Live data: checked every 10 minutes while the app is open, and on return after 5. */
export const LIVE_INTERVAL = 10 * MINUTE;
const FRESH_FOR = 5 * MINUTE;
/** Forecasts and modelled air change about hourly, and every request counts against a shared free limit. */
const FORECAST_EVERY = 15 * MINUTE;

const coordKey = (place: Place | null) => (place ? [roundCoord(place.latitude), roundCoord(place.longitude)] : ['none']);

/** About 5 km: a refreshed position of the same spot, not another place. */
const SAME_SPOT = 0.05;

/**
 * Whether the forecast on screen may stay while the next one loads. Only when
 * the current location moved a little: another city's numbers must never
 * appear under a new name.
 */
export function sameSpot(shownKey: readonly unknown[] | undefined, place: Place | null): boolean {
  const [, latitude, longitude] = shownKey ?? [];
  if (!place || typeof latitude !== 'number' || typeof longitude !== 'number') return false;
  return Math.abs(latitude - place.latitude) < SAME_SPOT && Math.abs(longitude - place.longitude) < SAME_SPOT;
}

/** The live queries of one place, for screens and for questions about another city. */
export const forecastQuery = (place: Place) => ({
  queryKey: ['forecast', ...coordKey(place)],
  queryFn: async ({ signal, client, queryKey }: { signal: AbortSignal; client: QueryClient; queryKey: QueryKey }) =>
    withEarlierHours(await fetchForecast(place.latitude, place.longitude, signal, place.timezone), client.getQueryData<Forecast>(queryKey)),
  staleTime: FORECAST_EVERY,
});
export const airQuery = (place: Place) => ({
  queryKey: ['air', ...coordKey(place)],
  queryFn: ({ signal }: { signal: AbortSignal }) => fetchAirQuality(place.latitude, place.longitude, signal),
  staleTime: FORECAST_EVERY,
});
export const stationQuery = (place: Place) => ({
  queryKey: ['station', place.latitude.toFixed(2), place.longitude.toFixed(2)],
  queryFn: ({ signal }: { signal: AbortSignal }) => fetchStation(place.latitude, place.longitude, signal),
  staleTime: FRESH_FOR,
});

export function useForecast(place: Place | null) {
  return useQuery({
    queryKey: ['forecast', ...coordKey(place)],
    queryFn: async ({ signal, client, queryKey }) =>
      withEarlierHours(await fetchForecast(place!.latitude, place!.longitude, signal, place!.timezone), client.getQueryData<Forecast>(queryKey)),
    enabled: place !== null,
    staleTime: FORECAST_EVERY,
    gcTime: 24 * 60 * MINUTE,
    refetchInterval: FORECAST_EVERY,
    refetchIntervalInBackground: false,
    placeholderData: (shown, query) => (sameSpot(query?.queryKey, place) ? shown : undefined),
  });
}

export function useAirQuality(place: Place | null) {
  return useQuery({
    queryKey: ['air', ...coordKey(place)],
    queryFn: ({ signal }) => fetchAirQuality(place!.latitude, place!.longitude, signal),
    enabled: place !== null,
    staleTime: FORECAST_EVERY,
    gcTime: 24 * 60 * MINUTE,
    refetchInterval: FORECAST_EVERY,
    refetchIntervalInBackground: false,
    retry: 1,
  });
}

const QUICK_AGAIN = 4000;
const asked = new WeakMap<object, { at: number; times: number }>();

/**
 * An answer marked incomplete had a lookup still running on the server, which
 * has finished a few seconds later: ask again quietly, at most twice.
 */
export function stationInterval(query: object, updatedAt: number, incomplete: boolean | undefined): number {
  const seen = asked.get(query) ?? { at: 0, times: 0 };
  if (updatedAt !== seen.at) asked.set(query, { at: updatedAt, times: incomplete ? seen.times + 1 : 0 });
  const { times } = asked.get(query) ?? seen;
  return times === 1 || times === 2 ? QUICK_AGAIN : LIVE_INTERVAL;
}

/** Nearest official weather and air-quality stations (refreshed every 10 minutes). */
export function useStation(place: Place | null) {
  return useQuery({
    queryKey: ['station', ...(place ? [place.latitude.toFixed(2), place.longitude.toFixed(2)] : ['none'])],
    queryFn: ({ signal }) => fetchStation(place!.latitude, place!.longitude, signal),
    enabled: place !== null,
    staleTime: FRESH_FOR,
    refetchInterval: (query) => stationInterval(query, query.state.dataUpdatedAt, query.state.data?.incomplete),
    refetchIntervalInBackground: false,
    retry: 2,
  });
}

/** Usual temperatures around a place: averages that never change, so one download lasts. */
export function useUsual(latitude: number, longitude: number) {
  return useQuery({
    queryKey: ['usual', cellOf(latitude, longitude)],
    queryFn: ({ signal }) => fetchUsual(latitude, longitude, signal),
    staleTime: 30 * 24 * 60 * MINUTE,
    gcTime: 30 * 24 * 60 * MINUTE,
    retry: 1,
  });
}

export function useSnapshots(places: Place[]) {
  return useQuery({
    // In a fixed order: sorting the list by hand asks for nothing new.
    queryKey: ['snapshots', 'v2', ...places.map((p) => `${roundCoord(p.latitude)},${roundCoord(p.longitude)}`).sort()],
    queryFn: ({ signal }) => fetchSnapshots(places, signal),
    enabled: places.length > 0,
    staleTime: FORECAST_EVERY,
    gcTime: 24 * 60 * MINUTE,
    refetchInterval: FORECAST_EVERY,
    refetchIntervalInBackground: false,
    placeholderData: keepPreviousData,
  });
}

export function useDebounced<T>(value: T, delay = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/**
 * Search as the person types: the site's own files answer at once; the world's geocoders are asked
 * only when those are not enough, and after a longer pause.
 */
export function usePlaceSearch(query: string, preferCountry?: string, near?: { latitude: number; longitude: number }) {
  const trimmed = query.trim();
  const numeric = /^\d+$/.test(trimmed);
  const quick = useDebounced(trimmed, 60);
  const settled = useDebounced(trimmed, numeric ? 450 : 400);
  const lang = useLang();
  const where = near ? `${near.latitude.toFixed(1)},${near.longitude.toFixed(1)}` : '';
  const own = useQuery({
    queryKey: ['find', quick.toLowerCase(), preferCountry ?? '', where, lang],
    queryFn: () => findNearby(quick, preferCountry, near),
    enabled: quick.length >= 2 && !/\d{4}/.test(quick),
    staleTime: 60 * MINUTE,
    // Files already read answer without a connection.
    networkMode: 'always',
    placeholderData: keepPreviousData,
  });
  const needsWorld = numeric || /\d{4}/.test(settled) || (quick === settled && own.isSuccess && !own.isPlaceholderData && !own.data.enough);
  const world = useQuery({
    queryKey: ['search', settled.toLowerCase(), preferCountry ?? '', lang],
    queryFn: ({ signal }) => searchWorld(settled, signal, preferCountry),
    // A bare number only becomes a meaningful postal code from four digits.
    enabled: needsWorld && settled.length >= 3 && (!numeric || settled.length >= 4),
    staleTime: 60 * MINUTE,
    retry: 1,
  });
  const places = mergePlaces(/\d{4}/.test(trimmed) ? [] : (own.data?.places ?? []), needsWorld ? (world.data ?? []) : []);
  const isFetching = own.isFetching || world.isFetching || quick !== trimmed;
  return {
    data: own.data || world.data ? places : undefined,
    isFetching,
    isError: world.isError && places.length === 0,
    error: world.error,
  };
}
