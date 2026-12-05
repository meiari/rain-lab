import { CanvasScene, randomRange } from "../../core/scene.js";

const INK = "17, 20, 24";
const GRID = 64;

/**
 * Rain as a diagram: hairlines on paper white, a measured baseline, and a
 * running tally of what has landed.
 */
export class Scene extends CanvasScene {
  constructor(canvas) {
    super(canvas);
    this.lines = [];
    this.marks = [];
    this.landed = 0;
  }

  onResize() {
    const area = this.width * this.height;
    this.baselineY = this.height * 0.8;
    this.lines = Array.from({ length: Math.round(area * 0.00009) + 20 }, () => this._spawn(true));
    this.marks = [];
  }

  _spawn(anywhere = false) {
    return {
      x: Math.round(Math.random() * this.width),
      y: anywhere ? Math.random() * this.baselineY : randomRange(-200, -20),
      length: randomRange(30, 130),
      speed: randomRange(240, 560),
      alpha: randomRange(0.1, 0.5),
    };
  }

  update(dt) {
    for (const line of this.lines) {
      line.y += line.speed * dt;
      if (line.y - line.length > this.baselineY) {
        this.marks.push({ x: line.x, radius: 0, alpha: 0.5 });
        this.landed += 1;
        Object.assign(line, this._spawn());
      }
    }

    for (let i = this.marks.length - 1; i >= 0; i--) {
      const mark = this.marks[i];
      mark.radius += dt * 26;
      mark.alpha -= dt * 0.55;
      if (mark.alpha <= 0) this.marks.splice(i, 1);
    }
  }

  draw(ctx) {
    const { width, height } = this;

    ctx.fillStyle = "#f7f7f5";
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = `rgba(${INK}, 0.05)`;
    ctx.lineWidth = 1;
    for (let x = GRID; x < width; x += GRID) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
      ctx.stroke();
    }
    for (let y = GRID; y < height; y += GRID) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
      ctx.stroke();
    }

    ctx.lineCap = "butt";
    for (const line of this.lines) {
      ctx.strokeStyle = `rgba(${INK}, ${line.alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(line.x + 0.5, Math.min(line.y, this.baselineY));
      ctx.lineTo(line.x + 0.5, Math.max(0, line.y - line.length));
      ctx.stroke();
    }

    ctx.strokeStyle = `rgba(${INK}, 0.7)`;
    ctx.beginPath();
    ctx.moveTo(0, this.baselineY + 0.5);
    ctx.lineTo(width, this.baselineY + 0.5);
    ctx.stroke();

    ctx.strokeStyle = `rgba(${INK}, 0.35)`;
    for (let x = 0; x < width; x += GRID / 4) {
      const long = x % GRID === 0;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, this.baselineY);
      ctx.lineTo(x + 0.5, this.baselineY + (long ? 9 : 4));
      ctx.stroke();
    }

    for (const mark of this.marks) {
      ctx.strokeStyle = `rgba(${INK}, ${Math.max(0, mark.alpha)})`;
      ctx.beginPath();
      ctx.moveTo(mark.x - mark.radius, this.baselineY);
      ctx.lineTo(mark.x + mark.radius, this.baselineY);
      ctx.stroke();
    }

    ctx.fillStyle = `rgba(${INK}, 0.55)`;
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`drops ${String(this.landed).padStart(6, "0")}`, 16, this.baselineY + 26);
    ctx.fillText(`active ${this.lines.length}`, 16, this.baselineY + 42);
  }
}
