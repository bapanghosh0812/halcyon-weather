import { ShieldAlert } from 'lucide-react';
import type { Analysis } from '@/core/insights/analyze.ts';
import { useT } from '@/i18n/react.ts';
import { useNav } from '@/state/nav.ts';
import { Card, CardNote } from '@/ui/Card.tsx';
import styles from './Insights.module.css';

const GRAVE = ['Extreme', 'Severe'];

/**
 * Warnings issued by government agencies for this spot (IMD and state
 * disaster authorities through NDMA in India, the NWS in the US, other national
 * weather services through the WMO), above everything of Halcyon's own. The
 * first is here in short, in the agency's own words; a tap opens all of them
 * in full, with who issued them and until when.
 */
export function OfficialWarnings({ a }: { a: Analysis }) {
  const openSheet = useNav((s) => s.openSheet);
  const w = useT().warnings;
  const list = a.officialWarnings;
  const first = list[0];
  if (!first) return null;
  return (
    <Card
      title={w.title}
      tone={GRAVE.includes(first.severity) ? 'danger' : 'warning'}
      icon={<ShieldAlert />}
      onOpen={() => openSheet({ kind: 'metric', metric: 'alerts' })}
      aside={list.length > 1 ? <span className={styles.more}>+{list.length - 1}</span> : null}
      className={styles.alert}
    >
      <div lang={first.language}>
        <CardNote strong>{first.event}</CardNote>
        <p className={styles.twoLines}>{first.headline}</p>
      </div>
    </Card>
  );
}
