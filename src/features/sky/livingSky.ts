import type { ConditionKind } from '@/core/weather/codes.ts';
import { WIDE_FROM, type PlateMix, type Reading } from './choice.ts';
import { CloudMotion, TURN_S } from './cloudMotion.ts';
import { boltPath, Falling } from './falling.ts';
import type { Body } from './heavens.ts';
import { paintMoon } from './moonPicture.ts';
import { aim, faintest, moonLook, readStars, siderealAt, type Camera, type Star } from './nightSky.ts';
import { PLATES, type PlateId } from './plates.ts';
import { drawMilkyWay, drawStars, type Clearness } from './starField.ts';
import styles from './SkyBackdrop.module.css';

/**
 * The real sky: photographs that follow the sun and the weather, NASA's moon
 * and stars where they stand over the place, and over all that the slow life
 * of clouds, rain and snow. Every part is a layer of its own, so a sky in
 * which nothing moves costs the phone nothing at all.
 */

export interface SkyState {
  plates: PlateMix;
  reading: Reading;
  kind: ConditionKind;
  /** Clouds that can be seen moving; a clear sky or a plain grey one stays a photograph. */
  clouds: boolean;
  /** 0 to 1: how much haze or fog hides the stars. */
  murk: number;
  cloudCover: number;
  hail: boolean;
  precipitation: number;
  /** km/h, and where it blows on the screen: −1 left, 1 right. */
  wind: number;
  drift: number;
  body: Body | null;
  sunAltitude: number;
  moonIllumination: number;
  /** Unix seconds; the sky is worked out anew each minute. */
  now: number;
  latitude: number;
  longitude: number;
  rtl: boolean;
  /** Live sky; false is the "Still sky" setting or reduced motion. */
  animate: boolean;
  /** Data saver or a very slow line: the colours of the sky and the real moon, no photographs. */
  frugal: boolean;
  /** The size of the screen in points. */
  width: number;
  height: number;
}

const TALL = { letter: 't', widths: [720, 1080, 1320], aspect: 19.5 / 9, view: 46, horizon: 0.69, from: 0.12 } as const;
const WIDE = { letter: 'w', widths: [1600, 2560, 3840], aspect: 10 / 16, view: 84, horizon: 0.87, from: 0.3 } as const;
/** The height the camera looks at, in radians. */
const PITCH = 0.36;

const FALLING_FPS = 24;
const CLOUDS_FPS = 14;
const FLASH_FPS = 24;
/** Nobody watches the sky for ever: without a touch, a scroll or a key for this long it comes to rest. */
const IDLE_MS = 40_000;
const SCROLL_PAUSE_MS = 140;
/** Light-sensitive people: never two flashes within four seconds, and each is one soft swell, never a flicker. */
const FLASH_EVERY = [4600, 15_000] as const;
/** Seconds in which the clouds get under way and come to rest again. */
const EASE_S = 3.5;

const TOUCHES = ['pointerdown', 'pointermove', 'keydown'] as const;

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string | undefined, parent: HTMLElement): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag);
  if (className) made.className = className;
  parent.append(made);
  return made;
};

const whenIdle = (work: () => void) => (typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(work, { timeout: 2500 }) : setTimeout(work, 300));

/** A file of the sky, loaded once for as long as the app is open. */
const files = new Map<string, Promise<HTMLImageElement>>();
function picture(url: string, urgent = false): Promise<HTMLImageElement> {
  const known = files.get(url);
  if (known) return known;
  const loading = (async () => {
    const image = new Image();
    image.alt = '';
    image.decoding = 'async';
    image.fetchPriority = urgent ? 'high' : 'low';
    image.src = url;
    await image.decode();
    return image;
  })();
  loading.catch(() => files.delete(url));
  files.set(url, loading);
  // Decoded pictures are large: only the last few stay at hand, the rest comes back from the phone's own store.
  if (files.size > 8) files.delete(files.keys().next().value!);
  return loading;
}

let stars: Promise<Star[]> | null = null;
/** Phones that cannot read AVIF get WebP; the first picture finds out. */
let kind: 'avif' | 'webp' = 'avif';

interface Pair {
  key: string;
  box: HTMLDivElement;
  a: HTMLImageElement;
  b: HTMLImageElement | null;
}

export class LivingSky {
  private readonly scene: HTMLDivElement;
  private state: SkyState;
  private readonly plates: HTMLDivElement;
  private readonly clouds: HTMLCanvasElement;
  private readonly stars: HTMLCanvasElement;
  private readonly moon: HTMLCanvasElement;
  private readonly sun: HTMLImageElement;
  private readonly falling: Falling;
  private motion: CloudMotion | null = null;
  /** The photographs the graphics chip holds. */
  private loaded = '';
  private pair: Pair | null = null;
  private wanted = '';
  private scrolled = 0;
  private onStage = true;
  private frame = 0;
  private nap = 0;
  private last = 0;
  private clock = 0;
  /** 0 to 1: how far the clouds have got under way. */
  private strength = 0;
  private flash = { at: -1e9, x: 0.5, y: 0.2, next: 0, path: null as ReturnType<typeof boltPath> | null };
  private lastTouched = performance.now();
  private scrolledAt = 0;
  private night = '';
  private gone = false;

  private readonly onVisibility = () => {
    if (document.visibilityState === 'visible') this.onTouched();
    else this.stop();
  };
  private readonly onTouched = () => {
    this.lastTouched = performance.now();
    this.start();
  };

  constructor(scene: HTMLDivElement, front: HTMLCanvasElement, state: SkyState) {
    this.scene = scene;
    this.state = state;
    const before = scene.firstChild;
    const box = document.createElement('div');
    box.className = styles.heavens!;
    scene.insertBefore(box, before);
    this.plates = element('div', styles.plates, box);
    this.clouds = element('canvas', styles.clouds, box);
    this.stars = element('canvas', styles.stars, box);
    this.moon = element('canvas', styles.moon, scene);
    this.sun = element('img', styles.burst, scene.querySelector<HTMLElement>('[data-sun]') ?? scene);
    this.sun.alt = '';
    this.falling = new Falling(front);
    document.addEventListener('visibilitychange', this.onVisibility);
    for (const type of TOUCHES) document.addEventListener(type, this.onTouched, { passive: true });
    this.apply();
  }

  private get width(): number {
    return this.state.width;
  }

  private get height(): number {
    return this.state.height;
  }

  private get set() {
    return this.width / this.height > WIDE_FROM ? WIDE : TALL;
  }

  /** How the photograph lies on the screen: it always covers all of it. */
  private get lie() {
    const { aspect, from } = this.set;
    const w = Math.max(this.width, this.height / aspect);
    const h = w * aspect;
    return { w, h, left: (this.width - w) / 2, top: (this.height - h) * from };
  }

  update(state: SkyState): void {
    this.state = state;
    this.apply();
  }

  /** Today has been scrolled this far, or another tab stands in front of the sky. */
  look(scrolled: number, onStage: boolean): void {
    if (scrolled !== this.scrolled) this.scrolledAt = performance.now();
    this.scrolled = scrolled;
    this.onStage = onStage;
    if (this.visible) this.onTouched();
    else this.stop();
  }

  private get visible(): boolean {
    return this.onStage && this.scrolled < this.height * 0.75;
  }

  private address(id: PlateId): string {
    const { letter, widths } = this.set;
    const plate = PLATES[id];
    const offered = widths.filter((width) => letter === 't' || width <= plate.widest);
    const needed = this.lie.w * (window.devicePixelRatio || 1) * 0.93;
    const width = kind === 'webp' ? (letter === 't' ? 1080 : 1600) : (offered.find((w) => w >= needed) ?? offered[offered.length - 1]!);
    return `/sky/${id}.${plate.hash}.${letter}${width}.${kind}`;
  }

  private apply(): void {
    const { state } = this;
    if (!state.frugal) void this.show(state.plates).catch(() => undefined);
    void this.showHeavens().catch(() => undefined);
    const slant = Math.min(1, state.wind / 55) * 0.42 * state.drift;
    if (state.animate) this.falling.set({ kind: state.kind, precipitation: state.precipitation, hail: state.hail, slant, bright: state.reading.ink === 'dark' }, this.width, this.height);
    else this.falling.clear();
    if (state.animate) this.start();
    else this.rest();
  }

  /** Brings up the photographs of this hour; while they stay the same, only how far the second has come up changes. */
  private async show({ a, b, mix }: PlateMix): Promise<void> {
    const second = mix > 0.02 && b !== a;
    const [urlA, urlB] = [this.address(a), second ? this.address(b) : ''];
    const key = `${urlA} ${urlB}`;
    this.wanted = key;
    if (this.pair?.key === key) {
      if (this.pair.b) this.pair.b.style.opacity = String(mix);
      return;
    }
    let pictures: [HTMLImageElement, HTMLImageElement | null];
    try {
      pictures = [await picture(urlA, true), urlB ? await picture(urlB, true) : null];
    } catch (error) {
      if (kind === 'webp' || !navigator.onLine) throw error;
      kind = 'webp';
      return this.show({ a, b, mix });
    }
    if (this.gone || this.wanted !== key) return;
    const box = element('div', styles.pair, this.plates);
    const copy = (image: HTMLImageElement) => {
      // The very picture that was just unpacked, so it is not unpacked twice; a copy only while it still hangs in the old sky.
      const own = image.isConnected ? (image.cloneNode() as HTMLImageElement) : image;
      own.removeAttribute('style');
      own.decoding = 'sync';
      box.append(own);
      return own;
    };
    const before = this.pair;
    this.pair = { key, box, a: copy(pictures[0]), b: pictures[1] ? copy(pictures[1]) : null };
    if (this.pair.b) this.pair.b.style.opacity = String(mix);
    this.scene.dataset.mirror = String(this.state.rtl);
    // The moving copy still shows the old sky: it makes way, and comes back with the new one.
    this.clouds.dataset.shown = 'false';
    this.loaded = '';
    this.strength = 0;
    this.night = '';
    requestAnimationFrame(() => requestAnimationFrame(() => (box.dataset.shown = 'true')));
    this.scene.dispatchEvent(new CustomEvent('sky:shown'));
    setTimeout(() => before?.box.remove(), 900);
    void this.showHeavens().catch(() => undefined);
    this.start();
    // The next hour's photograph comes while nobody waits for it.
    if (!second && b !== a) whenIdle(() => !this.gone && void picture(this.address(b)).catch(() => undefined));
  }

  /** The light behind any point of the screen, to hide stars behind the photograph's clouds. */
  private clearness(): Clearness {
    const w = 60;
    const { lie, pair } = this;
    const h = Math.round((w * this.height) / this.width);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx || !pair || this.state.cloudCover < 10) return () => 1;
    const k = w / this.width;
    ctx.drawImage(pair.a, lie.left * k, lie.top * k, lie.w * k, lie.h * k);
    const { data } = ctx.getImageData(0, 0, w, h);
    const light = Float32Array.from({ length: w * h }, (_, i) => data[i * 4]! * 0.3 + data[i * 4 + 1]! * 0.5 + data[i * 4 + 2]! * 0.2);
    const open = [...light].sort((x, y) => x - y)[Math.floor(light.length * 0.2)]!;
    return (x, y) => {
      const px = Math.min(w - 1, Math.max(0, Math.floor((this.state.rtl ? this.width - x : x) * k)));
      const py = Math.min(h - 1, Math.max(0, Math.floor(y * k)));
      return Math.max(0, 1 - Math.max(0, light[py * w + px]! - open - 3) / 9);
    };
  }

  /** Sun, moon and stars: drawn anew only when they have moved. */
  private async showHeavens(): Promise<void> {
    const { state } = this;
    if (state.body?.kind === 'sun' && !this.sun.src) this.sun.src = '/sky/sun.webp';
    const minute = Math.floor(state.now / 60);
    const night = [minute, state.latitude, state.longitude, state.body?.kind, this.width, this.height, this.pair?.key, state.murk].join();
    if (night === this.night) return;
    this.night = night;
    const moonUp = state.body?.kind === 'moon';
    const dark = state.sunAltitude < -5 && state.cloudCover < 93 && state.kind !== 'storm';
    if (!moonUp && !dark) {
      this.stars.width = 0;
      this.moon.width = 0;
      return;
    }
    const look = moonLook(state.now, state.latitude, state.longitude);
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const size = this.moon.offsetWidth;
    const spot = { x: this.moon.offsetLeft + size / 2, y: this.moon.offsetTop + size / 2, radius: size / 2 };
    if (moonUp) {
      const face = await picture('/sky/moon.webp');
      if (this.gone || night !== this.night) return;
      paintMoon(this.moon, face, look, Math.round(size * dpr));
    } else this.moon.width = 0;
    if (!dark || state.frugal) {
      this.stars.width = 0;
      return;
    }
    const { lie } = this;
    const facing: Camera = { azimuth: state.latitude < 0 ? 0 : Math.PI, pitch: PITCH, focal: lie.w / 2 / Math.tan((this.set.view * Math.PI) / 360), x: lie.left + lie.w / 2, y: lie.top + lie.h / 2 };
    // With the moon in the picture the camera is turned to it, so it stands among its true neighbours.
    const camera = moonUp ? aim(facing, look.azimuth, look.altitude, spot.x, spot.y) : facing;
    stars ??= fetch('/sky/stars.bin').then((answer) => (answer.ok ? answer.arrayBuffer() : Promise.reject(new Error('No stars')))).then(readStars);
    stars.catch(() => (stars = null));
    const all = await stars;
    if (this.gone || night !== this.night) return;
    const moonHeight = (look.altitude * 180) / Math.PI;
    const place = {
      camera,
      sidereal: siderealAt(state.now, state.longitude),
      latitude: (state.latitude * Math.PI) / 180,
      limit: faintest(state.sunAltitude, moonHeight, state.moonIllumination, state.murk),
      clearness: this.clearness(),
      moon: moonUp ? spot : null,
    };
    drawStars(this.stars, all, place, this.width, this.height, dpr);
    const deep = Math.min(1, Math.max(0, (-14 - state.sunAltitude) / 4)) * (1 - state.murk) * (moonHeight > 0 ? 1 - Math.min(1, state.moonIllumination * 1.6) : 1);
    if (deep > 0.1 && state.cloudCover < 60) {
      const way = await picture('/sky/milky-way.webp');
      if (!this.gone && night === this.night) drawMilkyWay(this.stars, way, place, this.width, this.height, 0.62 * deep);
    }
  }

  /* ---------- What moves ---------- */

  private get fps(): number {
    if (!this.state.animate) return 0;
    if (this.falling.active) return FALLING_FPS;
    if (this.state.kind === 'storm') return performance.now() - this.flash.at < 900 ? FLASH_FPS : CLOUDS_FPS;
    return this.state.clouds && !this.state.frugal && this.motion?.lost !== true ? CLOUDS_FPS : 0;
  }

  private start(): void {
    if (this.gone || this.frame || this.nap || document.visibilityState !== 'visible' || !this.visible || !this.fps) return;
    this.last = performance.now();
    const next = () => {
      this.frame = window.requestAnimationFrame(loop);
    };
    const loop = (time: number) => {
      this.frame = 0;
      this.nap = 0;
      const idle = time - this.lastTouched > IDLE_MS;
      const dt = Math.min(0.15, (time - this.last) / 1000);
      if (idle && this.strength === 0) {
        this.rest();
        return;
      }
      if (time - this.scrolledAt >= SCROLL_PAUSE_MS) {
        this.last = time;
        this.step(time, dt, idle);
      }
      // Sleep until just before the next frame is due, instead of waking up for every one of the screen's.
      if (!this.gone) this.nap = window.setTimeout(next, Math.max(4, 1000 / Math.max(1, this.fps) - (performance.now() - time) - 9));
    };
    next();
  }

  private stop(): void {
    window.cancelAnimationFrame(this.frame);
    window.clearTimeout(this.nap);
    this.frame = 0;
    this.nap = 0;
  }

  /** Back to the sharp photograph, with nothing in motion. */
  private rest(): void {
    this.stop();
    this.clouds.dataset.shown = 'false';
    this.strength = 0;
    this.falling.clear();
  }

  private step(time: number, dt: number, idle: boolean): void {
    const { state } = this;
    this.clock += dt;
    let flash = 0;
    if (state.kind === 'storm' && !idle) {
      if (!this.flash.next) this.flash.next = time + 2500 + Math.random() * 4000;
      if (time >= this.flash.next) {
        const x = 0.25 + Math.random() * 0.65;
        const y = 0.06 + Math.random() * 0.26;
        const bolt = Math.random() < 0.3;
        this.flash = { at: time, x, y, next: time + FLASH_EVERY[0] + Math.random() * (FLASH_EVERY[1] - FLASH_EVERY[0]), path: bolt ? boltPath(x * this.width, (y + 0.04) * this.height, this.height * 0.72) : null };
      }
      const age = (time - this.flash.at) / 1000;
      flash = age < 0.07 ? age / 0.07 : Math.max(0, Math.exp(-(age - 0.07) * 5.5) - 0.02);
    }
    if (this.falling.active) this.falling.draw(this.clock, dt);
    else if (flash > 0 || this.flash.path) this.falling.clear();
    if (this.flash.path) {
      if (flash > 0.03) this.falling.bolt(this.flash.path, Math.min(1, flash * 1.2));
      else this.flash.path = null;
    }
    this.moveClouds(dt, idle, flash);
  }

  private moveClouds(dt: number, idle: boolean, flash: number): void {
    const { state, pair } = this;
    if (state.frugal || !pair || !(state.clouds || state.kind === 'storm')) return;
    if (!this.motion) {
      try {
        this.motion = new CloudMotion(this.clouds, () => (this.clouds.dataset.shown = 'false'));
      } catch {
        // Without a graphics chip the photograph stands still.
        this.state = { ...state, clouds: false };
        return;
      }
    }
    if (this.motion.lost) return;
    const scale = Math.min(1.5, window.devicePixelRatio || 1, Math.sqrt(2_600_000 / (this.width * this.height)));
    const { lie } = this;
    if (this.loaded !== pair.key) {
      if (this.loaded === `… ${pair.key}`) return;
      this.loaded = `… ${pair.key}`;
      const width = Math.min(2560, Math.round(lie.w * scale));
      void Promise.all([this.motion.load(0, pair.a, width), pair.b ? this.motion.load(1, pair.b, width) : undefined])
        .then(() => this.pair === pair && (this.loaded = pair.key))
        .catch(() => (this.state = { ...this.state, clouds: false }));
      return;
    }
    this.motion.resize(Math.round(this.width * scale), Math.round(this.height * scale));
    this.strength = Math.min(1, Math.max(0, this.strength + (idle ? -dt : dt) / EASE_S));
    const ease = this.strength * this.strength * (3 - 2 * this.strength);
    // In one turn a breeze carries the clouds 45 points, a gale 100.
    const far = (38 + Math.min(80, state.wind) * 0.8) / lie.w;
    this.motion.draw({
      mixed: pair.b ? state.plates.mix : 0,
      // Half a turn in, the photograph stands exactly where it was taken: that is where the drift begins.
      time: this.clock + TURN_S / 2,
      strength: ease,
      wind: [(state.rtl ? -1 : 1) * far * state.drift, far * 0.05],
      horizon: this.set.horizon,
      mist: state.kind === 'fog' ? 1 : 0,
      flash: [this.flash.x, this.flash.y, flash],
      mirror: state.rtl,
      fit: [this.width / lie.w, this.height / lie.h, -lie.left / lie.w, -lie.top / lie.h],
    });
    if (this.clouds.dataset.shown !== 'true') this.clouds.dataset.shown = 'true';
  }

  destroy(): void {
    this.gone = true;
    this.stop();
    this.motion?.destroy();
    document.removeEventListener('visibilitychange', this.onVisibility);
    for (const type of TOUCHES) document.removeEventListener(type, this.onTouched);
    this.plates.parentElement?.remove();
    this.moon.remove();
    this.sun.remove();
    this.falling.clear();
  }
}
