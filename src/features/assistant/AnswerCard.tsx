import { scaleGradient } from '@/core/insights/aqi.ts';
import type { AnswerCard as Card } from '@/core/assistant/cards.ts';
import { WeatherIcon } from '../icons/WeatherIcon.tsx';
import styles from './AnswerCard.module.css';

/** The numbers behind an answer, drawn small: hours, bars, days or the air. Read out as a plain list. */
export function AnswerCard({ card }: { card: Card }) {
  const { kind, title, items } = card;
  if (!items.length) return null;
  return (
    <figure className={styles.card} data-kind={kind}>
      <figcaption>{title}</figcaption>
      <ul>
        {items.map((item, i) => (
          <li key={`${item.label}-${i}`}>
            <span className={styles.label}>{item.label}</span>
            {item.icon ? <WeatherIcon icon={item.icon} size={28} /> : null}
            {kind === 'days' ? <span className={styles.low}>{item.low}</span> : null}
            {kind === 'bars' ? (
              <span className={styles.column} aria-hidden="true">
                <span style={{ height: `${Math.max(3, (item.level ?? 0) * 100)}%`, background: item.color }} />
              </span>
            ) : null}
            {kind === 'days' ? (
              <span className={styles.track} aria-hidden="true">
                <span style={{ insetInlineStart: `${(item.from ?? 0) * 100}%`, width: `max(6px, ${((item.level ?? 1) - (item.from ?? 0)) * 100}%)` }} />
              </span>
            ) : null}
            <span className={styles.value}>{item.value}</span>
            {kind === 'air' && card.scale ? (
              <span className={styles.track} style={{ background: scaleGradient(card.scale) }} dir="ltr" aria-hidden="true">
                <i style={{ left: `${Math.min(98, Math.max(2, (item.level ?? 0) * 100))}%`, background: item.color }} />
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </figure>
  );
}
