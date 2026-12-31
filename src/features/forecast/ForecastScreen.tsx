import { ChevronRight } from 'lucide-react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import { weekOutlook } from '@/core/assistant/local.ts';
import { describeFailure } from '@/core/lib/http.ts';
import { iconFor } from '@/core/weather/codes.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useNav } from '@/state/nav.ts';
import { Panel } from '@/ui/Panel.tsx';
import { WeatherIcon } from '../icons/WeatherIcon.tsx';
import { Columns, Screen } from '../shell/Screen.tsx';
import { FreshnessNote, LoadErrorState, NoPlaceState, OutlookSkeleton } from '../shell/States.tsx';
import { tempColor } from './tempColor.ts';
import { TrendChart } from './TrendChart.tsx';
import styles from './Forecast.module.css';
import { fill, percent } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

export function ForecastScreen() {
  const { analysis: a, isLoading, error, refetch, updatedAt, hasPlace } = useWeather();
  const openSheet = useNav((s) => s.openSheet);
  const haptic = useHaptics();
  const words = useT();
  const w = words.outlook;

  if (!hasPlace) {
    return (
      <Screen label={w.title}>
        <NoPlaceState />
      </Screen>
    );
  }
  if (!a) {
    return (
      <Screen label={w.title} onRefresh={refetch}>
        {isLoading || !error ? <OutlookSkeleton /> : <LoadErrorState message={describeFailure(error)} onRetry={() => void refetch()} />}
      </Screen>
    );
  }

  const days = a.days;
  const low = Math.min(...days.map((d) => d.tempMin));
  const high = Math.max(...days.map((d) => d.tempMax));
  const span = Math.max(1, high - low);
  const week = weekOutlook(a);
  // The low stands where the line starts: on the left, or on the right in Arabic, Persian and Urdu.
  const towardsHigh = document.documentElement.dir === 'rtl' ? '270deg' : '90deg';

  return (
    <Screen label={fill(w.label, { place: a.place.name })} onRefresh={refetch} wide>
      <Columns
        first={
          <>
            <header className={styles.header}>
              <h1 className={styles.title}>{w.title}</h1>
              <p className={styles.subtitle}>{fill(w.subtitle, { place: a.place.name })}</p>
            </header>

            <Panel title={w.weekTitle} ask={w.weekAsk}>
              <p className={styles.week}>{week}</p>
            </Panel>

            <TrendChart a={a} />
          </>
        }
        second={
          <>
            <Panel title={w.fortnight} help="precipitation">
              <ol className={styles.days}>
                {days.map((d, i) => {
                  const start = ((d.tempMin - low) / span) * 100;
                  const width = Math.max(4, ((d.tempMax - d.tempMin) / span) * 100);
                  const nowPos = i === 0 ? ((a.forecast.current.temperature - low) / span) * 100 : null;
                  const name = i === 0 ? words.common.today : i === 1 ? words.common.tomorrow : a.clock.weekdayShort(d.time);
                  return (
                    <li key={d.time}>
                      <button
                        type="button"
                        className={styles.day}
                        onClick={() => {
                          haptic('tap');
                          openSheet({ kind: 'day', dayIndex: d.index });
                        }}
                        aria-label={fill(w.dayLabel, { day: i < 2 ? name : a.clock.weekday(d.time), high: a.fmt.temp(d.tempMax), low: a.fmt.temp(d.tempMin), percent: Math.round(d.precipProbMax) })}
                      >
                        <span className={styles.dayName}>{name}</span>
                        <span className={styles.dayIcon}>
                          <WeatherIcon icon={iconFor(d.weatherCode, true)} size={30} />
                          <span className={styles.dayRain}>{d.precipProbMax >= 20 ? percent(Math.round(d.precipProbMax / 5) * 5) : ''}</span>
                        </span>
                        <span className={styles.dayLow}>{a.fmt.temp(d.tempMin)}</span>
                        <span className={styles.range} aria-hidden="true">
                          <span
                            className={styles.rangeFill}
                            style={{
                              insetInlineStart: `${start}%`,
                              width: `${width}%`,
                              background: `linear-gradient(${towardsHigh}, ${tempColor(d.tempMin)}, ${tempColor(d.tempMax)})`,
                            }}
                          />
                          {nowPos !== null ? <span className={styles.rangeNow} style={{ insetInlineStart: `${Math.min(100, Math.max(0, nowPos))}%` }} /> : null}
                        </span>
                        <span className={styles.dayHigh}>{a.fmt.temp(d.tempMax)}</span>
                        <ChevronRight className={styles.dayChevron} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ol>
              <p className={styles.rangeNote}>{fill(w.rangeNote, { low: a.fmt.temp(low), high: a.fmt.temp(high) })}</p>
            </Panel>

            <FreshnessNote updatedAt={updatedAt} />
          </>
        }
      />
    </Screen>
  );
}
