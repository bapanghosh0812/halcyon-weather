import { RefreshCw } from 'lucide-react';
import { useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { useHaptics } from '@/hooks/useDevice.ts';
import styles from './Screen.module.css';
import { useT } from '@/i18n/react.ts';

interface ScreenProps {
  label: string;
  children: ReactNode;
  /** Enables pull-to-refresh on touch devices. */
  onRefresh?: () => Promise<unknown>;
  className?: string;
  /** Uses the width of a computer screen; its parts go into <Columns>. */
  wide?: boolean;
}

/** Two groups of cards: one below the other on phones and tablets, side by side on computers. */
export function Columns({ first, second }: { first: ReactNode; second: ReactNode }) {
  return (
    <div className={styles.columns}>
      <div className={styles.column}>{first}</div>
      <div className={styles.column}>{second}</div>
    </div>
  );
}

/** The top of a screen: its name, one line about it, and at the end at most one action. */
export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string | undefined; action?: ReactNode }) {
  return (
    <header className={styles.header}>
      <div>
        <h1 className={styles.title}>{title}</h1>
        {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
      </div>
      {action}
    </header>
  );
}

const THRESHOLD = 72;
/** A pull shows its loader this long at most; what is still on its way simply arrives later. */
const LONGEST_REFRESH = 15_000;
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/**
 * Scroll container for a tab, with an optional native-feeling pull-to-refresh.
 * While it refreshes, every card marked `data-shimmer` shows the same
 * shimmer as the loading skeletons, so the whole app has one loader.
 */
export function Screen({ label, children, onRefresh, className, wide = false }: ScreenProps) {
  const ref = useRef<HTMLElement>(null);
  const start = useRef<number | null>(null);
  const armed = useRef(false);
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const haptic = useHaptics();
  const w = useT().shell;

  const onTouchStart = (event: TouchEvent) => {
    if (!onRefresh || refreshing || (ref.current?.scrollTop ?? 0) > 0) return;
    start.current = event.touches[0]?.clientY ?? null;
    armed.current = false;
  };

  const onTouchMove = (event: TouchEvent) => {
    if (start.current === null) return;
    const delta = (event.touches[0]?.clientY ?? 0) - start.current;
    if (delta <= 0 || (ref.current?.scrollTop ?? 0) > 0) {
      setPull(0);
      return;
    }
    const eased = Math.min(110, delta * 0.45);
    setPull(eased);
    if (eased >= THRESHOLD && !armed.current) {
      armed.current = true;
      haptic('select');
    } else if (eased < THRESHOLD) {
      armed.current = false;
    }
  };

  const onTouchEnd = async () => {
    if (start.current === null) return;
    start.current = null;
    if (pull >= THRESHOLD && onRefresh) {
      setRefreshing(true);
      setPull(56);
      try {
        await Promise.all([Promise.race([onRefresh(), wait(LONGEST_REFRESH)]), wait(700)]);
        haptic('success');
      } finally {
        setRefreshing(false);
        setPull(0);
      }
    } else {
      setPull(0);
    }
  };

  return (
    <section
      ref={ref}
      className={[styles.screen, wide ? styles.wide : '', className ?? ''].filter(Boolean).join(' ')}
      aria-label={label}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
    >
      {onRefresh ? (
        <div className={styles.pull} style={{ height: pull, opacity: Math.min(1, pull / THRESHOLD) }} aria-hidden={!refreshing}>
          <RefreshCw
            className={refreshing ? styles.spinning : undefined}
            style={{ transform: refreshing ? undefined : `rotate(${pull * 3}deg)` }}
            aria-label={refreshing ? w.refreshing : undefined}
          />
        </div>
      ) : null}
      <div className={styles.content} data-refreshing={refreshing || undefined} aria-busy={refreshing || undefined}>
        {children}
      </div>
    </section>
  );
}
