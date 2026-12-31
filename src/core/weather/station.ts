import { STATION_ENDPOINT, stationResponseSchema, type StationResponse } from '@shared/station-contract.ts';
import { safeParse } from '@shared/schema.ts';
import { withTimeLimit } from '@/core/lib/http.ts';

const TIME_LIMIT = 15_000;

/**
 * Live measurements from the nearest official stations, via Halcyon's own
 * backend (the upstream services cannot be called from a browser directly).
 * Any failure resolves to `null`: the app then relies on model data alone.
 */
export async function fetchStation(latitude: number, longitude: number, signal?: AbortSignal): Promise<StationResponse | null> {
  // all=1: this app understands warnings from every source, not only India's and the US.
  const params = new URLSearchParams({ lat: latitude.toFixed(2), lon: longitude.toFixed(2), all: '1' });
  try {
    return await withTimeLimit(
      TIME_LIMIT,
      async (limited) => {
        const response = await fetch(`${STATION_ENDPOINT}?${params}`, {
          credentials: 'same-origin',
          headers: { accept: 'application/json' },
          signal: limited,
        });
        if (!response.ok || !(response.headers.get('content-type') ?? '').includes('application/json')) return null;
        const parsed = safeParse(stationResponseSchema, await response.json());
        return parsed.ok ? parsed.value : null;
      },
      signal,
    );
  } catch {
    return null;
  }
}
