import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { fetchAirQuality, fetchForecast, fetchSnapshots, roundCoord, searchPlaces } from '@/core/weather/api.ts';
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

export function usePlaceSearch(query: string) {
  const debounced = useDebounced(query.trim(), 260);
  return useQuery({
    queryKey: ['search', debounced.toLowerCase()],
    queryFn: ({ signal }) => searchPlaces(debounced, signal),
    enabled: debounced.length >= 2,
    staleTime: 60 * MINUTE,
    retry: 1,
    placeholderData: keepPreviousData,
  });
}
