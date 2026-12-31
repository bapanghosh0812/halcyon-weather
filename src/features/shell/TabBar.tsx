import { CalendarDays, MapPin, SlidersHorizontal, Sparkles, SunMedium } from 'lucide-react';
import type { ComponentType, SVGProps } from 'react';
import { useHaptics } from '@/hooks/useDevice.ts';
import robot from '@/assets/halcyon-ai-96.png';
import { useNav, type Tab } from '@/state/nav.ts';
import styles from './TabBar.module.css';
import { useT } from '@/i18n/react.ts';

const ITEMS: { id: Tab; Icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { id: 'today', Icon: SunMedium },
  { id: 'forecast', Icon: CalendarDays },
  { id: 'assistant', Icon: Sparkles },
  { id: 'places', Icon: MapPin },
  { id: 'settings', Icon: SlidersHorizontal },
];

/** How much smaller a long name ("Einstellungen") is written on small phones: letters that sit above or below others take no width. */
const fitOf = (label: string) => Math.min(1, 9 / label.replace(/\p{M}/gu, '').length);

export function TabBar() {
  const tab = useNav((s) => s.tab);
  const setTab = useNav((s) => s.setTab);
  const haptic = useHaptics();
  const w = useT().tabs;

  return (
    <nav className={styles.bar} aria-label={w.main}>
      <ul className={styles.list} style={{ ['--at' as string]: ITEMS.findIndex((item) => item.id === tab) }}>
        <li className={styles.glide} role="presentation" aria-hidden="true" />
        {ITEMS.map(({ id, Icon }) => {
          const label = w[id];
          const active = tab === id;
          const centre = id === 'assistant';
          return (
            <li key={id} className={styles.item}>
              <button
                type="button"
                className={[styles.button, active ? styles.active : '', centre ? styles.centre : ''].join(' ')}
                aria-current={active ? 'page' : undefined}
                aria-label={centre ? w.askAi : label}
                onClick={() => {
                  haptic(centre ? 'select' : 'tap');
                  setTab(id);
                }}
              >
                {centre ? (
                  <span className={styles.orb}>
                    <img src={robot} alt="" width={38} height={38} decoding="async" />
                  </span>
                ) : (
                  <Icon aria-hidden="true" />
                )}
                <span className={styles.label} style={{ ['--fit' as string]: Math.max(0.8, fitOf(label)), ['--tight' as string]: fitOf(label) }}>{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
