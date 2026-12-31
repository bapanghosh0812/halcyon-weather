import { ShieldAlert } from 'lucide-react';
import type { Analysis } from '@/core/insights/analyze.ts';
import { warningName } from '@/core/insights/warnings.ts';
import { fill } from '@/i18n/active.ts';
import { useLang, useT } from '@/i18n/react.ts';
import { useNav } from '@/state/nav.ts';
import { Card, CardNote } from '@/ui/Card.tsx';
import styles from './Insights.module.css';

const GRAVE = ['Extreme', 'Severe'];

/**
 * Warnings issued by government agencies for this spot (IMD and state
 * disaster authorities through NDMA in India, the NWS in the US, other national
 * weather services through the WMO), above everything of Halcyon's own. The
 * first is here in short: what it is, how serious and until when, in the
 * reader's language, and the agency's own sentence when that is in a language
 * the reader follows. A tap opens all of them in full.
 */
export function OfficialWarnings({ a }: { a: Analysis }) {
  const openSheet = useNav((s) => s.openSheet);
  const w = useT().warnings;
  const lang = useLang();
  const list = a.officialWarnings;
  const first = list[0];
  if (!first) return null;
  const name = warningName(first);
  const written = first.language.slice(0, 2);
  const readable = written === lang || (written === 'en' && first.source === 'NDMA');
  const level = first.severity === 'Unknown' ? null : w.levels[first.severity];
  const until = fill(w.until, { time: first.expires - a.now < 20 * 3600 ? a.fmt.time(first.expires) : `${a.clock.weekdayShort(first.expires)} ${a.fmt.time(first.expires)}` });
  return (
    <Card
      title={w.title}
      tone={GRAVE.includes(first.severity) ? 'danger' : 'warning'}
      icon={<ShieldAlert />}
      onOpen={() => openSheet({ kind: 'metric', metric: 'alerts' })}
      aside={list.length > 1 ? <span className={styles.more}>+{list.length - 1}</span> : null}
      className={styles.alert}
    >
      <CardNote strong>
        <span lang={name.lang}>{name.text}</span>
      </CardNote>
      <CardNote>{level ? `${level} · ${until}` : until}</CardNote>
      {readable ? (
        <p className={styles.twoLines} lang={first.language}>
          {first.headline.replace(/^[\s\-–•*]+/, '')}
        </p>
      ) : null}
    </Card>
  );
}
