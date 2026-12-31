import { useState } from 'react';

/** Set once the animation file is here. Until then nothing may start hidden, because nothing could bring it into view. */
export const motionState = { ready: false };

/** Whether something appearing now can animate in; decided once, when it appears. */
export function useCanAnimateIn(): boolean {
  return useState(() => motionState.ready)[0];
}
