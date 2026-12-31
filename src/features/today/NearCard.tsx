import { LocateFixed, MapPin, Search, X } from 'lucide-react';
import { useGeolocation } from '@/hooks/useGeolocation.ts';
import { fill } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';
import { useNav } from '@/state/nav.ts';
import { isNearGuess, usePlaces } from '@/state/places.ts';
import type { Place } from '@/core/weather/model.ts';
import { Button } from '@/ui/Button.tsx';
import styles from './NearCard.module.css';

/** Under the first forecast of a new visitor: the city is a guess, and one tap makes it exact. */
export function NearCard({ place }: { place: Place }) {
  const keep = usePlaces((s) => s.keepGuess);
  const setTab = useNav((s) => s.setTab);
  const { locate, status, message } = useGeolocation();
  const words = useT();
  const w = words.near;
  if (!isNearGuess(place.id)) return null;

  return (
    <aside className={styles.card} aria-label={w.title}>
      <MapPin aria-hidden="true" className={styles.pin} />
      <div className={styles.text}>
        <p className={styles.title}>{w.title}</p>
        <p className={styles.body}>{message ?? fill(w.text, { place: place.name })}</p>
      </div>
      <button type="button" className={styles.close} onClick={keep} aria-label={fill(w.keep, { place: place.name })}>
        <X aria-hidden="true" />
      </button>
      <div className={styles.actions}>
        <Button variant="primary" icon={<LocateFixed />} onClick={() => void locate()} disabled={status === 'locating'}>
          {status === 'locating' ? words.shell.findingYou : words.shell.useLocation}
        </Button>
        <Button icon={<Search />} onClick={() => setTab('places')}>
          {words.shell.searchCity}
        </Button>
      </div>
    </aside>
  );
}
