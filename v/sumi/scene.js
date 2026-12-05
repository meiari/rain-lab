import { CanvasScene, randomRange } from "../../core/scene.js";

const PAPER = [236, 229, 213];
const INK = "26, 24, 22";

/**
 * Ink-on-paper rain: every drop is a tapered brush stroke, and the paper grain
 * and distant wash are baked once so only the ink moves.
 */
export class Scene extends CanvasScene {
  constructor(canvas) {
    super(canvas);
    this.strokes = [];
    this.dots = [];
    this.paper = document.createElement("canvas");
  }

  onResize() {
    this._paintPaper();
    const area = this.width * this.height;
    this.strokes = Array.from({ length: Math.round(area * 0.00006) + 12 }, () => this._spawn(true));
    this.dots = [];
  }

  _paintPaper() {
    // Grain is generated at half resolution and scaled up: cheaper, and the
    // softness reads as washi fibre.
    const w = Math.max(1, Math.round(this.width / 2));
    const h = Math.max(1, Math.round(this.height / 2));
    this.paper.width = w;
    this.paper.height = h;
    const ctx = this.paper.getContext("2d");

    const image = ctx.createImageData(w, h);
    const data = image.data;
    for (let i = 0; i < data.length; i += 4) {
      const grain = (Math.random() - 0.5) * 16;
      const fibre = Math.random() < 0.004 ? -28 : 0;
      data[i] = PAPER[0] + grain + fibre;
      data[i + 1] = PAPER[1] + grain + fibre;
      data[i + 2] = PAPER[2] + grain + fibre;
      data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);

    // Distant mountains, laid in as a flat wash.
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = `rgb(${INK})`;
    const baseY = h * 0.62;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-20, baseY + i * h * 0.06);
      const peaks = 3 + Math.floor(Math.random() * 3);
      for (let p = 0; p <= peaks; p++) {
        const x = (w / peaks) * p;
        const y = baseY + i * h * 0.06 - Math.random() * h * (0.18 - i * 0.04);
        ctx.quadraticCurveTo(x - w / peaks / 2, y, x, baseY + i * h * 0.06 - Math.random() * h * 0.04);
      }
      ctx.lineTo(w + 20, h);
      ctx.lineTo(-20, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _spawn(anywhere = false) {
    return {
      x: Math.random() * this.width,
      y: anywhere ? Math.random() * this.height : randomRange(-260, -40),
      length: randomRange(60, 220),
      width: randomRange(1.2, 4.2),
      bend: randomRange(-14, 14),
      speed: randomRange(280, 620),
      alpha: randomRange(0.16, 0.62),
    };
  }

  update(dt) {
    const groundY = this.height * 0.94;

    for (const stroke of this.strokes) {
      stroke.y += stroke.speed * dt;
      if (stroke.y - stroke.length > groundY) {
        if (Math.random() < 0.5) {
          this.dots.push({
            x: stroke.x + randomRange(-6, 6),
            y: groundY + randomRange(-4, this.height * 0.05),
            r: randomRange(1.5, 4),
            alpha: randomRange(0.25, 0.5),
          });
        }
        Object.assign(stroke, this._spawn());
      }
    }

    for (let i = this.dots.length - 1; i >= 0; i--) {
      const dot = this.dots[i];
      dot.r += dt * 2.5;
      dot.alpha -= dt * 0.35;
      if (dot.alpha <= 0) this.dots.splice(i, 1);
    }
  }

  draw(ctx) {
    ctx.drawImage(this.paper, 0, 0, this.width, this.height);

    for (const stroke of this.strokes) {
      ctx.fillStyle = `rgba(${INK}, ${stroke.alpha})`;
      brushStroke(ctx, stroke);
    }

    for (const dot of this.dots) {
      ctx.fillStyle = `rgba(${INK}, ${Math.max(0, dot.alpha)})`;
      ctx.beginPath();
      ctx.ellipse(dot.x, dot.y, dot.r * randomRange(0.9, 1.3), dot.r * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Wide at the head, tapering to a point at the tail — a single brush press.
function brushStroke(ctx, stroke) {
  const { x, y, width: w, length: len, bend } = stroke;
  const tipX = x + bend;
  const tipY = y - len;

  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.quadraticCurveTo(x - w / 2 + bend * 0.4, y - len * 0.55, tipX, tipY);
  ctx.quadraticCurveTo(x + w / 2 + bend * 0.4, y - len * 0.55, x + w / 2, y);
  ctx.quadraticCurveTo(x, y + w * 0.7, x - w / 2, y);
  ctx.fill();
}
