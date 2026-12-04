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
}

const THRESHOLD = 72;

/**
 * Scroll container for a tab, with an optional native-feeling pull-to-refresh.
 * While it refreshes, every card marked `data-shimmer` shows the same
 * shimmer as the loading skeletons, so the whole app has one loader.
 */
export function Screen({ label, children, onRefresh, className }: ScreenProps) {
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
        await Promise.all([onRefresh(), new Promise((resolve) => window.setTimeout(resolve, 700))]);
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
      className={[styles.screen, className ?? ''].join(' ')}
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
