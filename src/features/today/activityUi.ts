import { Bike, Camera, Footprints, Mountain, PersonStanding, Telescope, UtensilsCrossed, WashingMachine, Waves } from 'lucide-react';
import type { ComponentType, SVGProps } from 'react';
import type { ActivityId, Verdict } from '@/core/insights/activities.ts';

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

/** The question each plan sends to Halcyon. */
export const ACTIVITY_PROMPT: Record<ActivityId, string> = {
  walk: 'When is the best time for a walk?',
  run: 'When is the best time for a run?',
  cycle: 'Is it a good day for cycling?',
  hike: 'Is it a good day for a hike?',
  photo: 'When is the best light for photography?',
  stargaze: 'Is tonight good for stargazing?',
  laundry: 'Is it a good day to dry laundry outside?',
  dine: 'Is it nice enough to eat outdoors?',
  beach: 'Is it a good beach day?',
};

/** Colour for a verdict, from the theme's status tokens. */
export const VERDICT_COLOR: Record<Verdict, string> = {
  Great: 'var(--good)',
  Good: 'color-mix(in srgb, var(--good) 55%, var(--fair))',
  Fair: 'var(--fair)',
  Poor: 'var(--danger)',
};

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
