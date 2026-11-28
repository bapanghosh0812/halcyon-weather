import type { ConditionKind } from '@/core/weather/codes.ts';

export interface SkyScene {
  kind: ConditionKind;
  /** 0–1 star visibility */
  stars: number;
  /** 0–1 cloud cover */
  cloud: number;
  /** km/h, drives rain slant and cloud drift */
  wind: number;
  /** mm/h, drives rain density */
  precipitation: number;
  night: boolean;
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
  len: number;
  speed: number;
  alpha: number;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  speed: number;
  sway: number;
  phase: number;
}

interface Puff {
  x: number;
  y: number;
  rx: number;
  ry: number;
  speed: number;
  alpha: number;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

/**
 * A small, allocation-free canvas renderer for atmospheric particles.
 * It owns its animation loop and pauses itself when the tab is hidden.
 */
export class SkyRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private scene: SkyScene;
  private animate: boolean;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private frame = 0;
  private last = 0;
  private stars: Star[] = [];
  private drops: Drop[] = [];
  private flakes: Flake[] = [];
  private puffs: Puff[] = [];
  private flash = 0;
  private nextFlash = 0;
  private readonly onVisibility = () => {
    if (document.visibilityState === 'visible') this.start();
    else this.stop();
  };

  constructor(canvas: HTMLCanvasElement, scene: SkyScene, animate: boolean) {
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.canvas = canvas;
    this.ctx = ctx;
    this.scene = scene;
    this.animate = animate;
    document.addEventListener('visibilitychange', this.onVisibility);
    this.resize();
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.width = Math.max(1, Math.round(rect.width));
    this.height = Math.max(1, Math.round(rect.height));
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.populate();
    if (!this.animate) this.draw(0);
  }

  update(scene: SkyScene, animate: boolean): void {
    const changed =
      scene.kind !== this.scene.kind ||
      scene.day !== this.scene.day ||
      Math.abs(scene.stars - this.scene.stars) > 0.08 ||
      Math.abs(scene.cloud - this.scene.cloud) > 0.1 ||
      Math.abs(scene.precipitation - this.scene.precipitation) > 0.5;
    this.scene = scene;
    this.animate = animate;
    if (changed) this.populate();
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
    const drizzle = scene.kind === 'drizzle';
    this.drops = Array.from({ length: dropCount }, () => ({
      x: rand(-40, w + 40),
      y: rand(-h, h),
      len: drizzle ? rand(5, 9) : rand(13, 24),
      speed: drizzle ? rand(320, 480) : rand(850, 1300),
      alpha: drizzle ? rand(0.18, 0.32) : rand(0.16, 0.38),
    }));

    const snowCount = scene.kind === 'snow' ? Math.round(110 * Math.min(1.5, area)) : scene.kind === 'sleet' ? 30 : 0;
    this.flakes = Array.from({ length: snowCount }, () => ({
      x: rand(0, w),
      y: rand(-h, h),
      r: rand(0.9, 2.8),
      speed: rand(28, 70),
      sway: rand(8, 26),
      phase: rand(0, Math.PI * 2),
    }));

    const puffCount = Math.round(scene.cloud * 6);
    this.puffs = Array.from({ length: puffCount }, (_, i) => ({
      x: rand(-w * 0.3, w),
      y: rand(h * 0.04, h * 0.42) + i * 8,
      rx: rand(w * 0.35, w * 0.7),
      ry: rand(40, 90),
      speed: rand(3, 9),
      alpha: (scene.day ? rand(0.18, 0.32) : scene.night ? rand(0.035, 0.07) : rand(0.05, 0.11)) * (scene.kind === 'storm' ? 0.6 : 1),
    }));

    this.nextFlash = performance.now() + rand(2500, 7000);
  }

  start(): void {
    if (!this.animate || this.frame || document.visibilityState !== 'visible') return;
    this.last = performance.now();
    const loop = (time: number) => {
      const dt = Math.min(0.05, (time - this.last) / 1000);
      this.last = time;
      this.step(dt, time);
      this.draw(time);
      this.frame = window.requestAnimationFrame(loop);
    };
    this.frame = window.requestAnimationFrame(loop);
  }

  stop(): void {
    if (this.frame) window.cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  destroy(): void {
    this.stop();
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  private step(dt: number, time: number): void {
    const { width: w, height: h, scene } = this;
    const slant = Math.max(-1, Math.min(1, scene.wind / 45)) * 0.32;

    for (const d of this.drops) {
      d.y += d.speed * dt;
      d.x += d.speed * slant * dt;
      if (d.y > h + 30) {
        d.y = rand(-80, -10);
        d.x = rand(-60, w + 20);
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
    for (const p of this.puffs) {
      p.x += (p.speed + scene.wind * 0.12) * dt;
      if (p.x - p.rx > w) p.x = -p.rx;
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

    for (const p of this.puffs) {
      const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.rx);
      const tint = scene.night && !scene.day ? '196, 206, 235' : '255, 255, 255';
      gradient.addColorStop(0, `rgba(${tint}, ${p.alpha})`);
      gradient.addColorStop(1, `rgba(${tint}, 0)`);
      ctx.globalAlpha = 1;
      ctx.fillStyle = gradient;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(1, p.ry / p.rx);
      ctx.translate(-p.x, -p.y);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (this.drops.length) {
      const slant = Math.max(-1, Math.min(1, scene.wind / 45)) * 0.32;
      ctx.strokeStyle = scene.day ? 'rgb(62, 104, 168)' : 'rgb(200, 222, 255)';
      ctx.lineWidth = scene.kind === 'drizzle' ? 1 : 1.15;
      ctx.lineCap = 'round';
      for (const d of this.drops) {
        ctx.globalAlpha = d.alpha;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.len * slant, d.y - d.len);
        ctx.stroke();
      }
    }

    if (this.flakes.length) {
      ctx.fillStyle = scene.day ? 'rgb(140, 160, 192)' : '#ffffff';
      for (const f of this.flakes) {
        ctx.globalAlpha = 0.55 + f.r * 0.12;
        ctx.beginPath();
        ctx.arc(f.x + Math.sin(f.phase) * f.sway * 0.3, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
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
