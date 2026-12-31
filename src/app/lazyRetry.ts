import { createElement, lazy, type ComponentProps, type ComponentType, type ReactNode } from 'react';

/**
 * Parts of the app that download when they are needed (tabs, sheets), made
 * safe for weak connections: a failed download is tried again after a moment,
 * and a part that failed can start afresh later instead of failing for the
 * rest of the session, which is what React.lazy does by itself.
 */

/** The one message all failed downloads are reported under, whatever the browser calls them. */
export const PART_FAILED = 'chunk failed';

const RETRY_AFTER = 1500;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Loads something, trying again after each of the given waits. */
export async function loadWithRetry<T>(load: () => Promise<T>, waits: readonly number[] = [RETRY_AFTER]): Promise<T> {
  for (const ms of waits) {
    try {
      return await load();
    } catch {
      await wait(ms);
    }
  }
  return load();
}

const failed = new Set<() => void>();

/** Lets every part that failed to download be asked for again the next time it is shown. */
export function forgetFailedParts(): void {
  failed.forEach((startAfresh) => startAfresh());
  failed.clear();
}

/** React.lazy with a second try, and a fresh start after `forgetFailedParts`. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the same bound as React.lazy
export function lazyRetry<T extends ComponentType<any>>(load: () => Promise<{ default: T }>): (props: ComponentProps<T>) => ReactNode {
  const create = () =>
    lazy(() =>
      loadWithRetry(load).catch(() => {
        failed.add(() => {
          part = create();
        });
        throw new Error(PART_FAILED);
      }),
    );
  let part = create();
  return function Part(props: ComponentProps<T>) {
    return createElement(part as unknown as ComponentType<ComponentProps<T>>, props);
  };
}
