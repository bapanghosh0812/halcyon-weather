import { usePrefs } from './prefs.ts';

/**
 * What a visit may be asked. The weather comes first: nothing is offered on
 * a first visit, and later ones bring one offer at most (alerts, or the
 * installed app), never two on top of each other. The phone's own permission
 * questions only ever follow a tap.
 */

const VISIT_KEY = 'halcyon.visit';
const OFFER_KEY = 'halcyon.offer';

const memory = new Map<string, string>();

function read(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

function write(key: string, value: string): void {
  memory.set(key, value);
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    /* storage blocked: remembered until the page closes */
  }
}

const dayOf = (ms: number) => new Date(ms).toDateString();

/** Called once at launch, before anything else can change the saved state. A reload is still the same visit. */
export function noteVisit(now = Date.now()): void {
  const sameVisit = read(VISIT_KEY) === dayOf(now);
  write(VISIT_KEY, dayOf(now));
  usePrefs.getState().noteVisit(sameVisit, now);
}

/** Opened before, on this day or an earlier one. */
export const isReturning = (): boolean => usePrefs.getState().visits > 1;

/** First opened on an earlier day. */
export function knownSinceEarlierDay(now = Date.now()): boolean {
  const first = usePrefs.getState().firstSeenAt;
  return first !== null && dayOf(first) !== dayOf(now);
}

export type Offer = 'alerts' | 'install' | 'location';

/** Takes this visit's one offer; false when something else has already been offered today. */
export function takeOffer(offer: Offer, now = Date.now()): boolean {
  const taken = read(OFFER_KEY);
  const mine = `${offer}|${dayOf(now)}`;
  if (taken !== null && taken !== mine && taken.endsWith(`|${dayOf(now)}`)) return false;
  write(OFFER_KEY, mine);
  return true;
}
