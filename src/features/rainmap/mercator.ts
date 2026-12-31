/** Web Mercator, the projection of map tiles: the world is a square of 256 × 2^zoom pixels. */

export const TILE = 256;
export const MIN_ZOOM = 3.5;
export const MAX_ZOOM = 9.5;

export interface View {
  latitude: number;
  longitude: number;
  zoom: number;
}

const worldSize = (zoom: number) => TILE * 2 ** zoom;

export function toWorld(latitude: number, longitude: number, zoom: number): { x: number; y: number } {
  const size = worldSize(zoom);
  const rad = (Math.max(-85, Math.min(85, latitude)) * Math.PI) / 180;
  return { x: ((longitude + 180) / 360) * size, y: ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * size };
}

export function fromWorld(x: number, y: number, zoom: number): { latitude: number; longitude: number } {
  const size = worldSize(zoom);
  const turns = (((x / size) % 1) + 1) % 1;
  return { latitude: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / size))) * 180) / Math.PI, longitude: turns * 360 - 180 };
}

/** Moves the view by a drag of `dx`, `dy` pixels. */
export function pan(view: View, dx: number, dy: number): View {
  const c = toWorld(view.latitude, view.longitude, view.zoom);
  const size = worldSize(view.zoom);
  const y = Math.max(size * 0.04, Math.min(size * 0.96, c.y - dy));
  return { ...fromWorld(c.x - dx, y, view.zoom), zoom: view.zoom };
}

/** Changes the zoom while the point `px`, `py` pixels from the middle stays where it is. */
export function zoomAt(view: View, zoom: number, px = 0, py = 0): View {
  const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
  const c = toWorld(view.latitude, view.longitude, view.zoom);
  const scale = 2 ** (next - view.zoom);
  return { ...fromWorld((c.x + px) * scale - px, (c.y + py) * scale - py, next), zoom: next };
}

export interface TileSpot {
  z: number;
  x: number;
  y: number;
  /** Where it goes on the screen. */
  left: number;
  top: number;
  size: number;
}

/** The tiles that cover a view of `width` × `height` pixels, none finer than `maxZoom`. */
export function tilesFor(view: View, width: number, height: number, maxZoom: number): TileSpot[] {
  const z = Math.max(0, Math.min(maxZoom, Math.round(view.zoom)));
  const size = TILE * 2 ** (view.zoom - z);
  const n = 2 ** z;
  const c = toWorld(view.latitude, view.longitude, view.zoom);
  const left = c.x - width / 2;
  const top = c.y - height / 2;
  const out: TileSpot[] = [];
  for (let ty = Math.floor(top / size); ty * size < top + height; ty++) {
    if (ty < 0 || ty >= n) continue;
    for (let tx = Math.floor(left / size); tx * size < left + width; tx++) out.push({ z, x: ((tx % n) + n) % n, y: ty, left: tx * size - left, top: ty * size - top, size });
  }
  return out;
}

/** Where a place is on the screen, taking the shorter way round the world. */
export function toScreen(view: View, width: number, height: number, latitude: number, longitude: number): { x: number; y: number } {
  const c = toWorld(view.latitude, view.longitude, view.zoom);
  const p = toWorld(latitude, longitude, view.zoom);
  const size = worldSize(view.zoom);
  let dx = p.x - c.x;
  if (dx > size / 2) dx -= size;
  if (dx < -size / 2) dx += size;
  return { x: width / 2 + dx, y: height / 2 + p.y - c.y };
}

/** Kilometres per pixel at the middle of the view. */
export const kmPerPixel = (view: View): number => (40_075 * Math.cos((view.latitude * Math.PI) / 180)) / worldSize(view.zoom);
