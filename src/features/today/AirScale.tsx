import { scaleGradient, type AqiReading } from '@/core/insights/aqi.ts';
import styles from './Air.module.css';

/** The number of the day in the colour of its band. */
export function AirValue({ value, color, small = false }: { value: number; color: string; small?: boolean }) {
  return (
    <span className={small ? `${styles.value} ${styles.small}` : styles.value} style={{ ['--aqi' as string]: color }}>
      {value}
    </span>
  );
}

/** Where the air stands on the country's own scale. */
export function AirScale({ aqi }: { aqi: AqiReading }) {
  return (
    <div className={styles.scale} style={{ background: scaleGradient(aqi.scale) }} dir="ltr" aria-hidden="true">
      <span className={styles.marker} style={{ left: `${Math.min(98, Math.max(2, aqi.position * 100))}%` }} />
    </div>
  );
}
