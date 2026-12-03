import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AI_LANGUAGES, AI_TONES, type AiLanguage, type AiTone } from '@shared/ai-contract.ts';
import { array, boolean, literal, nullable, number, object, optional, string } from '@shared/schema.ts';
import { ACTIVITY_IDS, DEFAULT_ACTIVITIES, type ActivityId } from '@/core/insights/activities.ts';
import { defaultUnits, type UnitPrefs } from '@/core/weather/units.ts';
import { validatedStorage } from './storage.ts';

export type Accent = 'halo' | 'platinum' | 'rose' | 'jade';
export type ThemePref = 'device' | 'day' | 'night';
export type AqiScalePref = 'auto' | 'in' | 'eu' | 'us';
export type SkyMode = 'live' | 'still';
export type MotionPref = 'system' | 'reduced';

export interface AlertsPrefs {
  enabled: boolean;
  briefs: boolean;
  rain: boolean;
  severe: boolean;
  air: boolean;
}

export interface AiPrefs {
  cloud: boolean;
  tone: AiTone;
  language: AiLanguage;
  speakReplies: boolean;
}

interface PrefsData {
  units: UnitPrefs;
  /** True once the user picks units themselves; until then they follow the location's country. */
  unitsCustomized: boolean;
  theme: ThemePref;
  /** Air-quality index shown; `auto` follows the place's country. */
  aqiScale: AqiScalePref;
  accent: Accent;
  sky: SkyMode;
  motion: MotionPref;
  haptics: boolean;
  /** Refresh "Current location" automatically when the app opens. */
  autoLocate: boolean;
  ai: AiPrefs;
  /** Opt-in push alerts and what was last sent to the server. */
  alerts: AlertsPrefs;
  alertsSynced: string | null;
  /** When alerts were last asked about, so the reminder comes at most once an hour. */
  alertsOfferedAt: number | null;
  /** The user turned alerts off in Settings: never remind them. */
  alertsOptedOut: boolean;
  onboarded: boolean;
  seenTips: string[];
  /** When the visitor last chose "Not now" on the install offer. */
  installDismissedAt: number | null;
  /** When the install banner on Today was last hidden. */
  installBannerHiddenAt: number | null;
  /** Anonymous daily usage count and crash reports. */
  usageStats: boolean;
  /** Plans shown in the activity planner, in the user's chosen set. */
  activities: ActivityId[];
}

interface PrefsActions {
  setUnits: (patch: Partial<UnitPrefs>) => void;
  applyRegionalUnits: (countryCode: string | undefined) => void;
  setTheme: (theme: ThemePref) => void;
  setAqiScale: (scale: AqiScalePref) => void;
  setAccent: (accent: Accent) => void;
  setSky: (sky: SkyMode) => void;
  setMotion: (motion: MotionPref) => void;
  setHaptics: (enabled: boolean) => void;
  setAutoLocate: (enabled: boolean) => void;
  setAi: (patch: Partial<AiPrefs>) => void;
  setAlerts: (patch: Partial<AlertsPrefs>) => void;
  setAlertsSynced: (key: string | null) => void;
  markAlertsOffered: () => void;
  setAlertsOptedOut: (optedOut: boolean) => void;
  completeOnboarding: () => void;
  restartOnboarding: () => void;
  markTipSeen: (id: string) => void;
  dismissInstall: () => void;
  hideInstallBanner: () => void;
  setUsageStats: (enabled: boolean) => void;
  setActivity: (id: ActivityId, shown: boolean) => void;
  reset: () => void;
}

const defaults = (): PrefsData => ({
  units: defaultUnits(),
  unitsCustomized: false,
  theme: 'device',
  aqiScale: 'auto',
  accent: 'halo',
  sky: 'live',
  motion: 'system',
  haptics: true,
  autoLocate: true,
  ai: { cloud: true, tone: 'warm', language: 'en', speakReplies: false },
  alerts: { enabled: false, briefs: true, rain: true, severe: true, air: true },
  alertsSynced: null,
  alertsOfferedAt: null,
  alertsOptedOut: false,
  onboarded: false,
  seenTips: [],
  installDismissedAt: null,
  installBannerHiddenAt: null,
  usageStats: true,
  activities: [...DEFAULT_ACTIVITIES],
});

const prefsSchema = object({
  units: object({
    temperature: literal('c', 'f'),
    wind: literal('kmh', 'mph', 'ms', 'kn'),
    precipitation: literal('mm', 'in'),
    pressure: literal('hpa', 'inhg', 'mmhg'),
    distance: literal('km', 'mi'),
    timeFormat: literal('12h', '24h'),
  }),
  unitsCustomized: optional(boolean),
  theme: optional(literal('device', 'day', 'night')),
  aqiScale: optional(literal('auto', 'in', 'eu', 'us')),
  accent: literal('halo', 'platinum', 'rose', 'jade'),
  sky: literal('live', 'still'),
  motion: literal('system', 'reduced'),
  haptics: boolean,
  autoLocate: optional(boolean),
  ai: object({
    cloud: boolean,
    tone: literal(...AI_TONES),
    language: literal(...AI_LANGUAGES),
    speakReplies: boolean,
  }),
  alerts: optional(object({ enabled: boolean, briefs: boolean, rain: boolean, severe: boolean, air: boolean })),
  alertsSynced: optional(nullable(string({ max: 400 }))),
  alertsOfferedAt: optional(nullable(number({ min: 0 }))),
  alertsOptedOut: optional(boolean),
  onboarded: boolean,
  seenTips: array(string({ max: 40 }), { max: 50 }),
  installDismissedAt: optional(nullable(number({ min: 0 }))),
  installBannerHiddenAt: optional(nullable(number({ min: 0 }))),
  usageStats: optional(boolean),
  // Stored as plain strings and filtered on use, so an activity added or retired
  // in a later release can never invalidate (and reset) everything else.
  activities: optional(array(string({ max: 24 }), { max: 24 })),
});

export const usePrefs = create<PrefsData & PrefsActions>()(
  persist(
    (set) => ({
      ...defaults(),
      setUnits: (patch) => set((s) => ({ units: { ...s.units, ...patch }, unitsCustomized: true })),
      applyRegionalUnits: (countryCode) =>
        set((s) => (s.unitsCustomized || !countryCode ? s : { units: defaultUnits(`en-${countryCode.toUpperCase()}`) })),
      setTheme: (theme) => set({ theme }),
      setAqiScale: (aqiScale) => set({ aqiScale }),
      setAccent: (accent) => set({ accent }),
      setSky: (sky) => set({ sky }),
      setMotion: (motion) => set({ motion }),
      setHaptics: (haptics) => set({ haptics }),
      setAutoLocate: (autoLocate) => set({ autoLocate }),
      setAi: (patch) => set((s) => ({ ai: { ...s.ai, ...patch } })),
      setAlerts: (patch) => set((s) => ({ alerts: { ...s.alerts, ...patch } })),
      setAlertsSynced: (alertsSynced) => set({ alertsSynced }),
      markAlertsOffered: () => set({ alertsOfferedAt: Date.now() }),
      setAlertsOptedOut: (alertsOptedOut) => set({ alertsOptedOut }),
      completeOnboarding: () => set({ onboarded: true }),
      restartOnboarding: () => set({ onboarded: false }),
      dismissInstall: () => set({ installDismissedAt: Date.now() }),
      hideInstallBanner: () => set({ installBannerHiddenAt: Date.now() }),
      setUsageStats: (usageStats) => set({ usageStats }),
      setActivity: (id, shown) =>
        set((s) => {
          const current = knownActivities(s.activities);
          const next = shown ? ACTIVITY_IDS.filter((x) => x === id || current.includes(x)) : current.filter((x) => x !== id);
          return next.length ? { activities: next } : s;
        }),
      markTipSeen: (id) => set((s) => (s.seenTips.includes(id) ? s : { seenTips: [...s.seenTips, id].slice(-50) })),
      reset: () => set(defaults()),
    }),
    {
      name: 'halcyon.prefs',
      version: 1,
      storage: validatedStorage(prefsSchema),
      partialize: ({ units, unitsCustomized, theme, aqiScale, accent, sky, motion, haptics, autoLocate, ai, alerts, alertsSynced, alertsOfferedAt, alertsOptedOut, onboarded, seenTips, installDismissedAt, installBannerHiddenAt, usageStats, activities }) => ({
        units,
        unitsCustomized,
        theme,
        aqiScale,
        accent,
        sky,
        motion,
        haptics,
        autoLocate,
        ai,
        alerts,
        alertsSynced,
        alertsOfferedAt,
        alertsOptedOut,
        onboarded,
        seenTips,
        installDismissedAt,
        installBannerHiddenAt,
        usageStats,
        activities,
      }),
    },
  ),
);

/** The chosen plans that this version knows, in the planner's order; the defaults if none are left. */
export function knownActivities(stored: readonly string[] | undefined): ActivityId[] {
  const known = ACTIVITY_IDS.filter((id) => stored?.includes(id));
  return known.length ? known : [...DEFAULT_ACTIVITIES];
}
