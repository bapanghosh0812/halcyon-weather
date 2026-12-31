import { Sparkles } from 'lucide-react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import {
  ACTIVITY_IDS,
  activityBasis,
  activityName,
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
import { ACTIVITY_ICON, VERDICT_COLOR, activityPrompt, capitalize, verdictLabel } from './activityUi.ts';
import styles from './ActivitySheet.module.css';
import { fill } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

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
  const w = useT().planner;
  const question = activityPrompt(id);

  return (
    <Sheet
      onClose={onClose}
      title={activityName(id)}
      subtitle={a ? fill(w.subtitle, { place: a.place.name }) : undefined}
      footer={
        <Button variant="primary" block icon={<Sparkles />} onClick={() => ask(question)}>
          {fill(w.ask, { question })}
        </Button>
      }
    >
      {!a || !plan ? (
        <p className={styles.body}>{w.needsForecast}</p>
      ) : (
        <>
          <div className={styles.hero} style={tone(plan.verdict)}>
            <span className={styles.heroIcon}>
              <Icon aria-hidden="true" />
            </span>
            <div>
              <p className={styles.heroVerdict}>{verdictLabel(plan.verdict)}</p>
              <p className={styles.heroWhen}>{plan.headline}</p>
            </div>
          </div>
          {plan.best && plan.best.facts.length ? (
            <ul className={styles.facts} aria-label={w.conditions}>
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
              <h3 className={styles.h3}>{w.bestEachDay}</h3>
              <ul className={styles.days}>
                {plan.days.map((day) => (
                  <li key={`${day.day}-${day.start}`} className={styles.day}>
                    <span className={styles.dayName}>{day.day}</span>
                    <span className={styles.dayTime}>{day.startsNow ? fill(w.nowUntil, { time: a.fmt.hour(day.end) }) : `${a.fmt.hour(day.start)}–${a.fmt.hour(day.end)}`}</span>
                    <span className={styles.dayVerdict} style={tone(day.verdict)}>
                      {verdictLabel(day.verdict)}
                    </span>
                    <span className={styles.dayWhy}>{factLine(day.facts)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <h3 className={styles.h3}>{w.weighs}</h3>
          <p className={styles.body}>{activityBasis(id)}</p>
          <p className={styles.note}>{fill(w.scoring, { place: a.place.name })}</p>
          <button type="button" className={styles.link} onClick={() => openSheet({ kind: 'activities' })}>
            {w.choose}
          </button>
        </>
      )}
    </Sheet>
  );
}

/** Every hour ahead as a bar, coloured by its verdict, with the recommended time marked. */
function PlanChart({ plan, a }: { plan: ActivityResult; a: Analysis }) {
  const bars = plan.hours;
  const words = useT();
  if (bars.length < 6) return null;
  const width = 100 / bars.length;
  const best = plan.best;
  const first = best ? bars.findIndex((h) => h.time === best.start) : -1;
  const last = best ? bars.findIndex((h) => h.time === best.end - 3600) : -1;
  const ticks = bars.filter((_, i) => i % 6 === 0);
  const w = words.planner;

  return (
    <figure className={styles.chart} dir="ltr">
      <svg className={styles.bars} viewBox="0 0 100 46" preserveAspectRatio="none" role="img" aria-label={fill(w.chartLabel, { count: bars.length, reason: plan.reason })}>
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
          <span key={h.time} dir="auto">{i === 0 ? words.common.now : a.fmt.hour(h.time)}</span>
        ))}
      </div>
      <figcaption className={styles.legend} dir="auto">
        {(['Great', 'Good', 'Fair', 'Poor'] as const).map((v) => (
          <span key={v} style={tone(v)}>
            {verdictLabel(v)}
          </span>
        ))}
        <span className={styles.legendOff}>{w.notSuited}</span>
      </figcaption>
    </figure>
  );
}

/** Pick which plans appear in the planner. */
export function ActivitiesPickerSheet({ onClose }: SheetProps) {
  const stored = usePrefs((s) => s.activities);
  const setActivity = usePrefs((s) => s.setActivity);
  const chosen = knownActivities(stored);
  const w = useT().planner;

  return (
    <Sheet onClose={onClose} title={w.choose} subtitle={w.chooseHint}>
      <div className={styles.picker}>
        {ACTIVITY_IDS.map((id) => (
          <Switch
            key={id}
            label={activityName(id)}
            description={activityBasis(id)}
            checked={chosen.includes(id)}
            onChange={(on) => setActivity(id, on)}
            disabled={chosen.length === 1 && chosen.includes(id)}
          />
        ))}
      </div>
    </Sheet>
  );
}
