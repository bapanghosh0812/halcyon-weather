import { Bike, Camera, Footprints, Mountain, PersonStanding, Telescope, UtensilsCrossed, WashingMachine, Waves } from 'lucide-react';
import type { ComponentType, SVGProps } from 'react';
import type { ActivityId, Verdict } from '@/core/insights/activities.ts';
import { t } from '@/i18n/active.ts';

export const ACTIVITY_ICON: Record<ActivityId, ComponentType<SVGProps<SVGSVGElement>>> = {
  walk: PersonStanding,
  run: Footprints,
  cycle: Bike,
  hike: Mountain,
  photo: Camera,
  stargaze: Telescope,
  laundry: WashingMachine,
  dine: UtensilsCrossed,
  beach: Waves,
};

/** The question each plan sends to Halcyon, in the active language. */
export const activityPrompt = (id: ActivityId): string => t().plans.ask[id];

/** A verdict in the active language. */
export const verdictLabel = (verdict: Verdict): string => t().activities.verdicts[verdict];

/** Colour for a verdict, from the theme's status tokens. */
export const VERDICT_COLOR: Record<Verdict, string> = {
  Great: 'var(--good)',
  Good: 'color-mix(in srgb, var(--good) 55%, var(--fair))',
  Fair: 'var(--fair)',
  Poor: 'var(--danger)',
};

export { capitalise as capitalize } from '@/i18n/active.ts';
