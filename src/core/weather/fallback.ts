/**
 * When to leave Open-Meteo alone. Its free service counts calls per address, and
 * thousands of phones can share one, so the limit is remembered until it starts
 * over at 00:00 UTC and the backup is asked at once. Shared by the app, the
 * weather pages and the server, so this file imports nothing.
 */

const KEY = 'halcyon.open-meteo-rests';
/** A network block or a short outage: try again soon. */
const SHORT_REST_MS = 5 * 60_000;

let remembered = 0;

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

const nextUtcMidnight = (now: number) => (Math.floor(now / 86_400_000) + 1) * 86_400_000;

export function openMeteoRests(now = Date.now()): boolean {
  const until = Math.max(remembered, Number(storage()?.getItem(KEY)) || 0);
  return now < until;
}

export function restOpenMeteo(until: number): void {
  remembered = until;
  try {
    storage()?.setItem(KEY, String(until));
  } catch {
    /* storage full or blocked: memory still remembers for this visit */
  }
}

/** For tests. */
export const forgetRest = () => restOpenMeteo(0);

const statusOf = (error: unknown) => (error as { status?: unknown } | null)?.status;
const kindOf = (error: unknown) => (error as { kind?: unknown } | null)?.kind;

/** Notes what an Open-Meteo request failed with. */
export function noteFailure(error: unknown, now = Date.now()): void {
  if (statusOf(error) === 429) restOpenMeteo(nextUtcMidnight(now));
}

/**
 * The first source, and in the same request the second when it cannot answer:
 * limit, server error, timeout, blocked network or an unusable answer. Only the
 * caller's own cancelling is passed on.
 */
export async function withBackup<T>(first: () => Promise<T>, backup: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (openMeteoRests()) {
    try {
      return await backup();
    } catch (error) {
      if (signal?.aborted) throw error;
      return first();
    }
  }
  try {
    return await first();
  } catch (error) {
    if (signal?.aborted || kindOf(error) === 'aborted') throw error;
    noteFailure(error);
    let answer: T;
    try {
      answer = await backup();
    } catch {
      throw error;
    }
    // Reachable backup, unreachable Open-Meteo while online: something blocks it here.
    if (kindOf(error) === 'offline') restOpenMeteo(Date.now() + SHORT_REST_MS);
    return answer;
  }
}
