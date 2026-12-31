import { useState } from 'react';
import type { Analysis } from '@/core/insights/analyze.ts';
import { pollutantReadings } from '@/core/insights/comfort.ts';
import { relativeFromNow } from '@/core/weather/time.ts';
import { fill, inSentence, joinSentences, num, shortList } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';
import { DetailHead, DetailMeaning, DetailSection, DayRows } from '@/ui/Detail.tsx';
import { ScrubChart } from '@/ui/ScrubChart.tsx';
import { AirScale } from './AirScale.tsx';
import styles from './Air.module.css';
import { mainPollutant } from '@/core/insights/pollutant.ts';
import { airSummary } from './airWords.ts';
import { moment } from './details.ts';

/** Everything behind the air card: the hours and days ahead, where the number comes from, and what is in the air. */
export function AirDetail({ a }: { a: Analysis }) {
  const [index, setIndex] = useState(0);
  const words = useT();
  const w = words.insights;
  const { aqi, aqiForecast: forecast } = a;
  if (!aqi) return <DetailMeaning lines={[words.readings.airNone]} />;

  const hours = forecast?.points.slice(0, 24) ?? [];
  const points = hours.map((p, i) => ({
    time: p.time,
    value: i === 0 ? aqi.value : p.value,
    text: String(i === 0 ? aqi.value : p.value),
    note: i === 0 ? aqi.label : p.label,
    when: moment(a, p.time),
    color: i === 0 ? aqi.color : p.color,
  }));
  const chosen = points[Math.min(index, points.length - 1)];
  const dominant = mainPollutant(a);
  const scale = dominant ? fill(w.mostly, { scale: aqi.scaleName, pollutant: dominant }) : aqi.scaleName;
  const basis = aqi.basis === '24h' ? w.basis24h : aqi.basis === 'hourly' ? w.basisHourly : null;
  const station = aqi.station ? { station: aqi.station.name, distance: num(aqi.station.distanceKm), time: relativeFromNow(aqi.station.observedAt * 1000) } : null;
  const source = station && aqi.source === 'official' ? fill(w.sourceOfficial, station) : station && aqi.source === 'station' ? fill(w.sourceStation, station) : w.sourceModel;
  const readings = a.air ? pollutantReadings(a.air.pollutants).filter((r) => r.key !== 'dust') : [];
  const pollen = Object.entries(a.air?.pollen ?? {})
    .filter((entry): entry is [string, number] => (entry[1] ?? 0) > 0)
    .sort((x, y) => y[1] - x[1])
    .slice(0, 3)
    .map(([kind, grains]) => `${w.pollenNames[kind as keyof typeof w.pollenNames] ?? kind} ${Math.round(grains)}`);
  const top = Math.max(1, ...(forecast?.days ?? []).map((d) => d.peak.value));

  return (
    <>
      <DetailHead value={chosen?.text ?? String(aqi.value)} when={chosen?.when ?? words.common.now} note={shortList([chosen?.note ?? aqi.label, scale])} />
      <AirScale aqi={aqi} />
      <DetailMeaning lines={[aqi.advice]} />
      <p className={styles.source}>{joinSentences([basis ? `${basis}.` : null, source])}</p>

      {points.length ? (
        <DetailSection title={w.next24}>
          {aqi.now ? (
            <p className={styles.now}>
              <span className={styles.dot} style={{ background: aqi.now.color }} aria-hidden="true" />
              <span>
                {w.latestHour} <strong>{aqi.now.value}</strong> {inSentence(aqi.now.label)}
                {aqi.now.source === 'model' ? ` ${w.model}` : ''}
              </span>
            </p>
          ) : null}
          <ScrubChart
            label={fill(w.barsLabel, { value: aqi.value, summary: joinSentences(airSummary(a)) })}
            points={points}
            index={index}
            onIndex={setIndex}
            kind="bars"
            min={0}
            max={Math.max(...points.map((p) => p.value)) * 1.05}
            ticks={points.flatMap((p, i) => (i % 6 ? [] : [{ index: i, label: i === 0 ? words.common.now : a.fmt.hour(p.time) }]))}
          />
          <DetailMeaning lines={airSummary(a)} />
          <p className={styles.source}>{forecast?.adjusted ? w.forecastMatched : w.forecastModel}</p>
        </DetailSection>
      ) : null}

      {forecast && forecast.days.length > 1 ? (
        <DetailSection title={w.worstEachDay}>
          <DayRows
            rows={forecast.days.map((d, i) => ({
              key: d.key,
              name: i === 0 ? words.common.today : a.clock.weekdayShort(d.time),
              from: 0,
              to: d.peak.value / top,
              color: d.peak.color,
              text: `${d.peak.value} ${d.peak.label}`,
            }))}
          />
        </DetailSection>
      ) : null}

      {readings.length ? (
        <DetailSection title={w.pollutants}>
          <ul className={styles.pollutants}>
            {readings.map((r) => (
              <li key={r.key}>
                <span className={styles.pName}>{r.label}</span>
                <span className={styles.pBar} aria-hidden="true">
                  <span style={{ width: `${Math.min(100, r.ratio * 50)}%`, background: r.ratio > 1 ? 'var(--warn)' : 'var(--good)' }} />
                </span>
                <span className={styles.pValue}>{Math.round(r.value)}</span>
              </li>
            ))}
          </ul>
          <p className={styles.source}>{w.pollutantNote}</p>
          {pollen.length ? <p className={styles.source}>{fill(w.pollen, { list: shortList(pollen) })}</p> : null}
        </DetailSection>
      ) : null}
    </>
  );
}
