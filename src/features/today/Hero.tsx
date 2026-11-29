import { ChevronDown, MapPin, Navigation, Share2 } from 'lucide-react';
import { useRef, type PointerEvent } from 'react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import type { Analysis } from '@/core/insights/analyze.ts';
import { conditionLabel, iconFor } from '@/core/weather/codes.ts';
import { relativeFromNow } from '@/core/weather/time.ts';
import { convert, round } from '@/core/weather/units.ts';
import { useHaptics, useOnline, useReducedMotion } from '@/hooks/useDevice.ts';
import { useNow } from '@/hooks/useNow.ts';
import { useNav } from '@/state/nav.ts';
import { useAllPlaces, usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { toast } from '@/ui/toast-store.ts';
import { WeatherIcon } from '../icons/WeatherIcon.tsx';
import styles from './Hero.module.css';

export function Hero({ a }: { a: Analysis }) {
  const c = a.forecast.current;
  const unit = usePrefs((s) => s.units.temperature);
  const places = useAllPlaces();
  const activeId = usePlaces((s) => s.activeId);
  const setActive = usePlaces((s) => s.setActive);
  const setTab = useNav((s) => s.setTab);
  const haptic = useHaptics();
  const reduced = useReducedMotion();
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const index = Math.max(0, places.findIndex((p) => p.id === (activeId ?? a.place.id)));
  const temp = round(convert.temperature(c.temperature, unit));
  const label = conditionLabel(c.weatherCode, c.isDay);

  const go = (delta: number) => {
    if (places.length < 2) return;
    const next = places[(index + delta + places.length) % places.length];
    if (next) {
      haptic('select');
      setActive(next.id);
    }
  };

  const onPointerDown = (event: PointerEvent) => {
    swipe.current = { x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: PointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1);
  };

  const share = async () => {
    const text = `${a.place.name}: ${a.fmt.temp(c.temperature)} and ${label.toLowerCase()}. ${a.briefing.headline}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Halcyon forecast', text, url: window.location.origin });
      } else {
        await navigator.clipboard.writeText(`${text} ${window.location.origin}`);
        toast('Forecast copied to clipboard', 'success');
      }
    } catch {
      /* share sheet dismissed */
    }
  };

  return (
    <header className={styles.hero} onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
      <div className={styles.topline}>
        <button type="button" className={styles.place} onClick={() => setTab('places')} aria-label={`Location: ${a.place.name}. Change location`}>
          {a.place.id === 'gps' ? <Navigation aria-hidden="true" className={styles.placeIcon} /> : <MapPin aria-hidden="true" className={styles.placeIcon} />}
          <span className={styles.placeName}>{a.place.name}</span>
          <ChevronDown aria-hidden="true" className={styles.chevron} />
        </button>
        <button type="button" className={styles.share} onClick={share} aria-label="Share this forecast">
          <Share2 aria-hidden="true" />
        </button>
      </div>
      <p className={styles.when}>
        {a.clock.weekday(a.now)}, {a.fmt.time(a.now)}
        {a.place.region || a.place.country ? <span className={styles.region}>{[a.place.region, a.place.country].filter(Boolean).join(', ')}</span> : null}
      </p>

      <div className={styles.reading} data-shimmer="">
        <p className={styles.temp} aria-label={`${temp} degrees ${unit === 'f' ? 'Fahrenheit' : 'Celsius'}, ${label}`}>
          <span className={styles.value}>{temp}</span>
          <span className={styles.degree}>°</span>
          <span className={styles.unit}>{unit === 'f' ? 'F' : 'C'}</span>
        </p>
        <div className={styles.condition}>
          <WeatherIcon icon={iconFor(c.weatherCode, c.isDay)} size={76} animated={!reduced} />
          <span className={styles.conditionLabel}>{label}</span>
        </div>
      </div>

      <p className={styles.headline}>{a.briefing.headline}</p>
      <LiveLine a={a} />

      <dl className={styles.facts}>
        <div>
          <dt>High</dt>
          <dd>{a.fmt.temp(a.today.tempMax)}</dd>
        </div>
        <div>
          <dt>Low</dt>
          <dd>{a.fmt.temp(a.today.tempMin)}</dd>
        </div>
        <div>
          <dt>Feels like</dt>
          <dd>{a.fmt.temp(c.feelsLike)}</dd>
        </div>
      </dl>

      {places.length > 1 ? (
        <div className={styles.dots} role="group" aria-label="Saved places">
          {places.map((p, i) => (
            <button
              key={p.id}
              type="button"
              className={i === index ? `${styles.dot} ${styles.dotActive}` : styles.dot}
              aria-label={`Show ${p.name}`}
              aria-current={i === index ? 'true' : undefined}
              onClick={() => setActive(p.id)}
            />
          ))}
        </div>
      ) : null}
    </header>
  );
}

/** Airport reports abbreviate their names ("Kolkata/Bose Intl", "Durgapur/Kazi Nazrul Arpt"); spell them out. */
const stationLabel = (name: string) => name.replace(/\bArpt\b/g, 'Airport').replace(/\bIntl\b/g, 'International');

/** How fresh the screen is: updating, updated N minutes ago, or offline. */
function LiveLine({ a }: { a: Analysis }) {
  const { updatedAt, isFetching } = useWeather();
  const online = useOnline();
  const nowMs = useNow() * 1000;
  const age = updatedAt ? nowMs - updatedAt : Infinity;
  const state = !online ? 'offline' : isFetching ? 'busy' : age > 30 * 60_000 ? 'stale' : 'live';
  const status =
    state === 'busy'
      ? 'Updating live data…'
      : state === 'offline'
        ? `Offline. Last updated ${updatedAt ? relativeFromNow(updatedAt, nowMs) : 'a while ago'}.`
        : `Updated ${updatedAt ? relativeFromNow(Math.min(updatedAt, nowMs), nowMs) : 'just now'}.`;
  return (
    <p className={styles.live} data-state={state} role="status" aria-live="polite">
      {status}
      {a.observation
        ? ` Live from ${stationLabel(a.observation.stationName)} station, ${a.observation.distanceKm} km away.`
        : a.nearestStation
          ? ` ${stationLabel(a.nearestStation.name)} station isn’t reporting right now, last reported ${relativeFromNow(a.nearestStation.observedAt * 1000, nowMs)}, so this is the forecast.`
          : ''}
    </p>
  );
}
