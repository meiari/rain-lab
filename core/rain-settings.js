/** Stable, renderer-independent API. All spatial values are normalized 0..1. */
export const DEFAULT_RAIN = Object.freeze({ intensity: 1, area: 'all', x: .5, y: .5, radius: .24 });
const bounded = (value, old, low, high) => Number.isFinite(Number(value))
  ? Math.min(high, Math.max(low, Number(value))) : old;
export function normalizeRainSettings(patch = {}, current = DEFAULT_RAIN) {
  return {
    intensity: bounded(patch.intensity ?? current.intensity, current.intensity, 0, 2),
    area: ['all', 'spot'].includes(patch.area) ? patch.area : current.area,
    x: bounded(patch.x ?? current.x, current.x, 0, 1),
    y: bounded(patch.y ?? current.y, current.y, 0, 1),
    radius: bounded(patch.radius ?? current.radius, current.radius, .05, .6),
  };
}
export function sampleRainPosition(settings, width, height, random = Math.random) {
  if (settings.area === 'all') return [random() * width, random() * height];
  const radius = settings.radius * Math.min(width, height);
  // Rejection sampling avoids a dense artificial line along viewport edges.
  for (let attempt = 0; attempt < 32; attempt++) {
    const angle = random() * Math.PI * 2;
    const r = Math.sqrt(random()) * radius;
    const x = settings.x * width + Math.cos(angle) * r;
    const y = settings.y * height + Math.sin(angle) * r;
    if (x >= 0 && x <= width && y >= 0 && y <= height) return [x, y];
  }
  return [settings.x * width, settings.y * height];
}
export function rainArea(settings, width, height) {
  return settings.area === 'all' ? width * height :
    Math.min(width * height, Math.PI * (settings.radius * Math.min(width, height)) ** 2);
}
