import { ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import type { Analysis } from '@/core/insights/analyze.ts';
import { fill } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';
import styles from './OfficialWarnings.module.css';

const SAME_DAY = 20 * 3600;

/**
 * Warnings issued by government agencies for this spot (IMD and state
 * disaster authorities through NDMA in India, the NWS in the US, other national
 * weather services through the WMO), shown above Halcyon's own advisories and
 * exactly as the agency wrote them.
 */
export function OfficialWarnings({ a }: { a: Analysis }) {
  const words = useT();
  const w = words.warnings;
  const [open, setOpen] = useState(false);
  const list = a.officialWarnings;
  if (list.length === 0) return null;
  const shown = open ? list : list.slice(0, 2);
  const until = (expires: number) => (expires - a.now < SAME_DAY ? a.fmt.time(expires) : `${a.clock.weekdayShort(expires)} ${a.fmt.time(expires)}`);

  return (
    <section className={styles.box} aria-label={w.title}>
      <h2 className={styles.title}>
        <ShieldAlert aria-hidden="true" className={styles.icon} />
        {w.title}
      </h2>
      <ul className={styles.list}>
        {shown.map((warning) => (
          <li key={warning.id} className={styles.item} data-severity={warning.severity.toLowerCase()}>
            {/* The agency's own words, in the language it published them in. */}
            <p className={styles.event} lang={warning.language}>
              {warning.event}
            </p>
            <p className={styles.headline} lang={warning.language}>
              {warning.headline}
            </p>
            {warning.instruction ? (
              <p className={styles.instruction} lang={warning.language}>
                {warning.instruction}
              </p>
            ) : null}
            {warning.area ? (
              <p className={styles.instruction} dir="auto">
                {warning.area}
              </p>
            ) : null}
            <p className={styles.meta}>
              {warning.severity !== 'Unknown' ? <span>{w.levels[warning.severity]}</span> : null}
              <span>{fill(w.issuedBy, { sender: warning.sender })}</span>
              <span>{fill(w.until, { time: until(warning.expires) })}</span>
            </p>
          </li>
        ))}
      </ul>
      {list.length > shown.length || open ? (
        <button type="button" className={styles.more} aria-expanded={open} aria-label={open ? words.common.close : undefined} onClick={() => setOpen(!open)}>
          {open ? '−' : `+${list.length - shown.length}`}
        </button>
      ) : null}
    </section>
  );
}
