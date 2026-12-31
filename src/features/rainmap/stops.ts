import type { RainFrame } from '@/core/weather/radar.ts';

/** One stop of the timeline: a measured picture or a forecast hour. */
export interface Stop {
  /** Unix seconds. */
  time: number;
  frame: RainFrame | null;
  /** Hour of the forecast grid, counted from now. */
  step: number | null;
}

/** The measured pictures, then the forecast hours after the last of them. */
export function stopsOf(frames: readonly RainFrame[], hours: readonly number[]): { stops: Stop[]; now: number } {
  const last = frames[frames.length - 1]?.time ?? 0;
  const past: Stop[] = frames.map((frame) => ({ time: frame.time, frame, step: null }));
  const ahead: Stop[] = hours.flatMap((time, step) => (time > last ? [{ time, frame: null, step }] : []));
  return { stops: [...past, ...ahead], now: past.length ? past.length - 1 : 0 };
}
