import type { PersistStorage, StorageValue } from 'zustand/middleware';
import { safeParse, type Schema } from '@shared/schema.ts';

/**
 * localStorage adapter for zustand's `persist` that never throws (private
 * browsing, quota, disabled storage) and validates everything it reads back:
 * persisted state is treated as untrusted input, like any network response.
 */
export function validatedStorage<T>(schema: Schema<T>): PersistStorage<T> {
  return {
    getItem(name) {
      try {
        const raw = window.localStorage.getItem(name);
        if (!raw || raw.length > 400_000) return null;
        const parsed = JSON.parse(raw) as { state?: unknown; version?: unknown };
        const result = safeParse(schema, parsed.state);
        if (!result.ok) return null;
        return { state: result.value, version: typeof parsed.version === 'number' ? parsed.version : 0 } satisfies StorageValue<T>;
      } catch {
        return null;
      }
    },
    setItem(name, value) {
      try {
        window.localStorage.setItem(name, JSON.stringify(value));
      } catch {
        /* storage full or unavailable: keep running in memory */
      }
    },
    removeItem(name) {
      try {
        window.localStorage.removeItem(name);
      } catch {
        /* ignore */
      }
    },
  };
}

export function readRaw(name: string): string | null {
  try {
    return window.localStorage.getItem(name);
  } catch {
    return null;
  }
}

export function clearAllAppData(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key?.startsWith('halcyon.')) keys.push(key);
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    /* ignore */
  }
}
