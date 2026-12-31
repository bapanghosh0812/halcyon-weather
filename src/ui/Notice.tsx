import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useHaptics } from '@/hooks/useDevice.ts';
import styles from './Notice.module.css';

export interface NoticeAction {
  label: string;
  icon?: ReactNode;
  onAct: () => void;
  disabled?: boolean;
  quiet?: boolean;
}

export interface NoticeProps {
  /** Named for screen readers where the title alone would not say what this is. */
  label?: string;
  icon: ReactNode;
  title?: string;
  body: string;
  actions?: readonly NoticeAction[];
  closeLabel: string;
  onClose: () => void;
  /** For words in another language than the app's. */
  lang?: string;
  dir?: 'ltr' | 'rtl';
  /** The language of the close button, which stays the app's. */
  closeLang?: string;
}

/** One quiet offer between the cards: what, why, one clear action, and a way to send it off. */
export function Notice({ label, icon, title, body, actions = [], closeLabel, onClose, lang, dir, closeLang }: NoticeProps) {
  const haptic = useHaptics();
  return (
    <aside className={styles.notice} aria-label={label ?? title} lang={lang} dir={dir}>
      <span className={styles.icon} aria-hidden="true">
        {icon}
      </span>
      <div className={styles.text}>
        {title ? <p className={styles.title}>{title}</p> : null}
        <p className={styles.body}>{body}</p>
      </div>
      <button type="button" className={styles.close} onClick={onClose} aria-label={closeLabel} lang={closeLang}>
        <X aria-hidden="true" />
      </button>
      {actions.length ? (
        <div className={styles.actions}>
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              className={action.quiet ? `${styles.action} ${styles.quiet}` : styles.action}
              disabled={action.disabled}
              onClick={() => {
                haptic('tap');
                action.onAct();
              }}
            >
              {action.icon}
              {action.label}
            </button>
          ))}
        </div>
      ) : null}
    </aside>
  );
}
