function hash2(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 69069);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function wrap(value, period) {
  return ((value % period) + period) % period;
}

/** Value noise on a wrapping lattice, so every octave tiles seamlessly. */
export function tileNoise(x, y, period, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);

  const xa = wrap(x0, period);
  const xb = wrap(x0 + 1, period);
  const ya = wrap(y0, period);
  const yb = wrap(y0 + 1, period);

  const p00 = hash2(xa, ya, seed);
  const p10 = hash2(xb, ya, seed);
  const p01 = hash2(xa, yb, seed);
  const p11 = hash2(xb, yb, seed);

  return (p00 * (1 - u) + p10 * u) * (1 - v) + (p01 * (1 - u) + p11 * u) * v;
}

/**
 * Fractal sum of tiling value noise. `basePeriod` is the lattice size of the
 * first octave; each octave doubles it, so the whole field stays tileable.
 */
export function tileFbm(x, y, { octaves = 5, basePeriod = 4, gain = 0.5, lacunarity = 2, seed = 1 } = {}) {
  let amplitude = 1;
  let total = 0;
  let sum = 0;
  let period = basePeriod;
  let frequency = basePeriod;

  for (let i = 0; i < octaves; i++) {
    total += tileNoise(x * frequency, y * frequency, period, seed + i * 101) * amplitude;
    sum += amplitude;
    amplitude *= gain;
    frequency *= lacunarity;
    period = Math.round(period * lacunarity);
  }

  return total / sum;
}

export function mixColor(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

export function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
