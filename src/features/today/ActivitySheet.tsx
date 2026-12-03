import { Sparkles } from 'lucide-react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import {
  ACTIVITY_BASIS,
  ACTIVITY_IDS,
  ACTIVITY_NAMES,
  factLine,
  verdictFor,
  type ActivityId,
  type ActivityResult,
  type Verdict,
} from '@/core/insights/activities.ts';
import type { Analysis } from '@/core/insights/analyze.ts';
import { useNav } from '@/state/nav.ts';
import { knownActivities, usePrefs } from '@/state/prefs.ts';
import { Button } from '@/ui/Button.tsx';
import { Switch } from '@/ui/Controls.tsx';
import { Sheet } from '@/ui/Sheet.tsx';
import { ACTIVITY_ICON, ACTIVITY_PROMPT, VERDICT_COLOR, capitalize } from './activityUi.ts';
import styles from './ActivitySheet.module.css';

interface SheetProps {
  onClose: () => void;
}

const tone = (verdict: Verdict) => ({ ['--verdict' as string]: VERDICT_COLOR[verdict] });

/** One plan in detail: its best time, the readings behind it and every hour ahead. */
export function ActivitySheet({ id, onClose }: SheetProps & { id: ActivityId }) {
  const { analysis: a } = useWeather();
  const ask = useNav((s) => s.ask);
  const openSheet = useNav((s) => s.openSheet);
  const plan = a?.activities.find((r) => r.id === id) ?? null;
  const Icon = ACTIVITY_ICON[id];

  return (
    <Sheet
      onClose={onClose}
      title={ACTIVITY_NAMES[id]}
      subtitle={a ? `${a.place.name}, the next day and a half` : undefined}
      footer={
        <Button variant="primary" block icon={<Sparkles />} onClick={() => ask(ACTIVITY_PROMPT[id])}>
          Ask Halcyon: {ACTIVITY_PROMPT[id]}
        </Button>
      }
    >
      {!a || !plan ? (
        <p className={styles.body}>The planner needs a forecast. Check your connection and try again.</p>
      ) : (
        <>
          <div className={styles.hero} style={tone(plan.verdict)}>
            <span className={styles.heroIcon}>
              <Icon aria-hidden="true" />
            </span>
            <div>
              <p className={styles.heroVerdict}>{plan.verdict}</p>
              <p className={styles.heroWhen}>{plan.headline}</p>
            </div>
          </div>
          {plan.best && plan.best.facts.length ? (
            <ul className={styles.facts} aria-label="Conditions then">
              {plan.best.facts.map((fact) => (
                <li key={fact.text} className={styles[fact.effect]}>
                  {capitalize(fact.text)}
                </li>
              ))}
            </ul>
          ) : null}
          <PlanChart plan={plan} a={a} />
          {plan.days.length ? (
            <>
              <h3 className={styles.h3}>Best time each day</h3>
              <ul className={styles.days}>
                {plan.days.map((day) => (
                  <li key={`${day.day}-${day.start}`} className={styles.day}>
                    <span className={styles.dayName}>{day.day}</span>
                    <span className={styles.dayTime}>{day.startsNow ? `Now–${a.fmt.hour(day.end)}` : `${a.fmt.hour(day.start)}–${a.fmt.hour(day.end)}`}</span>
                    <span className={styles.dayVerdict} style={tone(day.verdict)}>
                      {day.verdict}
                    </span>
                    <span className={styles.dayWhy}>{factLine(day.facts)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <h3 className={styles.h3}>What it weighs</h3>
          <p className={styles.body}>{ACTIVITY_BASIS[id]}</p>
          <p className={styles.note}>
            Every hour gets a score out of 10: Great from 8, Good from 6, Fair from 4, Poor below that. It comes from the hourly forecast, the
            positions of the sun and moon, and the air quality forecast for {a.place.name}.
          </p>
          <button type="button" className={styles.link} onClick={() => openSheet({ kind: 'activities' })}>
            Choose activities
          </button>
        </>
      )}
    </Sheet>
  );
}

/** Every hour ahead as a bar, coloured by its verdict, with the recommended time marked. */
function PlanChart({ plan, a }: { plan: ActivityResult; a: Analysis }) {
  const bars = plan.hours;
  if (bars.length < 6) return null;
  const width = 100 / bars.length;
  const best = plan.best;
  const first = best ? bars.findIndex((h) => h.time === best.start) : -1;
  const last = best ? bars.findIndex((h) => h.time === best.end - 3600) : -1;
  const ticks = bars.filter((_, i) => i % 6 === 0);

  return (
    <figure className={styles.chart}>
      <svg className={styles.bars} viewBox="0 0 100 46" preserveAspectRatio="none" role="img" aria-label={`Hour by hour for the next ${bars.length} hours. ${plan.reason}`}>
        {first >= 0 && last >= first ? (
          <>
            <rect className={styles.band} x={first * width} y={4} width={(last - first + 1) * width} height={42} />
            <rect className={styles.mark} x={first * width + width * 0.14} y={0} width={(last - first + 1 - 0.28) * width} height={2} rx={1} />
          </>
        ) : null}
        {bars.map((h, i) =>
          h.score === null ? (
            <rect key={h.time} className={styles.off} x={i * width + width * 0.2} y={44} width={width * 0.6} height={1.2} />
          ) : (
            <rect
              key={h.time}
              x={i * width + width * 0.14}
              y={46 - Math.max(2, (h.score / 10) * 40)}
              width={width * 0.72}
              height={Math.max(2, (h.score / 10) * 40)}
              rx={0.6}
              style={{ fill: VERDICT_COLOR[verdictFor(h.score)] }}
            />
          ),
        )}
      </svg>
      <div className={styles.axis} aria-hidden="true">
        {ticks.map((h, i) => (
          <span key={h.time}>{i === 0 ? 'Now' : a.fmt.hour(h.time)}</span>
        ))}
      </div>
      <figcaption className={styles.legend}>
        {(['Great', 'Good', 'Fair', 'Poor'] as const).map((v) => (
          <span key={v} style={tone(v)}>
            {v}
          </span>
        ))}
        <span className={styles.legendOff}>Not suited</span>
      </figcaption>
    </figure>
  );
}

/** Pick which plans appear in the planner. */
export function ActivitiesPickerSheet({ onClose }: SheetProps) {
  const stored = usePrefs((s) => s.activities);
  const setActivity = usePrefs((s) => s.setActivity);
  const chosen = knownActivities(stored);

  return (
    <Sheet onClose={onClose} title="Choose activities" subtitle="Pick the plans to show on Today.">
      <div className={styles.picker}>
        {ACTIVITY_IDS.map((id) => (
          <Switch
            key={id}
            label={ACTIVITY_NAMES[id]}
            description={ACTIVITY_BASIS[id]}
            checked={chosen.includes(id)}
            onChange={(on) => setActivity(id, on)}
            disabled={chosen.length === 1 && chosen.includes(id)}
          />
        ))}
      </div>
    </Sheet>
  );
}
