import { CalendarDays, MapPin, SlidersHorizontal, Sparkles, SunMedium } from 'lucide-react';
import type { ComponentType, SVGProps } from 'react';
import { useHaptics } from '@/hooks/useDevice.ts';
import robot from '@/assets/halcyon-ai-96.png';
import { useNav, type Tab } from '@/state/nav.ts';
import styles from './TabBar.module.css';

const ITEMS: { id: Tab; label: string; Icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { id: 'today', label: 'Today', Icon: SunMedium },
  { id: 'forecast', label: 'Outlook', Icon: CalendarDays },
  { id: 'assistant', label: 'Ask', Icon: Sparkles },
  { id: 'places', label: 'Places', Icon: MapPin },
  { id: 'settings', label: 'Settings', Icon: SlidersHorizontal },
];

export function TabBar() {
  const tab = useNav((s) => s.tab);
  const setTab = useNav((s) => s.setTab);
  const haptic = useHaptics();

  return (
    <nav className={styles.bar} aria-label="Main">
      <ul className={styles.list}>
        {ITEMS.map(({ id, label, Icon }) => {
          const active = tab === id;
          const centre = id === 'assistant';
          return (
            <li key={id} className={styles.item}>
              <button
                type="button"
                className={[styles.button, active ? styles.active : '', centre ? styles.centre : ''].join(' ')}
                aria-current={active ? 'page' : undefined}
                aria-label={centre ? 'Ask Halcyon AI' : label}
                onClick={() => {
                  haptic(centre ? 'select' : 'tap');
                  setTab(id);
                }}
              >
                {centre ? (
                  <span className={styles.orb}>
                    <img src={robot} alt="" width={40} height={40} decoding="async" />
                  </span>
                ) : (
                  <Icon aria-hidden="true" />
                )}
                <span className={styles.label}>{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
