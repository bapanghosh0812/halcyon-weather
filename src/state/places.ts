import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useShallow } from 'zustand/react/shallow';
import { nullable, number, object, optional, safeParse, string, type Schema } from '@shared/schema.ts';
import type { Place } from '@/core/weather/model.ts';
import { validatedStorage } from './storage.ts';

export const MAX_SAVED_PLACES = 12;
const MAX_RECENT = 6;

/** Marks the place guessed from the internet connection on a first visit. It makes way for the first place the person picks. */
export const NEAR_PREFIX = 'near:';
export const isNearGuess = (id: string): boolean => id.startsWith(NEAR_PREFIX);
const chosen = (saved: Place[]) => saved.filter((p) => !isNearGuess(p.id));

interface PlacesData {
  saved: Place[];
  /** `gps` for the device location, otherwise a saved place id. */
  activeId: string | null;
  gps: Place | null;
  gpsUpdatedAt: number | null;
  /** A place opened from a link while the list is full: shown until another one is chosen, never saved. */
  guest: Place | null;
  /** The last places found by searching or taken off the list, newest first, to find them again with one tap. */
  recent: Place[];
}

interface PlacesActions {
  /** Saves a place and shows it. With a full list it is only shown: nothing saved is ever pushed out. */
  add: (place: Place) => void;
  remove: (id: string) => void;
  move: (id: string, direction: -1 | 1) => void;
  setActive: (id: string) => void;
  /** Notes a place that was looked up. */
  remember: (place: Place) => void;
  forgetRecent: () => void;
  setGps: (place: Place) => void;
  /** The guess was right: from now on it is a saved place like any other. */
  keepGuess: () => void;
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

/** One place that cannot be read is left out; it never costs the person the rest of the list. */
const readable = (value: unknown): Place[] => {
  const result = safeParse(placeSchema, value);
  return result.ok ? [result.value] : [];
};
const savedSchema: Schema<Place[]> = (input) => (Array.isArray(input) ? input.flatMap(readable).slice(0, MAX_SAVED_PLACES) : []);
/** Lists written before there was one have none. */
const recentSchema: Schema<Place[]> = (input) => (Array.isArray(input) ? input.flatMap(readable).slice(0, MAX_RECENT) : []);
const gpsSchema: Schema<Place | null> = (input) => readable(input)[0] ?? null;

const placesSchema = object({
  saved: savedSchema,
  activeId: nullable(string({ max: 40 })),
  gps: gpsSchema,
  gpsUpdatedAt: nullable(number({ min: 0 })),
  recent: recentSchema,
});

/** Names from map services can be longer than what is read back at the next launch. */
const trimmed = (place: Place): Place => ({ ...place, name: place.name.slice(0, 120), ...(place.region ? { region: place.region.slice(0, 120) } : {}) });

const newest = (place: Place, recent: Place[]): Place[] => [trimmed(place), ...recent.filter((p) => p.id !== place.id)].slice(0, MAX_RECENT);

export const usePlaces = create<PlacesData & PlacesActions>()(
  persist(
    (set) => ({
      saved: [],
      activeId: null,
      gps: null,
      gpsUpdatedAt: null,
      guest: null,
      recent: [],
      add: (place) =>
        set((s) => {
          if (s.saved.some((p) => p.id === place.id)) return { activeId: place.id, guest: null };
          const saved = chosen(s.saved);
          if (saved.length >= MAX_SAVED_PLACES) return { activeId: place.id, guest: trimmed(place) };
          return { saved: [...saved, trimmed(place)], activeId: place.id, guest: null };
        }),
      remove: (id) =>
        set((s) => {
          const saved = s.saved.filter((p) => p.id !== id);
          const activeId = s.activeId === id ? (s.gps ? 'gps' : (saved[0]?.id ?? null)) : s.activeId;
          const gone = s.saved.find((p) => p.id === id);
          return { saved, activeId, ...(gone && !isNearGuess(id) ? { recent: newest(gone, s.recent) } : {}) };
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
      remember: (place) => set((s) => ({ recent: newest(place, s.recent) })),
      forgetRecent: () => set({ recent: [] }),
      setGps: (place) =>
        set((s) => ({
          gps: { ...trimmed(place), id: 'gps' },
          gpsUpdatedAt: Date.now(),
          saved: chosen(s.saved),
          activeId: s.activeId === null || isNearGuess(s.activeId) ? 'gps' : s.activeId,
        })),
      keepGuess: () =>
        set((s) => {
          const settle = (id: string) => (isNearGuess(id) ? `ll:${id.slice(NEAR_PREFIX.length)}` : id);
          return { saved: s.saved.map((p) => ({ ...p, id: settle(p.id) })), activeId: s.activeId && settle(s.activeId) };
        }),
      clear: () => set({ saved: [], activeId: null, gps: null, gpsUpdatedAt: null, guest: null, recent: [] }),
    }),
    {
      name: 'halcyon.places',
      version: 1,
      storage: validatedStorage(placesSchema),
      partialize: ({ saved, activeId, gps, gpsUpdatedAt, recent }) => ({ saved, activeId, gps, gpsUpdatedAt, recent }),
    },
  ),
);

export function selectActivePlace(state: PlacesData): Place | null {
  if (state.activeId === 'gps') return state.gps;
  if (state.guest && state.guest.id === state.activeId) return state.guest;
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
