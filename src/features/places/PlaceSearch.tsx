import { Check, Clock3, MapPin, Plus, Search, X } from 'lucide-react';
import { useState } from 'react';
import { describeFailure } from '@/core/lib/http.ts';
import { kmBetween } from '@/core/search/km.ts';
import { fmtDistance } from '@/core/weather/units.ts';
import { usePrefs } from '@/state/prefs.ts';
import type { Place } from '@/core/weather/model.ts';
import { usePlaceSearch } from '@/hooks/useWeather.ts';
import { usePlaces } from '@/state/places.ts';
import { Skeleton } from '@/ui/Skeleton.tsx';
import { fill, shortList } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';
import styles from './Places.module.css';

function localeRegion(): string | undefined {
  const region = (typeof navigator !== 'undefined' ? navigator.language : '').split('-')[1];
  return region ? region.toUpperCase() : undefined;
}

/** Letters without their accents, so "sao" finds São Paulo. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Two answers from different services are the same place when name and spot agree. */
const same = (a: Place, b: Place) => a.id === b.id || (plain(a.name) === plain(b.name) && Math.abs(a.latitude - b.latitude) < 0.1 && Math.abs(a.longitude - b.longitude) < 0.1);

/** The name with the letters that were typed marked, in the order they were typed. */
function marked(name: string, typed: string) {
  const letters = [...name];
  const bare = letters.map((c) => plain(c));
  const wanted = [...typed.replace(/\s+/g, '')];
  // The longest run of typed letters found in the name, in order.
  const best = Array.from({ length: bare.length + 1 }, () => new Array<number>(wanted.length + 1).fill(0));
  for (let i = bare.length - 1; i >= 0; i--) {
    for (let j = wanted.length - 1; j >= 0; j--) best[i]![j] = bare[i] === wanted[j] ? best[i + 1]![j + 1]! + 1 : Math.max(best[i + 1]![j]!, best[i]![j + 1]!);
  }
  if (best[0]![0]! < Math.min(2, wanted.length)) return name;
  const parts: { text: string; hit: boolean }[] = [];
  for (let i = 0, j = 0; i < letters.length; i++) {
    let hit = false;
    while (j < wanted.length && bare[i] !== wanted[j] && best[i]![j + 1]! > best[i + 1]![j]!) j++;
    if (j < wanted.length && bare[i] === wanted[j]) {
      hit = true;
      j++;
    }
    const last = parts[parts.length - 1];
    if (last?.hit === hit) last.text += letters[i];
    else parts.push({ text: letters[i]!, hit });
  }
  return parts.map((part, i) => (part.hit ? <mark key={i}>{part.text}</mark> : part.text));
}

/**
 * Search for any place on earth. Before the first letter it offers the last
 * places looked up; while typing, places already known on this device appear
 * at once and the world's follow.
 */
export function PlaceSearch({ onChoose }: { onChoose: (place: Place) => void }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const saved = usePlaces((s) => s.saved);
  const recent = usePlaces((s) => s.recent);
  const forgetRecent = usePlaces((s) => s.forgetRecent);
  const preferCountry = usePlaces((s) => s.gps?.countryCode ?? s.saved[0]?.countryCode) ?? localeRegion();
  const here = usePlaces((s) => s.gps);
  const unit = usePrefs((s) => s.units.distance);
  const search = usePlaceSearch(query, preferCountry, here ?? saved[0]);
  const w = useT().places;

  const typed = plain(query);
  const lookedUp = recent.filter((p) => !saved.some((q) => q.id === p.id));
  const known = typed ? [...saved, ...lookedUp].filter((p) => plain(p.name).startsWith(typed)).slice(0, 3) : [];
  const asking = query.trim().length >= 2;
  const found = asking ? (search.data ?? []).filter((p) => !known.some((q) => same(p, q))) : [];
  const waiting = asking && search.isFetching && !search.data;
  const nothing = asking && search.data?.length === 0 && !search.isFetching && !known.length;

  // Said only for a different spelling in Latin letters: another script is not a mistake.
  const best = found[0];
  const squeeze = (text: string) => plain(text).replace(/[^a-z0-9]/g, '');
  const meant = !known.length && best && asking && !search.isFetching && /^[a-z]/.test(squeeze(query)) && /^[a-z]/.test(squeeze(best.name)) && !squeeze(best.name).startsWith(squeeze(query));

  const choose = ({ sure: _sure, ...place }: Place) => {
    setQuery('');
    setOpen(false);
    onChoose(place);
  };

  const row = (place: Place, kind: 'saved' | 'recent' | 'found') => (
    <li key={place.id}>
      <button type="button" className={styles.result} onClick={() => choose(place)}>
        {kind === 'recent' ? <Clock3 aria-hidden="true" className={styles.resultIcon} /> : <MapPin aria-hidden="true" className={styles.resultIcon} />}
        <span className={styles.resultText}>
          <span className={styles.resultName}>{typed ? marked(place.name, typed) : place.name}</span>
          <span className={styles.resultSub}>
            {shortList([place.region, place.country])}
            {here ? ` · ${fmtDistance(kmBetween(here, place) * 1000, unit)}` : null}
          </span>
        </span>
        {kind === 'saved' ? <Check aria-hidden="true" className={styles.resultEnd} /> : <Plus aria-hidden="true" className={styles.resultEnd} />}
      </button>
    </li>
  );

  return (
    <div
      className={styles.finder}
      onBlur={(event) => {
        // Tab moves on into the list of recent places; only leaving both closes it.
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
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
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          maxLength={80}
          placeholder={w.placeholder}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            const first = known[0] ?? found[0];
            if (event.key === 'Enter' && first) choose(first);
            if (event.key === 'Escape') {
              setQuery('');
              setOpen(false);
            }
          }}
        />
        {query ? (
          <button type="button" className={styles.searchClear} onClick={() => setQuery('')} aria-label={w.clear}>
            <X aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {typed ? (
        <section className={styles.results} aria-label={w.results} aria-busy={search.isFetching}>
          <p className={styles.meant} aria-live="polite">
            {meant ? fill(w.didYouMean, { name: best.name }) : null}
          </p>
          <ul>
            {known.map((place) => row(place, saved.some((p) => p.id === place.id) ? 'saved' : 'recent'))}
            {found.map((place) => row(place, 'found'))}
          </ul>
          {asking && search.isError ? <p className={styles.message}>{describeFailure(search.error)}</p> : null}
          {nothing ? (
            <p className={styles.message}>
              {fill(w.noMatch, { query: query.trim() })} {w.noMatchHint}
            </p>
          ) : null}
          {waiting ? (
            <ul aria-label={w.searching}>
              {[0, 1, 2].map((i) => (
                <li key={i} className={styles.result}>
                  <Skeleton width={18} height={18} radius={9} />
                  <span className={styles.resultText}>
                    <Skeleton width={`${62 - i * 12}%`} height={14} />
                    <Skeleton width={`${44 - i * 8}%`} height={11} />
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <p className={styles.attribution}>{w.attribution}</p>
        </section>
      ) : open && lookedUp.length ? (
        // Keeps the keyboard's place in the field while a finger is on the list.
        <section className={styles.results} aria-label={w.recent} onPointerDown={(event) => event.preventDefault()}>
          <header className={styles.recentHead}>
            <h2>{w.recent}</h2>
            <button type="button" onClick={forgetRecent}>
              {w.clearRecent}
            </button>
          </header>
          <ul>{lookedUp.map((place) => row(place, 'recent'))}</ul>
        </section>
      ) : null}
    </div>
  );
}
