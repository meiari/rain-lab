import { CanvasScene, randomRange } from "./scene.js";

import { normalizeRainSettings, sampleRainPosition, rainArea } from "./rain-settings.js";

const TAU = Math.PI * 2;
const FLASH_FRAMES = [0.9, 0.15, 0.75, 0.3, 0.12];

const DEFAULTS = {
  impactRate: 0.00018, // impacts per second per px²
  ringsPerImpact: 2,
  ringSpeed: [110, 170],
  ringLife: [1.2, 2.2],
  ringWidth: 1.6,
  maxRings: 260,
  useRings: true,
  crownLife: 0.2,
  crownStyle: "foam", // "foam" | "spikes"
  crownSpikes: [5, 9],
  crownScale: 1,
  dropletCount: [2, 5],
  dropletRadius: [0.8, 2.2],
  dropletSpeed: [30, 130],
  dropletRise: [40, 120],
  gravity: 260,
  drag: 0.6,
  lightColor: "210, 232, 250",
  darkColor: "0, 6, 12",
  lightAlpha: 0.5,
  darkAlpha: 0.34,
  lightning: null, // { min, max } seconds between strikes
};

/**
 * Shared simulation for the versions looking straight down at the water: rain
 * impacts spread rings, throw droplets that arc up and land as smaller rings,
 * and each impact leaves a brief crown.
 *
 * Subclasses draw the surface itself (`drawSurface`) and may override any of
 * the layer draws. `acceptImpact` lets a version confine rain to a puddle.
 */
export class WaterScene extends CanvasScene {
  constructor(canvas, config = {}) {
    super(canvas, {
      maxDpr: config.maxDpr,
      frameRate: config.frameRate,
      contextType: config.contextType,
      contextAttributes: config.contextAttributes,
    });
    this.config = { ...DEFAULTS, ...config };

    this.rings = [];
    this.droplets = [];
    this.crowns = [];
    this.onLightning = null;

    this.flash = 0;
    this.flashFrame = -1;
    this.flashTimer = 0;
    this.nextStrike = this.config.lightning
      ? randomRange(1.5, this.config.lightning.max)
      : Infinity;
    this._spawnBudget = 0;
    this.rainSettings = normalizeRainSettings();
  }

  onResize() {
    this.rings.length = 0;
    this.droplets.length = 0;
    this.crowns.length = 0;
    this.onWaterResize();
  }

  /** Subclass hook — rebuild anything that depends on the canvas size. */
  onWaterResize() {}

  /** Return false to keep rain off this spot (dry ground, outside a puddle). */
  acceptImpact() {
    return true;
  }

  /** Called for impacts `acceptImpact` turned down. */
  onRejectedImpact() {}

  /** Hooks for renderers that model the water itself rather than drawing rings. */
  onImpact() {}
  onSplashLanding() {}

  impact(x, y, strength = 1) {
    const config = this.config;
    this.onImpact(x, y, strength);

    for (let i = 0; i < (config.useRings ? config.ringsPerImpact : 0); i++) {
      this.rings.push({
        x,
        y,
        radius: 0.5,
        delay: i * 0.07,
        speed: randomRange(...config.ringSpeed) * (1 - i * 0.14),
        life: 0,
        maxLife: randomRange(...config.ringLife) * (1 - i * 0.18),
        strength: strength * (1 - i * 0.32),
      });
    }
    if (this.rings.length > config.maxRings) {
      this.rings.splice(0, this.rings.length - config.maxRings);
    }

    const spikes = Math.round(randomRange(...config.crownSpikes));
    if (config.crownStyle !== "none") this.crowns.push({
      x,
      y,
      life: 0,
      max: config.crownLife,
      strength,
      spikes,
      phase: Math.random() * TAU,
      // Uneven peaks — a crown of identical spikes reads as a cog.
      jitter: Array.from({ length: spikes }, () => randomRange(0.55, 1.45)),
    });

    const count = Math.min(256 - this.droplets.length, Math.round(randomRange(...config.dropletCount) * strength));
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * TAU;
      const speed = randomRange(...config.dropletSpeed) * strength;
      this.droplets.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        z: 0,
        vz: randomRange(...config.dropletRise) * strength,
        r: randomRange(...config.dropletRadius) * strength,
      });
    }
  }

  update(dt) {
    this._spawn(dt);
    this._advance(dt);
    this._lightning(dt);
  }

  setRainSettings(patch) {
    this.rainSettings = normalizeRainSettings(patch, this.rainSettings);
    if (this.rainSettings.intensity === 0) this._spawnBudget = 0;
    return { ...this.rainSettings };
  }

  _spawn(dt) {
    const rate = Math.min(180, rainArea(this.rainSettings, this.width, this.height) * this.config.impactRate);
    this._spawnBudget = Math.min(12, this._spawnBudget + rate * this.rainSettings.intensity * dt);
    let guard = 60;
    while (this._spawnBudget >= 1 && guard-- > 0) {
      this._spawnBudget -= 1;
      const [x, y] = sampleRainPosition(this.rainSettings, this.width, this.height);
      if (this.acceptImpact(x, y)) this.impact(x, y, randomRange(0.55, 1));
      else this.onRejectedImpact(x, y);
    }
  }

  _advance(dt) {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i];
      if (ring.delay > 0) {
        ring.delay -= dt;
        continue;
      }
      ring.radius += ring.speed * dt;
      ring.life += dt;
      if (ring.life >= ring.maxLife) this.rings.splice(i, 1);
    }

    const { gravity, drag } = this.config;
    for (let i = this.droplets.length - 1; i >= 0; i--) {
      const droplet = this.droplets[i];
      droplet.vz -= gravity * dt;
      droplet.z += droplet.vz * dt;
      droplet.x += droplet.vx * dt;
      droplet.y += droplet.vy * dt;
      droplet.vx -= droplet.vx * drag * dt;
      droplet.vy -= droplet.vy * drag * dt;

      if (droplet.z <= 0 && droplet.vz < 0) {
        this.droplets.splice(i, 1);
        if (this.acceptImpact(droplet.x, droplet.y)) {
          this.onSplashLanding(droplet.x, droplet.y);
          if (this.config.useRings) this.rings.push({
            x: droplet.x,
            y: droplet.y,
            radius: 0.5,
            delay: 0,
            speed: randomRange(50, 90),
            life: 0,
            maxLife: randomRange(0.4, 0.8),
            strength: 0.28,
          });
        }
      }
    }

    for (let i = this.crowns.length - 1; i >= 0; i--) {
      this.crowns[i].life += dt;
      if (this.crowns[i].life >= this.crowns[i].max) this.crowns.splice(i, 1);
    }
  }

  _lightning(dt) {
    if (!this.config.lightning) return;

    this.nextStrike -= dt;
    if (this.nextStrike <= 0) {
      const intensity = randomRange(0.45, 1);
      this.flashFrame = 0;
      this.flashTimer = 0;
      this.flash = FLASH_FRAMES[0] * intensity;
      this.flashIntensity = intensity;
      this.nextStrike = randomRange(this.config.lightning.min, this.config.lightning.max);
      // Light first; the rumble is asked for with a distance-shaped delay.
      if (this.onLightning) this.onLightning(0.25 + (1 - intensity) * 2.4, intensity);
    }

    if (this.flashFrame >= 0) {
      this.flashTimer += dt;
      if (this.flashTimer > 0.06) {
        this.flashTimer = 0;
        this.flashFrame += 1;
        this.flash = (FLASH_FRAMES[this.flashFrame] ?? 0) * this.flashIntensity;
        if (this.flashFrame >= FLASH_FRAMES.length) this.flashFrame = -1;
      }
    } else {
      this.flash = Math.max(0, this.flash - dt * 2.4);
    }
  }

  draw(ctx) {
    this.drawSurface(ctx);
    this.drawRings(ctx);
    this.drawCrowns(ctx);
    this.drawDroplets(ctx);
    this.drawFlash(ctx);
  }

  drawSurface(ctx) {
    ctx.fillStyle = "#06101a";
    ctx.fillRect(0, 0, this.width, this.height);
  }

  /**
   * A ripple is a bright crest with a dark trough behind it. Both are thin
   * strokes at any radius — scaling a soft sprite instead made big rings read
   * as soap bubbles. The trough is skipped once a ring is faint or tiny, which
   * is where most of the per-frame cost would otherwise go.
   */
  drawRings(ctx) {
    const { lightColor, darkColor, lightAlpha, darkAlpha, ringWidth } = this.config;
    ctx.lineWidth = ringWidth;

    for (const ring of this.rings) {
      if (ring.delay > 0) continue;
      const fade = 1 - ring.life / ring.maxLife;
      const alpha = fade * fade * ring.strength;
      if (alpha <= 0.012) continue;

      if (ring.radius > 9 && alpha > 0.16) {
        ctx.strokeStyle = `rgba(${darkColor}, ${alpha * darkAlpha})`;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.radius - ringWidth * 2.2, 0, TAU);
        ctx.stroke();
      }

      ctx.strokeStyle = `rgba(${lightColor}, ${alpha * lightAlpha})`;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius, 0, TAU);
      ctx.stroke();
    }
  }

  drawCrowns(ctx) {
    const { lightColor, crownScale, crownStyle } = this.config;
    ctx.lineCap = "round";

    for (const crown of this.crowns) {
      const t = crown.life / crown.max;
      const alpha = (1 - t) * crown.strength;
      ctx.globalAlpha = alpha;

      if (crownStyle === "spikes") {
        // Close up the crown is a rim of short peaks, each with a bead of
        // water about to pinch off the top.
        const inner = (3 + t * 7 * crown.strength) * crownScale;
        const length = (1 - t) * 3.2 * crown.strength * crownScale;
        ctx.strokeStyle = `rgb(${lightColor})`;

        ctx.lineWidth = 1 * Math.sqrt(crownScale);
        ctx.beginPath();
        ctx.arc(crown.x, crown.y, inner, 0, TAU);
        ctx.stroke();

        ctx.lineWidth = 2.4 * crown.strength * Math.sqrt(crownScale) * (1 - t * 0.5);
        ctx.fillStyle = `rgb(${lightColor})`;
        ctx.beginPath();
        for (let i = 0; i < crown.spikes; i++) {
          const angle = crown.phase + (i / crown.spikes) * TAU;
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          const tip = inner + length * crown.jitter[i];
          ctx.moveTo(crown.x + cos * inner, crown.y + sin * inner);
          ctx.lineTo(crown.x + cos * tip, crown.y + sin * tip);
        }
        ctx.stroke();

        const bead = ctx.lineWidth * 0.55;
        ctx.beginPath();
        for (let i = 0; i < crown.spikes; i++) {
          const angle = crown.phase + (i / crown.spikes) * TAU;
          const tip = inner + length * crown.jitter[i];
          const x = crown.x + Math.cos(angle) * tip;
          const y = crown.y + Math.sin(angle) * tip;
          ctx.moveTo(x + bead, y);
          ctx.arc(x, y, bead, 0, TAU);
        }
        ctx.fill();
      } else {
        // At this distance an impact is just a bright scuff of foam.
        const radius = (1.2 + t * 5 * crown.strength) * crownScale;
        ctx.fillStyle = `rgba(${lightColor}, ${0.5 * (1 - t)})`;
        ctx.beginPath();
        ctx.arc(crown.x, crown.y, radius * 0.75, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = `rgb(${lightColor})`;
        ctx.lineWidth = 1 * crownScale;
        ctx.beginPath();
        ctx.arc(crown.x, crown.y, radius, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // Height reads as size plus the offset of the shadow it casts. Both passes
  // are single paths for the same reason the rings are.
  drawDroplets(ctx) {
    if (!this.droplets.length) return;
    const { lightColor, darkColor } = this.config;

    ctx.fillStyle = `rgba(${darkColor}, 0.3)`;
    ctx.beginPath();
    for (const droplet of this.droplets) {
      const lift = Math.max(0, droplet.z);
      const radius = droplet.r * (1 + lift * 0.012);
      const offset = lift * 0.12;
      ctx.moveTo(droplet.x + offset + radius, droplet.y + offset);
      ctx.ellipse(droplet.x + offset, droplet.y + offset, radius, radius * 0.8, 0, 0, TAU);
    }
    ctx.fill();

    ctx.fillStyle = `rgba(${lightColor}, 0.68)`;
    ctx.beginPath();
    for (const droplet of this.droplets) {
      const lift = Math.max(0, droplet.z);
      const radius = droplet.r * (1 + lift * 0.012);
      const y = droplet.y - lift * 0.05;
      ctx.moveTo(droplet.x + radius, y);
      ctx.arc(droplet.x, y, radius, 0, TAU);
    }
    ctx.fill();
  }

  drawFlash(ctx) {
    if (this.flash <= 0) return;
    ctx.fillStyle = `rgba(${this.config.lightColor}, ${this.flash * 0.3})`;
    ctx.fillRect(0, 0, this.width, this.height);
  }
}

export { TAU };

