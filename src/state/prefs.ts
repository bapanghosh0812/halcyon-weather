import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AI_LANGUAGES, AI_TONES, type AiLanguage, type AiTone } from '@shared/ai-contract.ts';
import { array, boolean, literal, nullable, number, object, optional, string } from '@shared/schema.ts';
import { defaultUnits, type UnitPrefs } from '@/core/weather/units.ts';
import { validatedStorage } from './storage.ts';

export type Accent = 'halo' | 'platinum' | 'rose' | 'jade';
export type ThemePref = 'device' | 'day' | 'night';
export type SkyMode = 'live' | 'still';
export type MotionPref = 'system' | 'reduced';

export interface AiPrefs {
  cloud: boolean;
  tone: AiTone;
  language: AiLanguage;
  speakReplies: boolean;
}

interface PrefsData {
  units: UnitPrefs;
  theme: ThemePref;
  accent: Accent;
  sky: SkyMode;
  motion: MotionPref;
  haptics: boolean;
  ai: AiPrefs;
  onboarded: boolean;
  seenTips: string[];
  /** When the visitor last chose "Not now" on the install offer. */
  installDismissedAt: number | null;
}

interface PrefsActions {
  setUnits: (patch: Partial<UnitPrefs>) => void;
  setTheme: (theme: ThemePref) => void;
  setAccent: (accent: Accent) => void;
  setSky: (sky: SkyMode) => void;
  setMotion: (motion: MotionPref) => void;
  setHaptics: (enabled: boolean) => void;
  setAi: (patch: Partial<AiPrefs>) => void;
  completeOnboarding: () => void;
  restartOnboarding: () => void;
  markTipSeen: (id: string) => void;
  dismissInstall: () => void;
  reset: () => void;
}

const defaults = (): PrefsData => ({
  units: defaultUnits(),
  theme: 'device',
  accent: 'halo',
  sky: 'live',
  motion: 'system',
  haptics: true,
  ai: { cloud: true, tone: 'warm', language: 'en', speakReplies: false },
  onboarded: false,
  seenTips: [],
  installDismissedAt: null,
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
  theme: optional(literal('device', 'day', 'night')),
  accent: literal('halo', 'platinum', 'rose', 'jade'),
  sky: literal('live', 'still'),
  motion: literal('system', 'reduced'),
  haptics: boolean,
  ai: object({
    cloud: boolean,
    tone: literal(...AI_TONES),
    language: literal(...AI_LANGUAGES),
    speakReplies: boolean,
  }),
  onboarded: boolean,
  seenTips: array(string({ max: 40 }), { max: 50 }),
  installDismissedAt: optional(nullable(number({ min: 0 }))),
});

export const usePrefs = create<PrefsData & PrefsActions>()(
  persist(
    (set) => ({
      ...defaults(),
      setUnits: (patch) => set((s) => ({ units: { ...s.units, ...patch } })),
      setTheme: (theme) => set({ theme }),
      setAccent: (accent) => set({ accent }),
      setSky: (sky) => set({ sky }),
      setMotion: (motion) => set({ motion }),
      setHaptics: (haptics) => set({ haptics }),
      setAi: (patch) => set((s) => ({ ai: { ...s.ai, ...patch } })),
      completeOnboarding: () => set({ onboarded: true }),
      restartOnboarding: () => set({ onboarded: false }),
      dismissInstall: () => set({ installDismissedAt: Date.now() }),
      markTipSeen: (id) => set((s) => (s.seenTips.includes(id) ? s : { seenTips: [...s.seenTips, id].slice(-50) })),
      reset: () => set(defaults()),
    }),
    {
      name: 'halcyon.prefs',
      version: 1,
      storage: validatedStorage(prefsSchema),
      partialize: ({ units, theme, accent, sky, motion, haptics, ai, onboarded, seenTips, installDismissedAt }) => ({
        units,
        theme,
        accent,
        sky,
        motion,
        haptics,
        ai,
        onboarded,
        seenTips,
        installDismissedAt,
      }),
    },
  ),
);
