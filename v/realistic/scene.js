import { CanvasScene, randomRange } from "../../core/scene.js";

const WIND = 0.14;

// Three depth bands: far rain is short, slow and faint; near rain is long,
// fast and slightly defocused.
const BANDS = [
  { density: 0.00022, speed: [200, 300], length: [5, 11], width: 0.6, alpha: [0.07, 0.16] },
  { density: 0.00016, speed: [430, 580], length: [12, 24], width: 1.0, alpha: [0.14, 0.28] },
  { density: 0.00006, speed: [720, 950], length: [26, 46], width: 2.2, alpha: [0.12, 0.24] },
];

export class Scene extends CanvasScene {
  constructor(canvas) {
    super(canvas);
    this.bands = [];
    this.ripples = [];
    this.mist = [];
  }

  onResize() {
    const area = this.width * this.height;
    this.bands = BANDS.map((config) => ({
      config,
      drops: Array.from({ length: Math.round(area * config.density) }, () =>
        this._spawn(config, true)
      ),
    }));

    this.mist = Array.from({ length: 8 }, () => ({
      x: Math.random() * this.width,
      y: this.height * randomRange(0.3, 1.05),
      radius: randomRange(0.12, 0.3) * this.height,
      vx: randomRange(-14, 14),
      alpha: randomRange(0.02, 0.05),
    }));

    this.ripples = [];
    this._buildGradients();
  }

  _buildGradients() {
    const { ctx, width, height } = this;

    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#080d16");
    sky.addColorStop(0.55, "#131e2c");
    sky.addColorStop(0.85, "#1d2b3a");
    sky.addColorStop(1, "#0d141d");
    this.skyGradient = sky;

    const glow = ctx.createRadialGradient(
      width * 0.5, height * 0.86, 0,
      width * 0.5, height * 0.86, Math.max(width, height) * 0.55
    );
    glow.addColorStop(0, "rgba(120, 155, 200, 0.16)");
    glow.addColorStop(1, "rgba(120, 155, 200, 0)");
    this.glowGradient = glow;

    const vignette = ctx.createRadialGradient(
      width * 0.5, height * 0.45, Math.min(width, height) * 0.25,
      width * 0.5, height * 0.5, Math.max(width, height) * 0.78
    );
    vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
    vignette.addColorStop(1, "rgba(0, 0, 0, 0.55)");
    this.vignetteGradient = vignette;
  }

  _spawn(config, anywhere = false) {
    return {
      x: Math.random() * (this.width + 240) - 120,
      y: anywhere ? Math.random() * this.height : randomRange(-80, -10),
      length: randomRange(config.length[0], config.length[1]),
      speed: randomRange(config.speed[0], config.speed[1]),
      alpha: randomRange(config.alpha[0], config.alpha[1]),
    };
  }

  update(dt) {
    const groundY = this.height * 0.985;
    const dx = Math.sin(WIND);
    const dy = Math.cos(WIND);

    for (const band of this.bands) {
      const near = band.config.width > 1.5;
      for (const drop of band.drops) {
        drop.x += dx * drop.speed * dt;
        drop.y += dy * drop.speed * dt;

        if (drop.y > groundY) {
          if (near || Math.random() < 0.18) {
            this.ripples.push({
              x: drop.x,
              y: groundY,
              radius: 1,
              max: randomRange(10, 26),
              alpha: near ? 0.3 : 0.16,
            });
          }
          Object.assign(drop, this._spawn(band.config));
        } else if (drop.x > this.width + 120) {
          drop.x = -120;
        }
      }
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const ripple = this.ripples[i];
      ripple.radius += dt * 46;
      ripple.alpha -= dt * 0.75;
      if (ripple.alpha <= 0 || ripple.radius > ripple.max) this.ripples.splice(i, 1);
    }

    for (const cloud of this.mist) {
      cloud.x += cloud.vx * dt;
      if (cloud.x < -cloud.radius) cloud.x = this.width + cloud.radius;
      if (cloud.x > this.width + cloud.radius) cloud.x = -cloud.radius;
    }
  }

  draw(ctx) {
    const { width, height } = this;

    ctx.fillStyle = this.skyGradient;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = this.glowGradient;
    ctx.fillRect(0, 0, width, height);

    for (const cloud of this.mist) {
      const gradient = ctx.createRadialGradient(cloud.x, cloud.y, 0, cloud.x, cloud.y, cloud.radius);
      gradient.addColorStop(0, `rgba(175, 200, 230, ${cloud.alpha})`);
      gradient.addColorStop(1, "rgba(175, 200, 230, 0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(cloud.x - cloud.radius, cloud.y - cloud.radius, cloud.radius * 2, cloud.radius * 2);
    }

    const dx = Math.sin(WIND);
    const dy = Math.cos(WIND);
    ctx.lineCap = "round";

    this.bands.forEach((band, index) => {
      ctx.lineWidth = band.config.width;
      ctx.strokeStyle = index === 2 ? "rgba(198, 219, 245, 1)" : "rgba(172, 197, 228, 1)";
      for (const drop of band.drops) {
        ctx.globalAlpha = drop.alpha;
        ctx.beginPath();
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x - dx * drop.length, drop.y - dy * drop.length);
        ctx.stroke();
      }
    });
    ctx.globalAlpha = 1;

    ctx.lineWidth = 1;
    for (const ripple of this.ripples) {
      ctx.strokeStyle = `rgba(190, 214, 243, ${Math.max(0, ripple.alpha)})`;
      ctx.beginPath();
      ctx.ellipse(ripple.x, ripple.y, ripple.radius, ripple.radius * 0.26, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = this.vignetteGradient;
    ctx.fillRect(0, 0, width, height);
  }
}
