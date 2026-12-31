import { Sparkles } from 'lucide-react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import { uvLevel } from '@/core/insights/comfort.ts';
import { conditionLabel, iconFor } from '@/core/weather/codes.ts';
import { dayAt, hoursOfDay, sunRisesAndSets } from '@/core/weather/derive.ts';
import { formatDuration } from '@/core/weather/time.ts';
import { useNav } from '@/state/nav.ts';
import { Button } from '@/ui/Button.tsx';
import { Sheet } from '@/ui/Sheet.tsx';
import { WeatherIcon } from '../icons/WeatherIcon.tsx';
import { HourlyStrip } from '../today/HourlyPanel.tsx';
import styles from './Forecast.module.css';
import { fill, inSentence, percent } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

export function DaySheet({ dayIndex, onClose }: { dayIndex: number; onClose: () => void }) {
  const { analysis: a } = useWeather();
  const ask = useNav((s) => s.ask);
  const words = useT();
  if (!a) return null;
  const w = words.day;

  const d = dayAt(a.forecast, dayIndex);
  const relative = dayIndex - a.todayIndex;
  const name = relative === 0 ? words.common.today : relative === 1 ? words.common.tomorrow : a.clock.weekday(d.time);
  const hours = hoursOfDay(a.forecast, dayIndex).filter((h) => relative !== 0 || h.time + 3600 > a.now);
  const label = conditionLabel(d.weatherCode, true);
  const question = relative === 0 ? w.askToday : relative === 1 ? w.askTomorrow : fill(w.askDay, { day: name });
  const button = relative === 0 ? w.askButtonToday : relative === 1 ? w.askButtonTomorrow : fill(w.askButtonDay, { day: name });

  return (
    <Sheet onClose={onClose} title={name} subtitle={fill(w.subtitle, { date: a.clock.date(d.time), cond: inSentence(label) })}>
      <div className={styles.dayLead}>
        <WeatherIcon icon={iconFor(d.weatherCode, true)} size={56} />
        <div>
          <p className={styles.dayLeadTemp}>
            {a.fmt.temp(d.tempMax)} <span className={styles.dayLeadText}>/ {a.fmt.temp(d.tempMin)}</span>
          </p>
          <p className={styles.dayLeadText}>{fill(w.feels, { warm: a.fmt.temp(d.feelsMax), cool: a.fmt.temp(d.feelsMin) })}</p>
        </div>
      </div>

      <dl className={styles.dayFacts}>
        <div>
          <dt>{w.rainChance}</dt>
          <dd>{percent(d.precipProbMax)}</dd>
        </div>
        <div>
          <dt>{w.rainTotal}</dt>
          <dd>{a.fmt.precip(d.precipSum)}</dd>
        </div>
        <div>
          <dt>{w.wetHours}</dt>
          <dd>{fill(w.wetHoursValue, { n: Math.round(d.precipHours) })}</dd>
        </div>
        <div>
          <dt>{w.windMax}</dt>
          <dd>{a.fmt.wind(d.windMax)}</dd>
        </div>
        <div>
          <dt>{w.gusts}</dt>
          <dd>{a.fmt.wind(d.gustMax)}</dd>
        </div>
        <div>
          <dt>{w.uvMax}</dt>
          <dd>
            {Math.round(d.uvMax)} {inSentence(uvLevel(d.uvMax).label)}
          </dd>
        </div>
        <div>
          <dt>{w.sunrise}</dt>
          <dd>{sunRisesAndSets(d) ? a.fmt.time(d.sunrise) : '–'}</dd>
        </div>
        <div>
          <dt>{w.sunset}</dt>
          <dd>{sunRisesAndSets(d) ? a.fmt.time(d.sunset) : '–'}</dd>
        </div>
        <div>
          <dt>{w.sunshine}</dt>
          <dd>{formatDuration(d.sunshine)}</dd>
        </div>
      </dl>

      {hours.length ? <HourlyStrip a={a} hours={hours} title={w.hourByHour} showSun={false} /> : null}

      <div className={styles.sheetActions}>
        <Button
          variant="primary"
          block
          icon={<Sparkles />}
          onClick={() => ask(question)}
        >
          {button}
        </Button>
      </div>
    </Sheet>
  );
}
