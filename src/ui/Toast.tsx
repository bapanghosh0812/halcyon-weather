import { AnimatePresence, m } from 'motion/react';
import { motionState } from './motionState.ts';
import { useToasts } from './toast-store.ts';
import styles from './Toast.module.css';

export function ToastHost() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  return (
    <div className={styles.host} role="status" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <m.button
            key={t.id}
            type="button"
            layout
            className={`${styles.toast} ${styles[t.tone] ?? ''}`}
            initial={motionState.ready ? { opacity: 0, y: 16, scale: 0.96 } : false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22 }}
            onClick={() => dismiss(t.id)}
          >
            {t.message}
          </m.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
