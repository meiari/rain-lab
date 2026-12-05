import { CanvasScene, randomRange } from "../../core/scene.js";

const PIXEL = 5; // CSS pixels per virtual pixel
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const SKY_RAMP = ["#0d1b33", "#16294a", "#1f3b63", "#2b5278"];
const RAIN_RAMP = ["#3f6f9e", "#69a8cc", "#a9e2f2"];
const GROUND = "#0a1526";
const GROUND_HI = "#16304d";

// Everything is drawn into a low-resolution buffer and blitted up with
// smoothing off, so the pixel grid is real rather than a filter.
export class Scene extends CanvasScene {
  constructor(canvas) {
    super(canvas, { frameRate: 10 });
    this.buffer = document.createElement("canvas");
    this.bufferCtx = this.buffer.getContext("2d");
    this.sky = document.createElement("canvas");
    this.drops = [];
    this.splashes = [];
  }

  onResize() {
    this.cols = Math.max(32, Math.ceil(this.width / PIXEL));
    this.rows = Math.max(24, Math.ceil(this.height / PIXEL));
    this.buffer.width = this.cols;
    this.buffer.height = this.rows;
    this.bufferCtx.imageSmoothingEnabled = false;
    this.groundRow = Math.floor(this.rows * 0.82);

    this._paintSky();

    const count = Math.round(this.cols * this.rows * 0.0075);
    this.drops = Array.from({ length: count }, () => this._spawn(true));
    this.splashes = [];
  }

  _paintSky() {
    this.sky.width = this.cols;
    this.sky.height = this.rows;
    const ctx = this.sky.getContext("2d");
    const image = ctx.createImageData(this.cols, this.rows);
    const data = image.data;

    for (let y = 0; y < this.rows; y++) {
      const t = y / Math.max(1, this.groundRow);
      for (let x = 0; x < this.cols; x++) {
        let color;
        if (y >= this.groundRow) {
          color = (x + y) % 7 === 0 ? GROUND_HI : GROUND;
        } else {
          // Ordered dithering between two ramp steps.
          const scaled = t * (SKY_RAMP.length - 1);
          const low = Math.floor(scaled);
          const frac = scaled - low;
          const threshold = (BAYER[y % 4][x % 4] + 0.5) / 16;
          const index = Math.min(SKY_RAMP.length - 1, low + (frac > threshold ? 1 : 0));
          color = SKY_RAMP[index];
        }
        const offset = (y * this.cols + x) * 4;
        data[offset] = parseInt(color.slice(1, 3), 16);
        data[offset + 1] = parseInt(color.slice(3, 5), 16);
        data[offset + 2] = parseInt(color.slice(5, 7), 16);
        data[offset + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  _spawn(anywhere = false) {
    const depth = Math.floor(Math.random() * RAIN_RAMP.length);
    return {
      x: Math.floor(Math.random() * this.cols),
      y: anywhere ? Math.random() * this.groundRow : -randomRange(2, 20),
      length: 2 + depth * 2,
      speed: 26 + depth * 22,
      color: RAIN_RAMP[depth],
      drift: depth === 2 ? 1 : 0,
    };
  }

  update(dt) {
    for (const drop of this.drops) {
      drop.y += drop.speed * dt;
      drop.x += drop.drift * 0.6;
      if (drop.x > this.cols) drop.x = 0;
      if (drop.y > this.groundRow) {
        if (Math.random() < 0.4) {
          this.splashes.push({ x: Math.round(drop.x), y: this.groundRow, frame: 0, color: drop.color });
        }
        Object.assign(drop, this._spawn());
      }
    }

    for (let i = this.splashes.length - 1; i >= 0; i--) {
      this.splashes[i].frame += 1;
      if (this.splashes[i].frame > 2) this.splashes.splice(i, 1);
    }
  }

  draw(ctx) {
    const buffer = this.bufferCtx;
    buffer.drawImage(this.sky, 0, 0);

    for (const drop of this.drops) {
      buffer.fillStyle = drop.color;
      buffer.fillRect(Math.round(drop.x), Math.round(drop.y), 1, drop.length);
    }

    for (const splash of this.splashes) {
      buffer.fillStyle = splash.color;
      if (splash.frame === 0) {
        buffer.fillRect(splash.x, splash.y - 1, 1, 1);
      } else {
        const spread = splash.frame;
        buffer.fillRect(splash.x - spread, splash.y - 1, 1, 1);
        buffer.fillRect(splash.x + spread, splash.y - 1, 1, 1);
      }
    }

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.drawImage(this.buffer, 0, 0, this.cols, this.rows, 0, 0, this.cols * PIXEL, this.rows * PIXEL);
  }
}
