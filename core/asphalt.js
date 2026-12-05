/** Deterministic multi-scale asphalt. Coordinates are CSS pixels, so resizing
 * does not replace the material with unrelated white noise. No image assets. */
export function groundNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const hash = (a, b) => {
    let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ 1987;
    n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967295;
  };
  return (hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u) * (1 - v) +
    (hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u) * v;
}
export function paintAsphalt(canvas, width, height, tint = [44, 45, 49]) {
  const scale = Math.min(.65, 700 / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d'), image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x / scale, py = y / scale;
    const broad = groundNoise(px / 85, py / 85) - .5;
    const stones = groundNoise(px / 3.4, py / 3.4);
    const fine = groundNoise(px * .9 + 8, py * .9 + 31) - .5;
    const relief = groundNoise((px - .65) / 3.4, (py - .8) / 3.4) - stones;
    const pore = Math.max(0, .36 - stones) * 18;
    const value = broad * 7 + (stones - .5) * 8 + relief * 19 + fine * 2.5 - pore;
    const i = (y * w + x) * 4;
    image.data[i] = tint[0] + value; image.data[i + 1] = tint[1] + value;
    image.data[i + 2] = tint[2] + value; image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0); return canvas;
}
