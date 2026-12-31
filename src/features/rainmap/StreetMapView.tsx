import { useEffect, useRef, useState } from 'react';
import type { Analysis } from '@/core/insights/analyze.ts';
import type { RainFrame } from '@/core/weather/radar.ts';
import type { RainGrid } from '@/core/weather/rain.ts';
import { unitLabel } from '@/core/weather/units.ts';
import { useReducedMotion, useResolvedTheme } from '@/hooks/useDevice.ts';
import { useLang, useT } from '@/i18n/react.ts';
import type { AirGrid } from './airGrid.ts';
import type { LayerId } from './field.ts';
import { fetchStreets } from './loadStreets.ts';
import type { Airport, Spot, StreetMap } from './streetMap.ts';
import type { Stop } from './stops.ts';
import styles from './RainMapSheet.module.css';

export interface StreetMapProps {
  a: Analysis;
  stop: Stop;
  /** Time in which the map flows to a new stop. */
  flow: number;
  frames: RainFrame[] | null;
  near: RainGrid | null;
  wide: RainGrid | null;
  layer: LayerId;
  air: { near: AirGrid | null; wide: AirGrid | null };
  airports: Airport[];
  km: number;
  shareTouch: boolean;
  label: string;
  pin: Spot | null;
  onMap: (map: StreetMap | null) => void;
  onFail: () => void;
  onView: (view: { reachKm: number; home: boolean }) => void;
  onTap: (spot: Spot) => void;
  onTiles: () => void;
}

/** The street map inside React: makes it, tells it what changed, and takes it away again. */
export function StreetMapView(props: StreetMapProps) {
  const { a, stop, flow, frames, near, wide, layer, air, airports, shareTouch, label, pin } = props;
  const words = useT();
  const lang = useLang();
  const theme = useResolvedTheme();
  const calm = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<StreetMap | null>(null);
  const [ready, setReady] = useState(false);
  const latest = useRef(props);
  const miles = a.units.distance === 'mi';
  const unit = unitLabel(a.units.distance);
  const look = useRef({ theme, lang, miles, unit, calm });
  useEffect(() => {
    latest.current = props;
    look.current = { theme, lang, miles, unit, calm };
  });

  const { id, latitude, longitude, name } = a.place;
  useEffect(() => {
    let made: StreetMap | null = null;
    let left = false;
    const element = (className: string | undefined) => {
      const div = document.createElement('div');
      div.className = className ?? '';
      div.setAttribute('aria-hidden', 'true');
      return div;
    };
    fetchStreets()
      .then(({ createStreetMap }) => {
        if (left || !box.current) return;
        const now = latest.current;
        made = createStreetMap({
          box: box.current,
          latitude,
          longitude,
          name,
          ...look.current,
          km: now.km,
          shareTouch: now.shareTouch,
          words: { title: now.label, twoFingers: words.rainMap.twoFingers },
          marker: element(styles.marker),
          pin: element(styles.pin),
          pulse: () => element(styles.stormPulse),
          degrees: (celsius) => latest.current.a.fmt.temp(celsius),
          speed: (kmh) => latest.current.a.fmt.wind(kmh).replace(/\s.*$/, ''),
          onReady: () => setReady(true),
          onFail: () => latest.current.onFail(),
          onView: (view) => latest.current.onView(view),
          onTap: (spot) => latest.current.onTap(spot),
          onTiles: () => latest.current.onTiles(),
        });
        setMap(made);
        now.onMap(made);
      })
      .catch(() => {
        if (!left) latest.current.onFail();
      });
    return () => {
      left = true;
      setMap(null);
      setReady(false);
      latest.current.onMap(null);
      made?.close();
    };
    // The words are read once: the map is made anew only for another place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, latitude, longitude, name]);

  useEffect(() => map?.setLook({ theme, lang, miles, unit, calm }), [map, theme, lang, miles, unit, calm]);
  useEffect(() => map?.setShareTouch(shareTouch), [map, shareTouch]);
  useEffect(() => map?.setLabel(label), [map, label]);
  useEffect(() => map?.setGrids({ near, wide }), [map, near, wide]);
  useEffect(() => map?.setLayer(layer, air), [map, layer, air]);
  useEffect(() => map?.show(stop, flow), [map, stop, flow]);
  useEffect(() => {
    if (frames) map?.setFrames(frames);
  }, [map, frames]);
  useEffect(() => map?.setAirports(airports), [map, airports]);
  useEffect(() => map?.setPin(pin), [map, pin]);

  return (
    <>
      <div ref={box} className={styles.box} data-ready={ready || undefined} dir="ltr" />
      {ready ? null : (
        <div className={styles.skeleton} role="status">
          <span className={styles.marker} aria-hidden="true" />
          <span className={styles.skeletonRing} aria-hidden="true" />
          <span className="visually-hidden">{words.rainMap.loading}</span>
        </div>
      )}
    </>
  );
}
