import { overHorizon, project, type Camera, type Star } from './nightSky.ts';

/** How much of a star at a point of the screen the clouds and the light let through, 0 to 1. */
export type Clearness = (x: number, y: number) => number;

interface Night {
  camera: Camera;
  sidereal: number;
  /** Radians. */
  latitude: number;
  /** Magnitude of the faintest star to be seen. */
  limit: number;
  clearness: Clearness;
  /** Where the moon stands, with its radius: no star shines through it. */
  moon: { x: number; y: number; radius: number } | null;
}

/** The colour of a star from its blue against its red, kept as pale as the eye sees it. */
function colour(tint: number): string {
  const blue = Math.min(1, Math.max(-1, Math.log2(Math.max(0.3, tint)) * 1.3));
  const [r, g, b] = blue > 0 ? [255 - 70 * blue, 255 - 38 * blue, 255] : [255, 255 + 42 * blue, 255 + 100 * blue];
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
}

/** Draws the real stars over a place, each as sharp as the screen can. */
export function drawStars(canvas: HTMLCanvasElement, stars: readonly Star[], night: Night, width: number, height: number, dpr: number): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const star of stars) {
    if (star.magnitude > night.limit) break;
    const place = overHorizon(star.ra, star.dec, night.sidereal, night.latitude);
    // Low down the air is thick: stars fade before they set.
    const air = Math.min(1, Math.max(0, place.altitude / 0.3));
    if (air === 0) continue;
    const seen = project(night.camera, place.azimuth, place.altitude);
    if (!seen || seen.x < -4 || seen.y < -4 || seen.x > width + 4 || seen.y > height + 4) continue;
    if (night.moon && Math.hypot(seen.x - night.moon.x, seen.y - night.moon.y) < night.moon.radius * 1.15) continue;
    const above = night.limit - star.magnitude;
    const strength = Math.min(1, 0.34 + above * 0.26) * air * night.clearness(seen.x, seen.y);
    if (strength < 0.03) continue;
    const size = 0.5 + Math.max(0, 4.6 - star.magnitude) * 0.18;
    ctx.fillStyle = colour(star.tint);
    if (star.magnitude < 1.6) {
      // Bright stars spill a little light, in the eye and in the camera.
      const spill = ctx.createRadialGradient(seen.x, seen.y, 0, seen.x, seen.y, size * 5);
      spill.addColorStop(0, 'rgb(214 226 255 / 0.5)');
      spill.addColorStop(0.3, 'rgb(190 208 255 / 0.12)');
      spill.addColorStop(1, 'rgb(190 208 255 / 0)');
      ctx.globalAlpha = strength;
      ctx.fillStyle = spill;
      ctx.fillRect(seen.x - size * 5, seen.y - size * 5, size * 10, size * 10);
      ctx.fillStyle = colour(star.tint);
    }
    ctx.globalAlpha = strength;
    ctx.beginPath();
    ctx.arc(seen.x, seen.y, size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** The Milky Way behind them, from NASA's map: faint and soft by nature, so it is worked out small and drawn large. */
export function drawMilkyWay(canvas: HTMLCanvasElement, map: HTMLImageElement, night: Night, width: number, height: number, strength: number): void {
  const step = 4;
  const w = Math.ceil(width / step);
  const h = Math.ceil(height / step);
  const source = document.createElement('canvas');
  source.width = map.naturalWidth;
  source.height = map.naturalHeight;
  const from = source.getContext('2d', { willReadFrequently: true });
  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const to = small.getContext('2d');
  const ctx = canvas.getContext('2d');
  if (!from || !to || !ctx) return;
  from.drawImage(map, 0, 0);
  const sky = from.getImageData(0, 0, source.width, source.height);
  const out = to.createImageData(w, h);
  const { camera, latitude, sidereal } = night;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // From the screen back to a direction, and from there to the stars.
      const px = (x * step - camera.x) / camera.focal;
      const py = (camera.y - y * step) / camera.focal;
      const ahead = Math.cos(camera.pitch) - py * Math.sin(camera.pitch);
      const up = Math.sin(camera.pitch) + py * Math.cos(camera.pitch);
      const length = Math.hypot(px, ahead, up);
      const altitude = Math.asin(up / length);
      if (altitude < 0.02) continue;
      const azimuth = camera.azimuth + Math.atan2(px, ahead);
      const sinDec = Math.sin(latitude) * Math.sin(altitude) + Math.cos(latitude) * Math.cos(altitude) * Math.cos(azimuth);
      const hour = Math.atan2(-Math.sin(azimuth) * Math.cos(altitude), Math.cos(latitude) * Math.sin(altitude) - Math.sin(latitude) * Math.cos(altitude) * Math.cos(azimuth));
      const ra = (sidereal - hour) / (2 * Math.PI);
      const u = Math.floor((((0.5 - ra) % 1) + 1) % 1 * sky.width);
      const v = Math.min(sky.height - 1, Math.floor((0.5 - Math.asin(Math.min(1, sinDec)) / Math.PI) * sky.height));
      const i = (v * sky.width + u) * 4;
      const o = (y * w + x) * 4;
      const light = Math.max(sky.data[i]!, sky.data[i + 1]!, sky.data[i + 2]!);
      out.data[o] = 205;
      out.data[o + 1] = 214;
      out.data[o + 2] = 240;
      out.data[o + 3] = Math.max(0, light - 34) * strength * Math.min(1, altitude / 0.35) * night.clearness(x * step, y * step);
    }
  }
  to.putImageData(out, 0, 0);
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.globalCompositeOperation = 'destination-over';
  ctx.drawImage(small, 0, 0, w * step, h * step);
  ctx.restore();
}
