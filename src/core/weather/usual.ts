import { cellOf } from '../../../shared/map-cells.ts';
import { usualAt, type Usual, type UsualRow } from '../../../shared/usual.ts';

export type { Usual };

const isRows = (value: unknown): value is UsualRow[] => Array.isArray(value) && value.every((row) => Array.isArray(row) && row.every((n) => typeof n === 'number'));

/** What temperatures are usual around a place, from the site's own files; an empty list where none are known. */
export async function fetchUsual(latitude: number, longitude: number, signal?: AbortSignal): Promise<UsualRow[]> {
  const response = await fetch(`/usual/${cellOf(latitude, longitude)}.json`, { credentials: 'same-origin', ...(signal ? { signal } : {}) });
  if (response.status === 404) return [];
  if (!response.ok || !(response.headers.get('content-type') ?? '').includes('json')) throw new Error(`Usual temperatures: ${response.status}`);
  const body: unknown = await response.json();
  return isRows(body) ? body : [];
}

/** Day of the year of a "2026-12-31" date, 1 to 366. */
const dayOfYear = (dayKey: string) => Math.round((Date.parse(`${dayKey}T00:00:00Z`) - Date.UTC(Number(dayKey.slice(0, 4)), 0, 0)) / 86_400_000);

export function usualFor(rows: readonly UsualRow[], place: { latitude: number; longitude: number; elevation: number }, dayKey: string): Usual | null {
  return usualAt(rows, place.latitude, place.longitude, place.elevation, dayOfYear(dayKey));
}
