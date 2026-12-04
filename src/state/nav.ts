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

export type Sheet =
  | { kind: 'metric'; metric: MetricKey }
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
  | { kind: 'language' };

interface NavState {
  tab: Tab;
  sheets: Sheet[];
  /** True when leaving Today pushed a history entry (so Back returns to Today). */
  tabPushed: boolean;
  /** A question queued for the assistant (e.g. from an "Ask Halcyon" button). */
  pendingPrompt: string | null;
  /** A tab change deferred until open sheets have been popped from history. */
  afterPop: Tab | null;
  setTab: (tab: Tab) => void;
  openSheet: (sheet: Sheet) => void;
  closeSheet: () => void;
  ask: (prompt: string) => void;
  consumePrompt: () => string | null;
  /** Reconciles UI state with the history entry the browser just moved to. */
  syncWithHistory: (state: unknown) => void;
}

const hasHistory = () => typeof window !== 'undefined' && typeof window.history?.pushState === 'function';

// A Back already requested but not yet delivered: further closes must not pop again,
// or a quick double tap would navigate out of the app.
let backPending = false;
const depthOf = (s: Pick<NavState, 'tabPushed' | 'sheets'>) => (s.tabPushed ? 1 : 0) + s.sheets.length;

/**
 * Navigation mirrors a native app: Back (Android button, swipe or browser)
 * closes the top sheet first, then returns to Today. Each pushed history
 * entry records its depth so multi-step jumps reconcile correctly.
 */
export const useNav = create<NavState>()((set, get) => ({
  tab: 'today',
  sheets: [],
  tabPushed: false,
  pendingPrompt: null,
  afterPop: null,

  setTab: (tab) => {
    const s = get();
    if (s.sheets.length > 0) {
      if (hasHistory()) {
        set({ afterPop: tab === s.tab ? null : tab });
        window.history.go(-s.sheets.length);
      } else {
        set({ sheets: [], tab });
      }
      return;
    }
    if (tab === s.tab) return;
    if (!hasHistory()) {
      set({ tab });
      return;
    }
    if (s.tab === 'today') {
      window.history.pushState({ halcyon: true, depth: 1 }, '');
      set({ tab, tabPushed: true });
    } else if (tab === 'today' && s.tabPushed) {
      window.history.back();
    } else {
      set({ tab });
    }
  },

  openSheet: (sheet) => {
    const s = get();
    if (hasHistory()) window.history.pushState({ halcyon: true, depth: depthOf(s) + 1 }, '');
    set({ sheets: [...s.sheets, sheet] });
  },

  closeSheet: () => {
    const s = get();
    if (s.sheets.length === 0 || backPending) return;
    if (hasHistory()) {
      backPending = true;
      window.history.back();
    } else {
      set({ sheets: s.sheets.slice(0, -1) });
    }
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
    backPending = false;
    const target = state && typeof state === 'object' && typeof (state as { depth?: unknown }).depth === 'number' ? (state as { depth: number }).depth : 0;
    const s = get();
    let { sheets, tabPushed, tab } = s;
    while (depthOf({ sheets, tabPushed }) > target) {
      if (sheets.length > 0) sheets = sheets.slice(0, -1);
      else if (tabPushed) {
        tabPushed = false;
        tab = 'today';
      } else break;
    }
    const deferred = s.afterPop;
    set({ sheets, tabPushed, tab, afterPop: null });
    if (deferred) get().setTab(deferred);
  },
}));
