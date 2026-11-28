import {
  AlertTriangle,
  Bike,
  Camera,
  CloudLightning,
  Footprints,
  Mountain,
  Pause,
  Sparkles,
  Telescope,
  UtensilsCrossed,
  Volume2,
  WashingMachine,
  Waves,
  X,
} from 'lucide-react';
import type { ComponentType, SVGProps } from 'react';
import type { ActivityId } from '@/core/insights/activities.ts';
import type { WeatherAlert } from '@/core/insights/alerts.ts';
import type { Analysis } from '@/core/insights/analyze.ts';
import { aqiInfo, pollutantReadings } from '@/core/insights/comfort.ts';
import { TIPS } from '@/content/help.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useSpeaker } from '@/hooks/useSpeech.ts';
import { useNav } from '@/state/nav.ts';
import { usePrefs } from '@/state/prefs.ts';
import { Panel } from '@/ui/Panel.tsx';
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
  if (!a.air || a.air.usAqi === null || !a.aqi) {
    return (
      <Panel title="Air quality" help="air">
        <p className={styles.muted}>Air quality readings aren’t available for this location right now.</p>
      </Panel>
    );
  }
  const readings = pollutantReadings(a.air.pollutants).filter((r) => r.key !== 'dust');
  const info = aqiInfo(a.air.usAqi);
  const pollen = a.air.pollen;
  const pollenReadings = pollen
    ? (Object.entries(pollen) as [string, number | null][]).filter(([, v]) => v !== null && v > 0).sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0))
    : [];

  return (
    <Panel title="Air quality" help="air" ask="Is the air safe for exercise today?">
      <div className={styles.aqiHead}>
        <p className={styles.aqiValue} style={{ ['--aqi' as string]: info.color }}>
          {Math.round(a.air.usAqi)}
        </p>
        <div>
          <p className={styles.aqiLabel}>{info.label}</p>
          <p className={styles.muted}>US AQI{a.dominant ? `, mostly ${a.dominant.label}` : ''}</p>
        </div>
      </div>
      <div className={styles.aqiScale} aria-hidden="true">
        <span className={styles.aqiMarker} style={{ left: `${info.position * 100}%` }} />
      </div>
      <p className={styles.advice}>{info.advice}</p>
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
      <p className={styles.footnote}>Values in µg/m³. The midpoint of each bar marks the WHO 24-hour guideline.</p>
      {pollenReadings.length ? (
        <p className={styles.pollen}>
          Pollen: {pollenReadings.slice(0, 3).map(([k, v]) => `${k} ${Math.round(v ?? 0)}`).join(', ')} grains/m³
        </p>
      ) : null}
    </Panel>
  );
}

/* ---------------- Outfit ---------------- */

export function OutfitPanel({ a }: { a: Analysis }) {
  return (
    <Panel title="What to wear" help="outfit" ask="What should I wear today?">
      <p className={styles.outfitHead}>{a.outfit.headline}</p>
      {a.outfit.items.length ? (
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

const ACTIVITY_ICON: Record<ActivityId, ComponentType<SVGProps<SVGSVGElement>>> = {
  run: Footprints,
  cycle: Bike,
  hike: Mountain,
  photo: Camera,
  stargaze: Telescope,
  beach: Waves,
  laundry: WashingMachine,
  dine: UtensilsCrossed,
};

const ACTIVITY_PROMPT: Record<ActivityId, string> = {
  run: 'When is the best time for a run today?',
  cycle: 'Is it a good day for cycling?',
  hike: 'Is it a good day for a hike?',
  photo: 'When is the best light for photography today?',
  stargaze: 'Is tonight good for stargazing?',
  beach: 'Is it a good beach day?',
  laundry: 'Is it a good day to dry laundry outside?',
  dine: 'Is it nice enough to eat outdoors this evening?',
};

function ScoreRing({ score }: { score: number }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  const tone = score >= 8 ? 'var(--good)' : score >= 6 ? 'var(--accent-text)' : score >= 4 ? 'var(--fair)' : 'var(--danger)';
  return (
    <svg viewBox="0 0 40 40" className={styles.ring} aria-hidden="true">
      <circle cx="20" cy="20" r={r} className={styles.ringTrack} />
      <circle cx="20" cy="20" r={r} className={styles.ringValue} style={{ stroke: tone, strokeDasharray: `${(score / 10) * c} ${c}` }} transform="rotate(-90 20 20)" />
      <text x="20" y="24" textAnchor="middle" className={styles.ringText}>
        {Math.round(score)}
      </text>
    </svg>
  );
}

export function ActivitiesPanel({ a }: { a: Analysis }) {
  const ask = useNav((s) => s.ask);
  const haptic = useHaptics();
  return (
    <Panel title="Activity planner" help="activities" ask="What is the best thing to do outdoors today?">
      <ul className={styles.activities}>
        {a.activities.map((activity) => {
          const Icon = ACTIVITY_ICON[activity.id];
          return (
            <li key={activity.id}>
              <button
                type="button"
                className={styles.activity}
                onClick={() => {
                  haptic('tap');
                  ask(ACTIVITY_PROMPT[activity.id]);
                }}
                aria-label={`${activity.name}: ${activity.verdict}, ${activity.score} out of 10. ${activity.reason}`}
              >
                <span className={styles.activityTop}>
                  <Icon aria-hidden="true" className={styles.activityIcon} />
                  <ScoreRing score={activity.score} />
                </span>
                <span className={styles.activityName}>{activity.name}</span>
                <span className={styles.activityWhen}>
                  {activity.best && activity.score >= 4 ? `${activity.later ? 'Tomorrow ' : ''}${a.fmt.hour(activity.best.start)}–${a.fmt.hour(activity.best.end)}` : activity.verdict}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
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
