import { CanvasScene, randomRange, pick } from "../../core/scene.js";

const TAU = Math.PI * 2;
const BOKEH_COLORS = [
  "rgba(255, 186, 110, 0.85)",
  "rgba(255, 138, 92, 0.7)",
  "rgba(120, 190, 255, 0.55)",
  "rgba(255, 233, 180, 0.8)",
  "rgba(160, 255, 220, 0.4)",
];

/**
 * Seen from indoors: the street is thrown out of focus by downscaling it, and
 * every droplet on the glass re-samples that plate flipped, the way a real
 * water lens inverts what is behind it.
 */
export class Scene extends CanvasScene {
  constructor(canvas) {
    super(canvas);
    this.beads = [];
    this.trail = [];
    this.runners = [];
    this.streaks = [];
    this.spawnTimer = 0;

    this.plate = document.createElement("canvas");
    this.lens = document.createElement("canvas");
    this.blur = document.createElement("canvas");
  }

  onResize() {
    this._paintPlate();

    const area = this.width * this.height;
    this.beads = Array.from({ length: Math.round(area * 0.00012) }, () => this._bead());
    this.runners = [];
    this.trail = [];
    this.streaks = Array.from({ length: 30 }, () => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      length: randomRange(20, 60),
      speed: randomRange(300, 600),
    }));
  }

  _paintPlate() {
    const { width, height } = this;
    this.plate.width = width;
    this.plate.height = height;
    const ctx = this.plate.getContext("2d");

    const night = ctx.createLinearGradient(0, 0, 0, height);
    night.addColorStop(0, "#0a0c12");
    night.addColorStop(0.55, "#161018");
    night.addColorStop(1, "#241a12");
    ctx.fillStyle = night;
    ctx.fillRect(0, 0, width, height);

    const lights = Math.round((width * height) / 14000);
    for (let i = 0; i < lights; i++) {
      const x = Math.random() * width;
      const y = randomRange(0.25, 1) * height;
      const radius = randomRange(10, 46);
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, pick(BOKEH_COLORS));
      gradient.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TAU);
      ctx.fill();
    }

    // Two downsampled copies: a soft base plate and a sharper one for the
    // droplet lenses. Going much below a quarter scale makes the upscale
    // interpolate into visible squares rather than reading as defocus.
    downscale(this.blur, this.plate, 0.3);
    downscale(this.lens, this.plate, 0.5);
  }

  _bead(anywhere = true) {
    return {
      x: Math.random() * this.width,
      y: anywhere ? Math.random() * this.height : randomRange(-20, 0),
      r: randomRange(1.5, 6.5),
      life: 1,
    };
  }

  _runner() {
    return {
      x: Math.random() * this.width,
      y: randomRange(-40, -10),
      r: randomRange(5, 11),
      vy: randomRange(30, 90),
      wobble: randomRange(0, TAU),
      dropTimer: 0,
      path: [],
    };
  }

  update(dt) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      if (this.runners.length < 14) this.runners.push(this._runner());
      this.spawnTimer = randomRange(0.2, 1.1);
    }

    for (let i = this.runners.length - 1; i >= 0; i--) {
      const runner = this.runners[i];
      runner.vy += runner.r * 7 * dt;
      runner.y += runner.vy * dt;
      runner.wobble += dt * 3;
      runner.x += Math.sin(runner.wobble) * 8 * dt;

      runner.path.push({ x: runner.x, y: runner.y, r: runner.r });
      if (runner.path.length > 30) runner.path.shift();

      runner.dropTimer -= dt;
      if (runner.dropTimer <= 0) {
        this.trail.push({
          x: runner.x + randomRange(-1, 1) * runner.r * 0.5,
          y: runner.y - randomRange(0, runner.r),
          r: runner.r * randomRange(0.1, 0.26),
          life: 1,
        });
        runner.dropTimer = randomRange(0.02, 0.11);
        runner.r = Math.max(3.5, runner.r - 0.05);
      }

      // Sliding drops sweep up the static beads they run into.
      for (let b = this.beads.length - 1; b >= 0; b--) {
        const bead = this.beads[b];
        const dx = bead.x - runner.x;
        const dy = bead.y - runner.y;
        if (dx * dx + dy * dy < (runner.r + bead.r) * (runner.r + bead.r)) {
          runner.r = Math.min(16, Math.hypot(runner.r, bead.r * 0.8));
          this.beads.splice(b, 1);
        }
      }

      if (runner.y - runner.r > this.height) {
        this.runners.splice(i, 1);
        this.beads.push(this._bead(false));
      }
    }

    for (let i = this.trail.length - 1; i >= 0; i--) {
      const bead = this.trail[i];
      bead.life -= dt * randomRange(0.3, 0.8);
      if (bead.life <= 0) this.trail.splice(i, 1);
    }

    // Keep the glass populated as runners clear it.
    if (this.beads.length < this.width * this.height * 0.00012 && Math.random() < 0.3) {
      this.beads.push(this._bead(false));
    }

    for (const streak of this.streaks) {
      streak.y += streak.speed * dt;
      if (streak.y > this.height) {
        streak.y = -streak.length;
        streak.x = Math.random() * this.width;
      }
    }
  }

  draw(ctx) {
    const { width, height } = this;

    ctx.drawImage(this.blur, 0, 0, width, height);

    ctx.strokeStyle = "rgba(220, 230, 245, 0.07)";
    ctx.lineWidth = 2;
    for (const streak of this.streaks) {
      ctx.beginPath();
      ctx.moveTo(streak.x, streak.y);
      ctx.lineTo(streak.x - 6, streak.y - streak.length);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(190, 205, 225, 0.05)";
    ctx.fillRect(0, 0, width, height);

    // The wet smear a sliding drop leaves behind, under the beads it shed.
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(226, 236, 250, 0.055)";
    for (const runner of this.runners) {
      if (runner.path.length < 2) continue;
      ctx.lineWidth = runner.r * 1.1;
      ctx.beginPath();
      ctx.moveTo(runner.path[0].x, runner.path[0].y);
      for (const point of runner.path) ctx.lineTo(point.x, point.y);
      ctx.stroke();
    }

    for (const bead of this.trail) this._drawBead(ctx, bead.x, bead.y, bead.r, bead.life);
    for (const bead of this.beads) this._drawBead(ctx, bead.x, bead.y, bead.r, 1);
    for (const runner of this.runners) this._drawBead(ctx, runner.x, runner.y, runner.r, 1, true);
  }

  _drawBead(ctx, x, y, r, alpha, elongated = false) {
    ctx.save();
    ctx.globalAlpha = alpha;

    ctx.beginPath();
    if (elongated) {
      ctx.ellipse(x, y, r * 0.85, r * 1.25, 0, 0, TAU);
    } else {
      ctx.arc(x, y, r, 0, TAU);
    }
    ctx.clip();

    if (r > 2.2) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(-1.35, -1.35);
      ctx.translate(-x, -y);
      ctx.drawImage(this.lens, 0, 0, this.width, this.height);
      ctx.restore();
    } else {
      ctx.fillStyle = "rgba(210, 225, 245, 0.18)";
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    const shade = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, 0, x, y, r * 1.2);
    shade.addColorStop(0, "rgba(255, 255, 255, 0.55)");
    shade.addColorStop(0.4, "rgba(255, 255, 255, 0.06)");
    shade.addColorStop(0.85, "rgba(255, 255, 255, 0.02)");
    shade.addColorStop(1, "rgba(8, 10, 16, 0.4)");
    ctx.fillStyle = shade;
    ctx.fillRect(x - r * 1.4, y - r * 1.6, r * 2.8, r * 3.2);

    ctx.restore();
  }
}

function downscale(target, source, ratio) {
  target.width = Math.max(1, Math.round(source.width * ratio));
  target.height = Math.max(1, Math.round(source.height * ratio));
  const ctx = target.getContext("2d");
  ctx.drawImage(source, 0, 0, target.width, target.height);
}
