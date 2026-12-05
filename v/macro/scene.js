import { WaterGLScene } from "../../core/water-gl-scene.js";
import { paintSky, paintWaterBed } from "../../core/sky.js";

/**
 * A few centimetres of water at half speed. The field is stepped every other
 * frame and the impacts are large, so a single ring can be followed from the
 * crater to the rebound.
 */
export class Scene extends WaterGLScene {
  constructor(canvas) {
    super(canvas, {
      impactRate: 0.00002,
      dropletCount: [5, 11],
      dropletRadius: [1.8, 5],
      dropletSpeed: [22, 80],
      dropletRise: [60, 150],
      gravity: 150,
      lightning: { min: 16, max: 34 },
      dropRadius: 0.014,
      dropStrength: 0.24,
      splashStrength: 0.16,
      flashColor: [0.3, 0.36, 0.44],
      gl: {
        simScale: 0.3,
        stepInterval: 2,
        tension: 0.24,
        damping: 0.99,
        normalScale: 12,
        refract: 0.1,
        dispersion: 0.02,
        reflect: 1.3,
        f0: 0.08,
        envScale: 0.32,
        envTile: [0.75, 0.75],
        specPower: 150,
        specIntensity: 1.1,
        caustic: 1.0,
        exposure: 1.05,
        lightDir: [-0.5, -0.62, 0.6],
        waterTint: [0.78, 0.9, 1],
        dropTint: [0.68, 0.8, 0.94],
      },
    });
  }

  paintBackground(ctx, width, height) {
    paintWaterBed(ctx, width, height, {
      deep: [10, 24, 38],
      shallow: [44, 84, 108],
      silt: [48, 78, 96],
      scale: 2,
      contrast: 0.5,
      seed: 44,
    });
  }

  paintEnvironment(ctx, size) {
    paintSky(ctx, size, size, {
      zenith: [22, 32, 48],
      horizon: [92, 112, 138],
      cloudShadow: [30, 40, 56],
      cloudLit: [236, 244, 252],
      coverage: 0.42,
      softness: 0.26,
      sun: [0.66, 0.28],
      sunColor: [255, 248, 232],
      sunStrength: 0.95,
      sunRadius: 0.28,
      seed: 23,
    });
  }
}

