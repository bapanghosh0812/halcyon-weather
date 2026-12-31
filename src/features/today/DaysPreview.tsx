import { ChevronRight } from 'lucide-react';
import type { Analysis } from '@/core/insights/analyze.ts';
import { conditionLabel, iconFor } from '@/core/weather/codes.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { fill, percent } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';
import { useNav } from '@/state/nav.ts';
import { Card } from '@/ui/Card.tsx';
import { tempColor } from '../forecast/tempColor.ts';
import { WeatherIcon } from '../icons/WeatherIcon.tsx';
import styles from './DaysPreview.module.css';

const DAYS = 6;

/** The next days side by side on one temperature scale; each opens its day, the title's button all fourteen. */
export function DaysPreview({ a }: { a: Analysis }) {
  const openSheet = useNav((s) => s.openSheet);
  const setTab = useNav((s) => s.setTab);
  const haptic = useHaptics();
  const w = useT();
  const days = a.days.slice(1, DAYS + 1);
  if (days.length < 2) return null;
  const low = Math.min(...days.map((d) => d.tempMin));
  const span = Math.max(1, Math.max(...days.map((d) => d.tempMax)) - low);
  const wet = days.some((d) => d.precipProbMax >= 20);

  return (
    <Card
      title={w.outlook.weekTitle}
      aside={
        <button type="button" className={styles.all} onClick={() => setTab('forecast')}>
          {fill(w.outlook.fortnight, { n: a.days.length })}
          <ChevronRight aria-hidden="true" />
        </button>
      }
    >
      <ol className={styles.days}>
        {days.map((d) => (
          <li key={d.time}>
            <button
              type="button"
              className={styles.day}
              aria-haspopup="dialog"
              aria-label={d.precipProbMax < 0 ? `${a.clock.weekday(d.time)}: ${conditionLabel(d.weatherCode, true)}, ${a.fmt.temp(d.tempMax)} / ${a.fmt.temp(d.tempMin)}` : fill(w.outlook.dayLabel, { day: a.clock.weekday(d.time), high: a.fmt.temp(d.tempMax), low: a.fmt.temp(d.tempMin), percent: Math.round(d.precipProbMax) })}
              onClick={() => {
                haptic('tap');
                openSheet({ kind: 'day', dayIndex: d.index });
              }}
            >
              <span className={styles.name}>{a.clock.weekdayShort(d.time)}</span>
              <WeatherIcon icon={iconFor(d.weatherCode, true)} size={30} />
              {wet ? <span className={styles.rain}>{d.precipProbMax >= 20 ? percent(Math.round(d.precipProbMax / 5) * 5) : ''}</span> : null}
              <span className={styles.high}>{a.fmt.temp(d.tempMax)}</span>
              <span className={styles.scale}>
                <span
                  style={{
                    top: `${((low + span - d.tempMax) / span) * 100}%`,
                    height: `max(6px, ${((d.tempMax - d.tempMin) / span) * 100}%)`,
                    background: `linear-gradient(${tempColor(d.tempMax)}, ${tempColor(d.tempMin)})`,
                  }}
                />
              </span>
              <span className={styles.low}>{a.fmt.temp(d.tempMin)}</span>
            </button>
          </li>
        ))}
      </ol>
    </Card>
  );
}
