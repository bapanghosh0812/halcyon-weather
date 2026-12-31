import { LocateFixed, MapPin } from 'lucide-react';
import { useState } from 'react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import { gravestAhead, type AlertLevel } from '@/core/insights/alerts.ts';
import { warningName } from '@/core/insights/warnings.ts';
import type { Place, PlaceSnapshot } from '@/core/weather/model.ts';
import { stopAlerts } from '@/hooks/useAlerts.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useGeolocation } from '@/hooks/useGeolocation.ts';
import { locationIsStale, useLocationPermission } from '@/hooks/useLocationSync.ts';
import { useSnapshots } from '@/hooks/useWeather.ts';
import { useNav } from '@/state/nav.ts';
import { MAX_SAVED_PLACES, useAllPlaces, usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { Button } from '@/ui/Button.tsx';
import { toast } from '@/ui/toast-store.ts';
import { PageHeader, Screen } from '../shell/Screen.tsx';
import { PlaceCard } from './PlaceCard.tsx';
import { PlaceSearch } from './PlaceSearch.tsx';
import styles from './Places.module.css';
import { fill } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

export function PlacesScreen() {
  const saved = usePlaces((s) => s.saved);
  const gps = usePlaces((s) => s.gps);
  const activeId = usePlaces((s) => s.activeId);
  const all = useAllPlaces();
  const { add, setActive, remember, move, remove } = usePlaces.getState();
  const setTab = useNav((s) => s.setTab);
  const snapshots = useSnapshots(all);
  const { analysis } = useWeather();
  const [sorting, setSorting] = useState(false);
  const [moved, setMoved] = useState('');
  const geo = useGeolocation();
  const permission = useLocationPermission();
  const haptic = useHaptics();
  const w = useT().places;
  const editing = sorting && saved.length > 0;

  /** The place on Today keeps the numbers shown there, measured at its station; the others come from the forecast. */
  const snapshotOf = (place: Place): PlaceSnapshot | undefined => {
    if (analysis?.place.id !== place.id) return snapshots.data?.[place.id];
    const { current, timezone } = analysis.forecast;
    return { temperature: current.temperature, weatherCode: current.weatherCode, isDay: current.isDay, high: analysis.todayWhole ? analysis.today.tempMax : Number.NaN, low: analysis.todayWhole ? analysis.today.tempMin : Number.NaN, timezone };
  };

  /** One warning a card: the official one where it is known, else the gravest of the forecast. */
  const warningOf = (place: Place): { level: AlertLevel; title: string; lang?: string } | null => {
    if (analysis?.place.id === place.id) {
      const official = analysis.officialWarnings[0];
      if (official) {
        const { text, lang } = warningName(official);
        return { level: 'warning', title: text, lang };
      }
      return analysis.alerts.find((alert) => alert.level !== 'advisory') ?? null;
    }
    const ahead = snapshots.data?.[place.id]?.ahead;
    return ahead ? gravestAhead(ahead) : null;
  };

  const open = (id: string) => {
    haptic('select');
    setActive(id);
    // Where the phone asks every time, choosing "Current location" is the tap that may ask.
    if (id === 'gps' && permission === 'prompt' && locationIsStale(usePlaces.getState().gpsUpdatedAt)) void geo.locate({ silent: true });
    setTab('today');
  };

  const choose = (place: Place) => {
    if (saved.some((p) => p.id === place.id)) {
      open(place.id);
      return;
    }
    if (saved.length >= MAX_SAVED_PLACES) {
      toast(fill(w.full, { max: MAX_SAVED_PLACES }), 'warning');
      return;
    }
    remember(place);
    add(place);
    // The first place decides the units; later ones, wherever they are, leave them alone.
    if (!gps && saved.length === 0) usePrefs.getState().applyRegionalUnits(place.countryCode);
    haptic('success');
    toast(fill(w.added, { place: place.name }), 'success');
    setTab('today');
  };

  const takeOff = (place: Place) => {
    haptic('warning');
    remove(place.id);
    // Alerts were for this place, and there is no other one left to follow.
    const left = usePlaces.getState();
    if (!left.gps && left.saved.length === 0) void stopAlerts();
    toast(fill(w.removed, { place: place.name }));
  };

  const card = (place: Place, index: number) => (
    <PlaceCard
      key={place.id}
      place={place}
      snapshot={snapshotOf(place)}
      failed={snapshots.isError}
      warning={warningOf(place)}
      active={activeId === place.id}
      editing={editing}
      first={index <= 0}
      last={index === saved.length - 1}
      onOpen={() => open(place.id)}
      onHold={() => setSorting(true)}
      onMove={(direction) => {
        move(place.id, direction);
        setMoved(`${place.name}: ${index + direction + 1} / ${saved.length}`);
      }}
      onRemove={() => takeOff(place)}
    />
  );

  return (
    <Screen label={w.title} onRefresh={all.length ? () => snapshots.refetch() : undefined} wide>
      <PageHeader
        title={w.title}
        action={
          saved.length ? (
            <button type="button" className={editing ? `${styles.edit} ${styles.editing}` : styles.edit} aria-pressed={editing} onClick={() => setSorting(!editing)}>
              {editing ? w.done : w.edit}
            </button>
          ) : undefined
        }
      />

      <div className={styles.find}>
        <PlaceSearch onChoose={choose} />
        <Button icon={<LocateFixed />} onClick={() => void geo.locate().then((p) => p && !gps && setTab('today'))} disabled={geo.status === 'locating'}>
          {geo.status === 'locating' ? (gps ? w.updatingLocation : w.findingYou) : gps ? w.updateLocation : w.useCurrent}
        </Button>
      </div>
      {geo.message ? (
        <p className={styles.error} role="alert">
          {geo.message}
        </p>
      ) : null}

      {all.length > 0 ? (
        <section aria-label={w.yours}>
          <ul className={styles.list}>
            {gps ? card(gps, -1) : null}
            {saved.map(card)}
          </ul>
          <p className="visually-hidden" role="status">
            {moved}
          </p>
        </section>
      ) : (
        <div className={styles.empty}>
          <MapPin aria-hidden="true" />
          <p>{w.empty}</p>
        </div>
      )}
    </Screen>
  );
}
