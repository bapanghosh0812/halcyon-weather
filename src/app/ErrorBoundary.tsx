import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportCrash } from '@/core/usage.ts';
import { clearAllAppData } from '@/state/storage.ts';
import styles from './ErrorBoundary.module.css';
import { t } from '@/i18n/active.ts';

interface State {
  failed: boolean;
}

/** Last line of defence: a calm recovery screen instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.DEV) console.error(error, info.componentStack);
    reportCrash(error, 'render');
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    const w = t().shell;
    return (
      <div className={styles.wrap} role="alert">
        <img src="/logo-mark.png" alt="" width={64} height={64} className={styles.mark} />
        <h1 className={styles.title}>{w.crashTitle}</h1>
        <p className={styles.text}>{w.crashText}</p>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={() => window.location.reload()}>
            {w.reload}
          </button>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => {
              clearAllAppData();
              window.location.reload();
            }}
          >
            {w.resetReload}
          </button>
        </div>
      </div>
    );
  }
}
