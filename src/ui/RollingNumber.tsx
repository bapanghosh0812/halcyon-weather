import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks/useDevice.ts';

const ROLL_MS = 420;

/** A number that counts over to its new value instead of jumping. The first one is simply there. */
export function RollingNumber({ value }: { value: number }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(value);
  const current = useRef(value);

  useEffect(() => {
    const from = current.current;
    if (from === value) return;
    const start = performance.now();
    let frame = window.requestAnimationFrame(function roll(time) {
      const t = reduced ? 1 : Math.min(1, Math.max(0, (time - start) / ROLL_MS));
      current.current = t === 1 ? value : Math.round(from + (value - from) * (1 - (1 - t) ** 3));
      setShown(current.current);
      if (t < 1) frame = window.requestAnimationFrame(roll);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [value, reduced]);

  return <>{shown}</>;
}
