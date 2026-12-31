import { ArrowDown, ArrowUp, LocateFixed, MapPin, Navigation, Plus, Search, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { describeFailure } from '@/core/lib/http.ts';
import { conditionLabel, iconFor } from '@/core/weather/codes.ts';
import type { Place, PlaceSnapshot } from '@/core/weather/model.ts';
import { createClock } from '@/core/weather/time.ts';
import { fmtTemp } from '@/core/weather/units.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useGeolocation } from '@/hooks/useGeolocation.ts';
import { stopAlerts } from '@/hooks/useAlerts.ts';
import { locationIsStale, useLocationPermission } from '@/hooks/useLocationSync.ts';
import { useNow } from '@/hooks/useNow.ts';
import { useWeather } from '@/app/WeatherProvider.tsx';
import { usePlaceSearch, useSnapshots } from '@/hooks/useWeather.ts';
import { useNav } from '@/state/nav.ts';
import { MAX_SAVED_PLACES, useAllPlaces, usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { Button } from '@/ui/Button.tsx';
import { Skeleton } from '@/ui/Panel.tsx';
import { toast } from '@/ui/toast-store.ts';
import { WeatherIcon } from '../icons/WeatherIcon.tsx';
import { Screen } from '../shell/Screen.tsx';
import styles from './Places.module.css';
import { fill, shortList } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

function localeRegion(): string | undefined {
  const region = (typeof navigator !== 'undefined' ? navigator.language : '').split('-')[1];
  return region ? region.toUpperCase() : undefined;
}

function PlaceRow({ place, snapshot, active, index, count, onOpen }: { place: Place; snapshot: PlaceSnapshot | undefined; active: boolean; index: number; count: number; onOpen: () => void }) {
  const units = usePrefs((s) => s.units);
  const now = useNow();
  const remove = usePlaces((s) => s.remove);
  const move = usePlaces((s) => s.move);
  const haptic = useHaptics();
  const isGps = place.id === 'gps';
  const localTime = snapshot ? createClock(snapshot.timezone, units.timeFormat).time(now) : null;
  const w = useT().places;

  return (
    <li className={active ? `${styles.row} ${styles.rowActive}` : styles.row} data-shimmer="">
      <button type="button" className={styles.rowMain} onClick={onOpen} aria-label={fill(active ? w.showSelected : w.show, { place: place.name })}>
        <span className={styles.rowText}>
          <span className={styles.rowName}>
            {isGps ? <Navigation aria-hidden="true" className={styles.rowGlyph} /> : null}
            {place.name}
          </span>
          <span className={styles.rowSub}>
            {shortList([isGps ? w.current : null, place.region, place.country])}
          </span>
          {localTime ? <span className={styles.rowTime}>{fill(w.localTime, { time: localTime })}</span> : null}
        </span>
        {snapshot ? (
          <span className={styles.rowWeather}>
            <WeatherIcon icon={iconFor(snapshot.weatherCode, snapshot.isDay)} size={34} title={conditionLabel(snapshot.weatherCode, snapshot.isDay)} />
            <span className={styles.rowTemp}>{fmtTemp(snapshot.temperature, units.temperature)}</span>
            <span className={styles.rowRange}>
              {fmtTemp(snapshot.high, units.temperature)} / {fmtTemp(snapshot.low, units.temperature)}
            </span>
          </span>
        ) : (
          <span className={styles.rowLoading} aria-hidden="true">
            <Skeleton width={34} height={34} radius={17} />
            <Skeleton width={52} height={26} radius={8} />
          </span>
        )}
      </button>
      {!isGps ? (
        <div className={styles.rowActions}>
          <button type="button" className={styles.iconAction} onClick={() => move(place.id, -1)} disabled={index === 0} aria-label={fill(w.moveUp, { place: place.name })}>
            <ArrowUp aria-hidden="true" />
          </button>
          <button type="button" className={styles.iconAction} onClick={() => move(place.id, 1)} disabled={index === count - 1} aria-label={fill(w.moveDown, { place: place.name })}>
            <ArrowDown aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.iconAction}
            onClick={() => {
              haptic('warning');
              remove(place.id);
              // Alerts were for this place, and there is no other one left to follow.
              const { gps, saved } = usePlaces.getState();
              if (!gps && saved.length === 0) void stopAlerts();
              toast(fill(w.removed, { place: place.name }));
            }}
            aria-label={fill(w.remove, { place: place.name })}
          >
            <Trash2 aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </li>
  );
}

export function PlacesScreen() {
  const [query, setQuery] = useState('');
  const preferCountry = usePlaces((s) => s.gps?.countryCode ?? s.saved[0]?.countryCode) ?? localeRegion();
  const search = usePlaceSearch(query, preferCountry);
  const saved = usePlaces((s) => s.saved);
  const gps = usePlaces((s) => s.gps);
  const activeId = usePlaces((s) => s.activeId);
  const all = useAllPlaces();
  const add = usePlaces((s) => s.add);
  const setActive = usePlaces((s) => s.setActive);
  const setTab = useNav((s) => s.setTab);
  const snapshots = useSnapshots(all);
  const { analysis } = useWeather();
  /** The place on Today keeps the numbers shown there, measured at its station; the others come from the forecast. */
  const snapshotOf = (place: Place): PlaceSnapshot | undefined => {
    if (analysis?.place.id !== place.id) return snapshots.data?.[place.id];
    const { current, timezone } = analysis.forecast;
    return { temperature: current.temperature, weatherCode: current.weatherCode, isDay: current.isDay, high: analysis.today.tempMax, low: analysis.today.tempMin, timezone };
  };
  const geo = useGeolocation();
  const permission = useLocationPermission();
  const haptic = useHaptics();
  const showResults = query.trim().length >= 2;
  const w = useT().places;

  const open = (id: string) => {
    haptic('select');
    setActive(id);
    // Where the phone asks every time, choosing "Current location" is the tap that may ask.
    if (id === 'gps' && permission === 'prompt' && locationIsStale(usePlaces.getState().gpsUpdatedAt)) void geo.locate({ silent: true });
    setTab('today');
  };

  const choose = (place: Place) => {
    if (!saved.some((p) => p.id === place.id) && saved.length >= MAX_SAVED_PLACES) {
      toast(fill(w.full, { max: MAX_SAVED_PLACES }), 'warning');
      return;
    }
    add(place);
    // The first place decides the units; later ones, wherever they are, leave them alone.
    if (!gps && saved.length === 0) usePrefs.getState().applyRegionalUnits(place.countryCode);
    setQuery('');
    haptic('success');
    toast(fill(w.added, { place: place.name }), 'success');
    setTab('today');
  };

  return (
    <Screen label={w.title} onRefresh={all.length ? () => snapshots.refetch() : undefined}>
      <header className={styles.header}>
        <h1 className={styles.title}>{w.title}</h1>
        <p className={styles.subtitle}>{w.subtitle}</p>
      </header>

      <div className={styles.search} role="search">
        <Search aria-hidden="true" className={styles.searchIcon} />
        <label htmlFor="place-search" className="visually-hidden">
          {w.searchLabel}
        </label>
        <input
          id="place-search"
          className={styles.searchInput}
          type="search"
          inputMode="search"
          autoComplete="off"
          spellCheck={false}
          maxLength={80}
          placeholder={w.placeholder}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query ? (
          <button type="button" className={styles.searchClear} onClick={() => setQuery('')} aria-label={w.clear}>
            <X aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {showResults ? (
        <section className={styles.results} aria-label={w.results} aria-busy={search.isFetching}>
          {search.isError ? (
            <p className={styles.message}>{describeFailure(search.error)}</p>
          ) : search.data && search.data.length === 0 && !search.isFetching ? (
            <p className={styles.message}>{fill(w.noMatch, { query: query.trim() })}</p>
          ) : (
            <ul>
              {(search.data ?? []).map((place) => (
                <li key={place.id}>
                  <button type="button" className={styles.result} onClick={() => choose(place)}>
                    <MapPin aria-hidden="true" className={styles.resultIcon} />
                    <span className={styles.resultText}>
                      <span className={styles.resultName}>{place.name}</span>
                      <span className={styles.resultSub}>{shortList([place.region, place.country])}</span>
                    </span>
                    <Plus aria-hidden="true" className={styles.resultAdd} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {search.isFetching && !search.data ? (
            <ul className={styles.searching} aria-label={w.searching}>
              {[0, 1, 2].map((i) => (
                <li key={i} className={styles.searchingRow}>
                  <Skeleton width={18} height={18} radius={9} />
                  <span className={styles.searchingText}>
                    <Skeleton width={`${62 - i * 12}%`} height={14} />
                    <Skeleton width={`${44 - i * 8}%`} height={11} />
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <p className={styles.attribution}>{w.attribution}</p>
        </section>
      ) : null}

      {!gps ? (
        <div className={styles.locate}>
          <Button block icon={<LocateFixed />} onClick={() => void geo.locate().then((p) => p && setTab('today'))} disabled={geo.status === 'locating'}>
            {geo.status === 'locating' ? w.findingYou : w.useCurrent}
          </Button>
          {geo.message ? <p className={styles.error}>{geo.message}</p> : null}
        </div>
      ) : null}

      {all.length > 0 ? (
        <section aria-label={w.yours}>
          <h2 className={styles.sectionTitle}>{w.yours}</h2>
          <ul className={styles.list}>
            {gps ? <PlaceRow place={gps} snapshot={snapshotOf(gps)} active={activeId === 'gps'} index={0} count={1} onOpen={() => open('gps')} /> : null}
            {saved.map((place, i) => (
              <PlaceRow key={place.id} place={place} snapshot={snapshotOf(place)} active={activeId === place.id} index={i} count={saved.length} onOpen={() => open(place.id)} />
            ))}
          </ul>
          {gps ? (
            <button type="button" className={styles.refreshGps} onClick={() => void geo.locate()} disabled={geo.status === 'locating'}>
              <LocateFixed aria-hidden="true" />
              {geo.status === 'locating' ? w.updatingLocation : w.updateLocation}
            </button>
          ) : null}
          {geo.message && gps ? <p className={styles.error}>{geo.message}</p> : null}
        </section>
      ) : !showResults ? (
        <p className={styles.empty}>{w.empty}</p>
      ) : null}
    </Screen>
  );
}
