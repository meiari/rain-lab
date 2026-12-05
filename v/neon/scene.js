import { CanvasScene, randomRange, pick } from "../../core/scene.js";

const NEON = ["#ff3df0", "#22e3ff", "#ffb020", "#7b5bff", "#39ff88"];
const ANGLE = 0.2;

/** Additive blending does the work: rain, signs and puddles all glow. */
export class Scene extends CanvasScene {
  constructor(canvas) {
    super(canvas);
    this.drops = [];
    this.signs = [];
    this.buildings = [];
    this.ripples = [];
    this.city = document.createElement("canvas");
  }

  onResize() {
    this.roadY = this.height * 0.72;
    const area = this.width * this.height;
    this.drops = Array.from({ length: Math.round(area * 0.00022) }, () => this._spawn(true));
    this.ripples = [];
    this._buildCity();
  }

  _buildCity() {
    const { width } = this;
    this.buildings = [];
    this.signs = [];

    let x = -30;
    while (x < width + 30) {
      const w = randomRange(50, 140);
      const h = randomRange(0.2, 0.62) * this.roadY;
      this.buildings.push({ x, w, h });
      if (Math.random() < 0.6) {
        this.signs.push({
          x: x + randomRange(6, w - 30),
          y: this.roadY - h + randomRange(14, Math.max(20, h - 40)),
          w: randomRange(10, 26),
          h: randomRange(30, 90),
          color: pick(NEON),
          phase: Math.random() * 10,
          flicker: Math.random() < 0.3,
        });
      }
      x += w + randomRange(2, 12);
    }

    this.city.width = Math.max(1, Math.round(this.width));
    this.city.height = Math.max(1, Math.round(this.height));
    const ctx = this.city.getContext("2d");
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.fillStyle = "#07030f";
    for (const building of this.buildings) {
      ctx.fillRect(building.x, this.roadY - building.h, building.w, building.h);
    }
    ctx.fillStyle = "rgba(255, 220, 160, 0.5)";
    for (const building of this.buildings) {
      for (let wy = this.roadY - building.h + 8; wy < this.roadY - 8; wy += 12) {
        for (let wx = building.x + 5; wx < building.x + building.w - 6; wx += 10) {
          if (Math.random() < 0.28) ctx.fillRect(wx, wy, 3, 5);
        }
      }
    }
  }

  _spawn(anywhere = false) {
    return {
      x: Math.random() * (this.width + 200) - 100,
      y: anywhere ? Math.random() * this.roadY : randomRange(-200, -10),
      length: randomRange(14, 52),
      speed: randomRange(900, 1600),
      color: pick(NEON),
      alpha: randomRange(0.25, 0.75),
      width: randomRange(0.8, 1.8),
    };
  }

  update(dt) {
    const dx = Math.sin(ANGLE);
    const dy = Math.cos(ANGLE);

    for (const drop of this.drops) {
      drop.x += dx * drop.speed * dt;
      drop.y += dy * drop.speed * dt;
      if (drop.y > this.roadY + randomRange(0, this.height * 0.28)) {
        if (Math.random() < 0.25) {
          this.ripples.push({
            x: drop.x,
            y: Math.min(this.height, drop.y),
            radius: 1,
            alpha: 0.5,
            color: drop.color,
          });
        }
        Object.assign(drop, this._spawn());
      } else if (drop.x > this.width + 100) {
        drop.x = -100;
      }
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const ripple = this.ripples[i];
      ripple.radius += dt * 55;
      ripple.alpha -= dt * 1.4;
      if (ripple.alpha <= 0) this.ripples.splice(i, 1);
    }
  }

  draw(ctx) {
    const { width, height } = this;

    const sky = ctx.createLinearGradient(0, 0, 0, this.roadY);
    sky.addColorStop(0, "#09021a");
    sky.addColorStop(1, "#2a0736");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, this.roadY);

    ctx.fillStyle = "#05030a";
    ctx.fillRect(0, this.roadY, width, height - this.roadY);

    ctx.drawImage(this.city, 0, 0);

    ctx.globalCompositeOperation = "lighter";

    for (const sign of this.signs) {
      const pulse = sign.flicker
        ? 0.55 + Math.abs(Math.sin(this.time * 9 + sign.phase)) * 0.45
        : 0.75 + Math.sin(this.time * 1.4 + sign.phase) * 0.2;
      ctx.globalAlpha = pulse;
      ctx.fillStyle = sign.color;
      ctx.fillRect(sign.x, sign.y, sign.w, sign.h);

      const glow = ctx.createRadialGradient(
        sign.x + sign.w / 2, sign.y + sign.h / 2, 0,
        sign.x + sign.w / 2, sign.y + sign.h / 2, Math.max(sign.w, sign.h) * 1.6
      );
      glow.addColorStop(0, hexToRgba(sign.color, 0.5));
      glow.addColorStop(1, hexToRgba(sign.color, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(
        sign.x - sign.h * 1.6, sign.y - sign.h * 1.6,
        sign.w + sign.h * 3.2, sign.h * 4.2
      );

      // Wet asphalt smears the sign back at you.
      const reflection = ctx.createLinearGradient(0, this.roadY, 0, height);
      reflection.addColorStop(0, hexToRgba(sign.color, 0.26 * pulse));
      reflection.addColorStop(1, hexToRgba(sign.color, 0));
      ctx.fillStyle = reflection;
      const wobble = Math.sin(this.time * 2 + sign.phase) * 6;
      ctx.fillRect(sign.x - 4 + wobble, this.roadY, sign.w + 8, height - this.roadY);
    }
    ctx.globalAlpha = 1;

    const dx = Math.sin(ANGLE);
    const dy = Math.cos(ANGLE);
    ctx.lineCap = "round";
    for (const drop of this.drops) {
      ctx.globalAlpha = drop.alpha;
      ctx.strokeStyle = drop.color;
      ctx.lineWidth = drop.width;
      ctx.beginPath();
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - dx * drop.length, drop.y - dy * drop.length);
      ctx.stroke();
    }

    ctx.lineWidth = 1;
    for (const ripple of this.ripples) {
      ctx.globalAlpha = Math.max(0, ripple.alpha);
      ctx.strokeStyle = ripple.color;
      ctx.beginPath();
      ctx.ellipse(ripple.x, ripple.y, ripple.radius, ripple.radius * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
}

function hexToRgba(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
