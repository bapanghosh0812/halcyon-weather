import { m, useDragControls, type PanInfo } from 'motion/react';
import { X } from 'lucide-react';
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useReducedMotion } from '@/hooks/useDevice.ts';
import { useCanAnimateIn } from './motionState.ts';
import { Skeleton } from './Skeleton.tsx';
import styles from './Sheet.module.css';
import { t } from '@/i18n/active.ts';

interface SheetProps {
  onClose: () => void;
  title: string;
  /** Optional line under the title. */
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Bottom sheet: modal dialog semantics, focus trap, Escape and system Back
 * to close (via the navigation store), and drag-down to dismiss from the grip.
 * Mount it inside <AnimatePresence> so it can animate out.
 */
export function Sheet({ onClose, title, subtitle, children, footer }: SheetProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const controls = useDragControls();
  const reduced = useReducedMotion();
  const canAnimateIn = useCanAnimateIn();

  useEffect(() => {
    restoreRef.current = document.activeElement as HTMLElement | null;
    const frame = window.requestAnimationFrame(() => panelRef.current?.focus());
    return () => {
      window.cancelAnimationFrame(frame);
      restoreRef.current?.focus?.();
    };
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab' || !panelRef.current) return;
    const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((node) => node.tabIndex >= 0);
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (!first || !last) return;
    // Right after opening, the panel itself has the focus.
    if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 650) onClose();
  };

  return createPortal(
    <div className={styles.layer}>
      <m.div
        className={styles.backdrop}
        initial={canAnimateIn ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduced ? 0 : 0.24 }}
        onClick={onClose}
        aria-hidden="true"
      />
      <m.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={styles.panel}
        initial={!canAnimateIn ? false : reduced ? { opacity: 0 } : { y: '100%' }}
        animate={reduced ? { opacity: 1 } : { y: 0 }}
        exit={reduced ? { opacity: 0 } : { y: '100%' }}
        transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 38, mass: 0.9 }}
        drag={reduced ? false : 'y'}
        dragListener={false}
        dragControls={controls}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.7 }}
        onDragEnd={onDragEnd}
        onKeyDown={onKeyDown}
      >
        <div className={styles.grip} onPointerDown={(event) => controls.start(event)} aria-hidden="true">
          <span />
        </div>
        <header className={styles.header} onPointerDown={(event) => controls.start(event)}>
          <div>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
          </div>
          <button type="button" className={styles.close} onClick={onClose} onPointerDown={(event) => event.stopPropagation()} aria-label={t().common.close}>
            <X aria-hidden="true" />
          </button>
        </header>
        <div className={styles.body}>{children}</div>
        {footer ? <footer className={styles.footer}>{footer}</footer> : null}
      </m.div>
    </div>,
    document.body,
  );
}

/** Shown while a sheet's file is still downloading, after a moment, so a fast connection never sees it. */
export function SheetSkeleton({ onClose }: { onClose: () => void }) {
  return createPortal(
    <div className={`${styles.layer} ${styles.waiting}`} aria-hidden="true">
      <div className={styles.backdrop} onClick={onClose} />
      <div className={styles.panel}>
        <div className={styles.grip}>
          <span />
        </div>
        <div className={`${styles.body} ${styles.waitingBody}`}>
          <Skeleton width="55%" height={26} />
          <Skeleton height={110} radius={18} />
          <Skeleton width="85%" />
          <Skeleton width="70%" />
        </div>
      </div>
    </div>,
    document.body,
  );
}
