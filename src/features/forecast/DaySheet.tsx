import { Sparkles } from 'lucide-react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import { uvLevel } from '@/core/insights/comfort.ts';
import { conditionLabel, iconFor } from '@/core/weather/codes.ts';
import { dayAt, hoursOfDay } from '@/core/weather/derive.ts';
import { formatDuration } from '@/core/weather/time.ts';
import { useNav } from '@/state/nav.ts';
import { Button } from '@/ui/Button.tsx';
import { Sheet } from '@/ui/Sheet.tsx';
import { WeatherIcon } from '../icons/WeatherIcon.tsx';
import { HourlyStrip } from '../today/HourlyPanel.tsx';
import styles from './Forecast.module.css';

export function DaySheet({ dayIndex, onClose }: { dayIndex: number; onClose: () => void }) {
  const { analysis: a } = useWeather();
  const ask = useNav((s) => s.ask);
  if (!a) return null;

  const d = dayAt(a.forecast, dayIndex);
  const relative = dayIndex - a.todayIndex;
  const name = relative === 0 ? 'Today' : relative === 1 ? 'Tomorrow' : a.clock.weekday(d.time);
  const hours = hoursOfDay(a.forecast, dayIndex).filter((h) => relative !== 0 || h.time + 3600 > a.now);
  const label = conditionLabel(d.weatherCode, true);
  const spoken = relative <= 1 ? name.toLowerCase() : name;

  return (
    <Sheet onClose={onClose} title={name} subtitle={`${a.clock.date(d.time)}, ${label.toLowerCase()}`}>
      <div className={styles.dayLead}>
        <WeatherIcon icon={iconFor(d.weatherCode, true)} size={56} />
        <div>
          <p className={styles.dayLeadTemp}>
            {a.fmt.temp(d.tempMax)} <span className={styles.dayLeadText}>/ {a.fmt.temp(d.tempMin)}</span>
          </p>
          <p className={styles.dayLeadText}>
            Feels {a.fmt.temp(d.feelsMax)} at the warmest, {a.fmt.temp(d.feelsMin)} at the coolest
          </p>
        </div>
      </div>

      <dl className={styles.dayFacts}>
        <div>
          <dt>Rain chance</dt>
          <dd>{Math.round(d.precipProbMax)}%</dd>
        </div>
        <div>
          <dt>Rain total</dt>
          <dd>{a.fmt.precip(d.precipSum)}</dd>
        </div>
        <div>
          <dt>Wet hours</dt>
          <dd>{Math.round(d.precipHours)} h</dd>
        </div>
        <div>
          <dt>Wind max</dt>
          <dd>{a.fmt.wind(d.windMax)}</dd>
        </div>
        <div>
          <dt>Gusts</dt>
          <dd>{a.fmt.wind(d.gustMax)}</dd>
        </div>
        <div>
          <dt>UV max</dt>
          <dd>
            {Math.round(d.uvMax)} {uvLevel(d.uvMax).label.toLowerCase()}
          </dd>
        </div>
        <div>
          <dt>Sunrise</dt>
          <dd>{a.fmt.time(d.sunrise)}</dd>
        </div>
        <div>
          <dt>Sunset</dt>
          <dd>{a.fmt.time(d.sunset)}</dd>
        </div>
        <div>
          <dt>Sunshine</dt>
          <dd>{formatDuration(d.sunshine)}</dd>
        </div>
      </dl>

      {hours.length ? <HourlyStrip a={a} hours={hours} title="Hour by hour" showSun={false} /> : null}

      <div className={styles.sheetActions}>
        <Button
          variant="primary"
          block
          icon={<Sparkles />}
          onClick={() => ask(`What should I plan for ${spoken}?`)}
        >
          Ask Halcyon about {spoken}
        </Button>
      </div>
    </Sheet>
  );
}
