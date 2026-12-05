/** Lightweight, labelled Canvas2D view using the same ground and water mask. */
export class WaterFallback {
  constructor(canvas) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = canvas.className;
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    canvas.insertAdjacentElement('afterend', this.canvas);
    this.ctx = this.canvas.getContext('2d'); this.rings = [];
    this.reflection = document.createElement('canvas');
    this.rippleLayer = document.createElement('canvas');
    this.alphaMask = document.createElement('canvas');
  }
  setPlates(background, environment, mask) {
    this.background = background;
    const w = mask?.width ?? background.width, h = mask?.height ?? background.height;
    for (const c of [this.reflection, this.alphaMask, this.rippleLayer]) { c.width = w; c.height = h; }
    this.hasMask = Boolean(mask);
    const m = this.alphaMask.getContext('2d');
    if (mask) {
      const src = mask.getContext('2d').getImageData(0, 0, w, h), data = m.createImageData(w, h);
      for (let i = 0; i < src.data.length; i += 4) {
        data.data[i] = data.data[i + 1] = data.data[i + 2] = 255; data.data[i + 3] = src.data[i];
      }
      m.putImageData(data, 0, 0);
    } else { m.fillStyle = '#fff'; m.fillRect(0, 0, w, h); }
    const r = this.reflection.getContext('2d'); r.drawImage(environment, 0, 0, w, h);
    r.globalCompositeOperation = 'destination-in'; r.drawImage(this.alphaMask, 0, 0); r.globalCompositeOperation = 'source-over';
  }
  impact(x, y, strength) { if (this.rings.length < 100) this.rings.push({ x, y, strength, age: 0 }); }
  render(scene, dt) {
    const { width: w, height: h } = scene, canvas = this.canvas, c = this.ctx;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (this.background) {
      c.drawImage(this.background, 0, 0, w, h); c.globalAlpha = this.hasMask ? .32 : .18;
      c.drawImage(this.reflection, 0, 0, w, h); c.globalAlpha = 1;
    } else { c.fillStyle = '#17252e'; c.fillRect(0, 0, w, h); }
    const layer = this.rippleLayer, r = layer.getContext('2d');
    r.clearRect(0, 0, layer.width, layer.height); r.save(); r.scale(layer.width / w, layer.height / h);
    for (const ring of this.rings) {
      ring.age += dt; const alpha = Math.max(0, 1 - ring.age / 1.6) * .28 * ring.strength;
      r.strokeStyle = `rgba(210,230,242,${alpha})`; r.lineWidth = .7;
      r.beginPath(); r.ellipse(ring.x, ring.y, 2 + ring.age * 65, 1 + ring.age * 39, 0, 0, Math.PI * 2); r.stroke();
    }
    r.restore();
    if (this.background) { r.globalCompositeOperation = 'destination-in'; r.drawImage(this.alphaMask, 0, 0); r.globalCompositeOperation = 'source-over'; }
    c.drawImage(layer, 0, 0, w, h); this.rings = this.rings.filter(ring => ring.age < 1.6);
  }
  dispose() { this.canvas.remove(); }
}
