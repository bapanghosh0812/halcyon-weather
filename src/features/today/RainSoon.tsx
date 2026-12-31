import { ChevronRight, CloudRain, Snowflake } from 'lucide-react';
import type { Analysis } from '@/core/insights/analyze.ts';
import { precipWord } from '@/core/insights/briefing.ts';
import { isSnow } from '@/core/weather/codes.ts';
import { capitalise, fill } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';
import { useNav } from '@/state/nav.ts';
import styles from './RainSoon.module.css';

/** Millimetres in a quarter hour that fill a bar: 2.5 mm is a downpour. */
const FULL_BAR_MM = 2.5;
/** Rain this light still gets a bar that can be seen. */
const barHeight = (mm: number) => (mm < 0.05 ? 0 : Math.max(0.12, Math.min(1, Math.sqrt(mm / FULL_BAR_MM))));

/** "Rain in about 20 min", with the next two hours as bars. Only there when rain is on its way or falling; opens the rain map. */
export function RainSoonCard({ a }: { a: Analysis }) {
  const openSheet = useNav((s) => s.openSheet);
  const w = useT().rainSoon;
  const soon = a.rainSoon;
  if (!soon) return null;

  const title = capitalise(fill(soon.state === 'starts' ? w.starts : soon.state === 'stops' ? w.stops : w.lasts, { wet: precipWord(soon.code), minutes: soon.minutes }));
  const detail = soon.state === 'stops' ? null : soon.until ? fill(w.until, { time: a.fmt.time(soon.until) }) : w.goesOn;
  const Icon = isSnow(soon.code) ? Snowflake : CloudRain;
  const [first, middle] = [soon.bars[0], soon.bars[soon.bars.length / 2]];

  return (
    <button type="button" className={styles.card} onClick={() => openSheet({ kind: 'rainmap' })}>
      <span className={styles.head}>
        <Icon aria-hidden="true" className={styles.icon} />
        <span className={styles.words}>
          <span className={styles.title}>{title}</span>
          <span className={styles.detail}>
            <span>{detail}</span>
            <span className={styles.map}>
              {w.openMap}
              <ChevronRight aria-hidden="true" />
            </span>
          </span>
        </span>
      </span>
      {/* Time runs from left to right, as on every chart in the app. */}
      <span className={styles.chart} dir="ltr" role="img" aria-label={w.label}>
        <span className={styles.bars}>
          {soon.bars.map((b) => (
            <span key={b.time} className={styles.slot}>
              <span className={styles.bar} style={{ height: `${barHeight(b.mm) * 100}%` }} />
            </span>
          ))}
        </span>
        <span className={styles.axis}>
          <span>{w.now}</span>
          <span>{middle ? a.fmt.time(middle.time) : ''}</span>
          <span>{first ? a.fmt.time(first.time + soon.bars.length * 900) : ''}</span>
        </span>
      </span>
    </button>
  );
}
