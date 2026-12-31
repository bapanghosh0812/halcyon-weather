import type { CSSProperties, ReactNode } from 'react';
import styles from './Detail.module.css';

/**
 * The parts of a detail sheet, in their order: the value (which follows the
 * finger on the chart below it), what it means in a sentence, the chart, the
 * lowest and highest, the days ahead, and the plain explanation.
 */
export function DetailHead({ value, unit, when, note, children }: { value: string; unit?: string; when: string; note?: string; children?: ReactNode }) {
  return (
    <div className={styles.head}>
      <div className={styles.reading}>
        <p className={styles.when}>{when}</p>
        <p className={styles.value}>
          {value}
          {unit ? <span className={styles.unit}> {unit}</span> : null}
        </p>
        <p className={styles.note}>{note ?? '\u00a0'}</p>
      </div>
      {children ? <div className={styles.drawing}>{children}</div> : null}
    </div>
  );
}

/** What the reading means: the first line as the answer, the others below it. */
export function DetailMeaning({ lines }: { lines: readonly string[] }) {
  return (
    <div className={styles.meaning}>
      {lines.filter(Boolean).map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}

export function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h3 className={styles.title}>{title}</h3>
      {children}
    </section>
  );
}

/** The lowest and the highest of the hours on the chart, side by side. */
export function Extremes({ items }: { items: readonly { label: string; value: string; when?: string }[] }) {
  return (
    <dl className={styles.extremes}>
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>
            {item.value}
            {item.when ? <span> {item.when}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface DayRow {
  key: string | number;
  name: string;
  /** Where the bar starts and ends on the scale all days share, 0 to 1. */
  from: number;
  to: number;
  color?: string;
  text: string;
  /** In place of the bar, such as the moon of that night. */
  drawing?: ReactNode;
}

/** The days ahead for one reading, all on one scale so they can be compared at a glance. */
export function DayRows({ rows }: { rows: readonly DayRow[] }) {
  return (
    <ol className={styles.days}>
      {rows.map((row) => (
        <li key={row.key}>
          <span className={styles.dayName}>{row.name}</span>
          {row.drawing ?? (
            <span className={styles.track} aria-hidden="true">
              <span
                style={{ insetInlineStart: `${row.from * 100}%`, width: `max(6px, ${(row.to - row.from) * 100}%)`, background: row.color } as CSSProperties}
              />
            </span>
          )}
          <span className={styles.dayText}>{row.text}</span>
        </li>
      ))}
    </ol>
  );
}
