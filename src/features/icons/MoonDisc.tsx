import styles from './MoonDisc.module.css';

/** The lit part of a disc of radius `r` around the origin, for a phase from 0 (new) through 0.5 (full) to 1. */
function moonPath(phase: number, r: number): string {
  const k = Math.cos(2 * Math.PI * phase);
  const rx = Math.abs(k) * r;
  const crescent = k > 0;
  const waxing = phase < 0.5;
  const outer = waxing ? 1 : 0;
  const inner = waxing === crescent ? 0 : 1;
  return `M0,${-r}A${r},${r} 0 0 ${outer} 0,${r}A${rx},${r} 0 0 ${inner} 0,${-r}Z`;
}

/** Its dark seas, roughly where they are: enough to be the moon and not a button. */
const SEAS: [cx: number, cy: number, r: number][] = [
  [-9, -8, 7],
  [4, -10, 5],
  [10, -3, 5],
  [-13, 4, 6],
  [2, 12, 4],
];

/**
 * The moon as it is lit tonight, seen from the northern or the southern half
 * of the Earth, where it stands the other way round.
 */
export function MoonDisc({ phase, southern = false, label, className }: { phase: number; southern?: boolean; label?: string; className?: string }) {
  return (
    <svg viewBox="-32 -32 64 64" className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <g transform={southern ? 'rotate(180)' : undefined}>
        <circle r="30" className={styles.dark} />
        <path d={moonPath(phase, 30)} className={styles.lit} />
        <g className={styles.seas}>
          {SEAS.map(([cx, cy, r]) => (
            <circle key={`${cx},${cy}`} cx={cx} cy={cy} r={r} />
          ))}
        </g>
      </g>
    </svg>
  );
}
