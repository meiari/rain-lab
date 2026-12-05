import * as THREE from '../../vendor/three/three.module.min.js';

/** Original, metre-scale fallen leaf. No textures, downloads, or animation clock.
 * The blade runs along +z, with the stem at -z. Local y is millimetres above 0.
 * Exporters need position/normal/uv/color attributes and the usual Three matrices.
 * Color attributes and lighting uniforms are scene-linear; tone mapping happens
 * through the renderer's normal chunks, including a linear offscreen pass.
 */
export const fallenLeafVertex = /* glsl */`
varying vec3 vLeafWorld;
varying vec3 vLeafNormal;
varying vec3 vLeafColor;
varying vec2 vLeafUV;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vLeafWorld = world.xyz;
  // normalMatrix supports non-uniform mesh scaling. Undo the camera rotation
  // to get a world normal for the world-space light and camera positions.
  vLeafNormal = normalize((vec4(normalMatrix * normal, 0.0) * viewMatrix).xyz);
  vLeafColor = color;
  vLeafUV = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const fallenLeafFragment = /* glsl */`
uniform vec3 uLeafSkyColor;
uniform vec3 uLeafGroundColor;
uniform vec3 uLeafSunColor;
uniform vec3 uLeafSunDirection;
uniform float uLeafSkyPower;
uniform float uLeafSunPower;
varying vec3 vLeafWorld;
varying vec3 vLeafNormal;
varying vec3 vLeafColor;
varying vec2 vLeafUV;
void main() {
  vec3 n = normalize(vLeafNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 view = normalize(cameraPosition - vLeafWorld);
  vec3 light = normalize(uLeafSunDirection);
  float side = vLeafUV.x - 0.5;
  float t = vLeafUV.y;
  float blade = step(0.0, t);
  float edge = smoothstep(0.34, 0.5, abs(side));

  // Deliberately uneven branching, a faded midrib, and a quieter dark margin.
  // Derivative AA keeps the submillimetre veins from glittering at puddle scale.
  float midAA = max(fwidth(side), 0.004);
  float midrib = 1.0 - smoothstep(0.007, 0.007 + midAA, abs(side));
  float branchPhase = t * 7.1 - abs(side) * 2.45
    + 0.12 * sin(t * 19.0) + (side < 0.0 ? 0.22 : 0.0);
  float branchDistance = abs(fract(branchPhase + 0.5) - 0.5);
  float branchAA = max(fwidth(branchPhase), 0.012);
  float branches = 1.0 - smoothstep(0.014, 0.014 + branchAA, branchDistance);
  branches *= smoothstep(0.05, 0.18, t) * (1.0 - smoothstep(0.80, 0.96, t));
  branches *= 1.0 - smoothstep(0.28, 0.48, abs(side));
  float veins = blade * max(midrib * 0.14, branches * 0.085);
  vec3 albedo = vLeafColor * (1.0 - edge * blade * 0.10);
  albedo = mix(albedo, albedo * 1.28 + vec3(0.012, 0.007, 0.002), veins);

  float hemi = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 ambient = mix(uLeafGroundColor, uLeafSkyColor, hemi) * uLeafSkyPower;
  float diffuse = max(dot(n, light), 0.0);
  vec3 lit = albedo * (ambient * 0.82 + uLeafSunColor * uLeafSunPower * diffuse);
  vec3 halfVector = normalize(light + view);
  float specular = pow(max(dot(n, halfVector), 0.0), 74.0) * diffuse;
  float fresnel = 0.035 + 0.965 * pow(1.0 - max(dot(n, view), 0.0), 5.0);
  // A thin wet sheen rather than a metallic or varnished highlight.
  lit += uLeafSunColor * uLeafSunPower * specular * 0.13;
  lit += uLeafSkyColor * uLeafSkyPower * fresnel * 0.075;
  gl_FragColor = vec4(max(lit, vec3(0.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Indexed blade + petiole in one geometry. Same options always give the same
 * buffers. Length includes the stem; default is 0.20 m, about 0.084 m wide.
 * uv.y < 0 identifies stem vertices to the shader. No alpha-cutout silhouette.
 */
export function createFallenLeafGeometry({ seed = 27, length = 0.20 } = {}) {
  if (!Number.isFinite(length) || length < 0.01 || length > 1) {
    throw new RangeError('Fallen leaf length must be a finite metre value from 0.01 to 1.');
  }
  if (!Number.isFinite(seed)) throw new TypeError('Fallen leaf seed must be finite.');
  const normalizedSeed = Math.trunc(seed) >>> 0;
  const phase = (normalizedSeed % 65521) * 0.754877666;
  const rows = 42, across = 16, positions = [], colors = [], uvs = [], indices = [];
  const ochre = new THREE.Color(0xa77839), rust = new THREE.Color(0x805025);
  const gold = new THREE.Color(0xad844a), stemColor = new THREE.Color(0x755330);
  const center = t => length * (0.018 * Math.sin(t * Math.PI)
    + 0.012 * Math.sin(t * 5.2 + phase) * Math.sin(t * Math.PI));
  const elevation = (t, s) => length * (0.008 + 0.007 * Math.sin(t * Math.PI)
    + 0.011 * (1 - s * s) * Math.sin(t * Math.PI)
    + Math.pow(Math.abs(s), 3) * (0.017 + 0.010 * Math.sin(t * 8.2 + s * 1.7 + phase))
    + 0.007 * s * Math.sin(t * 5.4 + phase)
    + 0.012 * Math.pow(t, 8));
  function add(x, y, z, u, v, color) {
    const index = positions.length / 3;
    positions.push(x, y, z); uvs.push(u, v); colors.push(color.r, color.g, color.b);
    return index;
  }
  function bladeVertex(t, s) {
    const a = Math.abs(s), side = s < 0 ? -1 : 1;
    const fullness = Math.pow(Math.sin(Math.PI * t), 0.78) * (1.09 - 0.27 * t);
    const asymmetry = side < 0 ? 0.95 + 0.055 * Math.sin(t * 9.8 + phase)
      : 1.055 + 0.060 * Math.sin(t * 12.4 + phase + 1.1);
    // Restrained irregular teeth and a shallow worn notch, not mirror symmetry.
    const teeth = 1 + 0.018 * Math.sin(t * 78.0 + phase + side)
      + 0.011 * Math.sin(t * 133.0 + side * 2.3);
    const notch = side > 0 ? 1 - 0.095 * Math.exp(-Math.pow((t - 0.635) / 0.031, 2)) : 1;
    const width = length * 0.208 * fullness * asymmetry * teeth * notch;
    const mottling = clamp(0.28 + 0.17 * Math.sin(t * 16.8 + s * 4.1 + phase)
      + 0.11 * Math.sin(t * 34.7 - s * 8.3 + phase * 0.3) + a * 0.14, 0, 0.78);
    const color = ochre.clone().lerp(rust, mottling);
    color.lerp(gold, 0.10 + 0.12 * Math.sin(t * 7.4 + s * 1.7 + phase) ** 2);
    return add(center(t) + s * width, elevation(t, s), length * (-0.34 + 0.84 * t),
      s * 0.5 + 0.5, t, color);
  }
  // Single vertices at both pointed ends avoid collapsed quads and bad normals.
  const base = bladeVertex(0, 0), grid = [];
  for (let row = 1; row < rows; row++) {
    const ring = [];
    for (let column = 0; column <= across; column++) ring.push(bladeVertex(row / rows, column / across * 2 - 1));
    grid.push(ring);
  }
  const tip = bladeVertex(1, 0);
  for (let j = 0; j < across; j++) indices.push(base, grid[0][j], grid[0][j + 1]);
  for (let row = 0; row < grid.length - 1; row++) {
    for (let j = 0; j < across; j++) {
      const a = grid[row][j], b = grid[row][j + 1], c = grid[row + 1][j], d = grid[row + 1][j + 1];
      indices.push(a, c, b, b, c, d);
    }
  }
  for (let j = 0; j < across; j++) indices.push(grid.at(-1)[j], tip, grid.at(-1)[j + 1]);
  const bladeIndexCount = indices.length;

  // Bent six-sided petiole, joined into this mesh for a single draw/export.
  const stemStart = positions.length / 3, stemRings = 11, sides = 6;
  for (let ring = 0; ring < stemRings; ring++) {
    const t = ring / (stemRings - 1), radius = length * (0.0028 + 0.0022 * t);
    const x = center(0) + length * 0.035 * (1 - t) ** 2;
    const y = elevation(0, 0) + length * 0.004 * Math.sin(t * Math.PI);
    for (let j = 0; j < sides; j++) {
      const angle = j / sides * Math.PI * 2;
      const color = stemColor.clone().multiplyScalar(0.88 + 0.12 * Math.sin(angle));
      add(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius,
        length * (-0.5 + 0.16 * t), j / sides, -0.2 - 0.1 * t, color);
    }
  }
  for (let ring = 0; ring < stemRings - 1; ring++) {
    for (let j = 0; j < sides; j++) {
      const a = stemStart + ring * sides + j, b = stemStart + ring * sides + (j + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  for (let j = 1; j < sides - 1; j++) {
    indices.push(stemStart, stemStart + j + 1, stemStart + j);
    const end = stemStart + (stemRings - 1) * sides;
    indices.push(end, end + j, end + j + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  geometry.userData.fallenLeaf = { seed: normalizedSeed, length, bladeIndexCount, stemVertexStart: stemStart };
  return geometry;
}

/** Returns a THREE.Mesh ready for scene.add(). The caller sets position/rotation.
 * Optional uniforms are standard {value: ...} objects, retained by reference so
 * the host can share lighting controls. No caller textures/resources are owned.
 * mesh.dispose() detaches it and disposes its own geometry/material exactly once.
 */
export function createFallenLeaf({ seed = 27, length = 0.20, uniforms = {} } = {}) {
  const geometry = createFallenLeafGeometry({ seed, length });
  const material = new THREE.ShaderMaterial({
    name: 'Wet fallen leaf', vertexShader: fallenLeafVertex, fragmentShader: fallenLeafFragment,
    vertexColors: true, side: THREE.DoubleSide, depthWrite: true, transparent: false,
    uniforms: {
      uLeafSkyColor: { value: new THREE.Color(0.60, 0.69, 0.68) },
      uLeafGroundColor: { value: new THREE.Color(0.15, 0.12, 0.09) },
      uLeafSunColor: { value: new THREE.Color(0.93, 0.87, 0.73) },
      uLeafSunDirection: { value: new THREE.Vector3(-3, 6, -2).normalize() },
      uLeafSkyPower: { value: 1.0 }, uLeafSunPower: { value: 0.75 }, ...uniforms,
    },
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Fallen leaf';
  let disposed = false;
  mesh.dispose = () => {
    if (disposed) return;
    disposed = true; mesh.removeFromParent(); geometry.dispose(); material.dispose();
  };
  return mesh;
}
