import { ChevronRight, ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import { useHaptics } from '@/hooks/useDevice.ts';
import styles from './Rows.module.css';

/** Rows that belong together, on one card. */
export function RowGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className={styles.group} aria-label={title}>
      {title ? <h2 className={styles.groupTitle}>{title}</h2> : null}
      <div className={styles.rows}>{children}</div>
    </section>
  );
}

interface RowProps {
  icon?: ReactNode;
  title: string;
  /** What it is set to now, at the end of the line. */
  value?: string | undefined;
  /** One short line under the title. */
  note?: string | undefined;
  /** Something waits here: a small light beside the value. */
  lit?: boolean;
  onOpen?: () => void;
  /** A page outside the app, instead of `onOpen`. */
  href?: string;
}

/** One line of a list that opens something: what it is, how it stands now, and a way in. */
export function Row({ icon, title, value, note, lit = false, onOpen, href }: RowProps) {
  const haptic = useHaptics();
  const inside = (
    <>
      {icon ? (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span className={styles.text}>
        <span className={styles.title}>{title}</span>
        {value ? (
          <span className={styles.value} data-lit={lit || undefined}>
            {value}
          </span>
        ) : null}
        {note ? <span className={styles.note}>{note}</span> : null}
      </span>
      {href ? <ExternalLink aria-hidden="true" className={styles.end} /> : <ChevronRight aria-hidden="true" className={styles.end} data-chevron="" />}
    </>
  );
  if (href) {
    return (
      <a className={styles.row} href={href} target="_blank" rel="noopener noreferrer">
        {inside}
      </a>
    );
  }
  return (
    <button
      type="button"
      className={styles.row}
      onClick={() => {
        haptic('tap');
        onOpen?.();
      }}
    >
      {inside}
    </button>
  );
}
