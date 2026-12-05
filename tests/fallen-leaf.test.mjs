import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.min.js';
import { createFallenLeaf, createFallenLeafGeometry, fallenLeafVertex, fallenLeafFragment } from '../core/puddle3d/fallen-leaf.js';

test('fallen leaf is a finite, indexed, metre-scale curled surface with a stem', () => {
  const geometry = createFallenLeafGeometry(), bounds = geometry.boundingBox;
  const size = bounds.getSize(new THREE.Vector3());
  assert.ok(Math.abs(size.z - 0.20) < 1e-7);
  assert.ok(size.x > 0.065 && size.x < 0.095);
  assert.ok(bounds.min.y >= 0 && bounds.max.y < 0.012);
  assert.ok(size.y > 0.003, 'surface should have millimetre-scale relief');
  assert.ok(bounds.containsPoint(new THREE.Vector3(0, 0.003, 0)));
  assert.ok(Number.isFinite(geometry.boundingSphere.radius));
  const count = geometry.attributes.position.count;
  for (const key of ['position', 'normal', 'color', 'uv']) {
    assert.equal(geometry.attributes[key].count, count);
    assert.ok(geometry.attributes[key].array.every(Number.isFinite), key);
  }
  assert.ok(geometry.index.count > 3000 && geometry.index.count < 6000);
  assert.ok(geometry.index.array.every(i => i >= 0 && i < count));
  assert.ok(geometry.attributes.uv.array.some(value => value < 0), 'stem marker exists');
  assert.ok(geometry.attributes.color.array.every(value => value >= 0 && value <= 1));
  geometry.dispose();
});

test('blade has no degenerate triangles and normals face above the water', () => {
  const geometry = createFallenLeafGeometry(), p = geometry.attributes.position;
  const normal = geometry.attributes.normal, index = geometry.index.array;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < index.length; i += 3) {
    a.fromBufferAttribute(p, index[i]); b.fromBufferAttribute(p, index[i + 1]); c.fromBufferAttribute(p, index[i + 2]);
    const area = b.sub(a).cross(c.sub(a));
    assert.ok(area.lengthSq() > 1e-18, `triangle ${i / 3} must have area`);
    if (i < geometry.userData.fallenLeaf.bladeIndexCount) assert.ok(area.y > 0);
  }
  for (let i = 0; i < normal.count; i++) {
    a.fromBufferAttribute(normal, i);
    assert.ok(Math.abs(a.length() - 1) < 1e-5);
    if (i < geometry.userData.fallenLeaf.stemVertexStart) assert.ok(a.y > 0.3);
  }
  geometry.dispose();
});

test('outline and wet colors are deterministic, asymmetric, and seed-sensitive', () => {
  const a = createFallenLeafGeometry({ seed: 27 }), b = createFallenLeafGeometry({ seed: 27 });
  const c = createFallenLeafGeometry({ seed: 92 });
  for (const key of ['position', 'normal', 'color', 'uv']) {
    assert.deepEqual(a.attributes[key].array, b.attributes[key].array);
  }
  assert.deepEqual(a.index.array, b.index.array);
  assert.notDeepEqual(a.attributes.position.array, c.attributes.position.array);
  assert.notDeepEqual(a.attributes.color.array, c.attributes.color.array);
  const p = a.attributes.position;
  const left = p.getX(1 + 20 * 17), right = p.getX(1 + 20 * 17 + 16);
  const mid = p.getX(1 + 20 * 17 + 8);
  assert.ok(Math.abs((right - mid) - (mid - left)) > 0.001);
  for (const geometry of [a, b, c]) geometry.dispose();
});

test('18–22 cm options scale all geometry, with invalid input rejected', () => {
  const short = createFallenLeafGeometry({ length: 0.18 }), long = createFallenLeafGeometry({ length: 0.22 });
  const a = short.attributes.position.array, b = long.attributes.position.array;
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs(b[i] - a[i] * 22 / 18) < 1e-7);
  for (const length of [0, -0.2, NaN, Infinity]) assert.throws(() => createFallenLeafGeometry({ length }), RangeError);
  assert.throws(() => createFallenLeafGeometry({ seed: NaN }), TypeError);
  short.dispose(); long.dispose();
});

test('mesh exposes actual shaders, retains injected light uniforms, and disposes once', () => {
  const shared = { value: 0.42 }, leaf = createFallenLeaf({ uniforms: { uLeafSunPower: shared } });
  const scene = new THREE.Scene(); scene.add(leaf);
  assert.ok(leaf.isMesh); assert.equal(leaf.material.vertexColors, true);
  assert.equal(leaf.material.vertexShader, fallenLeafVertex);
  assert.equal(leaf.material.fragmentShader, fallenLeafFragment);
  assert.equal(leaf.material.uniforms.uLeafSunPower, shared);
  assert.equal(leaf.material.side, THREE.DoubleSide);
  assert.ok(fallenLeafFragment.includes('#include <tonemapping_fragment>'));
  assert.ok(fallenLeafFragment.includes('#include <colorspace_fragment>'));
  assert.deepEqual(leaf.position.toArray(), [0, 0, 0]);
  let geometryDisposals = 0, materialDisposals = 0;
  leaf.geometry.addEventListener('dispose', () => geometryDisposals++);
  leaf.material.addEventListener('dispose', () => materialDisposals++);
  leaf.dispose(); leaf.dispose();
  assert.equal(geometryDisposals, 1); assert.equal(materialDisposals, 1);
  assert.equal(leaf.parent, null); assert.equal(scene.children.length, 0);
  assert.equal(shared.value, 0.42);
});

import {RippleField} from '../core/puddle3d/model.js';
test('water-height sampling for the leaf is finite and bilinear',()=>{const f=new RippleField(8);f.height.fill(.002);assert.ok(Math.abs(f.sampleHeight(.5,.25)-.002)<1e-8);assert.equal(f.sampleHeight(NaN,0),0);f.height.fill(0);f.impact(.5,.25,1);f.update(.04);assert.ok(Number.isFinite(f.sampleHeight(.5,.25)));});
