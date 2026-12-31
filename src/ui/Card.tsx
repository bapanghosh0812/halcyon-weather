import type { CSSProperties, ReactNode } from 'react';
import { useHaptics } from '@/hooks/useDevice.ts';
import styles from './Card.module.css';

type Tone = 'plain' | 'warning' | 'danger' | 'accent';

interface CardProps {
  title: string;
  /** `standard` takes one column of a card grid, `wide` the whole row. */
  size?: 'standard' | 'wide';
  /** Turns the whole card into one button that opens its details. Buttons inside keep working. */
  onOpen?: () => void;
  /** A small drawing before the title. */
  icon?: ReactNode;
  /** At the end of the title's line: a control, or a short fact. */
  aside?: ReactNode;
  /** Leaves the title to screen readers, for a card that explains itself. */
  quietTitle?: boolean;
  tone?: Tone;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

/**
 * The one card of the app: a label, a value, a note and, where it helps, a
 * small drawing. With `onOpen` the title is a button stretched over the whole
 * card, so a finger can land anywhere while a screen reader still meets a
 * heading, one button and the readings as text.
 */
export function Card({ title, size = 'wide', onOpen, icon, aside, quietTitle = false, tone = 'plain', className, style, children }: CardProps) {
  const haptic = useHaptics();
  return (
    <section
      className={[styles.card, size === 'standard' ? styles.standard : styles.wide, onOpen ? styles.opens : '', styles[tone] ?? '', className ?? ''].join(' ')}
      style={style}
      aria-label={title}
      data-shimmer=""
    >
      <header className={quietTitle && !aside ? styles.quietHead : styles.head}>
        {icon ? (
          <span className={styles.icon} aria-hidden="true">
            {icon}
          </span>
        ) : null}
        <h2 className={quietTitle && !onOpen ? 'visually-hidden' : styles.title}>
          {onOpen ? (
            <button
              type="button"
              className={styles.open}
              aria-haspopup="dialog"
              onClick={() => {
                haptic('tap');
                onOpen();
              }}
            >
              {quietTitle ? <span className="visually-hidden">{title}</span> : title}
            </button>
          ) : (
            title
          )}
        </h2>
        {aside ? <div className={styles.aside}>{aside}</div> : null}
      </header>
      {children}
    </section>
  );
}

/** The one big figure of a card, with its unit set small beside it. */
export function CardValue({ children, unit, stacked = false, long = false }: { children: ReactNode; unit?: string; stacked?: boolean; long?: boolean }) {
  return (
    <p className={[styles.value, stacked ? styles.stacked : '', long ? styles.long : ''].join(' ')}>
      <span>{children}</span>
      {unit ? (
        <span className={styles.unit}>
          {/* "58%" is one word, "6 km/h" are two. */}
          {/[%٪]/.test(unit) ? '' : ' '}
          {unit}
        </span>
      ) : null}
    </p>
  );
}

/** Words under a value. `strong` is the verdict ("Low"), the other the detail. */
export function CardNote({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  return <p className={strong ? `${styles.note} ${styles.strong}` : styles.note}>{children}</p>;
}

/**
 * Two standard cards a row, all of a row equally high. With large text the
 * smallest width grows along, and the cards stack one per row.
 */
export function CardGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className ? `${styles.grid} ${className}` : styles.grid}>{children}</div>;
}
