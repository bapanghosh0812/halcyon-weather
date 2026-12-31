import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import styles from './Accordion.module.css';

/** Questions that open one at a time, the first one open. */
export function Accordion({ items }: { items: { q: string; a: string }[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  return (
    <ul className={styles.accordion}>
      {items.map((item, i) => {
        const expanded = openIndex === i;
        return (
          <li key={item.q}>
            <button type="button" className={styles.question} aria-expanded={expanded} onClick={() => setOpenIndex(expanded ? null : i)}>
              <span>{item.q}</span>
              <ChevronDown aria-hidden="true" className={expanded ? `${styles.chev} ${styles.chevOpen}` : styles.chev} />
            </button>
            {expanded ? <p className={styles.answer}>{item.a}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}
