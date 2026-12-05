import { WaterGLScene } from "../../core/water-gl-scene.js";
import { paintReflectedCanopy } from "../../core/reflected-canopy.js";
import { GROUND_MATERIALS, groundRandom, normalizeGround, paintGroundMaterial } from "../../core/ground-materials.js";
import { createBlobs, isInside, tracePath } from "../../core/puddle-shape.js";
import { WetnessField } from "../../core/wetness-field.js";
import { paintPuddleMask, paintWetGround } from "../../core/puddle-material.js";
import { randomRange } from "../../core/scene.js";

const REPAINT_INTERVAL = 0.5; // seconds between road re-uploads

/** Asphalt from above: ripples inside the puddle, wet marks drying outside. */
export class Scene extends WaterGLScene {
  constructor(canvas) {
    super(canvas, {
      backgroundScale: 1,
      backgroundMax: 1280,
      impactRate: 0.000075,
      dropletCount: [1, 3],
      dropletRadius: [0.6, 1.4],
      dropletRise: [35, 85],
      lightning: { min: 8, max: 20 },
      dropRadius: 0.004,
      dropStrength: 0.085,
      splashStrength: 0.025,
      flashColor: [0.26, 0.3, 0.36],
      gl: {
        simScale: 0.34,
        tension: 0.38,
        damping: 0.989,
        normalScale: 14,
        refract: 0.03,
        dispersion: 0.03,
        reflect: 1,
        f0: 0.18,
        envScale: 0.22,
        envTile: [1, 1],
        viewDir: [0, 0.91, 0.41],
        roughness: 0.16,
        specPower: 170,
        specIntensity: 0.45,
        caustic: 0.25,
        lightDir: [-0.4, -0.66, 0.64],
        waterTint: [0.80, 0.85, 0.90],
        dropTint: [0.7, 0.78, 0.86],
      },
    });

    this.groundId = normalizeGround(new URLSearchParams(window.location?.search ?? "").get("ground"));
    this.blobs = [];
    this.wetness = null;
    this.shoreCanvas = document.createElement("canvas");
    this.road = document.createElement("canvas");
    this.materialCache = new Map();
    this.repaintTimer = 0;

  }

  onWaterResize() {
    this.blobs = createBlobs(this.width, this.height, { count: 3, scale: 1.03, roughness: 0.9, edgeDetail: 1, random: groundRandom() });
    const previous = this.wetness;
    this.wetness = new WetnessField(this.width, this.height);
    if (previous) for (let y = 0; y < this.wetness.rows; y++) for (let x = 0; x < this.wetness.cols; x++) {
      this.wetness.values[y * this.wetness.cols + x] = previous.sample(x / (this.wetness.cols - 1), y / (this.wetness.rows - 1));
    }
    const factor = Math.min(1, 320 / Math.max(this.width, this.height));
    this.shoreCanvas.width = Math.max(1, Math.round(this.width * factor));
    this.shoreCanvas.height = Math.max(1, Math.round(this.height * factor));
    this.buildGround();
    paintPuddleMask(this.shoreCanvas.getContext('2d'), this.shoreCanvas.width, this.shoreCanvas.height, this, 26);
    super.onWaterResize();
  }

  getGroundMaterials() { return GROUND_MATERIALS; }

  buildGround() {
    const size = `${this.width}x${this.height}`;
    if (this.materialCacheSize !== size) { this.materialCache.clear(); this.materialCacheSize = size; }
    if (!this.materialCache.has(this.groundId)) {
      const canvas = document.createElement('canvas');
      const map = paintGroundMaterial(canvas, this.width, this.height, this.groundId);
      this.materialCache.set(this.groundId, {canvas, map});
    }
    const cached = this.materialCache.get(this.groundId); this.road = cached.canvas; this.groundMap = cached.map;
    const profile = GROUND_MATERIALS[this.groundId];
    this.wetness.absorption = profile.absorption;
    this.glConfig.roughness = profile.roughness;
    if (this.water) this.water.config.roughness = profile.roughness;
  }

  setGroundMaterial(id) {
    const next = normalizeGround(id);
    if (next === this.groundId) return this.groundId;
    this.groundId = next;
    if (!this.width) return next;
    // Preserve rain settings, camera, puddle outline and accumulated moisture.
    this.buildGround();
    paintPuddleMask(this.shoreCanvas.getContext('2d'), this.shoreCanvas.width, this.shoreCanvas.height, this, 26);
    this.refreshBackground();
    this.refreshMask();
    if (!this.running) this.draw();
    return next;
  }

  acceptImpact(x, y) {
    return isInside(this.blobs, x, y);
  }

  // Rain that misses the puddle darkens the road instead of rippling.
  onRejectedImpact(x, y) {
    this.wetness?.deposit(x, y);

    if (this.droplets.length < 256 && Math.random() < 0.5) {
      const angle = Math.random() * Math.PI * 2;
      const speed = randomRange(20, 70);
      this.droplets.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        z: 0,
        vz: randomRange(20, 55),
        r: randomRange(0.6, 1.2),
      });
    }
  }

  update(dt) {
    super.update(dt);

    this.wetness?.advance(dt, this.rainSettings);
    this.repaintTimer += dt;
    if (this.repaintTimer >= REPAINT_INTERVAL) {
      this.repaintTimer = 0;
      this.refreshBackground();
    }
  }

  paintBackground(ctx, width, height) {
    paintWetGround(ctx, width, height, this);
  }

  paintEnvironment(ctx, size) {
    paintReflectedCanopy(ctx, size, { seed: 17 });
  }

  paintMask(ctx, width, height) {
    paintPuddleMask(ctx, width, height, this, 2.4);
  }
}
