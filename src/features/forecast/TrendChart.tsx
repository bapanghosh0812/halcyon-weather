import { useMemo, useState } from 'react';
import type { Analysis } from '@/core/insights/analyze.ts';
import { useNav } from '@/state/nav.ts';
import { Card } from '@/ui/Card.tsx';
import { Segmented } from '@/ui/Controls.tsx';
import { ScrubChart } from '@/ui/ScrubChart.tsx';
import { useT } from '@/i18n/react.ts';
import { splitUnit } from '../today/readings.ts';
import { EXPLAINED, hourSeries, MEASURES, type Measure } from './series.ts';
import styles from './Forecast.module.css';

/**
 * Two days hour by hour under the finger, one measure at a time. The card
 * itself opens the explanation of the measure it shows.
 */
export function TrendChart({ a }: { a: Analysis }) {
  const [measure, setMeasure] = useState<Measure>('temp');
  const [index, setIndex] = useState(0);
  const openSheet = useNav((s) => s.openSheet);
  const words = useT();
  const w = words.outlook;
  const hours = a.hours48;

  const { series, ticks, midnights } = useMemo(() => {
    const when = (time: number) => (a.now >= time && a.now < time + 3600 ? words.common.now : a.clock.dayKey(time) === a.clock.dayKey(a.now) ? a.fmt.hour(time) : `${a.clock.weekdayShort(time)} ${a.fmt.hour(time)}`);
    const nights = hours.flatMap((h, i) => (i > 0 && a.clock.hourOfDay(h.time) === 0 ? [i] : []));
    // The names of the days where they begin, and noon between them; none so near an edge or "Now" that they would touch.
    const names = hours.flatMap((h, i) => {
      if (i === 0) return [{ index: 0, label: words.common.now }];
      const hour = a.clock.hourOfDay(h.time);
      if (i < 8 || i > hours.length - 4 || hour % 12 !== 0) return [];
      return [{ index: i, label: hour === 0 ? a.clock.weekdayShort(h.time) : a.fmt.hour(h.time) }];
    });
    return { series: hourSeries(a, hours, measure, when), ticks: names, midnights: nights };
  }, [a, hours, measure, words]);

  const chosen = series.points[Math.min(index, series.points.length - 1)];
  if (!chosen) return null;
  const { value, unit } = splitUnit(chosen.text);
  const second = measure === 'temp' ? w.feelsLike : measure === 'wind' ? w.gusts : null;

  return (
    <Card title={w.next48} onOpen={() => openSheet({ kind: 'metric', metric: EXPLAINED[measure] })}>
      <Segmented<Measure>
        label={w.metric}
        value={measure}
        onChange={setMeasure}
        options={MEASURES.map((id) => ({ value: id, label: w.metrics[id] }))}
      />
      <div className={styles.reading}>
        <p className={styles.readingValue}>
          {value}
          {unit ? <span> {unit}</span> : null}
        </p>
        <p className={styles.readingNote}>
          <strong>{chosen.when}</strong>
          {chosen.note ? <span>{chosen.note}</span> : null}
        </p>
      </div>
      <ScrubChart label={w.next48} points={series.points} index={index} onIndex={setIndex} kind={series.kind} min={series.min} max={series.max} scale={series.scale} ticks={ticks} marks={midnights} {...(series.color ? { color: series.color } : {})} />
      <p className={styles.chartSummary} aria-live="polite">
        {series.summary}
        {second ? (
          <span className={styles.legend}>
            <i aria-hidden="true" /> {second}
          </span>
        ) : null}
      </p>
    </Card>
  );
}
