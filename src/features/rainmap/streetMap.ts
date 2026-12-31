import type { RainKind } from '@shared/rain-contract.ts';
import { Map as MapLibre, Marker, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Lang } from '@shared/langs.ts';
import { between, worldAt, type RainFrame, cloudFrame} from '@/core/weather/radar.ts';
import { GRID_SIZE, isThunderCode, snowField, type RainGrid } from '@/core/weather/rain.ts';
import { atTime, type AirGrid } from './airGrid.ts';
import { heatField, cloudColours, lookup, rainField, regionFor, regionKey, windField, type Field, type GridShape, type LayerId, type Region } from './field.ts';
import { FieldLayer, worldBox } from './fieldLayer.ts';
import { STREETS, workerUrl } from './loadStreets.ts';
import { ABOVE_RAIN, mapStyle, nameIn, type Theme } from './mapStyle.ts';
import { RainTiles } from './rainTiles.ts';
import { circle, reachOf, ringsFor, unitKm, zoomFor } from './range.ts';
import type { Stop } from './stops.ts';

/*
 * The street map: MapLibre with its tiles, our colours, and the weather painted
 * in between. This file and the library are fetched only when the map is opened.
 */

// The site's security rules allow workers from our own address only.
setWorkerUrl(workerUrl);

export interface Spot {
  latitude: number;
  longitude: number;
  /** The nearest name on the map, when there is one close by. */
  name: string | null;
}

export interface MapSetup {
  box: HTMLElement;
  latitude: number;
  longitude: number;
  name: string;
  theme: Theme;
  lang: Lang;
  miles: boolean;
  /** "km" or "mi" in the app's language. */
  unit: string;
  /** How far the map looks at first. */
  km: number;
  /** One finger scrolls the page and two move the map. */
  shareTouch: boolean;
  calm: boolean;
  words: { title: string; twoFingers: string };
  marker: HTMLElement;
  pin: HTMLElement;
  /** Makes the ring around an airport with a thunderstorm. */
  pulse: () => HTMLElement;
  degrees: (celsius: number) => string;
  speed: (kmh: number) => string;
  onReady: () => void;
  /** The map cannot be shown here; another one has to take its place. */
  onFail: () => void;
  onView: (view: { reachKm: number; home: boolean }) => void;
  onTap: (spot: Spot) => void;
  /** More measured pictures have arrived. */
  onTiles: () => void;
}

const READY_AFTER = 2500;
const GIVE_UP_AFTER = 12_000;
/** Beyond this reach the wider forecast grid takes over from the finer one around the place. */
const WIDE_FROM_KM = 95;

const point = (longitude: number, latitude: number, properties: Record<string, unknown> = {}) => ({ type: 'Feature' as const, properties, geometry: { type: 'Point' as const, coordinates: [longitude, latitude] } });
type Feature = ReturnType<typeof point> | { type: 'Feature'; properties: Record<string, unknown>; geometry: { type: 'LineString'; coordinates: [number, number][] } };

/** A small sign drawn once, tinted by the map: a wind arrow or a bolt. */
function sign(draw: (ctx: CanvasRenderingContext2D) => void): ImageData | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 48;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.translate(24, 24);
  draw(ctx);
  return ctx.getImageData(0, 0, 48, 48);
}
const outline = (ctx: CanvasRenderingContext2D, line: [number, number][], fill: string, edge: string) => {
  ctx.beginPath();
  line.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = edge;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
};
export interface Airport {
  latitude: number;
  longitude: number;
  kind: RainKind;
  colour: string;
  /** What the airport reports, in words. */
  word: string;
}

/** The small white sign inside each kind's disc. */
const GLYPHS: Record<RainKind, (ctx: CanvasRenderingContext2D) => void> = {
  thunder: (ctx) => shape(ctx, BOLT.map(([x, y]) => [x * 0.75, y * 0.75])),
  hail: (ctx) => dots(ctx, 4.5, [[-6, 4], [6, 4], [0, -6]]),
  snow: (ctx) => strokes(ctx, [[0, -11, 0, 11], [-10, -6, 10, 6], [-10, 6, 10, -6]]),
  rain: (ctx) => strokes(ctx, [[-5, -9, -9, 9], [3, -9, -1, 9], [11, -9, 7, 9]]),
  showers: (ctx) => strokes(ctx, [[-1, -9, -5, 9], [8, -9, 4, 9]]),
  drizzle: (ctx) => dots(ctx, 2.8, [[-7, -3], [2, -7], [-1, 6], [8, 2]]),
  dry: () => undefined,
};
function shape(ctx: CanvasRenderingContext2D, line: number[][]): void {
  ctx.beginPath();
  line.forEach(([x, y]) => ctx.lineTo(x!, y!));
  ctx.fill();
}
function dots(ctx: CanvasRenderingContext2D, radius: number, at: [number, number][]): void {
  for (const [x, y] of at) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
  }
}
function strokes(ctx: CanvasRenderingContext2D, lines: [number, number, number, number][]): void {
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [x, y, to, up] of lines) {
    ctx.moveTo(x, y);
    ctx.lineTo(to, up);
  }
  ctx.stroke();
}
const airportSign = (kind: RainKind, colour: string) =>
  sign((ctx) => {
    ctx.beginPath();
    ctx.arc(0, 0, kind === 'dry' ? 9 : 19, 0, 2 * Math.PI);
    ctx.fillStyle = colour;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle = '#ffffff';
    GLYPHS[kind](ctx);
  });

const BOLT: [number, number][] = [[4, -18], [-11, 3], [-1, 3], [-5, 18], [11, -4], [1, -4]];
const ARROW: [number, number][] = [[0, -17], [10, 1], [3, -1], [3, 16], [-3, 16], [-3, -1], [-10, 1]];

export type StreetMap = ReturnType<typeof createStreetMap>;

export function createStreetMap(setup: MapSetup) {
  const { box, latitude, longitude } = setup;
  let { theme, lang, miles, unit, calm } = setup;
  let rangeKm: number | null = setup.km;
  let layer: LayerId = 'rain';
  let stop: Stop | null = null;
  let region: Region | null = null;
  let sequence: RainFrame[] = [];
  let near: RainGrid | null = null;
  let wide: RainGrid | null = null;
  let air: { near: AirGrid | null; wide: AirGrid | null } = { near: null, wide: null };
  let ringSet = '';
  let markSet = '';
  const rings: Marker[] = [];
  let ready = false;
  let gone = false;
  let flow = 0;
  const fields = new Map<string, Field>();
  const home = worldAt(latitude, longitude);

  const size = () => [box.clientWidth, box.clientHeight] as const;
  const map = new MapLibre({
    container: box,
    style: mapStyle(theme, lang, setup.name, STREETS),
    center: [longitude, latitude],
    zoom: zoomFor(setup.km, latitude, ...size()),
    minZoom: 2.2,
    maxZoom: 16,
    maxPitch: 0,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    attributionControl: false,
    refreshExpiredTiles: false,
    validateStyle: false,
    fadeDuration: calm ? 0 : 200,
    pixelRatio: Math.min(2, window.devicePixelRatio || 1),
    cooperativeGestures: setup.shareTouch,
    canvasContextAttributes: { antialias: false, powerPreference: 'low-power' },
    locale: { 'Map.Title': setup.words.title, 'CooperativeGesturesHandler.MobileHelpText': setup.words.twoFingers, 'CooperativeGesturesHandler.WindowsHelpText': setup.words.twoFingers, 'CooperativeGesturesHandler.MacHelpText': setup.words.twoFingers },
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();

  const paint = new FieldLayer(lookup(layer), 0.84);
  // The satellite's clouds of the same moment, under the rain: a dry map is not an empty one.
  const clouds = new FieldLayer(cloudColours(theme), 1, 'clouds');
  let sky: Region | null = null;
  const cloudTiles = new RainTiles(() => {
    if (!gone) refresh();
  });
  const cloudsAt = (at: Stop) => cloudFrame(latitude, longitude, at.time);
  const tiles = new RainTiles(() => {
    if (gone) return;
    refresh();
    setup.onTiles();
  });

  const draw = (id: string, features: Feature[]): void => void (map.getSource(id) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features });
  const reach = () => reachOf(map.getCenter().lat, map.getZoom(), ...size());
  const pick = <T,>(pair: { near: T | null; wide: T | null }): T | null => (reach() > WIDE_FROM_KM ? (pair.wide ?? pair.near) : (pair.near ?? pair.wide));

  /* ---- What the map shows at a stop ---- */

  const kept = (key: string, make: () => Field | null): Field | null => {
    const known = fields.get(key);
    if (known) return known;
    const made = make();
    if (made) {
      fields.set(key, made);
      if (fields.size > 6) fields.delete(fields.keys().next().value as string);
    }
    return made;
  };
  const shapeKey = (g: GridShape) => `${g.latitude},${g.longitude},${g.dLat}`;

  function fieldOf(at: Stop): Field | null {
    if (layer !== 'rain') {
      const grid = pick(air);
      if (!grid) return null;
      return kept(`${layer}@${shapeKey(grid)}@${at.time}`, () => (layer === 'wind' ? windField : heatField)(`${layer}@${shapeKey(grid)}@${at.time}`, grid, atTime(grid.times, layer === 'wind' ? grid.kmh : grid.celsius, at.time)));
    }
    const { frame, step } = at;
    if (frame) return region && kept(`${frame.kind}${frame.time}@${regionKey(region)}`, () => tiles.field(frame, region as Region));
    const grid = pick({ near, wide });
    if (!grid || step === null) return null;
    const key = `rain@${shapeKey(grid)}@${grid.times[step]}`;
    return kept(key, () => rainField(key, grid, snowField(grid.codes[step] ?? []), step));
  }

  /** Bolts where storms are forecast, or the numbers of a chosen layer. */
  function drawMarks(at: Stop): void {
    const grid = layer === 'rain' ? (at.step === null ? null : pick({ near, wide })) : pick(air);
    const key = grid ? `${layer}@${shapeKey(grid)}@${at.time}` : '';
    if (key === markSet) return;
    markSet = key;
    if (!grid) return draw('marks', []);
    const half = (GRID_SIZE - 1) / 2;
    const spot = (i: number, properties: Record<string, unknown>) => point(grid.longitude + ((i % GRID_SIZE) - half) * grid.dLon, grid.latitude + (Math.floor(i / GRID_SIZE) - half) * grid.dLat, properties);
    if ('codes' in grid) return draw('marks', (grid.codes[at.step ?? 0] ?? []).flatMap((code, i) => (isThunderCode(code) ? [spot(i, { icon: 'bolt', turn: 0 })] : [])));
    if (layer === 'temperature') return draw('marks', atTime(grid.times, grid.celsius, at.time).map((v, i) => spot(i, { text: setup.degrees(v) })));
    // Directions are not blended: halfway between north-west and north-east is north, not south.
    const hour = grid.from[Math.max(0, Math.min(grid.times.length - 1, Math.round((at.time - (grid.times[0] as number)) / 3600)))] as number[];
    return draw('marks', atTime(grid.times, grid.kmh, at.time).map((v, i) => spot(i, { icon: 'arrow', turn: ((hour[i] as number) + 180) % 360, text: setup.speed(v) })));
  }

  function refresh(): void {
    if (gone || !stop) return;
    const field = fieldOf(stop);
    drawMarks(stop);
    // Forecast hours have no satellite picture: the veil fades out.
    const veil = layer === 'rain' && stop.frame && sky ? cloudTiles.field(cloudsAt(stop), sky) : null;
    if (veil !== clouds.showing && (veil || layer !== 'rain' || !stop.frame)) clouds.show(veil, calm ? 0 : Math.max(flow, 300));
    // While a measured picture is still on its way, the one before it stays.
    if (field === paint.showing || (!field && layer === 'rain' && stop.frame)) return;
    paint.show(field, calm ? 0 : flow);
    flow = 160;
  }

  /** The measured pictures nearest in time first, so the shown one is never behind the others. */
  function fetchAhead(): void {
    if (!region || layer !== 'rain') return;
    const from = stop?.time ?? Infinity;
    for (const frame of [...sequence].sort((a, b) => Math.abs(a.time - from) - Math.abs(b.time - from))) {
      tiles.want(frame, region);
      if (sky) cloudTiles.want(cloudFrame(latitude, longitude, frame.time), sky);
    }
  }

  /* ---- The view ---- */

  function onMove(settled: boolean): void {
    const [width, height] = size();
    if (gone || width < 50) return;
    const frame = stop?.frame ?? sequence[sequence.length - 1];
    if (frame && layer === 'rain') {
      const next = regionFor(worldBox(map, width, height), map.getZoom(), frame.maxZoom);
      if (!region || regionKey(next) !== regionKey(region)) {
        region = next;
        tiles.dropQueue();
        if (stop?.frame) tiles.want(stop.frame, region, true);
      }
      const above = regionFor(worldBox(map, width, height), map.getZoom(), cloudsAt({ time: frame.time, frame: null, step: null }).maxZoom);
      if (!sky || regionKey(above) !== regionKey(sky)) {
        sky = above;
        cloudTiles.dropQueue();
        if (stop?.frame) cloudTiles.want(cloudsAt(stop), sky, true);
      }
      if (settled) fetchAhead();
    }
    drawRings();
    refresh();
    const centre = map.getCenter();
    const away = between({ latitude, longitude }, { latitude: centre.lat, longitude: centre.lng }).distanceKm;
    if (settled) setup.onView({ reachKm: reach(), home: away < reach() * 0.04 });
  }

  function drawRings(): void {
    const set = ringsFor(reach(), miles);
    const key = `${set.join()}${unit}`;
    if (key === ringSet || !map.getSource('rings')) return;
    ringSet = key;
    draw(
      'rings',
      set.flatMap((n) => {
        const line = circle(latitude, longitude, n * unitKm(miles));
        const [x, y] = line[0] as [number, number];
        return [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: line } }, point(x, y, { text: `${n} ${unit}` })];
      }),
    );
  }

  const marker = new Marker({ element: setup.marker }).setLngLat([longitude, latitude]).addTo(map);
  const pin = new Marker({ element: setup.pin, anchor: 'bottom' });

  function go(km: number, ms = 700): void {
    rangeKm = km;
    map.easeTo({ center: [longitude, latitude], zoom: zoomFor(km, latitude, ...size()), duration: calm ? 0 : ms });
  }

  /** Shows the place and a spot elsewhere in one picture, clear of the buttons. */
  function goBoth(spot: { latitude: number; longitude: number }): void {
    rangeKm = null;
    // The shorter way round the world.
    const lon = spot.longitude + Math.round((longitude - spot.longitude) / 360) * 360;
    map.fitBounds(
      [
        [Math.min(lon, longitude), Math.min(spot.latitude, latitude)],
        [Math.max(lon, longitude), Math.max(spot.latitude, latitude)],
      ],
      { padding: { top: 56, bottom: 124, left: 48, right: 72 }, maxZoom: 11, duration: calm ? 0 : 900 },
    );
  }

  /** The nearest name among those the map has loaded; a city is known from further away than a quarter. */
  function nameNear(lat: number, lon: number): string | null {
    const known: Record<string, number> = { city: 14, town: 7, village: 3, suburb: 3, quarter: 2, neighbourhood: 1.5, hamlet: 1.5 };
    let best: string | null = null;
    let least = 3;
    for (const { properties, geometry } of map.querySourceFeatures('streets', { sourceLayer: 'place' })) {
      const far = known[properties.class as string];
      if (!far || geometry.type !== 'Point') continue;
      const [x, y] = geometry.coordinates as [number, number];
      const score = between({ latitude: lat, longitude: lon }, { latitude: y, longitude: x }).distanceKm / far;
      if (score >= least) continue;
      const name = (nameIn(lang) as unknown[]).slice(1).map((get) => properties[(get as [string, string])[1]] as string | undefined).find(Boolean);
      if (!name) continue;
      best = name;
      least = score;
    }
    return best;
  }
  const tap = (lat: number, lon: number) => setup.onTap({ latitude: lat, longitude: ((((lon + 180) % 360) + 360) % 360) - 180, name: nameNear(lat, lon) });

  /* ---- Events ---- */

  let tapTimer = 0;
  map.on('click', (event) => {
    window.clearTimeout(tapTimer);
    // A double tap zooms; only a single one asks about the spot.
    if (event.originalEvent.detail < 2) tapTimer = window.setTimeout(() => tap(event.lngLat.lat, event.lngLat.lng), 240);
  });
  map.getCanvas().addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    const { lat, lng } = map.getCenter();
    tap(lat, lng);
  });
  // The person's own movements end the chosen range; a resize keeps it.
  map.on('movestart', (event) => {
    if ((event as { originalEvent?: Event }).originalEvent) rangeKm = null;
  });
  map.on('move', () => onMove(false));
  map.on('moveend', () => onMove(true));
  map.on('resize', () => {
    if (rangeKm !== null) map.jumpTo({ center: [longitude, latitude], zoom: zoomFor(rangeKm, latitude, ...size()) });
    onMove(true);
  });

  const reveal = () => {
    if (ready || gone) return;
    ready = true;
    window.clearTimeout(giveUp);
    setup.onReady();
  };
  const fail = () => {
    if (!ready && !gone) setup.onFail();
  };
  const giveUp = window.setTimeout(fail, GIVE_UP_AFTER);
  map.on('style.load', () => {
    const [arrow, bolt] = [sign((ctx) => outline(ctx, ARROW, '#ffffff', '#111936')), sign((ctx) => outline(ctx, BOLT, '#ffd26b', '#111936'))];
    if (arrow) map.addImage('arrow', arrow, { pixelRatio: 2.4 });
    if (bolt) map.addImage('bolt', bolt, { pixelRatio: 2 });
    map.addLayer(clouds, ABOVE_RAIN);
    map.addLayer(paint, ABOVE_RAIN);
    draw('own', [point(longitude, latitude)]);
    onMove(true);
  });
  // The list of tiles has come: the map draws itself piece by piece, and need not be hidden much longer.
  map.on('sourcedata', (event) => {
    if (ready || event.sourceId !== 'streets') return;
    if (event.sourceDataType === 'metadata') window.setTimeout(reveal, READY_AFTER);
    // The first piece of streets is on the chip: from here on the map fills in before the person's eyes.
    else if (event.tile && event.tile.hasData()) void map.once('render', reveal);
  });
  map.on('load', reveal);
  map.on('error', (event) => {
    // Single tiles may fail; without the list of tiles there is no map.
    if ((event as { sourceId?: string }).sourceId === 'streets' && !(event as { tile?: unknown }).tile) fail();
  });
  map.on('webglcontextrestored', () => {
    for (const veil of [clouds, paint]) {
      veil.onRemove();
      veil.onAdd(map, map.getCanvas().getContext('webgl2') as WebGL2RenderingContext);
    }
    map.triggerRepaint();
  });

  return {
    /** Shows a moment, flowing there in `ms`. */
    show(next: Stop, ms: number): void {
      stop = next;
      flow = ms;
      if (next.frame) {
        if (!region) onMove(false);
        if (region) tiles.want(next.frame, region, true);
        if (sky) cloudTiles.want(cloudsAt(next), sky, true);
      }
      refresh();
    },
    /** Whether a moment can be shown at once. */
    has: (next: Stop): boolean => fieldOf(next) !== null,
    setFrames(frames: RainFrame[]): void {
      sequence = frames;
      onMove(true);
    },
    setGrids(grids: { near: RainGrid | null; wide: RainGrid | null }): void {
      ({ near, wide } = grids);
      refresh();
    },
    setLayer(id: LayerId, grids: { near: AirGrid | null; wide: AirGrid | null }): void {
      if (id !== layer) {
        layer = id;
        paint.setColours(lookup(id));
      }
      air = grids;
      onMove(true);
    },
    setAirports(spots: Airport[]): void {
      for (const ring of rings.splice(0)) ring.remove();
      for (const s of spots) if (s.kind === 'thunder') rings.push(new Marker({ element: setup.pulse() }).setLngLat([s.longitude, s.latitude]).addTo(map));
      const put = () => {
        for (const s of spots) {
          const image = map.hasImage(`wx-${s.kind}`) ? null : airportSign(s.kind, s.colour);
          if (image) map.addImage(`wx-${s.kind}`, image, { pixelRatio: 2.4 });
        }
        draw('airports', spots.map((s) => point(s.longitude, s.latitude, { icon: `wx-${s.kind}`, word: s.kind === 'dry' ? '' : s.word })));
      };
      if (map.getSource('airports')) put();
      else void map.once('style.load', put);
    },
    /** What was measured over the place itself in a picture, or null while it is not here. */
    homeCode: (frame: RainFrame): number | null => (region ? tiles.codeAt(frame, region.z, home) : null),
    setPin(spot: { latitude: number; longitude: number } | null): void {
      if (spot) pin.setLngLat([spot.longitude, spot.latitude]).addTo(map);
      else pin.remove();
    },
    go,
    goBoth,
    zoomBy(step: number): void {
      rangeKm = null;
      map.easeTo({ zoom: map.getZoom() + step, duration: calm ? 0 : 260 });
    },
    setShareTouch(on: boolean): void {
      if (on) map.cooperativeGestures.enable();
      else map.cooperativeGestures.disable();
    },
    setLabel(text: string): void {
      map.getCanvas().setAttribute('aria-label', text);
    },
    setLook(next: { theme: Theme; lang: Lang; miles: boolean; unit: string; calm: boolean }): void {
      const changed = next.theme !== theme || next.lang !== lang;
      ({ theme, lang, miles, unit, calm } = next);
      drawRings();
      clouds.setColours(cloudColours(theme));
      if (!changed || !map.getLayer('land')) return;
      for (const { id, paint: colours, layout } of mapStyle(theme, lang, setup.name, STREETS).layers as { id: string; paint?: object; layout?: object }[]) {
        for (const [name, value] of Object.entries(colours ?? {})) map.setPaintProperty(id, name as never, value as never);
        if (layout && 'text-field' in layout) map.setLayoutProperty(id, 'text-field', layout['text-field'] as never);
      }
    },
    close(): void {
      gone = true;
      window.clearTimeout(giveUp);
      window.clearTimeout(tapTimer);
      tiles.close();
      cloudTiles.close();
      fields.clear();
      marker.remove();
      pin.remove();
      map.remove();
    },
  };
}
