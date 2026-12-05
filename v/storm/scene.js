import { CanvasScene, randomRange } from "../../core/scene.js";

const BASE_ANGLE = 0.38;
const FLASH_FRAMES = [0.9, 0.15, 0.75, 0.3, 0.12];

/**
 * Lightning is owned here, not by the audio engine: the flash fires first and
 * `onLightning(delay, intensity)` asks for the rumble that arrives after it.
 */
export class Scene extends CanvasScene {
  constructor(canvas) {
    super(canvas);
    this.onLightning = null;
    this.drops = [];
    this.sheets = [];
    this.splashes = [];
    this.skyline = [];
    this.angle = BASE_ANGLE;
    this.nextStrike = randomRange(2, 6);
    this.flash = 0;
    this.flashFrame = -1;
    this.flashTimer = 0;
    this.bolt = null;
    this.boltLife = 0;
  }

  onResize() {
    const area = this.width * this.height;
    this.drops = Array.from({ length: Math.round(area * 0.0007) }, () => this._spawn(true));
    this.sheets = Array.from({ length: 5 }, () => ({
      x: Math.random() * this.width * 1.4 - this.width * 0.2,
      width: randomRange(0.3, 0.6) * this.width,
      speed: randomRange(60, 170),
      alpha: randomRange(0.015, 0.045),
    }));
    this.splashes = [];
    this._buildSkyline();
    this._buildGradients();
  }

  _buildSkyline() {
    this.skyline = [];
    let x = -40;
    while (x < this.width + 40) {
      const w = randomRange(40, 130);
      this.skyline.push({ x, w, h: randomRange(0.08, 0.3) * this.height });
      x += w + randomRange(-8, 14);
    }
  }

  _buildGradients() {
    const sky = this.ctx.createLinearGradient(0, 0, 0, this.height);
    sky.addColorStop(0, "#03060c");
    sky.addColorStop(0.6, "#0b1522");
    sky.addColorStop(1, "#16212e");
    this.skyGradient = sky;
  }

  _spawn(anywhere = false) {
    const near = Math.random() < 0.25;
    return {
      x: Math.random() * (this.width + 500) - 250,
      y: anywhere ? Math.random() * this.height : randomRange(-200, -10),
      length: near ? randomRange(40, 80) : randomRange(18, 44),
      speed: near ? randomRange(1500, 2000) : randomRange(1000, 1400),
      alpha: near ? randomRange(0.2, 0.4) : randomRange(0.08, 0.2),
      width: near ? randomRange(1.4, 2.2) : randomRange(0.7, 1.2),
    };
  }

  _strike() {
    const intensity = randomRange(0.45, 1);
    const distance = 1 - intensity; // near strikes flash bright and rumble fast
    this.flashFrame = 0;
    this.flashTimer = 0;
    this.flash = FLASH_FRAMES[0] * intensity;

    const x = randomRange(this.width * 0.15, this.width * 0.85);
    this.bolt = buildBolt(x, this.height * randomRange(0.5, 0.72), this.width * 0.06);
    this.boltLife = 0.4;

    if (this.onLightning) this.onLightning(0.25 + distance * 2.4, intensity);
    this.nextStrike = randomRange(4, 13);
  }

  update(dt) {
    // Gusts swing the whole curtain of rain.
    this.angle = BASE_ANGLE + Math.sin(this.time * 0.23) * 0.16 + Math.sin(this.time * 0.07) * 0.1;
    const dx = Math.sin(this.angle);
    const dy = Math.cos(this.angle);
    const groundY = this.height * 0.97;

    for (const drop of this.drops) {
      drop.x += dx * drop.speed * dt;
      drop.y += dy * drop.speed * dt;
      if (drop.y > groundY) {
        if (Math.random() < 0.3) {
          this.splashes.push({ x: drop.x, y: groundY, radius: 1, max: randomRange(8, 22), alpha: 0.28 });
        }
        Object.assign(drop, this._spawn());
      } else if (drop.x > this.width + 250) {
        drop.x = -250;
      }
    }

    for (const sheet of this.sheets) {
      sheet.x += sheet.speed * dt;
      if (sheet.x > this.width + sheet.width) sheet.x = -sheet.width * 2;
    }

    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const splash = this.splashes[i];
      splash.radius += dt * 60;
      splash.alpha -= dt * 1.2;
      if (splash.alpha <= 0) this.splashes.splice(i, 1);
    }

    this.nextStrike -= dt;
    if (this.nextStrike <= 0) this._strike();

    if (this.flashFrame >= 0) {
      this.flashTimer += dt;
      if (this.flashTimer > 0.06) {
        this.flashTimer = 0;
        this.flashFrame += 1;
        this.flash = FLASH_FRAMES[this.flashFrame] ?? 0;
        if (this.flashFrame >= FLASH_FRAMES.length) this.flashFrame = -1;
      }
    } else {
      this.flash = Math.max(0, this.flash - dt * 2.2);
    }

    if (this.boltLife > 0) this.boltLife -= dt;
  }

  draw(ctx) {
    const { width, height } = this;

    ctx.fillStyle = this.skyGradient;
    ctx.fillRect(0, 0, width, height);

    if (this.boltLife > 0 && this.bolt) {
      const boltAlpha = Math.min(1, this.boltLife * 3);
      ctx.lineCap = "round";
      ctx.globalAlpha = boltAlpha * 0.22;
      ctx.strokeStyle = "#9fc4ff";
      drawBolt(ctx, this.bolt, 9);
      ctx.globalAlpha = boltAlpha;
      ctx.strokeStyle = "#dfe9ff";
      drawBolt(ctx, this.bolt, 2.4);
      ctx.globalAlpha = 1;
    }

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(200, 220, 255, ${this.flash * 0.5})`;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.fillStyle = "#050a11";
    for (const building of this.skyline) {
      ctx.fillRect(building.x, height - building.h, building.w, building.h);
    }

    for (const sheet of this.sheets) {
      const gradient = ctx.createLinearGradient(sheet.x, 0, sheet.x + sheet.width, 0);
      gradient.addColorStop(0, "rgba(180, 205, 240, 0)");
      gradient.addColorStop(0.5, `rgba(180, 205, 240, ${sheet.alpha})`);
      gradient.addColorStop(1, "rgba(180, 205, 240, 0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(sheet.x, 0, sheet.width, height);
    }

    const dx = Math.sin(this.angle);
    const dy = Math.cos(this.angle);
    ctx.strokeStyle = "#c7d8ef";
    ctx.lineCap = "round";
    for (const drop of this.drops) {
      ctx.globalAlpha = drop.alpha;
      ctx.lineWidth = drop.width;
      ctx.beginPath();
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - dx * drop.length, drop.y - dy * drop.length);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.lineWidth = 1;
    for (const splash of this.splashes) {
      ctx.strokeStyle = `rgba(190, 212, 240, ${Math.max(0, splash.alpha)})`;
      ctx.beginPath();
      ctx.ellipse(splash.x, splash.y, splash.radius, splash.radius * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function buildBolt(x, endY, spread) {
  const segments = [{ x, y: 0 }];
  let currentX = x;
  let currentY = 0;
  const step = endY / 12;
  const branches = [];

  while (currentY < endY) {
    currentY += step * randomRange(0.6, 1.4);
    currentX += randomRange(-spread, spread);
    segments.push({ x: currentX, y: currentY });
    if (Math.random() < 0.25) {
      branches.push(buildBranch(currentX, currentY, spread, endY));
    }
  }
  return { segments, branches };
}

function buildBranch(x, y, spread, endY) {
  const segments = [{ x, y }];
  let currentX = x;
  let currentY = y;
  const length = randomRange(2, 5);
  for (let i = 0; i < length; i++) {
    currentY += ((endY - y) / 8) * randomRange(0.4, 1);
    currentX += randomRange(-spread, spread) * 0.8;
    segments.push({ x: currentX, y: currentY });
  }
  return segments;
}

function drawBolt(ctx, bolt, width) {
  ctx.lineWidth = width;
  strokePath(ctx, bolt.segments);
  ctx.lineWidth = width * 0.5;
  for (const branch of bolt.branches) strokePath(ctx, branch);
}

function strokePath(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.stroke();
}
