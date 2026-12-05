import { paintSky } from './sky.js';

/** Original procedural plate: broken cloud light and branches, no remote assets.
 * The reflected world gives small normal changes something legible to bend.
 */
export function paintReflectedCanopy(ctx, size, { seed = 17, warmth = 0 } = {}) {
  paintSky(ctx, size, size, {
    zenith: [66, 87, 105], horizon: [165 + warmth, 180, 188 - warmth],
    cloudShadow: [77, 92, 106], cloudLit: [223, 231, 233], coverage: .35,
    softness: .28, detail: .7, sun: [.65, .35], sunStrength: .45,
    sunRadius: .34, scale: 2, seed,
  });
  let state = seed >>> 0;
  const rnd = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 4294967296);
  ctx.save(); ctx.lineCap = 'round';
  function branch(x, y, angle, length, width, depth) {
    const endX = x + Math.cos(angle) * length, endY = y + Math.sin(angle) * length;
    ctx.strokeStyle = depth > 2 ? 'rgba(12,26,29,.78)' : 'rgba(23,42,43,.66)';
    ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(angle + .17) * length * .5,
      y + Math.sin(angle + .17) * length * .5, endX, endY); ctx.stroke();
    if (depth <= 0) return;
    branch(endX, endY, angle + (rnd() - .5) * .34, length * .71, width * .66, depth - 1);
    branch(x + (endX - x) * .65, y + (endY - y) * .65,
      angle + (rnd() < .5 ? -1 : 1) * (.4 + rnd() * .48), length * .56, width * .46, depth - 1);
  }
  branch(-size * .12, size * .96, -.83, size * .42, size * .048, 6);
  branch(size * 1.06, size * 1.05, -2.0, size * .38, size * .031, 6);
  branch(size * 1.05, size * .08, 2.63, size * .24, size * .018, 5);
  ctx.restore();
}
