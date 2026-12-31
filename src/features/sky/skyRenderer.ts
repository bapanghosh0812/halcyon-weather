import type { ConditionKind } from '@/core/weather/codes.ts';
import { CLOUD_H, CLOUD_W, cloudField, paintClouds, type CloudLook } from './clouds.ts';

export interface SkyScene {
  kind: ConditionKind;
  /** 0–1 star visibility */
  stars: number;
  /** The clouds to paint, or null for a sky without any. */
  clouds: CloudLook | null;
  /** km/h, drives rain slant and cloud drift */
  wind: number;
  /** Where the wind blows on screen: −1 to the left (east), 1 to the right (west). */
  drift: number;
  /** mm/h, drives rain density */
  precipitation: number;
  /** Light (Day) theme: particles are drawn in darker tones. */
  day: boolean;
}

interface Star {
  x: number;
  y: number;
  r: number;
  base: number;
  speed: number;
  phase: number;
}

interface Drop {
  x: number;
  y: number;
  /** 0 far away, 1 close: how long, fast, thick and bright it is. */
  depth: number;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  speed: number;
  sway: number;
  phase: number;
}

const TOUCHES = ['pointerdown', 'pointermove', 'keydown'] as const;

const rand = (min: number, max: number) => min + Math.random() * (max - min);

/** Falling rain and snow need this many frames a second to look smooth; drifting clouds and twinkling stars far fewer. */
const FALLING_FPS = 30;
const DRIFTING_FPS = 12;
/** Nobody watches the sky for ever: without a touch, a scroll or a key for this long it holds still. */
const IDLE_MS = 40_000;
/** While a finger scrolls, the phone's time belongs to the scrolling. */
const SCROLL_PAUSE_MS = 140;
/** Drops are drawn in this many depths, each in one stroke. */
const DEPTHS = 3;

/** Work that can wait until the browser has nothing better to do; it is told whether there is still time left. */
const whenIdle = (work: (hasTime: () => boolean) => void) => {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback((idle) => work(() => idle.timeRemaining() > 6), { timeout: 1500 });
  else setTimeout(() => work(() => false), 60);
};

/** The shape of the clouds is worked out once; other weather only cuts and colours it differently. */
let field: Float32Array | null = null;
let fieldWork: Generator<void, Float32Array> | null = null;

/** Works on the shape a little at a time between other things, then calls back. */
function withField(done: (field: Float32Array) => void): void {
  whenIdle((hasTime) => {
    fieldWork ??= cloudField();
    while (!field) {
      const step = fieldWork.next();
      if (step.done) field = step.value;
      else if (!hasTime()) break;
    }
    if (field) done(field);
    else withField(done);
  });
}

/**
 * A small, allocation-free canvas renderer for atmospheric particles.
 * It owns its animation loop and is careful with the battery: every frame
 * makes the phone blend the whole screen again, so it draws no more of them
 * than the scene needs, none for a scene where nothing moves, and pauses when
 * the app is hidden, left alone or being scrolled.
 */
export class SkyRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly clouds: HTMLCanvasElement;
  private cloudKey = '';
  private cloudWidth = 1;
  private cloudAt = 0;
  private scene: SkyScene;
  private animate: boolean;
  private width = 0;
  private height = 0;
  private dpr = 1;
  /** The frame or the pause before it that is under way; both 0 while the sky holds still. */
  private frame = 0;
  private nap = 0;
  private last = 0;
  private stars: Star[] = [];
  private drops: Drop[] = [];
  private flakes: Flake[] = [];
  private flash = 0;
  private drawn = true;
  private nextFlash = 0;
  private lastTouched = performance.now();
  private scrolledAt = 0;
  private readonly onVisibility = () => {
    if (document.visibilityState === 'visible') this.onTouched();
    else this.stop();
  };
  private readonly onTouched = () => {
    this.lastTouched = performance.now();
    this.start();
  };
  private readonly onScroll = () => {
    this.scrolledAt = performance.now();
    this.onTouched();
  };

  constructor(canvas: HTMLCanvasElement, clouds: HTMLCanvasElement, scene: SkyScene, animate: boolean) {
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.canvas = canvas;
    this.ctx = ctx;
    this.clouds = clouds;
    this.scene = scene;
    this.animate = animate;
    document.addEventListener('visibilitychange', this.onVisibility);
    // `capture`: the screens scroll inside their own boxes, and scroll events do not bubble.
    document.addEventListener('scroll', this.onScroll, { passive: true, capture: true });
    for (const type of TOUCHES) document.addEventListener(type, this.onTouched, { passive: true });
    this.resize();
    this.paintClouds();
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.width = Math.max(1, Math.round(rect.width));
    this.height = Math.max(1, Math.round(rect.height));
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.cloudWidth = Math.max(1, this.clouds.offsetWidth / 2);
    this.populate();
    if (!this.animate) this.draw(0);
  }

  update(scene: SkyScene, animate: boolean): void {
    const changed =
      scene.kind !== this.scene.kind ||
      scene.day !== this.scene.day ||
      Math.abs(scene.stars - this.scene.stars) > 0.08 ||
      Math.abs(scene.precipitation - this.scene.precipitation) > 0.5;
    this.scene = scene;
    this.animate = animate;
    this.paintClouds();
    if (changed) {
      this.populate();
      this.draw(performance.now());
    }
    if (animate) this.start();
    else {
      this.stop();
      this.draw(0);
    }
  }

  private populate(): void {
    const { width: w, height: h, scene } = this;
    const area = (w * h) / (390 * 844);

    const starCount = Math.round(170 * scene.stars * Math.min(1.6, area));
    this.stars = Array.from({ length: starCount }, () => ({
      x: rand(0, w),
      y: h * 0.74 * Math.random() ** 1.35,
      r: Math.random() < 0.08 ? rand(1, 1.6) : rand(0.35, 0.95),
      base: rand(0.35, 0.95),
      speed: rand(0.4, 1.6),
      phase: rand(0, Math.PI * 2),
    }));

    const wet = scene.kind === 'rain' || scene.kind === 'heavy-rain' || scene.kind === 'storm' || scene.kind === 'drizzle' || scene.kind === 'sleet';
    const dropCount = !wet
      ? 0
      : scene.kind === 'drizzle'
        ? 55
        : Math.round(Math.min(280, 70 + scene.precipitation * 45) * Math.min(1.5, area));
    this.drops = Array.from({ length: dropCount }, () => ({ x: rand(-40, w + 40), y: rand(-h, h), depth: Math.random() }));

    const snowCount = scene.kind === 'snow' ? Math.round(110 * Math.min(1.5, area)) : scene.kind === 'sleet' ? 30 : 0;
    this.flakes = Array.from({ length: snowCount }, () => ({
      x: rand(0, w),
      y: rand(-h, h),
      r: rand(0.9, 2.8),
      speed: rand(28, 70),
      sway: rand(8, 26),
      phase: rand(0, Math.PI * 2),
    }));

    this.nextFlash = performance.now() + rand(2500, 7000);
  }

  /** Paints the clouds once, off the critical path, whenever the sky they belong to has changed. */
  private paintClouds(): void {
    const look = this.scene.clouds;
    const key = look ? JSON.stringify([look.cover.toFixed(1), look.lit.map((c) => c >> 4), look.shade.map((c) => c >> 4), look.litAlpha]) : '';
    if (key === this.cloudKey) return;
    this.cloudKey = key;
    this.clouds.dataset.shown = 'false';
    if (!look) return;
    withField((shape) => {
      const ctx = this.clouds.getContext('2d');
      if (!ctx || key !== this.cloudKey) return;
      const picture = ctx.createImageData(CLOUD_W, CLOUD_H);
      paintClouds(shape, look, picture.data);
      this.clouds.width = CLOUD_W * 2;
      this.clouds.height = CLOUD_H;
      ctx.putImageData(picture, 0, 0);
      ctx.putImageData(picture, CLOUD_W, 0);
      this.cloudWidth = Math.max(1, this.clouds.offsetWidth / 2);
      this.clouds.dataset.shown = 'true';
      this.start();
    });
  }

  /** The slant of the rain, from the wind and the way it blows. */
  private get slant(): number {
    return Math.min(1, this.scene.wind / 45) * 0.32 * this.scene.drift;
  }

  /** Frames a second this scene is worth; 0 when nothing in it moves. */
  private get fps(): number {
    if (this.drops.length || this.flakes.length || this.scene.kind === 'storm') return FALLING_FPS;
    return this.stars.length || this.scene.clouds ? DRIFTING_FPS : 0;
  }

  start(): void {
    if (!this.animate || this.frame || this.nap || document.visibilityState !== 'visible') return;
    if (!this.fps) {
      this.draw(0);
      return;
    }
    this.last = performance.now();
    const next = () => {
      this.frame = window.requestAnimationFrame(loop);
    };
    const loop = (time: number) => {
      this.frame = 0;
      this.nap = 0;
      if (time - this.lastTouched > IDLE_MS && this.flash === 0) return;
      // Sleep until just before the next frame is due, instead of waking up for every one of the screen's.
      this.nap = window.setTimeout(next, Math.max(0, 1000 / Math.max(1, this.fps) - 14));
      if (time - this.scrolledAt < SCROLL_PAUSE_MS) return;
      const dt = Math.min(0.12, (time - this.last) / 1000);
      this.last = time;
      this.step(dt, time);
      this.draw(time);
    };
    next();
  }

  stop(): void {
    window.cancelAnimationFrame(this.frame);
    window.clearTimeout(this.nap);
    this.frame = 0;
    this.nap = 0;
  }

  destroy(): void {
    this.stop();
    document.removeEventListener('visibilitychange', this.onVisibility);
    document.removeEventListener('scroll', this.onScroll, { capture: true });
    for (const type of TOUCHES) document.removeEventListener(type, this.onTouched);
  }

  private step(dt: number, time: number): void {
    const { width: w, height: h, scene } = this;
    const slant = this.slant;
    const fall = scene.kind === 'drizzle' ? 300 : 760;

    for (const d of this.drops) {
      const speed = fall * (1 + d.depth * 0.8);
      d.y += speed * dt;
      d.x += speed * slant * dt;
      if (d.y > h + 30) {
        d.y = rand(-80, -10);
        d.x = rand(-60, w + 60);
      }
    }
    for (const f of this.flakes) {
      f.y += f.speed * dt;
      f.phase += dt * 0.9;
      if (f.y > h + 10) {
        f.y = -10;
        f.x = rand(0, w);
      }
    }
    if (scene.clouds) {
      this.cloudAt += (2.2 + scene.wind * 0.13) * scene.drift * dt;
      const at = ((this.cloudAt % this.cloudWidth) + this.cloudWidth) % this.cloudWidth;
      this.clouds.style.transform = `translate3d(${(at - this.cloudWidth).toFixed(2)}px, 0, 0)`;
    }

    if (scene.kind === 'storm') {
      if (time >= this.nextFlash) {
        this.flash = 1;
        this.nextFlash = time + rand(5500, 13000);
      }
      this.flash = Math.max(0, this.flash - dt * 3.2);
    } else {
      this.flash = 0;
    }
  }

  private draw(time: number): void {
    const { ctx, width: w, height: h, scene } = this;
    // Clouds alone are their own layer: this canvas stays empty and is not touched.
    const anything = this.stars.length + this.drops.length + this.flakes.length + this.flash > 0;
    if (!anything && !this.drawn) return;
    this.drawn = anything;
    ctx.clearRect(0, 0, w, h);

    if (this.stars.length) {
      ctx.fillStyle = '#ffffff';
      const t = time / 1000;
      for (const s of this.stars) {
        const twinkle = this.animate ? 0.65 + 0.35 * Math.sin(t * s.speed + s.phase) : 0.85;
        ctx.globalAlpha = s.base * twinkle * scene.stars;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (this.drops.length) {
      const slant = this.slant;
      const drizzle = scene.kind === 'drizzle';
      ctx.strokeStyle = scene.day ? 'rgb(62, 104, 168)' : 'rgb(200, 222, 255)';
      ctx.lineCap = 'round';
      for (let depth = 0; depth < DEPTHS; depth++) {
        const near = depth / (DEPTHS - 1);
        const len = drizzle ? 4 + near * 6 : 9 + near * 17;
        ctx.lineWidth = (drizzle ? 0.7 : 0.8) + near * 0.7;
        ctx.globalAlpha = (scene.day ? 0.2 : 0.15) + near * 0.2;
        ctx.beginPath();
        for (const d of this.drops) {
          if (Math.min(DEPTHS - 1, Math.floor(d.depth * DEPTHS)) !== depth) continue;
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - len * slant, d.y - len);
        }
        ctx.stroke();
      }
    }

    if (this.flakes.length) {
      ctx.fillStyle = scene.day ? 'rgb(140, 160, 192)' : '#ffffff';
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      for (const f of this.flakes) {
        const x = f.x + Math.sin(f.phase) * f.sway * 0.3;
        ctx.moveTo(x + f.r, f.y);
        ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    if (this.flash > 0) {
      const pulse = this.flash > 0.6 ? this.flash : this.flash * (0.5 + 0.5 * Math.sin(this.flash * 40));
      ctx.globalAlpha = Math.max(0, pulse) * (scene.day ? 0.45 : 0.32);
      ctx.fillStyle = scene.day ? '#ffffff' : '#e9eeff';
      ctx.fillRect(0, 0, w, h);
    }

    ctx.globalAlpha = 1;
  }
}
