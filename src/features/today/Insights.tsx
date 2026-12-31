import { AlertTriangle, CloudLightning, Lightbulb, Pause, SlidersHorizontal, Sparkles, Volume2 } from 'lucide-react';
import type { ActivityResult } from '@/core/insights/activities.ts';
import type { WeatherAlert } from '@/core/insights/alerts.ts';
import type { Analysis } from '@/core/insights/analyze.ts';
import { TIPS } from '@/content/help.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useWeather } from '@/app/WeatherProvider.tsx';
import { usualFor } from '@/core/weather/usual.ts';
import { useUsual } from '@/hooks/useWeather.ts';
import { useSpeaker } from '@/hooks/useSpeech.ts';
import { useNav } from '@/state/nav.ts';
import { knownActivities, usePrefs } from '@/state/prefs.ts';
import { Card, CardNote, CardValue } from '@/ui/Card.tsx';
import { Notice } from '@/ui/Notice.tsx';
import { Skeleton } from '@/ui/Skeleton.tsx';
import { AirScale, AirValue } from './AirScale.tsx';
import { mainPollutant } from '@/core/insights/pollutant.ts';
import { airSummary } from './airWords.ts';
import { ACTIVITY_ICON, VERDICT_COLOR, verdictLabel } from './activityUi.ts';
import air from './Air.module.css';
import { airSource } from './airSource.ts';
import styles from './Insights.module.css';
import { fill, inSentence, joinSentences } from '@/i18n/active.ts';
import { useLang, useT } from '@/i18n/react.ts';

/* ---------------- Advisories ---------------- */

/** Halcyon's own advisories in one line; a tap opens all of them, below the government's. */
export function AlertStrip({ alerts }: { alerts: WeatherAlert[] }) {
  const openSheet = useNav((s) => s.openSheet);
  const top = alerts[0];
  if (!top) return null;
  const Icon = top.topic === 'storm' ? CloudLightning : AlertTriangle;
  return (
    <Card
      title={top.title}
      tone={top.level === 'warning' ? 'danger' : top.level === 'advisory' ? 'plain' : 'warning'}
      icon={<Icon />}
      onOpen={() => openSheet({ kind: 'metric', metric: 'alerts' })}
      aside={alerts.length > 1 ? <span className={styles.more}>+{alerts.length - 1}</span> : null}
      className={styles.alert}
    >
      <p className={styles.twoLines}>{top.detail}</p>
    </Card>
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
    <Card title={w.briefTitle}>
      <p className={styles.brief}>{text}</p>
      <UsualLine a={a} />
      <div className={styles.briefActions}>
        <button type="button" className={styles.pill} onClick={() => ask(w.planAsk)}>
          <Sparkles aria-hidden="true" />
          {w.planButton}
        </button>
        {speaker.supported ? (
          <button
            type="button"
            className={`${styles.pill} ${styles.listen}`}
            onClick={() => (speaking ? speaker.stop() : speaker.speak('brief', `${a.place.name}. ${a.briefing.headline} ${text}`))}
            aria-label={speaking ? w.stopReading : w.readAloud}
          >
            {speaking ? <Pause aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
          </button>
        ) : null}
      </div>
    </Card>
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
  if (!usual || !a.todayWhole) return null;
  const delta = a.today.tempMax - usual.high;
  const line = Math.abs(delta) < UNUSUAL ? w.usualSame : fill(delta > 0 ? w.usualWarmer : w.usualCooler, { delta: a.fmt.tempDelta(Math.abs(delta)) });
  return (
    <p className={styles.usual}>
      {line} <span className={styles.usualBasis}>{fill(w.usualBasis, { high: a.fmt.temp(usual.high) })}</span>
    </p>
  );
}

/* ---------------- Air quality ---------------- */

export function AirPanel({ a }: { a: Analysis }) {
  const openSheet = useNav((s) => s.openSheet);
  const w = useT().insights;
  const { airPending } = useWeather();
  const aqi = a.aqi;
  const open = () => openSheet({ kind: 'metric', metric: 'air' });
  if (!aqi) {
    return (
      <Card title={w.airTitle} onOpen={airPending ? undefined : open}>
        {airPending ? (
          <div className={air.waiting} aria-busy="true">
            <Skeleton width={170} height={38} radius={12} />
            <Skeleton height={6} />
            <Skeleton width="85%" />
          </div>
        ) : (
          <CardNote>{w.airMissing}</CardNote>
        )}
      </Card>
    );
  }
  const dominant = mainPollutant(a);
  // The advice stands in the advisory above when the air is bad enough for one; here follows when it gets better.
  const warned = a.alerts.some((alert) => alert.topic === 'air');
  const [when] = airSummary(a);
  return (
    <Card title={w.airTitle} onOpen={open}>
      <div className={air.row}>
        <CardValue>
          <AirValue value={aqi.value} color={aqi.color} />
        </CardValue>
        <div className={air.words}>
          <CardNote strong>{aqi.label}</CardNote>
          <CardNote>{dominant ? fill(w.mostly, { scale: aqi.scaleName, pollutant: dominant }) : aqi.scaleName}</CardNote>
        </div>
      </div>
      <AirScale aqi={aqi} />
      <div className={air.after}>
        <CardNote>{warned && when ? when : aqi.advice}</CardNote>
        {aqi.now ? (
          <CardNote>
            {w.latestHour} <strong>{aqi.now.value}</strong> {inSentence(aqi.now.label)}
            {aqi.now.source === 'model' ? ` ${w.model}` : ''}
          </CardNote>
        ) : null}
        {/* Never a number without its origin: which CPCB monitor or station, how far and how old. */}
        <p className={air.source} data-official={aqi.source === 'official' || undefined}>
          {airSource(aqi)}
        </p>
      </div>
    </Card>
  );
}

/* ---------------- Outfit ---------------- */

export function OutfitPanel({ a }: { a: Analysis }) {
  const openSheet = useNav((s) => s.openSheet);
  const w = useT().insights;
  return (
    <Card title={w.wearTitle} onOpen={() => openSheet({ kind: 'metric', metric: 'outfit' })}>
      <p className={styles.lead}>{a.outfit.headline}</p>
      {a.outfit.items.length ? (
        <ul className={styles.chips}>
          {a.outfit.items.map((item) => (
            <li key={item.id}>{item.label}</li>
          ))}
        </ul>
      ) : null}
    </Card>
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
    <Card
      title={w.plannerTitle}
      onOpen={() => openSheet({ kind: 'metric', metric: 'activities' })}
      aside={
        <button
          type="button"
          className={styles.choose}
          aria-label={w.chooseActivities}
          title={w.chooseActivities}
          onClick={() => {
            haptic('tap');
            openSheet({ kind: 'activities' });
          }}
        >
          <SlidersHorizontal aria-hidden="true" />
        </button>
      }
    >
      <ul className={styles.plans}>
        {plans.map((plan) => {
          const Icon = ACTIVITY_ICON[plan.id];
          return (
            <li key={plan.id}>
              <button
                type="button"
                className={styles.plan}
                style={{ ['--verdict' as string]: VERDICT_COLOR[plan.verdict] }}
                onClick={() => {
                  haptic('tap');
                  openSheet({ kind: 'activity', id: plan.id });
                }}
                aria-haspopup="dialog"
                aria-label={fill(w.planLabel, { name: plan.name, verdict: verdictLabel(plan.verdict), reason: plan.reason })}
              >
                <Icon aria-hidden="true" className={styles.planIcon} />
                <span className={styles.planBody}>
                  <span className={styles.planName}>{plan.name}</span>
                  <span className={styles.planWhen}>{plan.headline}</span>
                </span>
                <span className={styles.verdict}>{verdictLabel(plan.verdict)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* ---------------- Tip ---------------- */

/** One tip a visit, at the very end of the page. */
export function TipCard() {
  const seen = usePrefs((s) => s.seenTips);
  const markSeen = usePrefs((s) => s.markTipSeen);
  const words = useT();
  const tip = TIPS.find((t) => !seen.includes(t.id));
  if (!tip) return null;
  return <Notice label={words.insights.tip} icon={<Lightbulb />} body={words.tips[tip.key]} closeLabel={words.insights.dismissTip} onClose={() => markSeen(tip.id)} />;
}
