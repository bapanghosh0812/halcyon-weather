import { FRESH_REPORT_S } from '@/core/insights/observe.ts';
import { ChevronDown, MapPin, Navigation, Share2 } from 'lucide-react';
import { SITE_URL } from '@shared/site.ts';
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
import { shareCardFile } from './shareCard.ts';
import { fill, inSentence, num, shortList, t } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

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
  const w = useT();

  // -1 for a place opened from a link that is shown without being saved.
  const index = places.findIndex((p) => p.id === (activeId ?? a.place.id));
  const temp = round(convert.temperature(c.temperature, unit));
  const label = conditionLabel(c.weatherCode, c.isDay);

  const go = (delta: number) => {
    if (places.length < (index < 0 ? 1 : 2)) return;
    const next = index < 0 ? places[delta > 0 ? 0 : places.length - 1] : places[(index + delta + places.length) % places.length];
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
    // A swipe towards the start of the line shows the next place, whichever way the language reads.
    const rtl = document.documentElement.dir === 'rtl';
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) go((dx < 0) !== rtl ? 1 : -1);
  };

  const share = async () => {
    const text = fill(w.hero.shareText, { place: a.place.name, temp: a.fmt.temp(c.temperature), cond: inSentence(label), headline: a.briefing.headline });
    // The link opens Halcyon itself, not this place: whoever opens it, anywhere, sees the weather where they are.
    const link = `${SITE_URL}/`;
    // A picture first, where the phone can share one; the text below is the fallback.
    const slow = window.setTimeout(() => toast(w.shareCard.making), 400);
    try {
      const file = await shareCardFile(a);
      window.clearTimeout(slow);
      if (file) {
        await navigator.share({ files: [file], title: w.hero.shareTitle, text: `${text}\n${link}` });
        return;
      }
    } catch (error) {
      window.clearTimeout(slow);
      if (error instanceof DOMException && error.name === 'AbortError') return;
      toast(w.shareCard.failed);
    }
    try {
      if (navigator.share) {
        await navigator.share({ title: w.hero.shareTitle, text, url: link });
      } else {
        await navigator.clipboard.writeText(`${text}\n${link}`);
        toast(w.hero.copied, 'success');
      }
    } catch {
      /* share sheet dismissed */
    }
  };

  return (
    <header className={styles.hero} onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
      <div className={styles.topline}>
        <button type="button" className={styles.place} onClick={() => setTab('places')} aria-label={fill(w.hero.location, { place: a.place.name })}>
          {a.place.id === 'gps' ? <Navigation aria-hidden="true" className={styles.placeIcon} /> : <MapPin aria-hidden="true" className={styles.placeIcon} />}
          <span className={styles.placeName}>{a.place.name}</span>
          <ChevronDown aria-hidden="true" className={styles.chevron} />
        </button>
        <button type="button" className={styles.share} onClick={share} aria-label={w.hero.share}>
          <Share2 aria-hidden="true" />
        </button>
      </div>
      <p className={styles.when}>
        {shortList([a.clock.weekday(a.now), a.fmt.time(a.now)])}
        {a.place.region || a.place.country ? <span className={styles.region}>{shortList([a.place.region, a.place.country])}</span> : null}
      </p>

      <div className={styles.reading} data-shimmer="">
        <p className={styles.temp} dir="ltr" aria-label={fill(w.hero.tempLabel, { temp, unit: unit === 'f' ? w.hero.fahrenheit : w.hero.celsius, cond: label })}>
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
          <dt>{w.common.high}</dt>
          <dd>{a.fmt.temp(a.today.tempMax)}</dd>
        </div>
        <div>
          <dt>{w.common.low}</dt>
          <dd>{a.fmt.temp(a.today.tempMin)}</dd>
        </div>
        <div>
          <dt>{w.common.feelsLike}</dt>
          <dd>{a.fmt.temp(c.feelsLike)}</dd>
        </div>
      </dl>

      {places.length > 1 ? (
        <div className={styles.dots} role="group" aria-label={w.hero.savedPlaces}>
          {places.map((p, i) => (
            <button
              key={p.id}
              type="button"
              className={i === index ? `${styles.dot} ${styles.dotActive}` : styles.dot}
              aria-label={fill(w.hero.show, { place: p.name })}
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
  const w = useT().hero;
  const status =
    state === 'busy'
      ? w.updating
      : state === 'offline'
        ? updatedAt
          ? fill(w.offlineUpdated, { time: relativeFromNow(updatedAt, nowMs) })
          : w.offlineLongAgo
        : fill(w.updated, { time: updatedAt ? relativeFromNow(Math.min(updatedAt, nowMs), nowMs) : t().time.justNow });
  return (
    <p className={styles.live} data-state={state} role="status" aria-live="polite">
      {status}
      {a.observation
        ? // An older report only corrects the forecast, so it is not called live.
          ` ${fill(nowMs / 1000 - a.observation.observedAt > FRESH_REPORT_S ? w.measuredFrom : w.liveFrom, {
            station: stationLabel(a.observation.stationName),
            distance: num(a.observation.distanceKm),
            time: relativeFromNow(a.observation.observedAt * 1000, nowMs),
          })}`
        : a.nearestStation
          ? ` ${fill(w.stationQuiet, { station: stationLabel(a.nearestStation.name), time: relativeFromNow(a.nearestStation.observedAt * 1000, nowMs) })}`
          : ''}
    </p>
  );
}
