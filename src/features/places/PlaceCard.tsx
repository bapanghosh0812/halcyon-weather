import { ArrowDown, ArrowUp, Navigation, TriangleAlert, Trash2 } from 'lucide-react';
import { useEffect, useRef, type CSSProperties, type MouseEvent } from 'react';
import { computeSky } from '@/core/astro/sky.ts';
import { moonAltitude, moonState } from '@/core/astro/moon.ts';
import { sunAltitude } from '@/core/astro/sun.ts';
import type { AlertLevel } from '@/core/insights/alerts.ts';
import { conditionKind, conditionLabel } from '@/core/weather/codes.ts';
import type { Place, PlaceSnapshot } from '@/core/weather/model.ts';
import { createClock } from '@/core/weather/time.ts';
import { fmtTemp } from '@/core/weather/units.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useNow } from '@/hooks/useNow.ts';
import { usePrefs } from '@/state/prefs.ts';
import { Skeleton } from '@/ui/Skeleton.tsx';
import { fill, shortList } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';
import { MoonDisc } from '../icons/MoonDisc.tsx';
import styles from './Places.module.css';

const LONG_PRESS = 480;
/** How much of the sky each kind of weather covers, as the list knows the weather only by its name. */
const COVER = { clear: 4, partly: 45 } as const;

/** The sky a place has this minute, in the deep colours that carry white words in both themes. */
function skyOf(place: Place, snapshot: PlaceSnapshot | undefined, now: number): { style: CSSProperties; paint: string; disc: 'sun' | 'moon' | null } {
  const altitude = sunAltitude(now, place.latitude, place.longitude);
  const kind = snapshot ? conditionKind(snapshot.weatherCode) : 'clear';
  const cloudCover = kind in COVER ? COVER[kind as keyof typeof COVER] : 95;
  const { top, mid, horizon } = computeSky({ sunAltitude: altitude, sunAzimuth: 180, cloudCover, kind, moonIllumination: 0.5, theme: 'night' });
  const clear = kind === 'clear' || kind === 'partly';
  return {
    style: { ['--top' as string]: top, ['--mid' as string]: mid, ['--low' as string]: horizon },
    // Before its weather is known a place shows only the hour: no clouds it may not have.
    paint: snapshot ? (altitude < -8 && clear ? `${kind} dark` : kind) : '',
    // The moon only where it really is up.
    disc: !clear || !snapshot ? null : altitude > -1 ? 'sun' : moonAltitude(now, place.latitude, place.longitude) > 0 ? 'moon' : null,
  };
}

interface PlaceCardProps {
  place: Place;
  snapshot: PlaceSnapshot | undefined;
  /** Its weather could not be fetched. */
  failed: boolean;
  /** The gravest warning in force or on its way. */
  warning: { level: AlertLevel; title: string; lang?: string | undefined } | null;
  active: boolean;
  editing: boolean;
  first: boolean;
  last: boolean;
  onOpen: () => void;
  /** A long press starts sorting, as on a phone's own screens. */
  onHold: () => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}

export function PlaceCard({ place, snapshot, failed, warning, active, editing, first, last, onOpen, onHold, onMove, onRemove }: PlaceCardProps) {
  const units = usePrefs((s) => s.units);
  const now = useNow();
  const haptic = useHaptics();
  const w = useT().places;
  const isGps = place.id === 'gps';
  const hold = useRef<number | undefined>(undefined);
  const held = useRef(false);
  const { style, paint, disc } = skyOf(place, snapshot, now);
  const time = snapshot ? createClock(snapshot.timezone, units.timeFormat).time(now) : null;
  const temp = (celsius: number) => fmtTemp(celsius, units.temperature);

  useEffect(() => () => window.clearTimeout(hold.current), []);
  const letGo = () => window.clearTimeout(hold.current);

  const move = (event: MouseEvent<HTMLButtonElement>, direction: -1 | 1) => {
    const button = event.currentTarget;
    haptic('tap');
    onMove(direction);
    // The card moved with its button; a keyboard stays on it, or on its neighbour at the end of the list.
    window.requestAnimationFrame(() => (button.disabled ? button.parentElement?.querySelector<HTMLElement>('button:not(:disabled)') : button)?.focus());
  };

  const words = (
    <>
      <span className={styles.top}>
        <span className={styles.names}>
          <span className={styles.name}>
            {isGps ? <Navigation aria-hidden="true" /> : null}
            {place.name}
          </span>
          <span className={styles.sub}>
            {time ? <time aria-label={fill(w.localTime, { time })}>{time}</time> : null}
            {shortList([isGps ? w.current : null, place.region === place.name ? null : place.region, place.country])}
          </span>
        </span>
        {editing ? null : snapshot ? <span className={styles.temp}>{temp(snapshot.temperature)}</span> : failed ? <span className={styles.temp}>–</span> : <Skeleton width={58} height={38} radius={10} />}
      </span>
      {editing ? null : (
        <span className={styles.bottom}>
          {warning ? (
            <span className={styles.warning} data-level={warning.level}>
              <TriangleAlert aria-hidden="true" />
              <span lang={warning.lang}>{warning.title}</span>
            </span>
          ) : (
            <span>{snapshot ? conditionLabel(snapshot.weatherCode, snapshot.isDay) : '\u00a0'}</span>
          )}
          {snapshot && Number.isFinite(snapshot.high) ? (
            <span className={styles.range}>
              <span>
                <ArrowUp aria-hidden="true" />
                {temp(snapshot.high)}
              </span>
              <span>
                <ArrowDown aria-hidden="true" />
                {temp(snapshot.low)}
              </span>
            </span>
          ) : null}
        </span>
      )}
    </>
  );

  return (
    <li className={active ? `${styles.card} ${styles.active}` : styles.card} style={style} data-shimmer="">
      <span className={styles.sky} data-paint={paint} aria-hidden="true">
        {editing || !disc ? null : disc === 'sun' ? <i className={styles.sun} /> : <MoonDisc phase={moonState(now).phase} southern={place.latitude < 0} className={styles.moon ?? ''} />}
      </span>
      {editing ? (
        <div className={styles.main}>{words}</div>
      ) : (
        <button
          type="button"
          className={styles.main}
          aria-current={active || undefined}
          onClick={() => {
            if (held.current) held.current = false;
            else onOpen();
          }}
          onPointerDown={(event) => {
            held.current = false;
            if (isGps || event.button !== 0) return;
            hold.current = window.setTimeout(() => {
              held.current = true;
              haptic('select');
              onHold();
            }, LONG_PRESS);
          }}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onPointerLeave={letGo}
          onContextMenu={(event) => event.preventDefault()}
        >
          <span className="visually-hidden">{fill(active ? w.showSelected : w.show, { place: place.name })}. </span>
          {words}
        </button>
      )}
      {editing && !isGps ? (
        <div className={styles.tools}>
          <button type="button" onClick={(event) => move(event, -1)} disabled={first} aria-label={fill(w.moveUp, { place: place.name })}>
            <ArrowUp aria-hidden="true" />
          </button>
          <button type="button" onClick={(event) => move(event, 1)} disabled={last} aria-label={fill(w.moveDown, { place: place.name })}>
            <ArrowDown aria-hidden="true" />
          </button>
          <button type="button" className={styles.bin} onClick={onRemove} aria-label={fill(w.remove, { place: place.name })}>
            <Trash2 aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </li>
  );
}
