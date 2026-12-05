import { tracePath } from './puddle-shape.js';
import { groundNoise } from './asphalt.js';
import { GROUND_MATERIALS, sampleGroundHeight } from './ground-materials.js';

/** RGB, fully opaque depth proxy. Transparent white masks lose their soft
 * edge when sampled in the red channel; always composite onto black first. */
export function paintPuddleMask(ctx, width, height, scene, blur = 6) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, width, height);
  ctx.save(); ctx.scale(width / scene.width, height / scene.height);
  ctx.filter = `blur(${blur * width / scene.width}px)`; ctx.fillStyle = '#fff'; tracePath(ctx, scene.blobs); ctx.fill(); ctx.restore();
  const image = ctx.getImageData(0, 0, width, height);
  const fringe = scene.groundId === 'pavers' && scene.shoreCanvas && scene.shoreCanvas !== ctx.canvas
    ? scene.shoreCanvas.getContext('2d').getImageData(0, 0, scene.shoreCanvas.width, scene.shoreCanvas.height).data : null;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4, old = image.data[i] / 255;
    // Aggregate-sized irregularities affect only the waterline, not the pool interior.
    const detail = (groundNoise(x * scene.width / width / 4, y * scene.height / height / 4) - .5) * .3 * 4 * old * (1 - old);
    const profile = GROUND_MATERIALS[scene.groundId ?? 'asphalt'];
    const terrain = scene.groundMap ? sampleGroundHeight(scene.groundMap, x / width, y / height) : .49;
    // Local aggregate and slab height break up only the shallow contact zone.
    const contact = (0.49 - terrain) / profile.contact * 4 * old * (1 - old) * .18;
    let channel = 0;
    if (fringe) {
      const fx = Math.min(scene.shoreCanvas.width - 1, Math.floor(x / width * scene.shoreCanvas.width));
      const fy = Math.min(scene.shoreCanvas.height - 1, Math.floor(y / height * scene.shoreCanvas.height));
      const damp = fringe[(fy * scene.shoreCanvas.width + fx) * 4] / 255;
      channel = Math.max(0, .42 - terrain) * damp * 3.5;
    }
    const value = Math.round(Math.max(0, Math.min(1, Math.max(old + detail + contact, channel))) * 255);
    image.data[i] = image.data[i + 1] = image.data[i + 2] = value; image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
}

export function paintWetGround(ctx, width, height, scene) {
  ctx.drawImage(scene.road, 0, 0, width, height);
  const image = ctx.getImageData(0, 0, width, height);
  const shore = scene.shoreCanvas;
  const mask = shore.getContext('2d').getImageData(0, 0, shore.width, shore.height).data;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = x / Math.max(1, width - 1), v = y / Math.max(1, height - 1), i = (y * width + x) * 4;
    const mi = (Math.min(shore.height - 1, Math.floor(v * shore.height)) * shore.width + Math.min(shore.width - 1, Math.floor(u * shore.width))) * 4;
    const edgeWet = mask[mi] / 255;
    const wet = Math.max(scene.wetness.sample(u, v), edgeWet * .78);
    // Wet binder darkens gradually but never becomes a black stamped circle.
    const darken = GROUND_MATERIALS[scene.groundId ?? 'asphalt'].wetDarken;
    const factor = 1 - wet * darken;
    image.data[i] *= factor; image.data[i + 1] *= factor; image.data[i + 2] *= 1 - wet * darken * .94;
  }
  ctx.putImageData(image, 0, 0);
}
