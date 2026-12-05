const MAX_CATCHUP_STEPS = 4;

/**
 * Canvas host shared by every version's renderer. Subclasses implement
 * update(dt) / draw(ctx) and optionally onResize().
 *
 * Sizing follows the canvas element (not the window) so the same renderer can
 * run fullscreen on a version page and inside a small gallery card.
 */
export class CanvasScene {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.contextType = options.contextType ?? "2d";
    this.ctx = canvas.getContext(this.contextType, options.contextAttributes);
    this.maxDpr = options.maxDpr ?? 2;
    this.frameRate = options.frameRate ?? 0; // 0 = free running
    this.width = 0;
    this.height = 0;
    this.time = 0;
    this.running = false;

    this._accumulator = 0;
    this._raf = null;
    this._tick = this._tick.bind(this);
    this._observer = new ResizeObserver(() => this.resize());
    this._observer.observe(canvas);
  }

  get dpr() {
    return Math.min(this.maxDpr, window.devicePixelRatio || 1);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const pixelWidth = Math.round(width * this.dpr);
    if (width === this.width && height === this.height && this.canvas.width === pixelWidth) {
      return;
    }

    this.width = width;
    this.height = height;
    this.canvas.width = pixelWidth;
    this.canvas.height = Math.round(height * this.dpr);
    if (this.contextType === "2d") this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.onResize();
  }

  start() {
    if (this.running) return;
    this.resize();
    if (!this.width) return;
    this.running = true;
    this._last = performance.now();
    this._raf = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
  }

  dispose() {
    this.stop();
    this._observer.disconnect();
  }

  _tick(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this._last) / 1000);
    this._last = now;

    if (this.frameRate > 0) {
      // Stepped playback — the choppy cadence is part of the look.
      const step = 1 / this.frameRate;
      this._accumulator += dt;
      let steps = 0;
      while (this._accumulator >= step && steps < MAX_CATCHUP_STEPS) {
        this._accumulator -= step;
        this.time += step;
        this.update(step);
        steps++;
      }
      if (steps > 0) this.draw(this.ctx);
    } else {
      this.time += dt;
      this.update(dt);
      this.draw(this.ctx);
    }

    this._raf = requestAnimationFrame(this._tick);
  }

  onResize() {}
  update() {}
  draw() {}
}

export function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

export function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}
