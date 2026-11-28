import { ArrowDown, ArrowUp, LocateFixed, MapPin, Navigation, Plus, Search, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { describeFailure } from '@/core/lib/http.ts';
import { conditionLabel, iconFor } from '@/core/weather/codes.ts';
import type { Place, PlaceSnapshot } from '@/core/weather/model.ts';
import { createClock } from '@/core/weather/time.ts';
import { fmtTemp } from '@/core/weather/units.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useGeolocation } from '@/hooks/useGeolocation.ts';
import { useNow } from '@/hooks/useNow.ts';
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

  return (
    <li className={active ? `${styles.row} ${styles.rowActive}` : styles.row} data-shimmer="">
      <button type="button" className={styles.rowMain} onClick={onOpen} aria-label={`Show weather for ${place.name}${active ? ' (selected)' : ''}`}>
        <span className={styles.rowText}>
          <span className={styles.rowName}>
            {isGps ? <Navigation aria-hidden="true" className={styles.rowGlyph} /> : null}
            {place.name}
          </span>
          <span className={styles.rowSub}>
            {[isGps ? 'Current location' : null, place.region, place.country].filter(Boolean).join(', ')}
          </span>
          {localTime ? <span className={styles.rowTime}>{localTime} local time</span> : null}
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
          <button type="button" className={styles.iconAction} onClick={() => move(place.id, -1)} disabled={index === 0} aria-label={`Move ${place.name} up`}>
            <ArrowUp aria-hidden="true" />
          </button>
          <button type="button" className={styles.iconAction} onClick={() => move(place.id, 1)} disabled={index === count - 1} aria-label={`Move ${place.name} down`}>
            <ArrowDown aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.iconAction}
            onClick={() => {
              haptic('warning');
              remove(place.id);
              toast(`${place.name} removed`);
            }}
            aria-label={`Remove ${place.name}`}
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
  const geo = useGeolocation();
  const haptic = useHaptics();
  const showResults = query.trim().length >= 2;

  const open = (id: string) => {
    haptic('select');
    setActive(id);
    setTab('today');
  };

  const choose = (place: Place) => {
    if (!saved.some((p) => p.id === place.id) && saved.length >= MAX_SAVED_PLACES) {
      toast(`You can save up to ${MAX_SAVED_PLACES} places. Remove one to add another.`, 'warning');
      return;
    }
    add(place);
    if (!gps) usePrefs.getState().applyRegionalUnits(place.countryCode);
    setQuery('');
    haptic('success');
    toast(`${place.name} added`, 'success');
    setTab('today');
  };

  return (
    <Screen label="Places" onRefresh={all.length ? () => snapshots.refetch() : undefined}>
      <header className={styles.header}>
        <h1 className={styles.title}>Places</h1>
        <p className={styles.subtitle}>Search any city, neighbourhood, landmark or PIN code worldwide.</p>
      </header>

      <div className={styles.search} role="search">
        <Search aria-hidden="true" className={styles.searchIcon} />
        <label htmlFor="place-search" className="visually-hidden">
          Search for a place
        </label>
        <input
          id="place-search"
          className={styles.searchInput}
          type="search"
          inputMode="search"
          autoComplete="off"
          spellCheck={false}
          maxLength={80}
          placeholder="City, area or PIN code"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query ? (
          <button type="button" className={styles.searchClear} onClick={() => setQuery('')} aria-label="Clear search">
            <X aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {showResults ? (
        <section className={styles.results} aria-label="Search results" aria-busy={search.isFetching}>
          {search.isError ? (
            <p className={styles.message}>{describeFailure(search.error)}</p>
          ) : search.data && search.data.length === 0 && !search.isFetching ? (
            <p className={styles.message}>No places match “{query.trim()}”. Check the spelling or try a nearby larger town.</p>
          ) : (
            <ul>
              {(search.data ?? []).map((place) => (
                <li key={place.id}>
                  <button type="button" className={styles.result} onClick={() => choose(place)}>
                    <MapPin aria-hidden="true" className={styles.resultIcon} />
                    <span className={styles.resultText}>
                      <span className={styles.resultName}>{place.name}</span>
                      <span className={styles.resultSub}>{[place.region, place.country].filter(Boolean).join(', ')}</span>
                    </span>
                    <Plus aria-hidden="true" className={styles.resultAdd} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {search.isFetching && !search.data ? (
            <ul className={styles.searching} aria-label="Searching">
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
          <p className={styles.attribution}>Search by Open-Meteo and © OpenStreetMap contributors</p>
        </section>
      ) : null}

      {!gps ? (
        <div className={styles.locate}>
          <Button block icon={<LocateFixed />} onClick={() => void geo.locate().then((p) => p && setTab('today'))} disabled={geo.status === 'locating'}>
            {geo.status === 'locating' ? 'Finding you…' : 'Use my current location'}
          </Button>
          {geo.message ? <p className={styles.error}>{geo.message}</p> : null}
        </div>
      ) : null}

      {all.length > 0 ? (
        <section aria-label="Your places">
          <h2 className={styles.sectionTitle}>Your places</h2>
          <ul className={styles.list}>
            {gps ? <PlaceRow place={gps} snapshot={snapshots.data?.[gps.id]} active={activeId === 'gps'} index={0} count={1} onOpen={() => open('gps')} /> : null}
            {saved.map((place, i) => (
              <PlaceRow key={place.id} place={place} snapshot={snapshots.data?.[place.id]} active={activeId === place.id} index={i} count={saved.length} onOpen={() => open(place.id)} />
            ))}
          </ul>
          {gps ? (
            <button type="button" className={styles.refreshGps} onClick={() => void geo.locate()} disabled={geo.status === 'locating'}>
              <LocateFixed aria-hidden="true" />
              {geo.status === 'locating' ? 'Updating your location…' : 'Update current location'}
            </button>
          ) : null}
          {geo.message && gps ? <p className={styles.error}>{geo.message}</p> : null}
        </section>
      ) : !showResults ? (
        <p className={styles.empty}>Saved places appear here with their live temperature and local time. Swipe across the forecast on Today to move between them.</p>
      ) : null}
    </Screen>
  );
}
