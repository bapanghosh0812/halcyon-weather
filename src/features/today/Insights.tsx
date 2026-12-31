import { AlertTriangle, ChevronRight, CloudLightning, Pause, SlidersHorizontal, Sparkles, Thermometer, Volume2, X } from 'lucide-react';
import { factLine, type ActivityResult } from '@/core/insights/activities.ts';
import type { WeatherAlert } from '@/core/insights/alerts.ts';
import type { Analysis } from '@/core/insights/analyze.ts';
import type { AqiForecast } from '@/core/insights/aqiForecast.ts';
import { scaleGradient } from '@/core/insights/aqi.ts';
import { pollutantReadings } from '@/core/insights/comfort.ts';
import { relativeFromNow } from '@/core/weather/time.ts';
import { TIPS } from '@/content/help.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useWeather } from '@/app/WeatherProvider.tsx';
import { usualFor } from '@/core/weather/usual.ts';
import { useUsual } from '@/hooks/useWeather.ts';
import { useSpeaker } from '@/hooks/useSpeech.ts';
import { useNav } from '@/state/nav.ts';
import { knownActivities, usePrefs } from '@/state/prefs.ts';
import { Panel, Skeleton } from '@/ui/Panel.tsx';
import { ACTIVITY_ICON, VERDICT_COLOR, verdictLabel } from './activityUi.ts';
import styles from './Insights.module.css';
import { fill, inSentence, joinSentences, num, shortList } from '@/i18n/active.ts';
import { useLang, useT } from '@/i18n/react.ts';

/* ---------------- Advisories ---------------- */

export function AlertStrip({ alerts }: { alerts: WeatherAlert[] }) {
  const openSheet = useNav((s) => s.openSheet);
  if (alerts.length === 0) return null;
  const top = alerts[0]!;
  const Icon = top.topic === 'storm' ? CloudLightning : AlertTriangle;
  return (
    <button type="button" className={`${styles.alert} ${styles[top.level] ?? ''}`} onClick={() => openSheet({ kind: 'metric', metric: 'alerts' })}>
      <Icon aria-hidden="true" className={styles.alertIcon} />
      <span className={styles.alertBody}>
        <span className={styles.alertTitle}>{top.title}</span>
        <span className={styles.alertDetail}>{top.detail}</span>
      </span>
      {alerts.length > 1 ? <span className={styles.alertMore}>+{alerts.length - 1}</span> : null}
    </button>
  );
}

/* ---------------- Brief ---------------- */

export function BriefPanel({ a }: { a: Analysis }) {
  // The brief is written in the app's language, so it is read with that language's voice.
  const lang = useLang();
  const speaker = useSpeaker(lang);
  const ask = useNav((s) => s.ask);
  const w = useT().insights;
  const text = joinSentences(a.briefing.sentences);
  const speaking = speaker.speakingId === 'brief';

  return (
    <Panel
      title={w.briefTitle}
      ask={w.briefAsk}
      aside={
        speaker.supported ? (
          <button
            type="button"
            className={styles.listen}
            onClick={() => (speaking ? speaker.stop() : speaker.speak('brief', `${a.place.name}. ${a.briefing.headline} ${text}`))}
            aria-label={speaking ? w.stopReading : w.readAloud}
          >
            {speaking ? <Pause aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
          </button>
        ) : null
      }
    >
      <p className={styles.brief}>{text}</p>
      <UsualLine a={a} />
      <button type="button" className={styles.followUp} onClick={() => ask(w.planAsk)}>
        <Sparkles aria-hidden="true" />
        {w.planButton}
      </button>
    </Panel>
  );
}

/** From here on a day counts as warmer or cooler than usual (°C). */
const UNUSUAL = 1.5;

/** How today compares with what is usual at this place on this day of the year. */
function UsualLine({ a }: { a: Analysis }) {
  const { latitude, longitude, elevation } = a.forecast;
  const rows = useUsual(latitude, longitude).data;
  const w = useT().insights;
  const usual = rows ? usualFor(rows, { latitude, longitude, elevation }, a.clock.dayKey(a.now)) : null;
  if (!usual) return null;
  const delta = a.today.tempMax - usual.high;
  const line = Math.abs(delta) < UNUSUAL ? w.usualSame : fill(delta > 0 ? w.usualWarmer : w.usualCooler, { delta: a.fmt.tempDelta(Math.abs(delta)) });
  return (
    <p className={styles.usual}>
      <Thermometer aria-hidden="true" />
      <span>
        {line} <span className={styles.usualBasis}>{fill(w.usualBasis, { high: a.fmt.temp(usual.high) })}</span>
      </span>
    </p>
  );
}

/* ---------------- Air quality ---------------- */

export function AirPanel({ a }: { a: Analysis }) {
  const aqi = a.aqi;
  const w = useT().insights;
  const { airPending } = useWeather();
  if (!aqi && airPending) {
    return (
      <Panel title={w.airTitle} help="air">
        <div className={styles.airWaiting} aria-busy="true">
          <Skeleton width={150} height={54} radius={14} />
          <Skeleton height={6} />
          <Skeleton width="85%" />
          <Skeleton height={64} radius={14} />
        </div>
      </Panel>
    );
  }
  if (!aqi) {
    return (
      <Panel title={w.airTitle} help="air">
        <p className={styles.muted}>{w.airMissing}</p>
      </Panel>
    );
  }
  const readings = a.air ? pollutantReadings(a.air.pollutants).filter((r) => r.key !== 'dust') : [];
  const pollen = a.air?.pollen ?? null;
  const dominant = aqi.dominant ?? a.dominant?.label ?? null;
  const source =
    aqi.source === 'official' && aqi.station
      ? fill(w.sourceOfficial, { station: aqi.station.name, distance: num(aqi.station.distanceKm), time: relativeFromNow(aqi.station.observedAt * 1000) })
      : aqi.source === 'station' && aqi.station
        ? fill(w.sourceStation, { station: aqi.station.name, distance: num(aqi.station.distanceKm), time: relativeFromNow(aqi.station.observedAt * 1000) })
        : w.sourceModel;
  const basis = aqi.basis === '24h' ? w.basis24h : aqi.basis === 'hourly' ? w.basisHourly : null;
  const pollenReadings = pollen
    ? (Object.entries(pollen) as [string, number | null][]).filter(([, v]) => v !== null && v > 0).sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0))
    : [];

  return (
    <Panel title={w.airTitle} help="air" ask={w.airAsk}>
      <div className={styles.aqiHead}>
        <p className={styles.aqiValue} style={{ ['--aqi' as string]: aqi.color }}>
          {aqi.value}
        </p>
        <div>
          <p className={styles.aqiLabel}>{aqi.label}</p>
          <p className={styles.muted}>{dominant ? fill(w.mostly, { scale: aqi.scaleName, pollutant: dominant }) : aqi.scaleName}</p>
          {basis ? <p className={styles.aqiBasis}>{basis}</p> : null}
        </div>
      </div>
      {aqi.now ? (
        <p className={styles.aqiNow}>
          <span className={styles.aqiNowDot} style={{ background: aqi.now.color }} aria-hidden="true" />
          {w.latestHour} <strong>{aqi.now.value}</strong> {inSentence(aqi.now.label)}
          {aqi.now.source === 'model' ? ` ${w.model}` : ''}
        </p>
      ) : null}
      <div className={styles.aqiScale} style={{ background: scaleGradient(aqi.scale) }} aria-hidden="true">
        <span className={styles.aqiMarker} style={{ left: `${aqi.position * 100}%` }} />
      </div>
      <p className={styles.advice}>{aqi.advice}</p>
      <p className={aqi.source === 'model' ? styles.source : `${styles.source} ${styles.sourceLive}`}>{source}</p>
      {a.aqiForecast ? <AqiForecastView forecast={a.aqiForecast} a={a} /> : null}
      {readings.length ? (
      <ul className={styles.pollutants} aria-label={w.pollutants}>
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
      ) : null}
      {readings.length ? <p className={styles.footnote}>{w.pollutantNote}</p> : null}
      {pollenReadings.length ? (
        <p className={styles.pollen}>
          {fill(w.pollen, { list: shortList(pollenReadings.slice(0, 3).map(([k, v]) => `${w.pollenNames[k as keyof typeof w.pollenNames] ?? k} ${Math.round(v ?? 0)}`)) })}
        </p>
      ) : null}
    </Panel>
  );
}

/** The next 24 hours as bars, the cleanest and worst hours, and each day's peak. */
function AqiForecastView({ forecast, a }: { forecast: AqiForecast; a: Analysis }) {
  const bars = forecast.points.slice(0, 24);
  const top = Math.max(...bars.map((p) => p.value), 1);
  const width = 100 / bars.length;
  const peak = forecast.peak;
  const cleanest = forecast.cleanest;
  const midnight = a.tomorrow?.time ?? Infinity;
  /** "10 AM", or "tomorrow 10 AM": the 24 hours ahead hold the same hour of the day twice. */
  const at = (time: number) => (time >= midnight ? `${w.activities.daysInSentence.tomorrow} ${a.fmt.hour(time)}` : a.fmt.hour(time));
  const w = useT();
  const summary = [
    cleanest ? fill(w.insights.cleanest, { from: at(cleanest.start), to: a.fmt.hour(cleanest.end), value: cleanest.value }) : null,
    peak ? fill(w.insights.worst, { time: at(peak.time), value: peak.value, label: inSentence(peak.label) }) : null,
  ].filter(Boolean);
  return (
    <div className={styles.aqiFc} dir="ltr">
      <p className={styles.aqiFcTitle} dir="auto">{w.insights.next24}</p>
      <svg
        className={styles.aqiBars}
        viewBox="0 0 100 40"
        preserveAspectRatio="none"
        role="img"
        aria-label={fill(w.insights.barsLabel, { value: bars[0]?.value ?? '', summary: joinSentences(summary) })}
      >
        {bars.map((p, i) => {
          const h = Math.max(3, (p.value / top) * 38);
          return <rect key={p.time} x={i * width + width * 0.12} y={40 - h} width={width * 0.76} height={h} rx={0.8} fill={p.color} opacity={i === 0 ? 1 : 0.82} />;
        })}
      </svg>
      <div className={styles.aqiAxis} aria-hidden="true">
        {bars
          .filter((_, i) => i % 6 === 0)
          .map((p, i) => (
            <span key={p.time} dir="auto">{i === 0 ? w.common.now : a.fmt.hour(p.time)}</span>
          ))}
      </div>
      {summary.length ? <p className={styles.aqiFcSummary} dir="auto">{joinSentences(summary)}</p> : null}
      {forecast.days.length > 1 ? (
        <ul className={styles.aqiDays} aria-label={w.insights.worstEachDay}>
          {forecast.days.map((d, i) => (
            <li key={d.key} className={styles.aqiDay}>
              <span className={styles.aqiDayName} dir="auto">{i === 0 ? w.common.today : a.clock.weekdayShort(d.time)}</span>
              <span className={styles.aqiDayValue} style={{ ['--aqi' as string]: d.peak.color }}>
                {d.peak.value}
              </span>
              <span className={styles.aqiDayLabel} dir="auto">{d.peak.label}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <p className={styles.footnote} dir="auto">
        {forecast.adjusted ? w.insights.forecastMatched : w.insights.forecastModel}
      </p>
    </div>
  );
}

/* ---------------- Outfit ---------------- */

export function OutfitPanel({ a }: { a: Analysis }) {
  const segments = a.outfit.segments ?? [];
  const w = useT().insights;
  return (
    <Panel title={w.wearTitle} help="outfit" ask={w.wearAsk}>
      <p className={styles.outfitHead}>{a.outfit.headline}</p>
      {segments.length ? (
        <ol className={styles.wear}>
          {segments.map((segment) => (
            <li key={segment.key} className={styles.wearPart}>
              <p className={styles.wearWhen}>
                <strong>{segment.label}</strong> <span>{`${a.fmt.hour(segment.start)}–${a.fmt.hour(segment.end)}`}</span>
              </p>
              <p className={styles.wearFacts}>{shortList(segment.facts)}</p>
              <ul className={styles.chips}>
                {segment.items.map((item) => (
                  <li key={item.id} className={item.why ? `${styles.chip} ${styles.chipWhy}` : styles.chip}>
                    <span>{item.label}</span>
                    {item.why ? <small>{item.why}</small> : null}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      ) : a.outfit.items.length ? (
        <ul className={styles.chips}>
          {a.outfit.items.map((item) => (
            <li key={item.id} className={styles.chip}>
              {item.label}
            </li>
          ))}
        </ul>
      ) : null}
    </Panel>
  );
}

/* ---------------- Activities ---------------- */

export function ActivitiesPanel({ a }: { a: Analysis }) {
  const openSheet = useNav((s) => s.openSheet);
  const stored = usePrefs((s) => s.activities);
  const haptic = useHaptics();
  const w = useT().insights;
  const plans = knownActivities(stored)
    .map((id) => a.activities.find((r) => r.id === id))
    .filter((r): r is ActivityResult => Boolean(r));

  return (
    <Panel title={w.plannerTitle} help="activities" ask={w.plannerAsk}>
      <ul className={styles.plans}>
        {plans.map((plan) => {
          const Icon = ACTIVITY_ICON[plan.id];
          const tone = { ['--verdict' as string]: VERDICT_COLOR[plan.verdict] };
          return (
            <li key={plan.id}>
              <button
                type="button"
                className={styles.plan}
                onClick={() => {
                  haptic('tap');
                  openSheet({ kind: 'activity', id: plan.id });
                }}
                aria-label={fill(w.planLabel, { name: plan.name, verdict: verdictLabel(plan.verdict), reason: plan.reason })}
              >
                <span className={styles.planIcon} style={tone}>
                  <Icon aria-hidden="true" />
                </span>
                <span className={styles.planBody}>
                  <span className={styles.planTop}>
                    <span className={styles.planName}>{plan.name}</span>
                    <span className={styles.verdict} style={tone}>
                      {verdictLabel(plan.verdict)}
                    </span>
                  </span>
                  <span className={styles.planWhen}>{plan.headline}</span>
                  {plan.best ? <span className={styles.planWhy}>{factLine(plan.best.facts)}</span> : null}
                </span>
                <ChevronRight aria-hidden="true" className={styles.planChevron} />
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className={styles.planEdit}
        onClick={() => {
          haptic('tap');
          openSheet({ kind: 'activities' });
        }}
      >
        <SlidersHorizontal aria-hidden="true" />
        {w.chooseActivities}
      </button>
    </Panel>
  );
}

/* ---------------- Tip ---------------- */

export function TipCard() {
  const seen = usePrefs((s) => s.seenTips);
  const markSeen = usePrefs((s) => s.markTipSeen);
  const words = useT();
  const tip = TIPS.find((t) => !seen.includes(t.id));
  if (!tip) return null;
  return (
    <aside className={styles.tip} aria-label={words.insights.tip}>
      <Sparkles aria-hidden="true" className={styles.tipIcon} />
      <p>{words.tips[tip.key]}</p>
      <button type="button" className={styles.tipClose} onClick={() => markSeen(tip.id)} aria-label={words.insights.dismissTip}>
        <X aria-hidden="true" />
      </button>
    </aside>
  );
}
