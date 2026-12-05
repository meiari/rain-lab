
const TAU = Math.PI * 2;
const TRACE_STEPS = 256;

/**
 * A puddle as a handful of analytic blobs: r(angle) is a base radius plus a
 * few harmonics. Hit-testing is then a distance comparison rather than a
 * canvas path query, which keeps it independent of the current transform.
 */
export function createBlobs(width, height, { count = 3, scale = 1, roughness = 1, edgeDetail = 0, random = Math.random } = {}) {
  const range = (min, max) => min + random() * (max - min);
  const short = Math.min(width, height);
  const total = Math.max(1, count);

  return Array.from({ length: total }, (_, i) => {
    const blob = {
      cx: width * range(0.35, 0.65) + (i - (total - 1) / 2) * short * 0.24,
      cy: height * range(0.4, 0.6) + (i % 2 ? short * 0.1 : -short * 0.09),
      base: short * range(0.2, 0.32) * scale,
      harmonics: [
        { k: 2, amp: range(0.08, 0.2) * roughness, phase: random() * TAU },
        { k: 3, amp: range(0.05, 0.14) * roughness, phase: random() * TAU },
        { k: 5, amp: range(0.03, 0.08) * roughness, phase: random() * TAU },
        { k: 7, amp: range(0.015, 0.045) * roughness, phase: random() * TAU },
      ],
    };

    if (edgeDetail > 0) blob.harmonics.push(
      { k: 13, amp: .014 * edgeDetail, phase: blob.harmonics[0].phase + 1.37 },
      { k: 29, amp: .007 * edgeDetail, phase: blob.harmonics[1].phase + 2.71 },
      { k: 47, amp: .003 * edgeDetail, phase: blob.harmonics[2].phase + 4.18 }
    );
    // The outline never changes once built, and it is laid down several times
    // a frame (fill, clip, stroke), so bake the points now.
    blob.outline = [];
    for (let s = 0; s <= TRACE_STEPS; s++) {
      const angle = (s / TRACE_STEPS) * TAU;
      const r = radiusAt(blob, angle);
      blob.outline.push(blob.cx + Math.cos(angle) * r, blob.cy + Math.sin(angle) * r);
    }
    return blob;
  });
}

export function radiusAt(blob, angle) {
  let factor = 1;
  for (const harmonic of blob.harmonics) {
    factor += harmonic.amp * Math.sin(harmonic.k * angle + harmonic.phase);
  }
  return blob.base * factor;
}

export function isInside(blobs, x, y) {
  for (const blob of blobs) {
    const dx = x - blob.cx;
    const dy = y - blob.cy;
    const distance = Math.hypot(dx, dy);
    if (distance > blob.base * 1.5) continue;
    if (distance < radiusAt(blob, Math.atan2(dy, dx))) return true;
  }
  return false;
}

/** Lays the outline into the context's current path (for fill or clip). */
export function tracePath(ctx, blobs) {
  ctx.beginPath();
  for (const blob of blobs) {
    const points = blob.outline;
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
  }
}

