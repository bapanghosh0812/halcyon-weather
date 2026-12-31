import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportCrash } from '@/core/usage.ts';
import { t } from '@/i18n/active.ts';
import styles from './ErrorBoundary.module.css';
import { forgetFailedParts } from './lazyRetry.ts';

interface Props {
  children: ReactNode;
  /** For sheets: called instead of showing the card, so the sheet can close itself. */
  onFail?: () => void;
}

interface State {
  failed: boolean;
  /** Set after the first "Try again", so the next one reloads the page (an update may have renamed the files). */
  tried: boolean;
}

/**
 * Keeps trouble in one tab or sheet inside that tab or sheet: the rest of
 * the app stays usable, with a small card where the part should have been.
 */
export class PartBoundary extends Component<Props, State> {
  override state: State = { failed: false, tried: false };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.DEV) console.error(error, info.componentStack);
    reportCrash(error, 'render');
    forgetFailedParts();
    this.props.onFail?.();
  }

  private readonly again = () => {
    if (this.state.tried) window.location.reload();
    else this.setState({ failed: false, tried: true });
  };

  override render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.onFail) return null;
    const w = t().shell;
    return (
      <div className={styles.part} role="alert">
        <p className={styles.text}>{w.partFailed}</p>
        <button type="button" className={styles.primary} onClick={this.again}>
          {w.tryAgain}
        </button>
      </div>
    );
  }
}
