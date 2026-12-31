import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { cellsIn, type MapTown } from '@shared/map-cells.ts';
import type { Analysis } from '@/core/insights/analyze.ts';
import { between, type RainFrame } from '@/core/weather/radar.ts';
import type { RainGrid } from '@/core/weather/rain.ts';
import { unitLabel } from '@/core/weather/units.ts';
import { useLang } from '@/i18n/react.ts';
import { drawRainMap, forecastField, frameTiles, painter, readColors, TileStore, type MapColors, type Scene, type Town } from './drawRainMap.ts';
import { fromWorld, kmPerPixel, MAX_ZOOM, pan, toWorld, zoomAt, type View } from './mercator.ts';
import { reachOf, unitKm, zoomFor } from './range.ts';
import type { Stop } from './stops.ts';
import styles from './RainMapSheet.module.css';

/** The town names around the view, from the build's own files; each piece is asked for once. */
const pieces = new Map<string, Promise<MapTown[]>>();
function townsOf(cell: string): Promise<MapTown[]> {
  let piece = pieces.get(cell);
  if (!piece) {
    piece = fetch(`/map/${cell}.json`)
      .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? (r.json() as Promise<MapTown[]>) : []))
      .catch(() => {
        pieces.delete(cell);
        return [];
      });
    pieces.set(cell, piece);
  }
  return piece;
}

const SCALES = [5, 10, 20, 50, 100, 200, 500, 1000];

/**
 * The simple map, drawn by hand: land, water, town names and the rain. It takes
 * the street map's place offline, with data saving on, and on devices without a
 * graphics chip for the web, so that there is always a map.
 */
export function CanvasMap({
  a,
  grid,
  stop,
  frames,
  reports,
  range,
  label,
  onView,
}: {
  a: Analysis;
  grid: RainGrid | null;
  stop: Stop;
  /** Pictures to fetch ahead while playing. */
  frames: RainFrame[];
  reports: Scene['reports'];
  /** How far to look; a new object looks there again. */
  range: { km: number };
  label: string;
  onView: (view: { reachKm: number; home: boolean }) => void;
}) {
  const { latitude, longitude } = a.place;
  const lang = useLang();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState<View>({ latitude, longitude, zoom: 10.5 });
  const [towns, setTowns] = useState<Town[]>([]);
  const [colors, setColors] = useState<MapColors | null>(null);
  const [tick, setTick] = useState(0);
  const [tiles] = useState(() => new TileStore());
  const previous = useRef<RainFrame | null>(null);

  // Tiles arrive one by one; the map is drawn again at most once per screen refresh, and only when something changed.
  useEffect(() => {
    let frame = 0;
    const close = tiles.open(() => {
      frame ||= window.requestAnimationFrame(() => {
        frame = 0;
        setTick((n) => n + 1);
      });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      close();
    };
  }, [tiles]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const box = el.getBoundingClientRect();
      setSize({ width: Math.round(box.width), height: Math.round(box.height) });
    };
    const theme = () => setColors(readColors(el));
    measure();
    theme();
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    const themeWatch = new MutationObserver(theme);
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      resize.disconnect();
      themeWatch.disconnect();
    };
  }, []);

  // Street-map zoom levels count tiles of 512 pixels, this map tiles of 256: one step apart.
  const [fitted, setFitted] = useState<{ range: object; size: object } | null>(null);
  if (size.width > 50 && (fitted?.range !== range || fitted.size !== size)) {
    setFitted({ range, size });
    setView({ latitude, longitude, zoom: Math.min(MAX_ZOOM, zoomFor(range.km, latitude, size.width, size.height) + 1) });
  }
  useEffect(() => {
    if (size.width < 50) return;
    const reachKm = reachOf(view.latitude, view.zoom - 1, size.width, size.height);
    onView({ reachKm, home: between({ latitude, longitude }, view).distanceKm < reachKm * 0.04 });
  }, [view, size, latitude, longitude, onView]);

  // Town names for the pieces in view, in the app's language where the catalogue has them.
  const cells = useMemo(() => {
    if (!size.width) return '';
    const c = toWorld(view.latitude, view.longitude, view.zoom);
    const nw = fromWorld(c.x - size.width / 2, c.y - size.height / 2, view.zoom);
    const se = fromWorld(c.x + size.width / 2, c.y + size.height / 2, view.zoom);
    return cellsIn(se.latitude, nw.longitude, nw.latitude, se.longitude < nw.longitude ? se.longitude + 360 : se.longitude)
      .slice(0, 12)
      .sort()
      .join(' ');
  }, [view, size]);
  useEffect(() => {
    if (!cells) return;
    let stale = false;
    void Promise.all(cells.split(' ').map(townsOf)).then((lists) => {
      if (stale) return;
      setTowns(
        lists
          .flat()
          .map(([name, lat, lon, population, names]) => ({ name: names?.[lang] ?? name, latitude: lat, longitude: lon, population }))
          .sort((p, q) => q.population - p.population),
      );
    });
    return () => {
      stale = true;
    };
  }, [cells, lang]);

  const field = useMemo(() => (grid && stop.step !== null ? forecastField(grid, stop.step) : null), [grid, stop.step]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !colors || size.width < 50) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const [pw, ph] = [Math.round(size.width * dpr), Math.round(size.height * dpr)];
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const miles = a.units.distance === 'mi';
    const unit = unitKm(miles);
    const most = (size.width * 0.3 * kmPerPixel(view)) / unit;
    const round = [...SCALES].reverse().find((n) => n <= most) ?? SCALES[0]!;
    const scene: Scene = {
      ...size,
      view,
      place: a.place,
      frame: stop.frame,
      previous: previous.current,
      grid,
      step: stop.step,
      field,
      reports,
      towns,
      scale: { km: round * unit, label: `${round} ${unitLabel(miles ? 'mi' : 'km')}` },
    };
    drawRainMap(ctx, scene, tiles, colors, dpr);
    if (stop.frame && tiles.settled(frameTiles(scene, stop.frame).map((s) => s.url))) previous.current = stop.frame;
    for (const frame of frames) for (const spot of frameTiles(scene, frame)) tiles.get(spot.url, painter(frame));
  }, [size, view, colors, grid, stop, field, reports, towns, frames, tiles, tick, a.place, a.units.distance]);

  /* Fingers, mouse, wheel and keys. */
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const lastTap = useRef(0);
  const at = (event: { clientX: number; clientY: number }) => {
    const box = wrapRef.current!.getBoundingClientRect();
    return { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 };
  };
  const onDown = (event: ReactPointerEvent) => {
    if (event.button) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    const p = at(event);
    if (!pointers.current.size) {
      const now = performance.now();
      if (now - lastTap.current < 300) setView((v) => zoomAt(v, v.zoom + 1, p.x, p.y));
      lastTap.current = now;
    }
    pointers.current.set(event.pointerId, p);
  };
  const onMove = (event: ReactPointerEvent) => {
    const before = pointers.current.get(event.pointerId);
    if (!before) return;
    const p = at(event);
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, p);
    if (!other) {
      setView((v) => pan(v, p.x - before.x, p.y - before.y));
      return;
    }
    const was = Math.hypot(before.x - other.x, before.y - other.y) || 1;
    const is = Math.hypot(p.x - other.x, p.y - other.y) || 1;
    setView((v) => zoomAt(pan(v, (p.x - before.x) / 2, (p.y - before.y) / 2), v.zoom + Math.log2(is / was), (p.x + other.x) / 2, (p.y + other.y) / 2));
  };
  const onUp = (event: ReactPointerEvent) => void pointers.current.delete(event.pointerId);
  const onKey = (event: KeyboardEvent) => {
    const step = 60;
    const moves: Record<string, () => View> = {
      ArrowLeft: () => pan(view, step, 0),
      ArrowRight: () => pan(view, -step, 0),
      ArrowUp: () => pan(view, 0, step),
      ArrowDown: () => pan(view, 0, -step),
      '+': () => zoomAt(view, view.zoom + 0.5),
      '=': () => zoomAt(view, view.zoom + 0.5),
      '-': () => zoomAt(view, view.zoom - 0.5),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    setView(move());
  };
  const onWheel = useCallback((event: WheelEvent) => {
    event.preventDefault();
    const p = at(event);
    setView((v) => zoomAt(v, v.zoom - Math.sign(event.deltaY) * Math.min(0.5, Math.abs(event.deltaY) / 240), p.x, p.y));
  }, []);
  useEffect(() => {
    const canvas = canvasRef.current;
    canvas?.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas?.removeEventListener('wheel', onWheel);
  }, [onWheel]);

  return (
    <div ref={wrapRef} className={styles.box} dir="ltr">
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label={label}
        tabIndex={0}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
      />
    </div>
  );
}
