import { useWeather } from '@/app/WeatherProvider.tsx';
import { weekOutlook } from '@/core/assistant/local.ts';
import { describeFailure } from '@/core/lib/http.ts';
import type { Analysis } from '@/core/insights/analyze.ts';
import { conditionLabel, iconFor } from '@/core/weather/codes.ts';
import type { DayPoint } from '@/core/weather/derive.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useNav } from '@/state/nav.ts';
import { Card } from '@/ui/Card.tsx';
import { WeatherIcon } from '../icons/WeatherIcon.tsx';
import { Columns, PageHeader, Screen } from '../shell/Screen.tsx';
import { FreshnessNote, LoadErrorState, NoPlaceState, OutlookSkeleton } from '../shell/States.tsx';
import { tempColor } from './tempColor.ts';
import { TrendChart } from './TrendChart.tsx';
import styles from './Forecast.module.css';
import { fill, percent } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

export function ForecastScreen() {
  const { analysis: a, isLoading, error, refetch, updatedAt, hasPlace } = useWeather();
  const w = useT().outlook;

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

  return (
    <Screen label={fill(w.label, { place: a.place.name })} onRefresh={refetch} wide>
      <Columns
        first={
          <>
            <PageHeader title={w.title} subtitle={fill(w.subtitle, { place: a.place.name, n: a.days.length })} />
            <Card title={w.weekTitle}>
              <p className={styles.week}>{weekOutlook(a)}</p>
            </Card>
            <TrendChart a={a} />
          </>
        }
        second={
          <>
            <Fortnight a={a} />
            <FreshnessNote updatedAt={updatedAt} source={a.forecast.source} />
          </>
        }
      />
    </Screen>
  );
}

/** From here on a chance of rain is worth reading. */
const WORTH_SAYING = 10;

/** Fourteen days on one temperature scale, with the rain of each, readable without a tap; a tap opens the day. */
function Fortnight({ a }: { a: Analysis }) {
  const w = useT().outlook;
  const days = a.days;
  const low = Math.min(...days.map((d) => d.tempMin));
  const high = Math.max(...days.map((d) => d.tempMax));
  // A dry fortnight keeps no empty column for rain.
  const wet = days.some((d) => d.precipProbMax >= WORTH_SAYING);
  return (
    <Card title={fill(w.fortnight, { n: days.length })}>
      <ol className={styles.days}>
        {days.map((d, i) => (
          <Day key={d.time} a={a} d={d} position={i} low={low} span={Math.max(1, high - low)} wet={wet} />
        ))}
      </ol>
      <p className={styles.rangeNote}>{fill(w.rangeNote, { low: a.fmt.temp(low), high: a.fmt.temp(high) })}</p>
    </Card>
  );
}

function Day({ a, d, position, low, span, wet }: { a: Analysis; d: DayPoint; position: number; low: number; span: number; wet: boolean }) {
  const openSheet = useNav((s) => s.openSheet);
  const haptic = useHaptics();
  const words = useT();
  const at = (celsius: number) => ((celsius - low) / span) * 100;
  // Weekdays are short in every language; "tomorrow" is not, and the date under them says which one it is.
  const name = position === 0 ? words.common.today : a.clock.weekdayShort(d.time);
  const rainy = d.precipProbMax >= WORTH_SAYING;
  const now = position === 0 ? Math.min(100, Math.max(0, at(a.forecast.current.temperature))) : null;
  // Of a day already half gone the second source knows only the rest: its high and low are not the day's.
  const unknown = position === 0 && !a.todayWhole;
  const label = unknown ? `${name}: ${conditionLabel(d.weatherCode, true)}` : d.precipProbMax < 0 ? `${position === 0 ? name : a.clock.weekday(d.time)}: ${conditionLabel(d.weatherCode, true)}, ${a.fmt.temp(d.tempMax)} / ${a.fmt.temp(d.tempMin)}` : fill(words.outlook.dayLabel, { day: position === 0 ? name : position === 1 ? words.common.tomorrow : a.clock.weekday(d.time), high: a.fmt.temp(d.tempMax), low: a.fmt.temp(d.tempMin), percent: Math.round(d.precipProbMax) });
  // The low stands where the line starts: on the left, or on the right in Arabic, Persian and Urdu.
  const towardsHigh = document.documentElement.dir === 'rtl' ? '270deg' : '90deg';

  return (
    <li>
      <button
        type="button"
        className={styles.day}
        aria-haspopup="dialog"
        aria-label={`${conditionLabel(d.weatherCode, true)}. ${label}`}
        onClick={() => {
          haptic('tap');
          openSheet({ kind: 'day', dayIndex: d.index });
        }}
      >
        <span className={styles.dayFacts}>
          <span className={styles.dayName}>
            {name}
            <small>{a.clock.date(d.time).replace(/^[^,،、]+[,،、]\s*/u, '')}</small>
          </span>
          <WeatherIcon icon={iconFor(d.weatherCode, true)} size={32} />
          {wet ? (
            <span className={styles.dayRain}>
              {rainy ? percent(Math.round(d.precipProbMax / 5) * 5) : ''}
              {rainy && d.precipSum >= 0.2 ? <small>{a.fmt.precip(d.precipSum)}</small> : null}
            </span>
          ) : null}
        </span>
        <span className={styles.dayScale}>
          <span className={styles.dayLow}>{unknown ? '–' : a.fmt.temp(d.tempMin)}</span>
          <span className={styles.range}>
            <span
              hidden={unknown}
              className={styles.rangeFill}
              style={{
                insetInlineStart: `${at(d.tempMin)}%`,
                width: `${Math.max(4, at(d.tempMax) - at(d.tempMin))}%`,
                background: `linear-gradient(${towardsHigh}, ${tempColor(d.tempMin)}, ${tempColor(d.tempMax)})`,
              }}
            />
            {now !== null ? <span className={styles.rangeNow} style={{ insetInlineStart: `${now}%` }} /> : null}
          </span>
          <span className={styles.dayHigh}>{unknown ? '–' : a.fmt.temp(d.tempMax)}</span>
        </span>
      </button>
    </li>
  );
}
