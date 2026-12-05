import { WaterGLScene } from "../../core/water-gl-scene.js";
import { paintSky, paintWaterBed } from "../../core/sky.js";

/**
 * Open water under the storm, seen from directly above. Nothing here is drawn
 * as a ripple: impacts go into a height field, and what you see is that
 * surface refracting the water below it and reflecting the sky above it.
 */
export class Scene extends WaterGLScene {
  constructor(canvas) {
    super(canvas, {
      impactRate: 0.00011,
      dropletCount: [1, 4],
      dropletRadius: [0.9, 2.4],
      dropletSpeed: [30, 120],
      dropletRise: [50, 130],
      lightning: { min: 6, max: 16 },
      dropRadius: 0.0045,
      dropStrength: 0.12,
      splashStrength: 0.07,
      flashColor: [0.3, 0.36, 0.46],
      gl: {
        simScale: 0.34,
        tension: 0.36,
        damping: 0.988,
        normalScale: 17,
        refract: 0.07,
        dispersion: 0.05,
        reflect: 1.2,
        f0: 0.065,
        envScale: 0.3,
        envTile: [0.8, 0.8],
        specPower: 90,
        specIntensity: 0.9,
        caustic: 1.5,
        lightDir: [-0.45, -0.66, 0.6],
        waterTint: [0.82, 0.92, 1],
        dropTint: [0.62, 0.76, 0.9],
      },
    });
  }

  paintBackground(ctx, width, height) {
    paintWaterBed(ctx, width, height, {
      deep: [4, 11, 17],
      shallow: [22, 47, 58],
      silt: [36, 58, 66],
      scale: 3,
      seed: 31,
    });
  }

  paintEnvironment(ctx, size) {
    paintSky(ctx, size, size, {
      zenith: [26, 36, 52],
      horizon: [78, 96, 118],
      cloudShadow: [34, 43, 58],
      cloudLit: [206, 218, 232],
      coverage: 0.46,
      softness: 0.3,
      sun: [0.68, 0.3],
      sunColor: [244, 236, 222],
      sunStrength: 0.7,
      sunRadius: 0.36,
      seed: 11,
    });
  }
}

