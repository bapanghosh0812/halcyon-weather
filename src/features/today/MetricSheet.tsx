import { Sparkles } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import { glossaryEntry } from '@/content/glossary.ts';
import type { Analysis } from '@/core/insights/analyze.ts';
import { warningName } from '@/core/insights/warnings.ts';
import { fill, inSentence, shortList } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';
import { useNav, type MetricKey } from '@/state/nav.ts';
import { Accordion } from '@/ui/Accordion.tsx';
import { Button } from '@/ui/Button.tsx';
import { DayRows, DetailHead, DetailMeaning, DetailSection, Extremes } from '@/ui/Detail.tsx';
import { ScrubChart } from '@/ui/ScrubChart.tsx';
import { Sheet } from '@/ui/Sheet.tsx';
import { MoonDisc } from '../icons/MoonDisc.tsx';
import { AirDetail } from './AirDetail.tsx';
import { detailFor, moonNights, temperatureDetail, type Detail } from './details.ts';
import { splitUnit } from './readings.ts';
import styles from './MetricSheet.module.css';
import { verdictLabel } from './activityUi.ts';

/** What can be asked as "What does … mean?"; the others are lists and plans. */
const READINGS: MetricKey[] = ['feels', 'uv', 'wind', 'humidity', 'pressure', 'visibility', 'precipitation', 'sun', 'moon', 'air'];

/**
 * The one detail sheet behind every card on Today: the reading, what it
 * means, its next 24 hours under the finger, the days ahead, the plain
 * explanation, and a question to take further. `at` opens it on that hour of
 * the temperature, from the ribbon.
 */
export function MetricSheet({ metric, at, onClose }: { metric: MetricKey; at?: number | undefined; onClose: () => void }) {
  const { analysis: a } = useWeather();
  const ask = useNav((s) => s.ask);
  const words = useT();
  const w = words.sheets;
  const entry = glossaryEntry(metric);
  const fromRibbon = metric === 'feels' && at !== undefined;
  const question = fromRibbon ? words.hourly.ask : entry.ask;

  return (
    <Sheet
      onClose={onClose}
      title={fromRibbon ? words.outlook.temperature : entry.title}
      subtitle={a?.place.name}
      footer={
        <Button variant="primary" block icon={<Sparkles />} onClick={() => ask(question)} aria-label={fill(w.ask, { question })}>
          {question}
        </Button>
      }
    >
      {a ? <Reading metric={metric} a={a} at={at} /> : null}
      <DetailSection title={READINGS.includes(metric) ? fill(words.common.whatMeans, { title: inSentence(entry.title) }) : w.howToRead}>
        <p className={styles.summary}>{entry.summary}</p>
        <ul className={styles.read}>
          {entry.read.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className={styles.why}>{entry.why}</p>
        {entry.faq ? (
          <>
            <h3 className={styles.questions}>{w.commonQuestions}</h3>
            <Accordion items={entry.faq} />
          </>
        ) : null}
      </DetailSection>
    </Sheet>
  );
}

function Reading({ metric, a, at }: { metric: MetricKey; a: Analysis; at: number | undefined }) {
  switch (metric) {
    case 'air':
      return <AirDetail a={a} />;
    case 'outfit':
      return <OutfitDetail a={a} />;
    case 'activities':
      return <PlansDetail a={a} />;
    case 'alerts':
      return <WarningsDetail a={a} />;
    default: {
      const detail = metric === 'feels' && at !== undefined ? temperatureDetail(a, 'air') : detailFor(metric, a);
      if (!detail) return null;
      const southern = a.forecast.latitude < 0;
      return (
        <MeasureDetail detail={detail} at={at} drawing={metric === 'moon' ? <MoonDisc phase={a.moon.phase} southern={southern} className={styles.moon} /> : null}>
          {metric === 'moon' ? (
            <DayRows
              rows={moonNights(a).map((night) => ({
                ...night,
                from: 0,
                to: 0,
                drawing: <MoonDisc phase={night.phase} southern={southern} className={styles.night} />,
              }))}
            />
          ) : null}
        </MeasureDetail>
      );
    }
  }
}

function MeasureDetail({ detail, at, drawing, children }: { detail: Detail; at: number | undefined; drawing: ReactNode; children: ReactNode }) {
  const { chart, extremes, days, lines } = detail;
  const opened = at === undefined ? -1 : (chart?.points.findIndex((p) => p.time === at) ?? -1);
  const [index, setIndex] = useState(opened >= 0 ? opened : (chart?.start ?? 0));
  const words = useT();
  const chosen = chart?.points[Math.min(index, chart.points.length - 1)];

  return (
    <>
      {chosen ? <DetailHead {...splitUnit(chosen.text)} when={chosen.when} note={chosen.note}>{drawing}</DetailHead> : null}
      {chart ? <ScrubChart {...chart} index={index} onIndex={setIndex} /> : null}
      {extremes ? <Extremes items={extremes} /> : null}
      <DetailMeaning lines={lines} />
      {days?.length || children ? (
        <DetailSection title={words.outlook.weekTitle}>
          {days?.length ? <DayRows rows={days} /> : null}
          {children}
        </DetailSection>
      ) : null}
    </>
  );
}

/** What to wear through the day, part by part, with the reason for each thing. */
function OutfitDetail({ a }: { a: Analysis }) {
  return (
    <>
      <DetailMeaning lines={[a.outfit.headline]} />
      <ol className={styles.parts}>
        {(a.outfit.segments ?? []).map((segment) => (
          <li key={segment.key}>
            <p className={styles.partHead}>
              <strong>{segment.label}</strong> <span>{`${a.fmt.hour(segment.start)}–${a.fmt.hour(segment.end)}`}</span>
            </p>
            <p className={styles.partFacts}>{shortList(segment.facts)}</p>
            <ul className={styles.items}>
              {segment.items.map((item) => (
                <li key={item.id}>
                  <span>{item.label}</span>
                  {item.why ? <small>{item.why}</small> : null}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </>
  );
}

function PlansDetail({ a }: { a: Analysis }) {
  const w = useT().readings;
  const best = [...a.activities].sort((x, y) => y.score - x.score).slice(0, 3);
  return <DetailMeaning lines={best.map((r) => fill(w.plan, { name: r.name, verdict: inSentence(verdictLabel(r.verdict)), reason: r.reason }))} />;
}

const SAME_DAY = 20 * 3600;

/** Government warnings first, exactly as the agency wrote them; then Halcyon's own advisories. */
function WarningsDetail({ a }: { a: Analysis }) {
  const words = useT();
  const w = words.warnings;
  const until = (expires: number) => (expires - a.now < SAME_DAY ? a.fmt.time(expires) : `${a.clock.weekdayShort(expires)} ${a.fmt.time(expires)}`);
  if (!a.officialWarnings.length && !a.alerts.length) return <DetailMeaning lines={[words.readings.noAlerts]} />;
  return (
    <>
      {a.officialWarnings.length ? (
        <section aria-label={w.title}>
          <h3 className={styles.warningsTitle}>{w.title}</h3>
          <ul className={styles.warnings}>
            {a.officialWarnings.map((warning) => (
              <li key={warning.id} data-severity={warning.severity.toLowerCase()}>
                {/* The agency's own words, in the language it published them in. */}
                <p className={styles.event} lang={warningName(warning).lang}>{warningName(warning).text}</p>
                <p lang={warning.language}>{warning.headline}</p>
                {warning.instruction ? <p className={styles.fine} lang={warning.language}>{warning.instruction}</p> : null}
                {warning.area ? <p className={styles.fine} dir="auto">{warning.area}</p> : null}
                <p className={styles.fine}>
                  {shortList([warning.severity === 'Unknown' ? null : w.levels[warning.severity], fill(w.issuedBy, { sender: warning.sender }), fill(w.until, { time: until(warning.expires) })])}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {a.alerts.length ? (
        <ul className={styles.warnings}>
          {a.alerts.map((alert) => (
            <li key={alert.title} data-severity={alert.level === 'warning' ? 'severe' : alert.level === 'advisory' ? 'minor' : 'moderate'}>
              <p className={styles.event}>{alert.title}</p>
              <p className={styles.fine}>{alert.detail}</p>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
