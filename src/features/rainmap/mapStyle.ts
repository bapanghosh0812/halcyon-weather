import type { MapOptions } from 'maplibre-gl';
import type { Lang } from '@shared/langs.ts';

type Style = Exclude<MapOptions['style'], string | undefined>;
type Layer = Style['layers'][number];
type Expression = readonly unknown[];

export type Theme = 'day' | 'night';

/** Quiet colours: the streets and names are there to say where the rain is, never to compete with it. */
const COLOURS = {
  night: {
    land: '#1a2342',
    town: '#212b4e',
    green: '#1b2e47',
    water: '#0c1430',
    river: '#0c1430',
    street: '#2c3760',
    road: '#3a4672',
    highway: '#535f8e',
    rail: '#333e66',
    state: 'rgb(170 182 220 / 0.26)',
    name: '#dde2f2',
    quiet: '#a9b3d3',
    halo: '#111936',
    ring: 'rgb(242 201 139 / 0.5)',
    ringName: '#f2c98b',
    own: '#ffffff',
    over: 'rgb(255 255 255 / 0.3)',
  },
  day: {
    land: '#eff2f7',
    town: '#e5e9f1',
    green: '#dcebdd',
    water: '#bfd3ec',
    river: '#bfd3ec',
    street: '#ffffff',
    road: '#ffffff',
    highway: '#f6dcae',
    rail: '#cfd6e3',
    state: 'rgb(60 76 120 / 0.28)',
    name: '#1c2a4d',
    quiet: '#56627f',
    halo: '#f8fafd',
    ring: 'rgb(138 79 12 / 0.45)',
    ringName: '#7a4409',
    own: '#0b1430',
    over: 'rgb(255 255 255 / 0.5)',
  },
} as const;

/** The first name of a font says how bold it is; the map draws its letters itself, with the app's own fonts. */
const BODY = ['Halcyon Medium', 'Instrument Sans Variable', 'system-ui'];
const BOLD = ['Halcyon Semibold', 'Instrument Sans Variable', 'system-ui'];
const NUMBERS = ['Halcyon Bold', 'Manrope Variable', 'system-ui'];

const LATIN = new Set(['en', 'de', 'es', 'fr', 'id', 'it', 'nl', 'pl', 'pt', 'tr', 'vi']);
/** A place's name in the app's language, else in a script its reader is likely to know, else as it is written there. */
export const nameIn = (lang: Lang): Expression => ['coalesce', ['get', `name:${lang}`], ...(LATIN.has(lang) ? [] : [['get', 'name:en']]), ['get', 'name:latin'], ['get', 'name']];

/** Where lines on a map are a matter between countries: no line at all is drawn there. */
const NO_LINES = { type: 'Polygon', coordinates: [[[72, 32], [81.5, 32], [81.5, 38], [72, 38], [72, 32]]] };

const byZoom = (...stops: number[]): Expression => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops];
const kind = (...classes: string[]): Expression => ['in', ['get', 'class'], ['literal', classes]];
const EMPTY = { type: 'FeatureCollection', features: [] } as const;

/** The name of the first layer that lies above the rain. */
export const ABOVE_RAIN = 'roads-over';

export function mapStyle(theme: Theme, lang: Lang, own: string, streets: string): Style {
  const c = COLOURS[theme];
  const name = nameIn(lang);
  const halo = { 'text-halo-color': c.halo, 'text-halo-width': 1.4, 'text-halo-blur': 0.4 };
  const road = (id: string, classes: string[], colour: string, minzoom: number, width: number[]) => ({
    id,
    type: 'line',
    source: 'streets',
    'source-layer': 'transportation',
    minzoom,
    filter: ['all', kind(...classes), ['!=', ['get', 'brunnel'], 'tunnel']],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': colour, 'line-width': byZoom(...width) },
  });
  const place = (id: string, classes: string[], minzoom: number, size: number[], colour: string, font: string[]) => ({
    id,
    type: 'symbol',
    source: 'streets',
    'source-layer': 'place',
    minzoom,
    // The person's own place has its name under the marker already.
    filter: ['all', kind(...classes), ['!=', name, own], ['!=', ['get', 'name'], own]],
    layout: { 'text-field': name, 'text-font': font, 'text-size': byZoom(...size), 'text-max-width': 8, 'text-padding': 6, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] },
    paint: { 'text-color': colour, ...halo },
  });
  const layers = [
    { id: 'land', type: 'background', paint: { 'background-color': c.land } },
    { id: 'towns', type: 'fill', source: 'streets', 'source-layer': 'landuse', filter: kind('residential', 'commercial', 'industrial'), paint: { 'fill-color': c.town } },
    { id: 'woods', type: 'fill', source: 'streets', 'source-layer': 'landcover', filter: kind('wood', 'grass'), paint: { 'fill-color': c.green, 'fill-opacity': byZoom(5, 0.35, 11, 0.7) } },
    { id: 'parks', type: 'fill', source: 'streets', 'source-layer': 'park', paint: { 'fill-color': c.green, 'fill-opacity': 0.7 } },
    { id: 'water', type: 'fill', source: 'streets', 'source-layer': 'water', filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': c.water } },
    {
      id: 'rivers',
      type: 'line',
      source: 'streets',
      'source-layer': 'waterway',
      filter: ['!=', ['get', 'brunnel'], 'tunnel'],
      paint: { 'line-color': c.river, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 7, ['match', ['get', 'class'], 'river', 0.9, 0], 11, ['match', ['get', 'class'], 'river', 1.8, 0.5], 15, ['match', ['get', 'class'], 'river', 5, 1.6]] },
    },
    { id: 'runways', type: 'line', source: 'streets', 'source-layer': 'aeroway', minzoom: 10, filter: kind('runway', 'taxiway'), paint: { 'line-color': c.road, 'line-width': byZoom(10, 0.8, 15, 10) } },
    road('streets', ['minor', 'service'], c.street, 11.5, [11.5, 0.3, 13, 0.9, 16, 6]),
    road('lanes', ['tertiary'], c.street, 10, [10, 0.4, 13, 1.7, 16, 9]),
    { id: 'rail', type: 'line', source: 'streets', 'source-layer': 'transportation', minzoom: 10, filter: ['all', ['==', ['get', 'class'], 'rail'], ['!', ['has', 'service']]], paint: { 'line-color': c.rail, 'line-width': byZoom(10, 0.6, 15, 1.6) } },
    road('roads', ['primary', 'secondary'], c.road, 8, [8, 0.4, 11, 1.3, 13, 2.6, 16, 12]),
    road('highways', ['motorway', 'trunk'], c.highway, 5, [5, 0.4, 8, 1, 11, 2, 13, 3.4, 16, 14]),
    {
      // Lines inside countries only. Countries draw their own borders differently, so none are drawn here.
      id: 'states',
      type: 'line',
      source: 'streets',
      'source-layer': 'boundary',
      minzoom: 4,
      filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1], ['!=', ['get', 'disputed'], 1], ['!', ['has', 'claimed_by']], ['!', ['within', NO_LINES]]],
      paint: { 'line-color': c.state, 'line-width': byZoom(4, 0.6, 10, 1.4), 'line-dasharray': [4, 3] },
    },
    /* The rain goes here, under the names and rings. The main roads shine through it, so a cloudburst does not wipe out the map. */
    road(ABOVE_RAIN, ['motorway', 'trunk', 'primary'], c.over, 7, [7, 0.5, 11, 1.1, 16, 5]),
    { id: 'rings', type: 'line', source: 'rings', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': c.ring, 'line-width': 1.2 } },
    {
      id: 'river-names',
      type: 'symbol',
      source: 'streets',
      'source-layer': 'waterway',
      minzoom: 10,
      filter: ['==', ['get', 'class'], 'river'],
      layout: { 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-field': name, 'text-font': BODY, 'text-size': 11, 'text-letter-spacing': 0.08 },
      paint: { 'text-color': theme === 'day' ? '#35598f' : '#8ba6dc', ...halo },
    },
    {
      id: 'road-names',
      type: 'symbol',
      source: 'streets',
      'source-layer': 'transportation_name',
      minzoom: 12.6,
      filter: ['any', kind('motorway', 'trunk', 'primary', 'secondary'), ['>=', ['zoom'], 14.4]],
      layout: { 'symbol-placement': 'line', 'symbol-spacing': 380, 'text-field': name, 'text-font': BODY, 'text-size': byZoom(12.6, 10, 16, 12.5) },
      paint: { 'text-color': c.quiet, ...halo },
    },
    {
      // "NH19", "M1": what people call a big road, long before its street name fits.
      id: 'road-numbers',
      type: 'symbol',
      source: 'streets',
      'source-layer': 'transportation_name',
      minzoom: 8.4,
      filter: ['all', kind('motorway', 'trunk'), ['has', 'ref'], ['<=', ['get', 'ref_length'], 6]],
      layout: { 'symbol-placement': 'line', 'symbol-spacing': 340, 'text-field': ['get', 'ref'], 'text-font': NUMBERS, 'text-size': 10, 'text-rotation-alignment': 'viewport', 'text-padding': 14 },
      paint: { 'text-color': c.quiet, ...halo, 'text-halo-width': 2 },
    },
    { id: 'airports', type: 'symbol', source: 'airports', layout: { 'icon-image': ['get', 'icon'], 'icon-allow-overlap': true, 'text-field': ['get', 'word'], 'text-font': BODY, 'text-size': 10.5, 'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': 1.1, 'text-optional': true }, paint: { 'text-color': theme === 'night' ? '#eef1fb' : '#1b2340', 'text-halo-color': c.halo, 'text-halo-width': 1.4 } },
    place('quarters', ['suburb', 'neighbourhood', 'quarter', 'hamlet'], 11, [11, 10.5, 15, 13], c.quiet, BODY),
    place('villages', ['village'], 9.6, [9.6, 10.5, 14, 13.5], c.quiet, BODY),
    place('small-towns', ['town'], 6.6, [6.6, 10.5, 12, 15], c.name, BODY),
    place('cities', ['city'], 3, [3, 10.5, 7, 13, 11, 17], c.name, BOLD),
    {
      id: 'marks',
      type: 'symbol',
      source: 'marks',
      layout: {
        'icon-image': ['get', 'icon'],
        'icon-rotate': ['get', 'turn'],
        'icon-allow-overlap': true,
        'text-field': ['get', 'text'],
        'text-font': NUMBERS,
        'text-size': 13,
        'text-offset': ['case', ['has', 'icon'], ['literal', [0, 1.5]], ['literal', [0, 0]]],
        'text-optional': true,
        'text-padding': 4,
      },
      paint: { 'text-color': c.own, ...halo, 'text-halo-width': 1.8 },
    },
    {
      id: 'ring-names',
      type: 'symbol',
      source: 'rings',
      filter: ['==', ['geometry-type'], 'Point'],
      layout: { 'text-field': ['get', 'text'], 'text-font': NUMBERS, 'text-size': 11, 'text-allow-overlap': true },
      paint: { 'text-color': c.ringName, ...halo, 'text-halo-width': 2.2 },
    },
    // Never seen: it keeps other names from under the marker, which lies above the map.
    { id: 'own-dot', type: 'symbol', source: 'own', layout: { 'text-field': '●', 'text-font': BODY, 'text-size': 24, 'text-allow-overlap': true }, paint: { 'text-opacity': 0 } },
    {
      // Placed first of all names, so that the others make room.
      id: 'own-name',
      type: 'symbol',
      source: 'own',
      layout: { 'text-field': own, 'text-font': BOLD, 'text-size': 14.5, 'text-offset': [0, 1.35], 'text-anchor': 'top', 'text-allow-overlap': true, 'text-max-width': 11, 'text-padding': 4 },
      paint: { 'text-color': c.own, ...halo, 'text-halo-width': 2 },
    },
  ];
  return {
    version: 8,
    sources: {
      streets: { type: 'vector', url: streets },
      rings: { type: 'geojson', data: EMPTY, tolerance: 0.05 },
      airports: { type: 'geojson', data: EMPTY },
      marks: { type: 'geojson', data: EMPTY },
      own: { type: 'geojson', data: EMPTY },
    },
    layers: layers as unknown as Layer[],
  } as unknown as Style;
}
