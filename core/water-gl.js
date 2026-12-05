const QUAD_VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

// Height field integrated as a damped wave equation. R holds height, G holds
// velocity; drops arrive as gaussian impulses through a uniform array.
const SIM_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 oState;

uniform sampler2D uState;
uniform sampler2D uMask;
uniform vec2 uTexel;
uniform vec2 uSize;
uniform float uTension;
uniform float uDamping;
uniform int uDropCount;
uniform vec4 uDrops[24]; // xy = uv, z = radius in cells, w = strength

void main() {
  vec2 state = texture(uState, vUv).rg;
  float height = state.r;
  float velocity = state.g;

  float left  = texture(uState, vUv - vec2(uTexel.x, 0.0)).r;
  float right = texture(uState, vUv + vec2(uTexel.x, 0.0)).r;
  float down  = texture(uState, vUv - vec2(0.0, uTexel.y)).r;
  float up    = texture(uState, vUv + vec2(0.0, uTexel.y)).r;

  velocity += ((left + right + up + down) * 0.25 - height) * uTension;
  velocity *= uDamping;
  height += velocity;

  vec2 cell = vUv * uSize;
  for (int i = 0; i < 24; i++) {
    if (i >= uDropCount) break;
    vec4 drop = uDrops[i];
    float d = length(cell - drop.xy * uSize) / max(0.5, drop.z);
    height += drop.w * exp(-d * d);
  }

  // Absorb at the borders and outside the water, so nothing bounces back in.
  float border = smoothstep(0.0, 0.02, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
  float absorb = mix(0.82, 1.0, border * texture(uMask, vUv).r);
  height *= absorb;
  velocity *= absorb;

  oState = vec4(height, velocity, 0.0, 1.0);
}`;

/**
 * Shading pass. The normal comes from the height gradient; everything else is
 * ordinary optics — refract what is under the water, reflect what is above it,
 * mix by Fresnel, and add a specular lobe. The sharp highlights riding the
 * ripple crests are what make it read as water rather than as drawn circles.
 */
const RENDER_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 oColor;

uniform sampler2D uState;
uniform sampler2D uBackground;
uniform sampler2D uEnv;
uniform sampler2D uMask;
uniform vec2 uTexel;
uniform float uNormalScale;
uniform float uRefract;
uniform float uDispersion;
uniform float uReflect;
uniform float uF0;
uniform float uEnvScale;
uniform vec2 uEnvTile;
uniform vec2 uEnvOffset;
uniform float uSpecPower;
uniform float uSpecIntensity;
uniform float uCaustic;
uniform float uExposure;
uniform vec3 uLightDir;
uniform vec3 uWaterTint;
uniform vec3 uFlash;
uniform vec3 uViewDir;
uniform float uRoughness;
uniform float uTime;

void main() {
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec3 background = texture(uBackground, uv).rgb;
  float mask = texture(uMask, uv).r;

  if (mask <= 0.002) {
    oColor = vec4((background + uFlash) * uExposure, 1.0);
    return;
  }

  float depth = smoothstep(0.03, 0.95, mask);
  float height = texture(uState, uv).r;
  float left  = texture(uState, uv - vec2(uTexel.x, 0.0)).r;
  float right = texture(uState, uv + vec2(uTexel.x, 0.0)).r;
  float down  = texture(uState, uv - vec2(0.0, uTexel.y)).r;
  float up    = texture(uState, uv + vec2(0.0, uTexel.y)).r;

  vec3 normal = normalize(vec3((left - right) * uNormalScale * depth, (down - up) * uNormalScale * depth, 1.0));
  vec3 view = normalize(uViewDir);
  // Tiny crossed capillary slopes supplement, never replace, impact waves.
  vec2 micro = vec2(sin(uv.x * 710.0 + uv.y * 241.0 + uTime * 1.3),
                    cos(uv.y * 617.0 - uv.x * 193.0 - uTime * 1.1));
  normal = normalize(normal + vec3(micro * uRoughness * 0.012, 0.0));

  vec2 offset = normal.xy * uRefract * depth;
  vec3 refracted;
  refracted.r = texture(uBackground, uv + offset * (1.0 + uDispersion)).r;
  refracted.g = texture(uBackground, uv + offset).g;
  refracted.b = texture(uBackground, uv + offset * (1.0 - uDispersion)).b;
  refracted *= mix(vec3(1.0), uWaterTint, depth * 0.65);

  vec3 bounce = reflect(-view, normal);
  // envTile 0 reflects a sky so distant that every point sees the same patch;
  // envTile 1 maps the sky across the surface, the way a mirror shows a scene.
  // Keep the flat reflection anchored; clamp instead of wrapping a non-tiling scene.
  vec2 envUv = clamp(vec2(0.5) + (uv - 0.5) * uEnvTile +
    (bounce.xy - reflect(-view, vec3(0, 0, 1)).xy) * uEnvScale + uEnvOffset, 0.005, 0.995);
  // A bounded four-tap lobe avoids razor-sharp, plastic-looking reflections.
  vec2 blur = vec2((uRoughness + (1.0 - depth) * 0.45) * 0.009);
  vec3 reflected = (texture(uEnv, envUv + blur).rgb + texture(uEnv, envUv - blur).rgb +
    texture(uEnv, envUv + vec2(blur.x, -blur.y)).rgb +
    texture(uEnv, envUv + vec2(-blur.x, blur.y)).rgb) * 0.25;

  float fresnel = uF0 + (1.0 - uF0) * pow(1.0 - max(dot(normal, view), 0.0), 5.0);
  vec3 color = mix(refracted, reflected, clamp(fresnel * uReflect, 0.0, 1.0));

  vec3 halfway = normalize(uLightDir + view);
  color += vec3(pow(max(dot(normal, halfway), 0.0), uSpecPower) * uSpecIntensity);

  // Crests focus light, troughs spread it — a cheap stand-in for caustics.
  // Clamped, or a deep crater drives the colour to black.
  color *= 1.0 + clamp(height * uCaustic, -0.5, 1.3);

  // Thin meniscus: keep shore detail and slightly darken the wet edge.
  color *= 0.97 + 0.03 * depth;
  color = mix(background, color, smoothstep(0.02, 0.92, mask));
  oColor = vec4((color + uFlash) * uExposure, 1.0);
}`;

// Instanced billboards, shaded as little spheres so airborne spray catches the
// same light as the surface below it.
const DROP_VERT = `#version 300 es
in vec2 aQuad;
in vec4 aDrop; // xy = centre in px, z = radius in px, w = alpha
out vec2 vLocal;
out float vAlpha;
uniform vec2 uResolution;
void main() {
  vLocal = aQuad;
  vAlpha = aDrop.w;
  vec2 pos = aDrop.xy + aQuad * aDrop.z;
  vec2 clip = (pos / uResolution) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

const DROP_FRAG = `#version 300 es
precision highp float;
in vec2 vLocal;
in float vAlpha;
out vec4 oColor;
uniform vec3 uLightDir;
uniform vec3 uTint;
uniform float uShadow;
void main() {
  float r2 = dot(vLocal, vLocal);
  if (r2 > 1.0) discard;

  if (uShadow > 0.5) {
    oColor = vec4(0.0, 0.0, 0.0, vAlpha * 0.4 * smoothstep(1.0, 0.1, r2));
    return;
  }

  vec3 normal = vec3(vLocal, sqrt(max(0.0, 1.0 - r2)));
  float diffuse = 0.3 + 0.7 * max(dot(normal, uLightDir), 0.0);
  vec3 halfway = normalize(uLightDir + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(normal, halfway), 0.0), 40.0);
  vec3 color = uTint * diffuse + vec3(spec);
  oColor = vec4(color, vAlpha * smoothstep(1.0, 0.7, r2));
}`;

const DEFAULTS = {
  viewDir: [0, 0.78, 0.63],
  roughness: 0.18,
  simScale: 0.34,
  simMin: 96,
  simMax: 384,
  steps: 1,
  stepInterval: 1,
  tension: 0.28,
  damping: 0.985,
  normalScale: 26,
  refract: 0.09,
  dispersion: 0.04,
  reflect: 1,
  f0: 0.03,
  envScale: 0.5,
  envTile: [0, 0],
  specPower: 90,
  specIntensity: 0.55,
  caustic: 1.4,
  exposure: 1,
  lightDir: [-0.4, -0.7, 0.58],
  waterTint: [0.86, 0.93, 1],
  dropTint: [0.72, 0.84, 0.95],
};

export class WaterGL {
  static isSupported() {
    try {
      const probe = document.createElement("canvas").getContext("webgl2");
      const supported = Boolean(probe && probe.getExtension("EXT_color_buffer_float"));
      probe?.getExtension("WEBGL_lose_context")?.loseContext();
      return supported;
    } catch {
      return false;
    }
  }

  constructor(gl, config = {}) {
    this.gl = gl;
    this.config = { ...DEFAULTS, ...config };
    this.pendingDrops = [];
    this.flash = [0, 0, 0];
    this.envOffset = new Float32Array([0, 0]);
    this._stepCounter = 0;

    if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("Floating-point water targets unavailable");
    this.linearFloat = Boolean(gl.getExtension("OES_texture_float_linear"));

    this.simProgram = createProgram(gl, QUAD_VERT, SIM_FRAG);
    this.renderProgram = createProgram(gl, QUAD_VERT, RENDER_FRAG);
    this.dropProgram = createProgram(gl, DROP_VERT, DROP_FRAG);

    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    this.dropQuad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dropQuad);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    this.dropInstances = gl.createBuffer();
    this.dropData = new Float32Array(0);

    this.background = createTexture(gl);
    this.environment = createTexture(gl, gl.LINEAR, gl.REPEAT);
    this.mask = createTexture(gl);
    setSolidTexture(gl, this.mask, [255, 255, 255, 255]);

    this.states = [null, null];
    this.framebuffers = [null, null];
    this.current = 0;
  }

  resizeSim(width, height) {
    const gl = this.gl;
    const { simScale, simMin, simMax } = this.config;
    const aspect = width / height;
    let simHeight = clamp(Math.round(height * simScale), simMin, simMax);
    let simWidth = clamp(Math.round(simHeight * aspect), simMin, simMax);
    simHeight = clamp(Math.round(simWidth / aspect), simMin, simMax);

    this.simWidth = simWidth;
    this.simHeight = simHeight;

    for (let i = 0; i < 2; i++) {
      if (this.states[i]) gl.deleteTexture(this.states[i]);
      if (this.framebuffers[i]) gl.deleteFramebuffer(this.framebuffers[i]);

      const texture = createTexture(gl, this.linearFloat ? gl.LINEAR : gl.NEAREST);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, simWidth, simHeight, 0, gl.RGBA, gl.HALF_FLOAT, null);

      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.deleteTexture(texture); gl.deleteFramebuffer(framebuffer);
        throw new Error("Incomplete water framebuffer");
      }
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);

      this.states[i] = texture;
      this.framebuffers[i] = framebuffer;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  setBackground(source) {
    uploadTexture(this.gl, this.background, source);
  }

  setEnvironment(source) {
    uploadTexture(this.gl, this.environment, source);
  }

  setMask(source) {
    if (source) uploadTexture(this.gl, this.mask, source);
    else setSolidTexture(this.gl, this.mask, [255, 255, 255, 255]);
  }

  /** x, y in 0..1 uv; radius in uv of the shorter axis; strength in height. */
  drop(x, y, radius, strength) {
    if (this.pendingDrops.length >= 24) return;
    this.pendingDrops.push([x, y, Math.max(0.6, radius * Math.min(this.simWidth, this.simHeight)), strength]);
  }

  step() {
    const gl = this.gl;
    const { tension, damping, steps, stepInterval } = this.config;

    this._stepCounter += 1;
    if (this._stepCounter % stepInterval !== 0) return;

    gl.disable(gl.BLEND);
    gl.viewport(0, 0, this.simWidth, this.simHeight);
    gl.useProgram(this.simProgram);
    bindQuad(gl, this.simProgram, this.quad);

    gl.uniform2f(loc(gl, this.simProgram, "uTexel"), 1 / this.simWidth, 1 / this.simHeight);
    gl.uniform2f(loc(gl, this.simProgram, "uSize"), this.simWidth, this.simHeight);
    gl.uniform1f(loc(gl, this.simProgram, "uTension"), tension);
    gl.uniform1f(loc(gl, this.simProgram, "uDamping"), damping);
    gl.uniform1i(loc(gl, this.simProgram, "uState"), 0);
    gl.uniform1i(loc(gl, this.simProgram, "uMask"), 1);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.mask);

    for (let i = 0; i < steps; i++) {
      // Drops only land on the first substep, or they would be injected twice.
      const drops = i === 0 ? this.pendingDrops : [];
      gl.uniform1i(loc(gl, this.simProgram, "uDropCount"), drops.length);
      if (drops.length) {
        const packed = new Float32Array(drops.length * 4);
        drops.forEach((drop, index) => packed.set(drop, index * 4));
        gl.uniform4fv(loc(gl, this.simProgram, "uDrops[0]"), packed);
      }

      const source = this.current;
      const target = 1 - this.current;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.states[source]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffers[target]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.current = target;
    }

    this.pendingDrops.length = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  render(width, height, droplets) {
    const gl = this.gl;
    const config = this.config;

    gl.viewport(0, 0, width, height);
    gl.disable(gl.BLEND);
    gl.useProgram(this.renderProgram);
    bindQuad(gl, this.renderProgram, this.quad);

    const program = this.renderProgram;
    gl.uniform2f(loc(gl, program, "uTexel"), 1 / this.simWidth, 1 / this.simHeight);
    gl.uniform1f(loc(gl, program, "uNormalScale"), config.normalScale);
    gl.uniform1f(loc(gl, program, "uRefract"), config.refract);
    gl.uniform1f(loc(gl, program, "uDispersion"), config.dispersion);
    gl.uniform1f(loc(gl, program, "uReflect"), config.reflect);
    gl.uniform1f(loc(gl, program, "uF0"), config.f0);
    gl.uniform1f(loc(gl, program, "uEnvScale"), config.envScale);
    gl.uniform2fv(loc(gl, program, "uEnvTile"), config.envTile);
    gl.uniform2fv(loc(gl, program, "uEnvOffset"), this.envOffset);
    gl.uniform1f(loc(gl, program, "uSpecPower"), config.specPower);
    gl.uniform1f(loc(gl, program, "uSpecIntensity"), config.specIntensity);
    gl.uniform1f(loc(gl, program, "uCaustic"), config.caustic);
    gl.uniform1f(loc(gl, program, "uExposure"), config.exposure);
    gl.uniform3fv(loc(gl, program, "uLightDir"), normalize(config.lightDir));
    gl.uniform3fv(loc(gl, program, "uWaterTint"), config.waterTint);
    gl.uniform3fv(loc(gl, program, "uFlash"), this.flash);
    gl.uniform3fv(loc(gl, program, "uViewDir"), normalize(config.viewDir));
    gl.uniform1f(loc(gl, program, "uRoughness"), config.roughness);
    gl.uniform1f(loc(gl, program, "uTime"), this.time ?? 0);

    bindTextures(gl, program, [
      ["uState", this.states[this.current]],
      ["uBackground", this.background],
      ["uEnv", this.environment],
      ["uMask", this.mask],
    ]);

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (droplets && droplets.length) this._renderDroplets(width, height, droplets);
  }

  _renderDroplets(width, height, droplets) {
    const gl = this.gl;
    const needed = droplets.length * 4;
    if (this.dropData.length < needed) this.dropData = new Float32Array(needed * 2);

    gl.useProgram(this.dropProgram);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(loc(gl, this.dropProgram, "uResolution"), width, height);
    gl.uniform3fv(loc(gl, this.dropProgram, "uLightDir"), normalize(this.config.lightDir));
    gl.uniform3fv(loc(gl, this.dropProgram, "uTint"), this.config.dropTint);

    const quadLocation = gl.getAttribLocation(this.dropProgram, "aQuad");
    const dropLocation = gl.getAttribLocation(this.dropProgram, "aDrop");
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dropQuad);
    gl.enableVertexAttribArray(quadLocation);
    gl.vertexAttribPointer(quadLocation, 2, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(quadLocation, 0);

    // Shadows first, then the drops themselves.
    for (const shadow of [1, 0]) {
      let count = 0;
      for (const droplet of droplets) {
        const lift = Math.max(0, droplet.z);
        const scale = 1 + lift * 0.002;
        const offset = shadow ? lift * 0.14 : 0;
        this.dropData[count * 4] = (droplet.x + offset) * this.pixelRatio;
        this.dropData[count * 4 + 1] = (droplet.y + offset - (shadow ? 0 : lift * 0.68)) * this.pixelRatio;
        this.dropData[count * 4 + 2] = droplet.r * scale * this.pixelRatio;
        this.dropData[count * 4 + 3] = droplet.alpha ?? 1;
        count++;
      }

      gl.uniform1f(loc(gl, this.dropProgram, "uShadow"), shadow);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dropInstances);
      gl.bufferData(gl.ARRAY_BUFFER, this.dropData.subarray(0, count * 4), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(dropLocation);
      gl.vertexAttribPointer(dropLocation, 4, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(dropLocation, 1);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    }

    gl.disable(gl.BLEND);
  }

  dispose() {
    const gl = this.gl;
    for (const texture of [this.background, this.environment, this.mask, ...this.states]) {
      if (texture) gl.deleteTexture(texture);
    }
    for (const framebuffer of this.framebuffers) {
      if (framebuffer) gl.deleteFramebuffer(framebuffer);
    }
    for (const program of [this.simProgram, this.renderProgram, this.dropProgram]) {
      gl.deleteProgram(program);
    }
    for (const buffer of [this.quad, this.dropQuad, this.dropInstances]) gl.deleteBuffer(buffer);
    // Browsers cap how many live WebGL contexts a page may hold, and the
    // gallery spins one up per card previewed.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

function createProgram(gl, vertexSource, fragmentSource) {
  const program = gl.createProgram();
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  gl.attachShader(program, vertex); gl.attachShader(program, fragment);
  gl.deleteShader(vertex); gl.deleteShader(fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`link failed: ${gl.getProgramInfoLog(program)}`);
  }
  return program;
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`compile failed: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

function createTexture(gl, filter = gl.LINEAR, wrap) {
  const texture = gl.createTexture();
  const mode = wrap ?? gl.CLAMP_TO_EDGE;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, mode);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, mode);
  return texture;
}

function uploadTexture(gl, texture, source) {
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
}

function setSolidTexture(gl, texture, rgba) {
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
}

function bindQuad(gl, program, buffer) {
  const location = gl.getAttribLocation(program, "aPos");
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
  gl.vertexAttribDivisor(location, 0);
}

function bindTextures(gl, program, entries) {
  entries.forEach(([name, texture], index) => {
    gl.uniform1i(loc(gl, program, name), index);
    gl.activeTexture(gl.TEXTURE0 + index);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  });
}

const uniformCache = new WeakMap();
function loc(gl, program, name) {
  let cache = uniformCache.get(program);
  if (!cache) {
    cache = new Map();
    uniformCache.set(program, cache);
  }
  if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
  return cache.get(name);
}

function normalize([x, y, z]) {
  const length = Math.hypot(x, y, z) || 1;
  return new Float32Array([x / length, y / length, z / length]);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

