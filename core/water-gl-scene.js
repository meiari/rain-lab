import { WaterScene } from "./water-scene.js";
import { WaterFallback } from "./water-fallback.js";
import { WaterGL } from "./water-gl.js";

/**
 * Top-down water rendered by solving the surface rather than drawing it.
 *
 * The rain model (impacts, spray arcing on a height axis, lightning) comes
 * from WaterScene; each impact is injected into a GPU height field, and the
 * shading pass refracts the plate underneath and reflects the environment
 * above. Subclasses only supply those two pictures plus an optional mask
 * saying where water exists.
 */
export class WaterGLScene extends WaterScene {
  constructor(canvas, config = {}) {
    super(canvas, {
      ...config,
      // The surface is soft imagery; a device-pixel-dense buffer quadruples
      // the shading cost for no visible gain.
      maxDpr: config.maxDpr ?? 1,
      frameRate: 60,
      contextType: "webgl2",
      contextAttributes: { alpha: false, antialias: false, premultipliedAlpha: false },
      useRings: false,
      crownStyle: "none",
    });

    this.glConfig = config.gl ?? {};
    this.dropRadius = config.dropRadius ?? 0.006;
    this.dropStrength = config.dropStrength ?? 0.5;
    this.splashStrength = config.splashStrength ?? 0.12;
    this.flashColor = config.flashColor ?? [0.22, 0.27, 0.34];
    this.backgroundScale = config.backgroundScale ?? 0.5;
    this.backgroundMax = config.backgroundMax ?? 720;

    this.water = null;
    this.fallback = null;
    try { this.water = this.ctx ? new WaterGL(this.ctx, this.glConfig) : null; }
    catch (error) { this.rendererError = error.message; }
    if (!this.water) this.enableFallback();
    this._onContextLost = event => { event.preventDefault(); this.enableFallback(); };
    canvas.addEventListener("webglcontextlost", this._onContextLost);
    this.background = document.createElement("canvas");
    this.environment = document.createElement("canvas");
    this.maskCanvas = document.createElement("canvas");
  }

  enableFallback() {
    if (this.fallback) return;
    this.water = null;
    this.fallback = new WaterFallback(this.canvas);
    this.canvas.dataset.renderer = "canvas2d-fallback";
    this.canvas.dispatchEvent(new Event("rainrendererchange"));
    if (this.background?.width) this.fallback.setPlates(this.background, this.environment, this._maskUsed ? this.maskCanvas : null);
  }

  static get isSupported() {
    return WaterGL.isSupported();
  }

  onWaterResize() {
    const pixelWidth = this.canvas.width;
    const pixelHeight = this.canvas.height;

    if (this.water) this.water.pixelRatio = this.dpr;
    try { this.water?.resizeSim(pixelWidth, pixelHeight); }
    catch (error) { this.rendererError = error.message; this.water.dispose(); this.enableFallback(); }

    // The plate is only ever seen through refraction, so half resolution is
    // indistinguishable and generating it costs a quarter as much.
    paint(
      this.background,
      pixelWidth * Math.min(this.backgroundScale, this.backgroundMax / Math.max(pixelWidth, pixelHeight)),
      pixelHeight * Math.min(this.backgroundScale, this.backgroundMax / Math.max(pixelWidth, pixelHeight)),
      (ctx, w, h) => this.paintBackground(ctx, w, h)
    );
    this.water?.setBackground(this.background);

    const envSize = 512;
    paint(this.environment, envSize, envSize, (ctx, w, h) => this.paintEnvironment(ctx, w, h));
    this.water?.setEnvironment(this.environment);

    this.refreshMask();
  }

  refreshMask() {
    const pixelWidth = this.canvas.width, pixelHeight = this.canvas.height;
    const used = paint(this.maskCanvas, pixelWidth, pixelHeight, (ctx, w, h) =>
      { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, w, h); return this.paintMask(ctx, w, h); }
    );
    this._maskUsed = used;
    this.water?.setMask(used ? this.maskCanvas : null);
    this.fallback?.setPlates(this.background, this.environment, used ? this.maskCanvas : null);
  }

  /** Repaint and re-upload the reflected environment (clouds drifting, etc). */
  refreshEnvironment() {
    if (!this.water) return;
    const size = this.environment.width;
    paint(this.environment, size, size, (ctx, w, h) => this.paintEnvironment(ctx, w, h));
    this.water?.setEnvironment(this.environment);
  }

  refreshBackground() {
    if (!this.width || !this.height) return;
    paint(
      this.background,
      this.canvas.width * Math.min(this.backgroundScale, this.backgroundMax / Math.max(this.canvas.width, this.canvas.height)),
      this.canvas.height * Math.min(this.backgroundScale, this.backgroundMax / Math.max(this.canvas.width, this.canvas.height)),
      (ctx, w, h) => this.paintBackground(ctx, w, h)
    );
    this.water?.setBackground(this.background);
  }

  onImpact(x, y, strength) {
    if (this.fallback) this.fallback.impact(x, y, strength);
    if (!this.water) return;
    this.water.drop(
      x / this.width,
      y / this.height,
      this.dropRadius * (0.7 + strength * 0.5),
      -this.dropStrength * strength
    );
  }

  onSplashLanding(x, y) {
    if (!this.water) return;
    this.water.drop(x / this.width, y / this.height, this.dropRadius * 0.6, -this.splashStrength);
  }

  update(dt) {
    super.update(dt);
    // Integrate per fixed update, not per presentation frame (30/60/120 Hz).
    if (this.water) { this.water.time = this.time; this.water.step(); }
  }

  draw() {
    if (this.fallback) {
      this.fallback.render(this, Math.min(.05, this.time - (this._fallbackTime ?? this.time)));
      this._fallbackTime = this.time; return;
    }
    if (!this.water) return;
    this.water.flash = [
      this.flash * this.flashColor[0],
      this.flash * this.flashColor[1],
      this.flash * this.flashColor[2],
    ];
    this.water.render(this.canvas.width, this.canvas.height, this.droplets);
  }

  dispose() {
    this.canvas.removeEventListener("webglcontextlost", this._onContextLost);
    this.fallback?.dispose();
    super.dispose();
    if (this.water) this.water.dispose();
  }

  // Subclass contract ------------------------------------------------------

  /** What lies under the water: the sea bed, the road, the tiles. */
  paintBackground() {}

  /** What the surface reflects — usually sky. Painted into a square. */
  paintEnvironment() {}

  /** White where there is water. Return false for "water everywhere". */
  paintMask() {
    return false;
  }
}

function paint(canvas, width, height, painter) {
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  return painter(ctx, canvas.width, canvas.height) !== false;
}

