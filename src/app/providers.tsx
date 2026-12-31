import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { LazyMotion } from 'motion/react';
import type { ReactNode } from 'react';
import { RequestFailure } from '@/core/lib/http.ts';
import { motionState } from '@/ui/motionState.ts';
import { loadWithRetry } from './lazyRetry.ts';
import { currentFiles } from './versionNotes.ts';

const PERSISTED_QUERIES = new Set(['forecast', 'air', 'station', 'snapshots']);

/** Without this file things simply appear instead of moving, so it is worth asking for more than once. */
const loadMotion = () =>
  loadWithRetry(() => import('@/ui/motionFeatures.ts'), [1_500, 5_000]).then((module) => {
    motionState.ready = true;
    return module.default;
  });

/** Every build starts a new cache: a saved forecast may not have the shape the new code expects. */
const BUILD = `${__APP_VERSION__}|${currentFiles()}`;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: 'offlineFirst',
      refetchOnWindowFocus: true,
      retry: (failureCount, error) => {
        if (error instanceof RequestFailure && !error.retryable) return false;
        return failureCount < 2;
      },
      retryDelay: (attempt) => Math.min(8_000, 900 * 2 ** attempt),
    },
  },
});

function safeStorage(): Storage | undefined {
  try {
    const storage = window.localStorage;
    storage.getItem('halcyon.probe');
    return storage;
  } catch {
    return undefined;
  }
}

const persister = createSyncStoragePersister({
  storage: safeStorage(),
  key: 'halcyon.cache',
  throttleTime: 2_000,
});

/** Server-state cache that survives reloads, so the app opens instantly — even offline. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: 24 * 60 * 60_000,
        buster: BUILD,
        dehydrateOptions: {
          shouldDehydrateQuery: (query) => query.state.status === 'success' && PERSISTED_QUERIES.has(String(query.queryKey[0])),
        },
      }}
    >
      {/* Animations load right after the first paint; `strict` keeps the full engine out of the first download. */}
      <LazyMotion features={loadMotion} strict>
        {children}
      </LazyMotion>
    </PersistQueryClientProvider>
  );
}
