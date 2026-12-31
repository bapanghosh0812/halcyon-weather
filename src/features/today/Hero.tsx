import { FRESH_REPORT_S } from '@/core/insights/observe.ts';
import { ArrowDown, ArrowUp, ChevronDown, Navigation, Share2 } from 'lucide-react';
import { SITE_URL } from '@shared/site.ts';
import { useRef, type PointerEvent } from 'react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import type { Analysis } from '@/core/insights/analyze.ts';
import { conditionLabel } from '@/core/weather/codes.ts';
import { relativeFromNow } from '@/core/weather/time.ts';
import { convert, round } from '@/core/weather/units.ts';
import { useHaptics, useOnline } from '@/hooks/useDevice.ts';
import { useNow } from '@/hooks/useNow.ts';
import { useNav } from '@/state/nav.ts';
import { useAllPlaces, usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { RollingNumber } from '@/ui/RollingNumber.tsx';
import { toast } from '@/ui/toast-store.ts';
import styles from './Hero.module.css';
import { shareCardFile } from './shareCard.ts';
import { fill, inSentence, num, shortList, t } from '@/i18n/active.ts';
import { useStation } from '@/hooks/useWeather.ts';
import { useT } from '@/i18n/react.ts';

/** More saved places than this get a line of dots of their own. */
const DOTS_BESIDE = 5;

/**
 * The first thing on screen: where, how warm, what the sky is doing. The sky
 * itself, with the sun or moon where it really stands, is drawn behind it
 * (see features/sky), so there is no icon here to say it a second time.
 */
export function Hero({ a }: { a: Analysis }) {
  const c = a.forecast.current;
  const unit = usePrefs((s) => s.units.temperature);
  const places = useAllPlaces();
  const activeId = usePlaces((s) => s.activeId);
  const setActive = usePlaces((s) => s.setActive);
  const setTab = useNav((s) => s.setTab);
  const haptic = useHaptics();
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const w = useT();

  // -1 for a place opened from a link that is shown without being saved.
  const index = places.findIndex((p) => p.id === (activeId ?? a.place.id));
  const temp = round(convert.temperature(c.temperature, unit));
  const label = conditionLabel(c.weatherCode, c.isDay);
  // "3 PM" stays in one piece at the end of a line.
  const headline = a.briefing.headline.replace(/(\p{Nd})\s(?=\p{L}{1,2}(?!\p{L}))/gu, '$1\u00a0');
  // "Sunny for the rest of the day" already says it is sunny.
  const said = headline.toLocaleLowerCase().includes(label.toLocaleLowerCase());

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

  const dots =
    places.length > 1 ? (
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
    ) : null;

  return (
    <header className={styles.hero} data-over-sky="" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
      <div className={styles.topline}>
        <h1 className={styles.placeLine}>
          <button type="button" className={styles.place} onClick={() => setTab('places')} aria-label={fill(w.hero.location, { place: a.place.name })}>
            {a.place.id === 'gps' ? <Navigation aria-hidden="true" className={styles.placeIcon} /> : null}
            <span className={styles.placeName}>{a.place.name}</span>
            <ChevronDown aria-hidden="true" className={styles.chevron} />
          </button>
        </h1>
        <button type="button" className={styles.share} onClick={share} aria-label={w.hero.share}>
          <Share2 aria-hidden="true" />
        </button>
      </div>
      <p className={styles.when}>
        <span>{shortList([a.clock.weekday(a.now), a.fmt.time(a.now)])}</span>
        {a.place.region || a.place.country ? <span className={styles.region}>{shortList([a.place.region, a.place.country])}</span> : null}
      </p>

      <p
        className={styles.temp}
        dir="ltr"
        data-long={String(temp).length > 2 || undefined}
        aria-label={fill(w.hero.tempLabel, { temp, unit: unit === 'f' ? w.hero.fahrenheit : w.hero.celsius, cond: label })}
        data-shimmer=""
      >
        <span className={styles.value}>
          <RollingNumber value={temp} />
        </span>
        <span className={styles.degree}>°</span>
        <span className={styles.unit}>{unit === 'f' ? 'F' : 'C'}</span>
      </p>

      <p className={styles.headline}>{headline}</p>
      <ul className={styles.facts}>
        {said ? null : <li>{label}</li>}
        {a.todayWhole ? (
          <>
            <li>
              <ArrowUp aria-hidden="true" />
              <span className="visually-hidden">{w.common.high} </span>
              {a.fmt.temp(a.today.tempMax)}
            </li>
            <li>
              <ArrowDown aria-hidden="true" />
              <span className="visually-hidden">{w.common.low} </span>
              {a.fmt.temp(a.today.tempMin)}
            </li>
          </>
        ) : null}
        <li>
          {w.common.feelsLike} {a.fmt.temp(c.feelsLike)}
        </li>
      </ul>
      <div className={styles.foot}>
        <LiveLine a={a} />
        {places.length <= DOTS_BESIDE ? dots : null}
      </div>
      {places.length > DOTS_BESIDE ? dots : null}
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
  const station = useStation(a.place);
  const status =
    state === 'busy'
      ? w.updating
      : state === 'offline'
        ? updatedAt
          ? fill(w.offlineUpdated, { time: relativeFromNow(updatedAt, nowMs) })
          : w.offlineLongAgo
        : fill(w.updated, { time: updatedAt ? relativeFromNow(Math.min(updatedAt, nowMs), nowMs) : t().time.justNow });
  const source = a.observation
    ? // An older report only corrects the forecast, so it is not called live.
      fill(nowMs / 1000 - a.observation.observedAt > FRESH_REPORT_S ? w.measuredFrom : w.liveFrom, {
        station: stationLabel(a.observation.stationName),
        distance: num(a.observation.distanceKm),
        time: relativeFromNow(a.observation.observedAt * 1000, nowMs),
      })
    : a.nearestStation
      ? fill(w.stationQuiet, { station: stationLabel(a.nearestStation.name), time: relativeFromNow(a.nearestStation.observedAt * 1000, nowMs) })
      : // Never a number without its origin: with no station to name, the forecast's own source is.
        !station.isPending && !station.data?.incomplete
        ? fill(w.forecastOnly, { source: a.forecast.source === 'met-norway' ? 'MET Norway' : 'Open-Meteo' })
        : null;
  return (
    <p className={styles.live} data-state={state} role="status" aria-live="polite">
      <span>
        <span className={styles.status}>{status}</span>
        {source ? <span className={styles.source}>{source}</span> : null}
      </span>
    </p>
  );
}
