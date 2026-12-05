import { tileFbm, mixColor, smoothstep } from "./noise-field.js";

const SKY_DEFAULTS = {
  zenith: [38, 52, 72],
  horizon: [96, 116, 138],
  cloudShadow: [44, 54, 70],
  cloudLit: [226, 234, 242],
  coverage: 0.52,
  softness: 0.26,
  detail: 0.45,
  sun: [0.72, 0.26],
  sunColor: [255, 244, 222],
  sunStrength: 0.85,
  sunRadius: 0.42,
  scale: 3,
  octaves: 6,
  seed: 7,
};

/**
 * A sky worth reflecting. Clouds are a tiling fBm thresholded into density,
 * lit from the sun side by the density gradient so the tops catch light and
 * the undersides stay heavy — that contrast is what the ripples pick up.
 */
export function paintSky(ctx, width, height, options = {}) {
  const config = { ...SKY_DEFAULTS, ...options };
  const image = ctx.createImageData(width, height);
  const data = image.data;

  const [sunX, sunY] = config.sun;
  const step = 1 / Math.max(width, height);

  for (let y = 0; y < height; y++) {
    const ny = y / height;
    for (let x = 0; x < width; x++) {
      const nx = x / width;

      const raw = tileFbm(nx * config.scale, ny * config.scale, {
        octaves: config.octaves,
        basePeriod: config.scale,
        seed: config.seed,
      });
      const density = smoothstep(config.coverage, config.coverage + config.softness, raw);

      // Gradient of the density field towards the sun: lit tops, dark bellies.
      const towardSun = tileFbm((nx + (sunX - nx) * step * 8) * config.scale, (ny + (sunY - ny) * step * 8) * config.scale, {
        octaves: config.octaves,
        basePeriod: config.scale,
        seed: config.seed,
      });
      const lighting = smoothstep(-0.05, 0.05, towardSun - raw);

      const base = mixColor(config.zenith, config.horizon, Math.pow(ny, 0.8));
      const cloud = mixColor(config.cloudShadow, config.cloudLit, lighting * config.detail + 0.55 * density);
      let color = mixColor(base, cloud, density);

      const sunDistance = Math.hypot(nx - sunX, ny - sunY) / config.sunRadius;
      const glow = Math.exp(-sunDistance * sunDistance * 2.2) * config.sunStrength * (1 - density * 0.55);
      color = mixColor(color, config.sunColor, Math.min(1, glow));

      const offset = (y * width + x) * 4;
      data[offset] = color[0];
      data[offset + 1] = color[1];
      data[offset + 2] = color[2];
      data[offset + 3] = 255;
    }
  }

  ctx.putImageData(image, 0, 0);
}

const WATER_DEFAULTS = {
  shallow: [26, 52, 62],
  deep: [5, 13, 20],
  silt: [40, 62, 68],
  scale: 4,
  octaves: 5,
  contrast: 0.75,
  seed: 21,
};

/** What sits under the surface: varying depth and silt, for refraction to bend. */
export function paintWaterBed(ctx, width, height, options = {}) {
  const config = { ...WATER_DEFAULTS, ...options };
  const image = ctx.createImageData(width, height);
  const data = image.data;

  for (let y = 0; y < height; y++) {
    const ny = y / height;
    for (let x = 0; x < width; x++) {
      const nx = x / width;

      const depth = tileFbm(nx * config.scale, ny * config.scale, {
        octaves: config.octaves,
        basePeriod: config.scale,
        seed: config.seed,
      });
      const grain = tileFbm(nx * config.scale * 9, ny * config.scale * 9, {
        octaves: 3,
        basePeriod: config.scale * 9,
        seed: config.seed + 13,
      });

      const shaped = Math.pow(depth, 1 + config.contrast);
      let color = mixColor(config.deep, config.shallow, shaped);
      color = mixColor(color, config.silt, grain * 0.18);

      const offset = (y * width + x) * 4;
      data[offset] = color[0];
      data[offset + 1] = color[1];
      data[offset + 2] = color[2];
      data[offset + 3] = 255;
    }
  }

  ctx.putImageData(image, 0, 0);
}
