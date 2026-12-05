import { WaterGLScene } from "../../core/water-gl-scene.js";
import { paintReflectedCanopy } from "../../core/reflected-canopy.js";
import { paintPuddleMask } from "../../core/puddle-material.js";
import { paintAsphalt } from "../../core/asphalt.js";
import { createBlobs, isInside, tracePath } from "../../core/puddle-shape.js";

/**
 * A puddle holding the sky. Shallow water over asphalt is mostly mirror: the
 * Fresnel term sends almost everything to the reflection at this angle, so the
 * clouds sit on the surface and every ripple bends them.
 */
export class Scene extends WaterGLScene {
  constructor(canvas) {
    super(canvas, {
      impactRate: 0.00006,
      dropletCount: [1, 3],
      dropletRadius: [0.8, 2],
      dropletRise: [40, 110],
      lightning: { min: 14, max: 30 },
      dropRadius: 0.0048,
      dropStrength: 0.09,
      splashStrength: 0.06,
      flashColor: [0.3, 0.3, 0.26],
      gl: {
        simScale: 0.34,
        tension: 0.36,
        damping: 0.99,
        normalScale: 16,
        refract: 0.035,
        dispersion: 0.03,
        reflect: 1,
        // A puddle seen from straight up reflects only a few percent of the
        // sky; the whole point of this version is the mirror, so f0 is pushed
        // up to what the same puddle looks like at a grazing angle.
        f0: 0.38,
        envScale: 0.30,
        envTile: [1, 1],
        viewDir: [0, 0.91, 0.41],
        roughness: 0.1,
        specPower: 70,
        specIntensity: 0.3,
        caustic: 0.8,
        exposure: 1.02,
        lightDir: [-0.35, -0.6, 0.72],
        waterTint: [0.52, 0.58, 0.62],
        dropTint: [0.8, 0.87, 0.94],
      },
    });

    this.blobs = [];
    this.road = document.createElement("canvas");
  }

  onWaterResize() {
    this.blobs = createBlobs(this.width, this.height, { count: 3, scale: 1.05, roughness: 1.35, edgeDetail: .7 });
    paintAsphalt(this.road, this.canvas.width, this.canvas.height, [46, 46, 50]);
    super.onWaterResize();
  }

  acceptImpact(x, y) {
    return isInside(this.blobs, x, y);
  }

  update(dt) {
    super.update(dt);
    // Clouds drift across the reflection without repainting the sky.
    if (!this.water) return;
    // The reflected trees are anchored in the world; only water deforms them.
  }

  paintBackground(ctx, width, height) {
    ctx.drawImage(this.road, 0, 0, width, height);
    // Wet road is darker than dry road, and the puddle bed darker still.
    ctx.fillStyle = "rgba(10, 12, 16, 0.5)";
    ctx.fillRect(0, 0, width, height);

    const scale = width / this.width;
    ctx.save();
    ctx.scale(scale, scale);
    tracePath(ctx, this.blobs);
    ctx.fillStyle = "rgba(6, 8, 12, 0.55)";
    ctx.fill();
    ctx.restore();
  }

  paintEnvironment(ctx, size) {
    paintReflectedCanopy(ctx, size, { seed: 5 });
  }

  paintMask(ctx, width, height) {
    paintPuddleMask(ctx, width, height, this, 2.4);
  }
}
