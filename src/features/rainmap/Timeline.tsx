import { Pause, Play, Zap } from 'lucide-react';
import { useT } from '@/i18n/react.ts';
import type { Stop } from './stops.ts';
import styles from './RainMapSheet.module.css';

/** A cloudburst fills the bar; a drizzle still gets one that can be seen. */
const barHeight = (mm: number) => (mm < 0.1 ? 0 : Math.max(0.1, Math.min(1, Math.sqrt(mm / 12))));

/** Two measured hours and twelve forecast ones on one line, with the rain at the place as bars. */
export function Timeline({
  stops,
  now,
  index,
  rain,
  measured,
  kind,
  playing,
  clock,
  label,
  time,
  onPlay,
  onPick,
  onHold,
  storms,
}: {
  stops: readonly Stop[];
  now: number;
  index: number;
  /** Millimetres an hour at the place for each stop, null where it is not known (yet). */
  rain: readonly (number | null)[];
  /** Whether the map shows what was measured at this moment, and not what is expected. */
  measured: boolean;
  /** "Radar", "Satellite" or "Forecast". */
  kind: string;
  playing: boolean;
  /** The time shown, such as "3:40 PM". */
  clock: string;
  /** The time and where the picture comes from. */
  label: string;
  time: (stop: Stop) => string;
  onPlay: () => void;
  onPick: (index: number) => void;
  /** A finger on the slider pauses at once. */
  onHold: () => void;
  /** Whether the forecast expects thunder around the place at each stop. */
  storms: readonly boolean[];
}) {
  const words = useT();
  const w = words.rainMap;
  const last = stops.length - 1;
  // The thumb's middle travels between these two ends, and everything below lines up with it.
  const at = (i: number) => `calc(var(--thumb) / 2 + (100% - var(--thumb)) * ${last ? i / last : 0})`;
  const ahead = last - now;
  const ticks = [now + Math.round(ahead / 2), last].filter((i) => i > now + 2);
  return (
    <div className={styles.timeline}>
      <button type="button" className={styles.play} aria-label={playing ? w.pause : w.play} onClick={onPlay}>
        {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
      </button>
      <p className={styles.clock}>
        <span className={styles.clockTime}>{clock}</span>
        <span className={styles.clockKind} data-kind={measured ? 'measured' : 'forecast'}>
          {kind}
        </span>
      </p>
      {index !== now ? (
        <button type="button" className={styles.toNow} aria-label={w.toNow} onClick={() => onPick(now)}>
          {words.common.now}
        </button>
      ) : null}
      {/* Time runs from left to right, as on every chart in the app. */}
      <div className={styles.slider} dir="ltr">
        <div className={styles.river} aria-hidden="true">
          <span className={styles.past} style={{ width: at(now) }} />
          <span className={styles.ahead} style={{ left: at(now) }} />
          {rain.map((mm, i) => (mm && mm >= 0.1 ? <span key={(stops[i] as Stop).time} className={styles.bar} data-ahead={i > now || undefined} style={{ left: at(i), height: `${barHeight(mm) * 100}%` }} /> : null))}
          {storms.map((storm, i) => (storm ? <Zap key={(stops[i] as Stop).time} className={styles.storm} style={{ left: at(i) }} /> : null))}
          <span className={styles.nowLine} style={{ left: at(now) }} />
        </div>
        <input type="range" min={0} max={last} step={1} value={index} aria-label={w.hourShown} aria-valuetext={label} onPointerDown={onHold} onChange={(e) => onPick(Number(e.target.value))} />
        <div className={styles.ticks} aria-hidden="true">
          {now > 5 ? <span data-edge="start">{time(stops[0] as Stop)}</span> : null}
          <span className={styles.nowTick} data-edge={now === 0 ? 'start' : undefined} style={now === 0 ? undefined : { left: at(now) }}>
            {words.common.now}
          </span>
          {ticks.map((i) => (
            <span key={i} data-edge={i === last ? 'end' : undefined} style={i === last ? undefined : { left: at(i) }}>
              {time(stops[i] as Stop)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
