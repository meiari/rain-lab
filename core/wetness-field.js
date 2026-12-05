/** Bounded water saturation in porous asphalt, independent of rendering.
 * Rain wets over tens of seconds; evaporation takes minutes, not one frame.
 * This changes material saturation, not puddle volume/geometry. */
export class WetnessField {
  constructor(width, height, resolution = 72) {
    this.width = width; this.height = height;
    this.cols = Math.max(8, Math.round(resolution * width / Math.max(width, height)));
    this.rows = Math.max(8, Math.round(resolution * height / Math.max(width, height)));
    this.values = new Float32Array(this.cols * this.rows);
    this.next = new Float32Array(this.values.length);
  }
  deposit(x, y, amount = .055) {
    if (![x,y,amount].every(Number.isFinite) || amount <= 0) return;
    const cx = x / this.width * (this.cols - 1), cy = y / this.height * (this.rows - 1);
    for (let yy = Math.max(0, Math.floor(cy) - 2); yy <= Math.min(this.rows - 1, Math.ceil(cy) + 2); yy++) {
      for (let xx = Math.max(0, Math.floor(cx) - 2); xx <= Math.min(this.cols - 1, Math.ceil(cx) + 2); xx++) {
        const i = yy * this.cols + xx;
        const add = Math.max(0, amount) * Math.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / 1.6);
        this.values[i] = Math.min(1, this.values[i] + add * (1 - this.values[i]));
      }
    }
  }
  advance(dt, rain) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const steps = Math.ceil(Math.min(dt, 1) / .05), step = Math.min(dt, 1) / steps;
    for (let n = 0; n < steps; n++) {
      for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) {
        const i = y * this.cols + x, old = this.values[i];
        const neighbours = this.values[y * this.cols + Math.max(0, x - 1)] +
          this.values[y * this.cols + Math.min(this.cols - 1, x + 1)] +
          this.values[Math.max(0, y - 1) * this.cols + x] + this.values[Math.min(this.rows - 1, y + 1) * this.cols + x];
        let coverage = 1;
        if (rain.area === 'spot') {
          const radius = rain.radius * Math.min(this.width, this.height);
          const d = Math.hypot(x / (this.cols - 1) * this.width - rain.x * this.width,
            y / (this.rows - 1) * this.height - rain.y * this.height) / radius;
          coverage = Math.max(0, Math.min(1, (1 - d) / .18));
        }
        const source = (this.absorption ?? .014) * Math.max(0, Math.min(2, rain.intensity)) * coverage;
        this.next[i] = Math.max(0, Math.min(1, old + step * (source * (1 - old) - .0025 * old + .24 * (neighbours - 4 * old))));
      }
      [this.values, this.next] = [this.next, this.values];
    }
  }
  sample(u, v) {
    const x = Math.max(0, Math.min(1, u)) * (this.cols - 1), y = Math.max(0, Math.min(1, v)) * (this.rows - 1);
    const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(this.cols - 1, x0 + 1), y1 = Math.min(this.rows - 1, y0 + 1);
    const fx = x - x0, fy = y - y0;
    return (this.values[y0 * this.cols + x0] * (1 - fx) + this.values[y0 * this.cols + x1] * fx) * (1 - fy) +
      (this.values[y1 * this.cols + x0] * (1 - fx) + this.values[y1 * this.cols + x1] * fx) * fy;
  }
}
