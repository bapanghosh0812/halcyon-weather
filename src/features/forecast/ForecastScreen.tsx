import { ChevronRight } from 'lucide-react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import { answerLocally } from '@/core/assistant/local.ts';
import { describeFailure } from '@/core/lib/http.ts';
import { iconFor } from '@/core/weather/codes.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useNav } from '@/state/nav.ts';
import { Panel } from '@/ui/Panel.tsx';
import { WeatherIcon } from '../icons/WeatherIcon.tsx';
import { Screen } from '../shell/Screen.tsx';
import { FreshnessNote, LoadErrorState, NoPlaceState, OutlookSkeleton } from '../shell/States.tsx';
import { tempColor } from './tempColor.ts';
import { TrendChart } from './TrendChart.tsx';
import styles from './Forecast.module.css';

export function ForecastScreen() {
  const { analysis: a, isLoading, error, refetch, updatedAt, hasPlace } = useWeather();
  const openSheet = useNav((s) => s.openSheet);
  const haptic = useHaptics();

  if (!hasPlace) {
    return (
      <Screen label="Outlook">
        <NoPlaceState />
      </Screen>
    );
  }
  if (!a) {
    return (
      <Screen label="Outlook" onRefresh={refetch}>
        {isLoading || !error ? <OutlookSkeleton /> : <LoadErrorState message={describeFailure(error)} onRetry={() => void refetch()} />}
      </Screen>
    );
  }

  const days = a.days;
  const low = Math.min(...days.map((d) => d.tempMin));
  const high = Math.max(...days.map((d) => d.tempMax));
  const span = Math.max(1, high - low);
  const week = answerLocally('How does the week look?', a).text;

  return (
    <Screen label={`Outlook for ${a.place.name}`} onRefresh={refetch}>
      <header className={styles.header}>
        <h1 className={styles.title}>Outlook</h1>
        <p className={styles.subtitle}>{a.place.name}, the next 14 days</p>
      </header>

      <Panel title="Week ahead" ask="How does the week look?">
        <p className={styles.week}>{week}</p>
      </Panel>

      <TrendChart a={a} />

      <Panel title="14-day forecast" help="precipitation">
        <ol className={styles.days}>
          {days.map((d, i) => {
            const left = ((d.tempMin - low) / span) * 100;
            const width = Math.max(4, ((d.tempMax - d.tempMin) / span) * 100);
            const nowPos = i === 0 ? ((a.forecast.current.temperature - low) / span) * 100 : null;
            const name = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : a.clock.weekdayShort(d.time);
            return (
              <li key={d.time}>
                <button
                  type="button"
                  className={styles.day}
                  onClick={() => {
                    haptic('tap');
                    openSheet({ kind: 'day', dayIndex: d.index });
                  }}
                  aria-label={`${i < 2 ? name : a.clock.weekday(d.time)}: high ${a.fmt.temp(d.tempMax)}, low ${a.fmt.temp(d.tempMin)}, ${Math.round(d.precipProbMax)}% chance of rain. Open details`}
                >
                  <span className={styles.dayName}>{name}</span>
                  <span className={styles.dayIcon}>
                    <WeatherIcon icon={iconFor(d.weatherCode, true)} size={30} />
                    <span className={styles.dayRain}>{d.precipProbMax >= 20 ? `${Math.round(d.precipProbMax / 5) * 5}%` : ''}</span>
                  </span>
                  <span className={styles.dayLow}>{a.fmt.temp(d.tempMin)}</span>
                  <span className={styles.range} aria-hidden="true">
                    <span
                      className={styles.rangeFill}
                      style={{
                        left: `${left}%`,
                        width: `${width}%`,
                        background: `linear-gradient(90deg, ${tempColor(d.tempMin)}, ${tempColor(d.tempMax)})`,
                      }}
                    />
                    {nowPos !== null ? <span className={styles.rangeNow} style={{ left: `${Math.min(100, Math.max(0, nowPos))}%` }} /> : null}
                  </span>
                  <span className={styles.dayHigh}>{a.fmt.temp(d.tempMax)}</span>
                  <ChevronRight className={styles.dayChevron} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
        <p className={styles.rangeNote}>
          Bars span {a.fmt.temp(low)} to {a.fmt.temp(high)} across the fortnight; the dot marks the temperature now.
        </p>
      </Panel>

      <FreshnessNote updatedAt={updatedAt} />
    </Screen>
  );
}
