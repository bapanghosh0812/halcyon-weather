import { useId, type ReactNode } from 'react';
import { useHaptics } from '@/hooks/useDevice.ts';
import styles from './Controls.module.css';

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** Radio-group semantics with arrow-key navigation. */
export function Segmented<T extends string>({ label, value, options, onChange }: SegmentedProps<T>) {
  const haptic = useHaptics();
  const select = (next: T) => {
    if (next === value) return;
    haptic('select');
    onChange(next);
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={styles.segmented}
      onKeyDown={(event) => {
        const index = options.findIndex((o) => o.value === value);
        // In right-to-left languages the row runs the other way, so the arrows do too.
        const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
        const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
        const back = rtl ? 'ArrowRight' : 'ArrowLeft';
        const delta = event.key === forward || event.key === 'ArrowDown' ? 1 : event.key === back || event.key === 'ArrowUp' ? -1 : 0;
        if (!delta) return;
        event.preventDefault();
        const next = options[(index + delta + options.length) % options.length];
        if (next) {
          select(next.value);
          (event.currentTarget.querySelectorAll('button')[options.indexOf(next)] as HTMLButtonElement | undefined)?.focus();
        }
      }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            className={active ? `${styles.segment} ${styles.active}` : styles.segment}
            onClick={() => select(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

interface SwitchProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function Switch({ label, description, checked, onChange, disabled }: SwitchProps) {
  const haptic = useHaptics();
  const id = useId();
  return (
    <div className={styles.switchRow}>
      <div className={styles.switchText}>
        <span id={`${id}-label`} className={styles.switchLabel}>
          {label}
        </span>
        {description ? (
          <span id={`${id}-desc`} className={styles.switchDesc}>
            {description}
          </span>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={description ? `${id}-desc` : undefined}
        disabled={disabled}
        className={checked ? `${styles.switch} ${styles.on}` : styles.switch}
        onClick={() => {
          haptic('select');
          onChange(!checked);
        }}
      >
        <span className={styles.thumb} />
      </button>
    </div>
  );
}

interface RowProps {
  label: string;
  hint?: string;
  children: ReactNode;
}

/** A labelled settings row whose control sits underneath (for segmented controls). */
export function Field({ label, hint, children }: RowProps) {
  return (
    <div className={styles.field}>
      <div className={styles.fieldHead}>
        <span className={styles.fieldLabel}>{label}</span>
        {hint ? <span className={styles.fieldHint}>{hint}</span> : null}
      </div>
      {children}
    </div>
  );
}
