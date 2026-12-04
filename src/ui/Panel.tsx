import { HelpCircle, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useNav, type MetricKey } from '@/state/nav.ts';
import styles from './Panel.module.css';
import { fill, inSentence } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

interface PanelProps {
  title: string;
  /** Opens the explainer sheet for this metric. */
  help?: MetricKey;
  /** Sends a prefilled question to the assistant. */
  ask?: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  as?: 'section' | 'div';
  span?: 1 | 2;
  onOpen?: () => void;
}

export function Panel({ title, help, ask, aside, children, className, as: Tag = 'section', span = 2, onOpen }: PanelProps) {
  const openSheet = useNav((s) => s.openSheet);
  const askAssistant = useNav((s) => s.ask);
  const haptic = useHaptics();
  const w = useT().common;

  return (
    <Tag className={[styles.panel, span === 1 ? styles.half : '', className ?? ''].join(' ')} aria-label={title} data-shimmer="">
      <header className={styles.head}>
        {onOpen ? (
          <button type="button" className={styles.titleButton} onClick={onOpen}>
            <h3 className={styles.title}>{title}</h3>
          </button>
        ) : (
          <h3 className={styles.title}>{title}</h3>
        )}
        <div className={styles.actions}>
          {aside}
          {ask ? (
            <button
              type="button"
              className={styles.action}
              aria-label={fill(w.askAbout, { question: ask })}
              title={w.askHalcyon}
              onClick={() => {
                haptic('tap');
                askAssistant(ask);
              }}
            >
              <Sparkles aria-hidden="true" />
            </button>
          ) : null}
          {help ? (
            <button
              type="button"
              className={styles.action}
              aria-label={fill(w.whatMeans, { title: inSentence(title) })}
              title={w.explain}
              onClick={() => {
                haptic('tap');
                openSheet({ kind: 'metric', metric: help });
              }}
            >
              <HelpCircle aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </header>
      {children}
    </Tag>
  );
}

export function Skeleton({ height = 16, width = '100%', radius = 10 }: { height?: number | string; width?: number | string; radius?: number }) {
  return <span className={styles.skeleton} style={{ height, width, borderRadius: radius }} aria-hidden="true" />;
}
