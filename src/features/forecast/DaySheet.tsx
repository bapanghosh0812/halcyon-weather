import { Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import type { Analysis } from '@/core/insights/analyze.ts';
import { uvLevel } from '@/core/insights/comfort.ts';
import { conditionLabel, iconFor } from '@/core/weather/codes.ts';
import { dayAt, hoursOfDay, sunRisesAndSets, type HourPoint } from '@/core/weather/derive.ts';
import { formatDuration } from '@/core/weather/time.ts';
import { useNav } from '@/state/nav.ts';
import { Button } from '@/ui/Button.tsx';
import { Segmented } from '@/ui/Controls.tsx';
import { DetailHead, Extremes } from '@/ui/Detail.tsx';
import { ScrubChart } from '@/ui/ScrubChart.tsx';
import { Sheet } from '@/ui/Sheet.tsx';
import { WeatherIcon } from '../icons/WeatherIcon.tsx';
import { splitUnit } from '../today/readings.ts';
import { bestHours, hourSeries, MEASURES, type Measure } from './series.ts';
import styles from './Forecast.module.css';
import { fill, inSentence, percent } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

/** One day: its hours under the finger, then what to plan with. */
export function DaySheet({ dayIndex, onClose }: { dayIndex: number; onClose: () => void }) {
  const { analysis: a } = useWeather();
  const ask = useNav((s) => s.ask);
  const words = useT();
  if (!a) return null;
  const w = words.day;

  const d = dayAt(a.forecast, dayIndex);
  const relative = dayIndex - a.todayIndex;
  const name = relative === 0 ? words.common.today : relative === 1 ? words.common.tomorrow : a.clock.weekday(d.time);
  const hours = hoursOfDay(a.forecast, dayIndex);
  const question = relative === 0 ? w.askToday : relative === 1 ? w.askTomorrow : fill(w.askDay, { day: name });
  const button = relative === 0 ? w.askButtonToday : relative === 1 ? w.askButtonTomorrow : fill(w.askButtonDay, { day: name });
  const best = bestHours(hours, a.now);
  const sun = sunRisesAndSets(d);
  const facts: [string, string][] = [
    [w.rainChance, percent(d.precipProbMax)],
    [w.rainTotal, a.fmt.precip(d.precipSum)],
    [w.wetHours, fill(w.wetHoursValue, { n: Math.round(d.precipHours) })],
    [w.windMax, a.fmt.wind(d.windMax)],
    [w.gusts, a.fmt.wind(d.gustMax)],
    [w.uvMax, d.uvMax < 0 ? '—' : `${Math.round(d.uvMax)} ${inSentence(uvLevel(d.uvMax).label)}`],
    [w.sunrise, sun ? a.fmt.time(d.sunrise) : '–'],
    [w.sunset, sun ? a.fmt.time(d.sunset) : '–'],
    [w.sunshine, d.sunshine < 0 ? '—' : formatDuration(d.sunshine)],
  ];

  return (
    <Sheet
      onClose={onClose}
      title={name}
      subtitle={fill(w.subtitle, { date: a.clock.date(d.time), cond: inSentence(conditionLabel(d.weatherCode, true)) })}
      footer={
        <Button variant="primary" block icon={<Sparkles />} onClick={() => ask(question)}>
          {button}
        </Button>
      }
    >
      {hours.length > 1 ? <Hours a={a} hours={hours} icon={iconFor(d.weatherCode, true)} /> : null}
      <Extremes
        items={[
          ...(d.time === a.today.time && !a.todayWhole
            ? []
            : [
                { label: words.common.high, value: a.fmt.temp(d.tempMax) },
                { label: words.common.low, value: a.fmt.temp(d.tempMin) },
              ]),
          ...(best ? [{ label: w.bestHours, value: `${a.fmt.hour(best.from)}–${a.fmt.hour(best.to)}` }] : []),
        ]}
      />
      <p className={styles.dayFeels}>{fill(w.feels, { warm: a.fmt.temp(d.feelsMax), cool: a.fmt.temp(d.feelsMin) })}</p>
      <dl className={styles.facts}>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Sheet>
  );
}

function Hours({ a, hours, icon }: { a: Analysis; hours: HourPoint[]; icon: ReturnType<typeof iconFor> }) {
  const words = useT();
  const w = words.outlook;
  const [measure, setMeasure] = useState<Measure>('temp');
  /** Null until a finger touches the chart: then it stands on now, or on the day's highest hour. */
  const [touched, setTouched] = useState<number | null>(null);
  const series = useMemo(() => hourSeries(a, hours, measure, (time) => (a.now >= time && a.now < time + 3600 ? words.common.now : a.fmt.hour(time))), [a, hours, measure, words]);
  const present = hours.findIndex((h) => a.now >= h.time && a.now < h.time + 3600);
  const index = touched ?? (present >= 0 ? present : series.peak);
  const chosen = series.points[index];
  const hour = hours[index];
  if (!chosen || !hour) return null;

  return (
    <>
      <DetailHead {...splitUnit(chosen.text)} when={chosen.when} note={chosen.note ?? conditionLabel(hour.weatherCode, hour.isDay)}>
        <WeatherIcon icon={touched === null && present < 0 ? icon : iconFor(hour.weatherCode, hour.isDay)} size={60} />
      </DetailHead>
      <ScrubChart
        label={words.day.hourByHour}
        points={series.points}
        index={index}
        onIndex={setTouched}
        kind={series.kind}
        min={series.min}
        max={series.max}
        scale={series.scale}
        ticks={hours.flatMap((h, i) => (i % 6 === 0 ? [{ index: i, label: a.fmt.hour(h.time) }] : []))}
        {...(series.color ? { color: series.color } : {})}
      />
      <div className={styles.measures}>
        <Segmented<Measure> label={w.metric} value={measure} onChange={setMeasure} options={MEASURES.map((id) => ({ value: id, label: w.metrics[id] }))} />
      </div>
    </>
  );
}
