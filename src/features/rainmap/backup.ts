import type { QueryClient } from '@tanstack/react-query';
import { getJson } from '@/core/lib/http.ts';
import { forecastPath } from '@/core/weather/metno.ts';
import { fetchBackupGrid, rainHours, spotFromMetno } from '@/core/weather/rainBackup.ts';
import { fetchRainGrid, fetchSpotRain, type RainGrid, type SpotRain } from '@/core/weather/rain.ts';

/** One place's MET Norway forecast through our Worker, kept half an hour. */
const point = (client: QueryClient, latitude: string, longitude: string) =>
  client.fetchQuery({
    queryKey: ['metno-point', latitude, longitude],
    queryFn: ({ signal }) => getJson(forecastPath(Number(latitude), Number(longitude)), { signal, timeoutMs: 10_000 }),
    staleTime: 30 * 60_000,
    gcTime: 30 * 60_000,
    meta: { persist: false },
  });

/** Open-Meteo's grid, else our own backup; only when both fail does the first failure come out. */
export async function gridOrBackup(client: QueryClient, latitude: number, longitude: number, hour: number, signal: AbortSignal): Promise<RainGrid> {
  try {
    return await fetchRainGrid(latitude, longitude, hour + 60, signal);
  } catch (error) {
    if (signal.aborted) throw error;
    return fetchBackupGrid(latitude, longitude, (lat, lon) => point(client, lat, lon), hour + 60, signal).catch(() => {
      throw error;
    });
  }
}

export async function spotOrBackup(client: QueryClient, latitude: number, longitude: number, hour: number, signal: AbortSignal): Promise<SpotRain> {
  try {
    return await fetchSpotRain(latitude, longitude, hour + 60, signal);
  } catch (error) {
    if (signal.aborted) throw error;
    const json = await point(client, latitude.toFixed(2), longitude.toFixed(2)).catch(() => null);
    const spot = spotFromMetno(json, latitude, longitude, rainHours(hour + 60), hour + 60);
    if (!spot) throw error;
    return spot;
  }
}
