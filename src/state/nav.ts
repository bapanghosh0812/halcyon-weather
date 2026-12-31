import { create } from 'zustand';
import type { ActivityId } from '@/core/insights/activities.ts';

export type Tab = 'today' | 'forecast' | 'assistant' | 'places' | 'settings';
export const TABS: Tab[] = ['today', 'forecast', 'assistant', 'places', 'settings'];

export type MetricKey =
  | 'feels'
  | 'uv'
  | 'wind'
  | 'humidity'
  | 'pressure'
  | 'visibility'
  | 'precipitation'
  | 'sun'
  | 'moon'
  | 'air'
  | 'outfit'
  | 'activities'
  | 'alerts';

/** The rows of Settings that open their choices in a sheet. */
export type SettingsPart = 'location' | 'alerts' | 'units' | 'appearance' | 'ai' | 'updates' | 'data' | 'sources';

export type Sheet =
  /** `at` (Unix seconds) is the hour its chart starts on, when it was opened from that hour. */
  | { kind: 'metric'; metric: MetricKey; at?: number }
  | { kind: 'day'; dayIndex: number }
  | { kind: 'help' }
  | { kind: 'glossary' }
  | { kind: 'privacy' }
  | { kind: 'install' }
  | { kind: 'whatsnew' }
  | { kind: 'report' }
  | { kind: 'activity'; id: ActivityId }
  | { kind: 'activities' }
  | { kind: 'rainmap' }
  | { kind: 'language' }
  | { kind: 'settings'; part: SettingsPart };

interface NavState {
  tab: Tab;
  sheets: Sheet[];
  /** True when leaving Today pushed a history entry (so Back returns to Today). */
  tabPushed: boolean;
  /** The welcome tour is being replayed from Settings. */
  tour: boolean;
  /** The step of the welcome on screen, counted from 0. Each one is a step Back can undo. */
  welcomeStep: number;
  /** A question queued for the assistant (e.g. from an "Ask Halcyon" button). */
  pendingPrompt: string | null;
  setTab: (tab: Tab) => void;
  openSheet: (sheet: Sheet) => void;
  closeSheet: () => void;
  startTour: () => void;
  nextWelcomeStep: () => void;
  /** Takes the welcome off the screen and out of the history. */
  leaveWelcome: () => void;
  ask: (prompt: string) => void;
  consumePrompt: () => string | null;
  /** Reconciles UI state with the history entry the browser just moved to. */
  syncWithHistory: (state: unknown) => void;
}

const hasHistory = () => typeof window !== 'undefined' && typeof window.history?.pushState === 'function';

type Levels = Pick<NavState, 'tabPushed' | 'tour' | 'welcomeStep' | 'sheets'>;
const depthOf = (s: Levels) => (s.tabPushed ? 1 : 0) + (s.tour ? 1 : 0) + s.welcomeStep + s.sheets.length;
const depthIn = (state: unknown): number => {
  const depth = (state as { depth?: unknown } | null | undefined)?.depth;
  return typeof depth === 'number' ? depth : 0;
};

/** A browser answers a Back within milliseconds; past this it is not coming. */
const BACK_TIMEOUT = 1_000;
// A Back already requested but not yet delivered: further closes must not pop again,
// or a quick double tap would navigate out of the app.
let backPending: ReturnType<typeof setTimeout> | null = null;
/** The last tap made while a Back was on its way; carried out once it has arrived. */
let afterBack: (() => void) | null = null;

/** Moves the browser back to the entry that belongs to `depth`; the screen follows when it gets there. */
function goBack(steps: number, depth: number): void {
  if (backPending) clearTimeout(backPending);
  backPending = setTimeout(() => {
    window.history.replaceState({ halcyon: true, depth }, '');
    useNav.getState().syncWithHistory({ depth });
  }, BACK_TIMEOUT);
  window.history.go(-steps);
}

function push(depth: number): void {
  if (hasHistory()) window.history.pushState({ halcyon: true, depth }, '');
}

/**
 * Starts this launch with a clean entry: also takes the address back to "/".
 * A reload keeps the entry's old depth while the app starts on Today with
 * nothing open, and the first Back or X would then seem to do nothing.
 */
export function startHistory(): void {
  window.history.replaceState(null, '', window.location.pathname);
}

/**
 * Navigation mirrors a native app: Back (Android button, swipe or browser)
 * closes the top sheet first, then goes one step back in the welcome, then
 * returns to Today. Each pushed history entry records its depth so
 * multi-step jumps reconcile correctly.
 */
export const useNav = create<NavState>()((set, get) => ({
  tab: 'today',
  sheets: [],
  tabPushed: false,
  tour: false,
  welcomeStep: 0,
  pendingPrompt: null,

  setTab: (tab) => {
    if (backPending) {
      afterBack = () => get().setTab(tab);
      return;
    }
    const s = get();
    if (!hasHistory()) {
      set({ sheets: [], tour: false, welcomeStep: 0, tab });
      return;
    }
    const base = s.tabPushed ? 1 : 0;
    const above = depthOf(s) - base;
    if (above > 0) {
      afterBack = () => get().setTab(tab);
      goBack(above, base);
      return;
    }
    if (tab === s.tab) return;
    if (s.tab === 'today') {
      push(1);
      set({ tab, tabPushed: true });
    } else if (tab === 'today' && s.tabPushed) {
      goBack(1, 0);
    } else {
      set({ tab });
    }
  },

  openSheet: (sheet) => {
    if (backPending) {
      afterBack = () => get().openSheet(sheet);
      return;
    }
    const s = get();
    // A second tap on the same card, while its sheet is still on the way.
    const top = s.sheets[s.sheets.length - 1];
    if (top && JSON.stringify(top) === JSON.stringify(sheet)) return;
    push(depthOf(s) + 1);
    set({ sheets: [...s.sheets, sheet] });
  },

  closeSheet: () => {
    const s = get();
    if (s.sheets.length === 0 || backPending) return;
    if (hasHistory()) goBack(1, depthOf(s) - 1);
    else set({ sheets: s.sheets.slice(0, -1) });
  },

  startTour: () => {
    const s = get();
    if (s.tour || backPending) return;
    push(depthOf(s) + 1);
    set({ tour: true });
  },

  nextWelcomeStep: () => {
    const s = get();
    if (backPending) return;
    push(depthOf(s) + 1);
    set({ welcomeStep: s.welcomeStep + 1 });
  },

  leaveWelcome: () => {
    if (backPending) {
      afterBack = () => get().leaveWelcome();
      return;
    }
    const s = get();
    if (!s.tour && s.welcomeStep === 0) return;
    // Anything open on top of the welcome goes with it.
    const steps = s.sheets.length + s.welcomeStep + (s.tour ? 1 : 0);
    if (hasHistory()) goBack(steps, depthOf(s) - steps);
    else set({ sheets: [], tour: false, welcomeStep: 0 });
  },

  ask: (prompt) => {
    set({ pendingPrompt: prompt });
    get().setTab('assistant');
  },

  consumePrompt: () => {
    const prompt = get().pendingPrompt;
    if (prompt) set({ pendingPrompt: null });
    return prompt;
  },

  syncWithHistory: (state) => {
    if (backPending) clearTimeout(backPending);
    backPending = null;
    const target = depthIn(state);
    const s = get();
    const depth = depthOf(s);
    if (target > depth) {
      // The browser's Forward button: what was closed stays closed, so return to the entry that matches the screen.
      goBack(target - depth, depth);
      return;
    }
    let { sheets, welcomeStep, tour, tabPushed, tab } = s;
    while (depthOf({ sheets, welcomeStep, tour, tabPushed }) > target) {
      if (sheets.length > 0) sheets = sheets.slice(0, -1);
      else if (welcomeStep > 0) welcomeStep -= 1;
      else if (tour) tour = false;
      else {
        tabPushed = false;
        tab = 'today';
      }
    }
    set({ sheets, welcomeStep, tour, tabPushed, tab });
    const next = afterBack;
    afterBack = null;
    next?.();
  },
}));
