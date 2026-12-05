import { CanvasScene, randomRange } from "../../core/scene.js";

const TAU = Math.PI * 2;
const WATER_LINE = 0.46;

/** Sparse drops on still water: the composition is mostly negative space. */
export class Scene extends CanvasScene {
  constructor(canvas) {
    super(canvas);
    this.drops = [];
    this.rings = [];
    this.pending = [];
    this.spawnTimer = 0;
    this.enso = document.createElement("canvas");
  }

  onResize() {
    this.waterY = this.height * WATER_LINE;
    this.drops = [];
    this.rings = [];
    this.pending = [];
    this._paintEnso();
    this._buildGradients();
  }

  _buildGradients() {
    const { ctx, height } = this;

    const sky = ctx.createLinearGradient(0, 0, 0, this.waterY);
    sky.addColorStop(0, "#2b342f");
    sky.addColorStop(1, "#414b42");
    this.skyGradient = sky;

    const water = ctx.createLinearGradient(0, this.waterY, 0, height);
    water.addColorStop(0, "#1b241f");
    water.addColorStop(0.6, "#121a16");
    water.addColorStop(1, "#0b110e");
    this.waterGradient = water;
  }

  _paintEnso() {
    const size = Math.round(Math.min(this.width, this.height) * 0.46);
    this.enso.width = size;
    this.enso.height = size;
    const ctx = this.enso.getContext("2d");
    const radius = size * 0.36;
    const center = size / 2;

    // One filled ribbon rather than stacked arcs: the width can swell and
    // taper the way a loaded brush does, with no beading at the seams.
    const steps = 180;
    const gap = randomRange(0.2, 0.45);
    const sweep = TAU - gap;
    const start = -Math.PI * 0.35;
    const outer = [];
    const inner = [];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = start + t * sweep;
      const width = Math.max(1.5, (2 + Math.sin(t * Math.PI) * 13) * (1 - t * 0.28));
      const wobble = Math.sin(t * 7.5) * 2 + Math.sin(t * 3.1) * 1.4;
      const r = radius + wobble;
      outer.push([center + Math.cos(angle) * (r + width / 2), center + Math.sin(angle) * (r + width / 2)]);
      inner.push([center + Math.cos(angle) * (r - width / 2), center + Math.sin(angle) * (r - width / 2)]);
    }

    ctx.fillStyle = "rgba(226, 230, 220, 0.44)";
    ctx.beginPath();
    outer.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    for (let i = inner.length - 1; i >= 0; i--) ctx.lineTo(inner[i][0], inner[i][1]);
    ctx.closePath();
    ctx.fill();

    // Dry-brush scratches carved back out of the ink.
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    for (let i = 0; i < 4; i++) {
      const from = start + randomRange(0.1, 0.8) * sweep;
      ctx.strokeStyle = `rgba(0, 0, 0, ${randomRange(0.3, 0.7)})`;
      ctx.lineWidth = randomRange(0.8, 2);
      ctx.beginPath();
      ctx.arc(center, center, radius + randomRange(-4, 4), from, from + randomRange(0.1, 0.5));
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";

    this.ensoSize = size;
  }

  update(dt) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.drops.push({
        x: randomRange(this.width * 0.05, this.width * 0.95),
        y: randomRange(-60, -10),
        speed: randomRange(420, 700),
        length: randomRange(14, 30),
      });
      this.spawnTimer = randomRange(0.12, 0.7);
    }

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i];
      drop.y += drop.speed * dt;
      if (drop.y >= this.waterY + randomRange(0, this.height * 0.4)) {
        this._impact(drop.x, drop.y);
        this.drops.splice(i, 1);
      }
    }

    for (let i = this.pending.length - 1; i >= 0; i--) {
      this.pending[i].delay -= dt;
      if (this.pending[i].delay <= 0) {
        this.rings.push(this.pending[i].ring);
        this.pending.splice(i, 1);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i];
      ring.radius += ring.speed * dt;
      ring.alpha -= dt * ring.fade;
      if (ring.alpha <= 0) this.rings.splice(i, 1);
    }
  }

  _impact(x, y) {
    // Perspective: impacts further up the water sit further away.
    const depth = Math.min(1, Math.max(0, (y - this.waterY) / (this.height - this.waterY)));
    const scale = 0.4 + depth * 1.1;
    for (let i = 0; i < 3; i++) {
      const ring = {
        x,
        y,
        radius: 1,
        speed: randomRange(36, 58) * scale,
        alpha: 0.42 - i * 0.1,
        fade: randomRange(0.3, 0.5),
        squash: 0.22 + depth * 0.1,
      };
      if (i === 0) this.rings.push(ring);
      else this.pending.push({ delay: i * randomRange(0.1, 0.2), ring });
    }
  }

  draw(ctx) {
    const { width, height } = this;

    ctx.fillStyle = this.skyGradient;
    ctx.fillRect(0, 0, width, this.waterY);
    ctx.fillStyle = this.waterGradient;
    ctx.fillRect(0, this.waterY, width, height - this.waterY);

    const size = this.ensoSize;
    const ensoX = width * 0.5 - size / 2;
    const ensoY = this.waterY - size * 0.82;
    ctx.globalAlpha = 0.85;
    ctx.drawImage(this.enso, ensoX, ensoY, size, size);

    // Wobbling reflection, sliced horizontally and kept faint.
    ctx.globalAlpha = 0.1;
    const slices = 40;
    for (let i = 0; i < slices; i++) {
      const sh = size / slices;
      const sy = size - (i + 1) * sh;
      const dy = this.waterY + i * sh * 0.5;
      if (dy > height) break;
      // Neighbouring slices must share a phase, or the edge turns into a saw.
      const offset = Math.sin(this.time * 1.6 + i * 0.12) * 3.5;
      ctx.drawImage(this.enso, 0, sy, size, sh, ensoX + offset, dy, size, sh * 0.55);
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = "rgba(214, 226, 210, 0.5)";
    ctx.lineWidth = 1.1;
    ctx.lineCap = "round";
    for (const drop of this.drops) {
      ctx.beginPath();
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x, drop.y - drop.length);
      ctx.stroke();
    }

    for (const ring of this.rings) {
      ctx.strokeStyle = `rgba(202, 219, 199, ${Math.max(0, ring.alpha)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(ring.x, ring.y, ring.radius, ring.radius * ring.squash, 0, 0, TAU);
      ctx.stroke();
    }
  }
}
