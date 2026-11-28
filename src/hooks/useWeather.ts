import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { fetchAirQuality, fetchForecast, fetchSnapshots, roundCoord, searchPlaces } from '@/core/weather/api.ts';
import { fetchStation } from '@/core/weather/station.ts';
import type { Place } from '@/core/weather/model.ts';

const MINUTE = 60_000;

const coordKey = (place: Place | null) => (place ? [roundCoord(place.latitude), roundCoord(place.longitude)] : ['none']);

export function useForecast(place: Place | null) {
  return useQuery({
    queryKey: ['forecast', ...coordKey(place)],
    queryFn: ({ signal }) => fetchForecast(place!.latitude, place!.longitude, signal),
    enabled: place !== null,
    staleTime: 10 * MINUTE,
    gcTime: 24 * 60 * MINUTE,
    refetchInterval: 20 * MINUTE,
    refetchIntervalInBackground: false,
    placeholderData: keepPreviousData,
  });
}

export function useAirQuality(place: Place | null) {
  return useQuery({
    queryKey: ['air', ...coordKey(place)],
    queryFn: ({ signal }) => fetchAirQuality(place!.latitude, place!.longitude, signal),
    enabled: place !== null,
    staleTime: 30 * MINUTE,
    gcTime: 24 * 60 * MINUTE,
    retry: 1,
  });
}

/** Nearest official weather and air-quality stations (refreshed every 10 minutes). */
export function useStation(place: Place | null) {
  return useQuery({
    queryKey: ['station', ...(place ? [place.latitude.toFixed(2), place.longitude.toFixed(2)] : ['none'])],
    queryFn: ({ signal }) => fetchStation(place!.latitude, place!.longitude, signal),
    enabled: place !== null,
    staleTime: 10 * MINUTE,
    refetchInterval: 10 * MINUTE,
    refetchIntervalInBackground: false,
    retry: 0,
  });
}

export function useSnapshots(places: Place[]) {
  return useQuery({
    queryKey: ['snapshots', ...places.map((p) => `${roundCoord(p.latitude)},${roundCoord(p.longitude)}`)],
    queryFn: ({ signal }) => fetchSnapshots(places, signal),
    enabled: places.length > 0,
    staleTime: 15 * MINUTE,
    gcTime: 24 * 60 * MINUTE,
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

export function usePlaceSearch(query: string, preferCountry?: string) {
  const trimmed = query.trim();
  const numeric = /^\d+$/.test(trimmed);
  const debounced = useDebounced(trimmed, numeric ? 450 : 260);
  return useQuery({
    queryKey: ['search', debounced.toLowerCase(), preferCountry ?? ''],
    queryFn: ({ signal }) => searchPlaces(debounced, signal, preferCountry),
    // A bare number only becomes a meaningful postal code from four digits.
    enabled: debounced.length >= 2 && (!/^\d+$/.test(debounced) || debounced.length >= 4),
    staleTime: 60 * MINUTE,
    retry: 1,
    placeholderData: keepPreviousData,
  });
}
