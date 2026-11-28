import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useShallow } from 'zustand/react/shallow';
import { array, nullable, number, object, optional, string } from '@shared/schema.ts';
import type { Place } from '@/core/weather/model.ts';
import { validatedStorage } from './storage.ts';

export const MAX_SAVED_PLACES = 12;

interface PlacesData {
  saved: Place[];
  /** `gps` for the device location, otherwise a saved place id. */
  activeId: string | null;
  gps: Place | null;
  gpsUpdatedAt: number | null;
}

interface PlacesActions {
  add: (place: Place) => void;
  remove: (id: string) => void;
  move: (id: string, direction: -1 | 1) => void;
  setActive: (id: string) => void;
  setGps: (place: Place) => void;
  clear: () => void;
}

const placeSchema = object({
  id: string({ min: 1, max: 40 }),
  name: string({ min: 1, max: 120 }),
  region: optional(string({ max: 120 })),
  country: optional(string({ max: 120 })),
  countryCode: optional(string({ max: 4 })),
  latitude: number({ min: -90, max: 90 }),
  longitude: number({ min: -180, max: 180 }),
  timezone: optional(string({ max: 64 })),
});

const placesSchema = object({
  saved: array(placeSchema, { max: MAX_SAVED_PLACES }),
  activeId: nullable(string({ max: 40 })),
  gps: nullable(placeSchema),
  gpsUpdatedAt: nullable(number({ min: 0 })),
});

export const usePlaces = create<PlacesData & PlacesActions>()(
  persist(
    (set) => ({
      saved: [],
      activeId: null,
      gps: null,
      gpsUpdatedAt: null,
      add: (place) =>
        set((s) => {
          if (s.saved.some((p) => p.id === place.id)) return { activeId: place.id };
          return { saved: [...s.saved, place].slice(-MAX_SAVED_PLACES), activeId: place.id };
        }),
      remove: (id) =>
        set((s) => {
          const saved = s.saved.filter((p) => p.id !== id);
          const activeId = s.activeId === id ? (s.gps ? 'gps' : (saved[0]?.id ?? null)) : s.activeId;
          return { saved, activeId };
        }),
      move: (id, direction) =>
        set((s) => {
          const index = s.saved.findIndex((p) => p.id === id);
          const target = index + direction;
          if (index === -1 || target < 0 || target >= s.saved.length) return s;
          const saved = [...s.saved];
          const [item] = saved.splice(index, 1);
          if (item) saved.splice(target, 0, item);
          return { saved };
        }),
      setActive: (id) => set({ activeId: id }),
      setGps: (place) => set((s) => ({ gps: { ...place, id: 'gps' }, gpsUpdatedAt: Date.now(), activeId: s.activeId ?? 'gps' })),
      clear: () => set({ saved: [], activeId: null, gps: null, gpsUpdatedAt: null }),
    }),
    { name: 'halcyon.places', version: 1, storage: validatedStorage(placesSchema) },
  ),
);

export function selectActivePlace(state: PlacesData): Place | null {
  if (state.activeId === 'gps') return state.gps;
  return state.saved.find((p) => p.id === state.activeId) ?? state.gps ?? state.saved[0] ?? null;
}

/** All places in display order: device location first, then saved ones. */
export function selectAllPlaces(state: PlacesData): Place[] {
  return state.gps ? [state.gps, ...state.saved] : state.saved;
}

/**
 * Subscribes to the combined place list. The selector builds a new array, so
 * it is compared shallowly: returning a fresh array to a plain selector would
 * make React re-render forever.
 */
export function useAllPlaces(): Place[] {
  return usePlaces(useShallow(selectAllPlaces));
}
