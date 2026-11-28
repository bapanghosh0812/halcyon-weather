import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { useHaptics } from '@/hooks/useDevice.ts';
import styles from './Button.module.css';

type Variant = 'primary' | 'secondary' | 'quiet';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'md' | 'sm';
  icon?: ReactNode;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, block, className, children, onClick, type = 'button', ...rest },
  ref,
) {
  const haptic = useHaptics();
  return (
    <button
      ref={ref}
      type={type}
      className={[styles.button, styles[variant], styles[size], block ? styles.block : '', className ?? ''].join(' ')}
      onClick={(event) => {
        haptic('tap');
        onClick?.(event);
      }}
      {...rest}
    >
      {icon ? <span className={styles.icon} aria-hidden="true">{icon}</span> : null}
      {children ? <span>{children}</span> : null}
    </button>
  );
});

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  children: ReactNode;
  tone?: 'glass' | 'plain' | 'accent';
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, children, tone = 'glass', className, onClick, type = 'button', ...rest },
  ref,
) {
  const haptic = useHaptics();
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={[styles.iconButton, styles[`tone-${tone}`], className ?? ''].join(' ')}
      onClick={(event) => {
        haptic('tap');
        onClick?.(event);
      }}
      {...rest}
    >
      {children}
    </button>
  );
});
