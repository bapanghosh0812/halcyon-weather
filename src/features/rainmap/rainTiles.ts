import { loadTile, readTile, type RainFrame } from '@/core/weather/radar.ts';
import { mosaic, regionKey, type Field, type Region } from './field.ts';

/** A picture without a drop of rain is remembered as a word, not as a quarter of a million zeros. */
type Tile = Uint8Array | 'dry' | 'loading' | 'failed';

const KEPT = 110;
const AT_ONCE = 6;
/** RainViewer answers 100 pictures a minute for each visitor; this stays a little below. */
const PER_MINUTE = 92;

/** Measured pictures, read into numbers. Loads what is looked at first, and never more than the service allows. */
export class RainTiles {
  private tiles = new Map<string, Tile>();
  private queue: { key: string; url: string; frame: RainFrame; again: boolean }[] = [];
  private started: number[] = [];
  private running = 0;
  private timer = 0;
  private readonly stop = new AbortController();
  private readonly onReady: () => void;

  constructor(onReady: () => void) {
    this.onReady = onReady;
  }

  close(): void {
    this.stop.abort();
    window.clearTimeout(this.timer);
    this.queue = [];
    this.tiles.clear();
  }

  private key(frame: RainFrame, z: number, x: number, y: number): string {
    return `${frame.time}/${z}/${x}/${y}`;
  }

  /** Forgets wishes that nobody is waiting for any more, such as those of a view that has moved on. */
  dropQueue(): void {
    for (const job of this.queue) this.tiles.delete(job.key);
    this.queue = [];
  }

  /** Asks for a region of a frame; `first` puts it before everything else that waits. */
  want(frame: RainFrame, region: Region, first = false): void {
    const n = 2 ** region.z;
    const jobs = [];
    for (let row = 0; row < region.rows; row++) {
      for (let col = 0; col < region.cols; col++) {
        const x = (((region.x0 + col) % n) + n) % n;
        const y = region.y0 + row;
        const key = this.key(frame, region.z, x, y);
        const waiting = first ? this.queue.findIndex((job) => job.key === key) : -1;
        if (waiting >= 0) jobs.push(...this.queue.splice(waiting, 1));
        else if (!this.tiles.has(key)) {
          this.tiles.set(key, 'loading');
          jobs.push({ key, url: frame.tile(region.z, x, y), frame, again: false });
        }
      }
    }
    if (first) this.queue.unshift(...jobs);
    else this.queue.push(...jobs);
    this.next();
  }

  /** The frame over a region as one field, once every picture of it is there. */
  field(frame: RainFrame, region: Region): Field | null {
    const n = 2 ** region.z;
    const at = (x: number, y: number) => this.tiles.get(this.key(frame, region.z, ((x % n) + n) % n, y));
    for (let row = 0; row < region.rows; row++) {
      for (let col = 0; col < region.cols; col++) {
        const tile = at(region.x0 + col, region.y0 + row);
        if (tile === undefined || tile === 'loading') return null;
      }
    }
    return mosaic(`${frame.kind}${frame.time}@${regionKey(region)}`, region, frame.size, (x, y) => {
      const tile = at(x, y);
      return typeof tile === 'object' ? tile : null;
    });
  }

  /** The code at a spot of the world square, from the pictures already here; null when they are not. */
  codeAt(frame: RainFrame, z: number, spot: { x: number; y: number }): number | null {
    const n = 2 ** z;
    const [x, y] = [(((spot.x * n) % n) + n) % n, spot.y * n];
    const tile = this.tiles.get(this.key(frame, z, Math.floor(x), Math.floor(y)));
    if (tile === 'dry') return 0;
    if (typeof tile !== 'object') return null;
    return tile[Math.floor((y % 1) * frame.size) * frame.size + Math.floor((x % 1) * frame.size)] ?? 0;
  }

  private next(): void {
    while (this.running < AT_ONCE && this.queue.length) {
      const now = Date.now();
      this.started = this.started.filter((time) => now - time < 60_000);
      if (this.started.length >= PER_MINUTE) {
        window.clearTimeout(this.timer);
        this.timer = window.setTimeout(() => this.next(), 60_100 - (now - (this.started[0] as number)));
        return;
      }
      const job = this.queue.shift()!;
      this.started.push(now);
      this.running++;
      void loadTile(job.url, this.stop.signal).then((image) => {
        if (this.stop.signal.aborted) return;
        this.running--;
        const codes = image && readTile(image, job.frame.kind);
        if (codes) this.tiles.set(job.key, codes.some((code) => code > 0) ? codes : 'dry');
        else if (job.again) this.tiles.set(job.key, 'failed');
        else this.queue.push({ ...job, again: true });
        if (this.tiles.size > KEPT) for (const key of [...this.tiles.keys()].slice(0, this.tiles.size - KEPT)) if (this.tiles.get(key) !== 'loading') this.tiles.delete(key);
        this.onReady();
        this.next();
      });
    }
  }
}
