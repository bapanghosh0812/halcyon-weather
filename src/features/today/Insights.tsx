import { AlertTriangle, ChevronRight, CloudLightning, Pause, SlidersHorizontal, Sparkles, Volume2, X } from 'lucide-react';
import { factLine, type ActivityResult } from '@/core/insights/activities.ts';
import type { WeatherAlert } from '@/core/insights/alerts.ts';
import type { Analysis } from '@/core/insights/analyze.ts';
import type { AqiForecast } from '@/core/insights/aqiForecast.ts';
import { scaleGradient } from '@/core/insights/aqi.ts';
import { pollutantReadings } from '@/core/insights/comfort.ts';
import { relativeFromNow } from '@/core/weather/time.ts';
import { TIPS } from '@/content/help.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useSpeaker } from '@/hooks/useSpeech.ts';
import { useNav } from '@/state/nav.ts';
import { knownActivities, usePrefs } from '@/state/prefs.ts';
import { Panel } from '@/ui/Panel.tsx';
import { ACTIVITY_ICON, VERDICT_COLOR } from './activityUi.ts';
import styles from './Insights.module.css';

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
  // The brief is composed in English, so it is always read with an English voice.
  const speaker = useSpeaker('en');
  const ask = useNav((s) => s.ask);
  const text = a.briefing.sentences.join(' ');
  const speaking = speaker.speakingId === 'brief';

  return (
    <Panel
      title="Halcyon brief"
      ask="Give me a detailed briefing for today"
      aside={
        speaker.supported ? (
          <button
            type="button"
            className={styles.listen}
            onClick={() => (speaking ? speaker.stop() : speaker.speak('brief', `${a.place.name}. ${a.briefing.headline} ${text}`))}
            aria-label={speaking ? 'Stop reading' : 'Read the brief aloud'}
          >
            {speaking ? <Pause aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
          </button>
        ) : null
      }
    >
      <p className={styles.brief}>{text}</p>
      <button type="button" className={styles.followUp} onClick={() => ask('What should I plan around today?')}>
        <Sparkles aria-hidden="true" />
        Plan my day with Halcyon
      </button>
    </Panel>
  );
}

/* ---------------- Air quality ---------------- */

export function AirPanel({ a }: { a: Analysis }) {
  const aqi = a.aqi;
  if (!aqi) {
    return (
      <Panel title="Air quality" help="air">
        <p className={styles.muted}>Air quality readings aren’t available for this location right now.</p>
      </Panel>
    );
  }
  const readings = a.air ? pollutantReadings(a.air.pollutants).filter((r) => r.key !== 'dust') : [];
  const pollen = a.air?.pollen ?? null;
  const dominant = aqi.dominant ?? a.dominant?.label ?? null;
  const source =
    aqi.source === 'official' && aqi.station
      ? `Official CPCB monitor at ${aqi.station.name}, ${aqi.station.distanceKm} km away, updated ${relativeFromNow(aqi.station.observedAt * 1000)}.`
      : aqi.source === 'station' && aqi.station
        ? `Measured at ${aqi.station.name}, ${aqi.station.distanceKm} km away, ${relativeFromNow(aqi.station.observedAt * 1000)}, via the World Air Quality Index project.`
        : 'Estimated by the CAMS atmospheric model (about 40 km resolution). Local readings can differ near busy roads or industry.';
  const basis = aqi.basis === '24h' ? '24-hour average, the way CPCB reports it' : aqi.basis === 'hourly' ? 'Latest hourly reading' : null;
  const pollenReadings = pollen
    ? (Object.entries(pollen) as [string, number | null][]).filter(([, v]) => v !== null && v > 0).sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0))
    : [];

  return (
    <Panel title="Air quality" help="air" ask="Is the air safe for exercise today?">
      <div className={styles.aqiHead}>
        <p className={styles.aqiValue} style={{ ['--aqi' as string]: aqi.color }}>
          {aqi.value}
        </p>
        <div>
          <p className={styles.aqiLabel}>{aqi.label}</p>
          <p className={styles.muted}>
            {aqi.scaleName}
            {dominant ? `, mostly ${dominant}` : ''}
          </p>
          {basis ? <p className={styles.aqiBasis}>{basis}</p> : null}
        </div>
      </div>
      {aqi.now ? (
        <p className={styles.aqiNow}>
          <span className={styles.aqiNowDot} style={{ background: aqi.now.color }} aria-hidden="true" />
          Latest hour: <strong>{aqi.now.value}</strong> {aqi.now.label.toLowerCase()}
          {aqi.now.source === 'model' ? ' (model)' : ''}
        </p>
      ) : null}
      <div className={styles.aqiScale} style={{ background: scaleGradient(aqi.scale) }} aria-hidden="true">
        <span className={styles.aqiMarker} style={{ left: `${aqi.position * 100}%` }} />
      </div>
      <p className={styles.advice}>{aqi.advice}</p>
      <p className={aqi.source === 'model' ? styles.source : `${styles.source} ${styles.sourceLive}`}>{source}</p>
      {a.aqiForecast ? <AqiForecastView forecast={a.aqiForecast} a={a} /> : null}
      {readings.length ? (
      <ul className={styles.pollutants} aria-label="Pollutants compared with WHO guidelines">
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
      {readings.length ? <p className={styles.footnote}>Model concentrations in µg/m³. The midpoint of each bar marks the WHO 24-hour guideline.</p> : null}
      {pollenReadings.length ? (
        <p className={styles.pollen}>
          Pollen: {pollenReadings.slice(0, 3).map(([k, v]) => `${k} ${Math.round(v ?? 0)}`).join(', ')} grains/m³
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
  const summary = [
    cleanest ? `Cleanest air ${a.fmt.hour(cleanest.start)}–${a.fmt.hour(cleanest.end)}, around ${cleanest.value}.` : null,
    peak ? `Worst around ${a.fmt.hour(peak.time)}, ${peak.value} (${peak.label.toLowerCase()}).` : null,
  ].filter(Boolean);
  return (
    <div className={styles.aqiFc}>
      <p className={styles.aqiFcTitle}>Next 24 hours</p>
      <svg
        className={styles.aqiBars}
        viewBox="0 0 100 40"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Air quality for the next 24 hours, from ${bars[0]?.value} now. ${summary.join(' ')}`}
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
            <span key={p.time}>{i === 0 ? 'Now' : a.fmt.hour(p.time)}</span>
          ))}
      </div>
      {summary.length ? <p className={styles.aqiFcSummary}>{summary.join(' ')}</p> : null}
      {forecast.days.length > 1 ? (
        <ul className={styles.aqiDays} aria-label="Worst air each day">
          {forecast.days.map((d, i) => (
            <li key={d.key} className={styles.aqiDay}>
              <span className={styles.aqiDayName}>{i === 0 ? 'Today' : a.clock.weekdayShort(d.time)}</span>
              <span className={styles.aqiDayValue} style={{ color: d.peak.color }}>
                {d.peak.value}
              </span>
              <span className={styles.aqiDayLabel}>{d.peak.label}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <p className={styles.footnote}>
        {forecast.adjusted
          ? 'Forecast from the CAMS atmospheric model, matched to the measured reading above.'
          : 'Forecast from the CAMS atmospheric model.'}
      </p>
    </div>
  );
}

/* ---------------- Outfit ---------------- */

export function OutfitPanel({ a }: { a: Analysis }) {
  const segments = a.outfit.segments ?? [];
  return (
    <Panel title="What to wear" help="outfit" ask="What should I wear today?">
      <p className={styles.outfitHead}>{a.outfit.headline}</p>
      {segments.length ? (
        <ol className={styles.wear}>
          {segments.map((segment) => (
            <li key={segment.key} className={styles.wearPart}>
              <p className={styles.wearWhen}>
                <strong>{segment.label}</strong> <span>{`${a.fmt.hour(segment.start)}–${a.fmt.hour(segment.end)}`}</span>
              </p>
              <p className={styles.wearFacts}>{segment.facts.join(', ')}</p>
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
  const plans = knownActivities(stored)
    .map((id) => a.activities.find((r) => r.id === id))
    .filter((r): r is ActivityResult => Boolean(r));

  return (
    <Panel title="Activity planner" help="activities" ask="What is the best thing to do outdoors today?">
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
                aria-label={`${plan.name}: ${plan.verdict}. ${plan.reason}`}
              >
                <span className={styles.planIcon} style={tone}>
                  <Icon aria-hidden="true" />
                </span>
                <span className={styles.planBody}>
                  <span className={styles.planTop}>
                    <span className={styles.planName}>{plan.name}</span>
                    <span className={styles.verdict} style={tone}>
                      {plan.verdict}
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
        Choose activities
      </button>
    </Panel>
  );
}

/* ---------------- Tip ---------------- */

export function TipCard() {
  const seen = usePrefs((s) => s.seenTips);
  const markSeen = usePrefs((s) => s.markTipSeen);
  const tip = TIPS.find((t) => !seen.includes(t.id));
  if (!tip) return null;
  return (
    <aside className={styles.tip} aria-label="Tip">
      <Sparkles aria-hidden="true" className={styles.tipIcon} />
      <p>{tip.text}</p>
      <button type="button" className={styles.tipClose} onClick={() => markSeen(tip.id)} aria-label="Dismiss tip">
        <X aria-hidden="true" />
      </button>
    </aside>
  );
}
