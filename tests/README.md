# Rain verification

## Portable tests

Use Node.js 24 from the project root:

```sh
node --test tests/*.test.mjs
```

No npm packages are required. The publication snapshot passed 113 tests on
Node.js 24.22.3. They cover input bounds, rain settings, ground/wetness behavior,
immersive UI restoration, Puddle geometry and solvers, look switching, lifecycle
recovery, falling-rain trajectories, normalized audio gains, manual gestures,
changing lighting, regression fixtures, and diagnostic-file hashes/routes.
`audio-context-fake.mjs` replaces the AudioContext; tests do not play sound.

The numeric solver fixture preserves a historical source identifier as provenance.
It is a regression reference, not a commit contained in this distribution.

## Serve the site and browser fixtures

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open <http://127.0.0.1:8000/>. The site needs HTTP because it uses ES modules;
there is no installation or build step.

- `tests/audio-gain-preview.html`: eight numerical checks of the real audio module
  with a fake AudioContext; silent.
- `tests/viewport-preview.html`: fixed-size iframes for CSS inspection, not device
  or GPU emulation.
- `tests/manual-input-preview.html`: manual gesture/UI checks on a 2D target;
  it does not render the water or play sound.

## Optional EGL diagnostics

The existing diagnostic tools require Linux EGL/GLES libraries, Python 3, NumPy,
and Pillow. They are not runtime dependencies and no installation is needed for
the portable tests.

```sh
node tests/puddle3d-export.mjs blue-hour
MESA_SHADER_CACHE_DIR=/tmp/rain-mesa-cache python3 tests/puddle3d-render.py

# Bounded numerical solver stress test
node tests/puddle-solver-soak.mjs

# Optional composition gallery regeneration
node tools/build-look-gallery.mjs
```

Generated intermediates are written to ignored `tests/output/`. The renderer uses
actual project geometry and ground/water shaders but omits parts of the browser
scene. Its images and silent clips are not browser screenshots or GPU performance
measurements. The media already in `docs/puddle3d/` document historical checkpoints;
their manifests verify integrity, not equivalence to every later implementation.

Legacy plate/material export helpers additionally import `@napi-rs/canvas`; that
optional package is not bundled. See their import statements before running them.
`puddle-solver-benchmark.mjs` measures only local CPU solver work, not overall frame
rate. No historical timing is a performance promise for another device.

## Manual checks still needed

- Full WebGL2 appearance and frame timing on desktop and representative phones.
- Floating-point texture/target support, context loss and recovery, repeated gallery
  navigation, and asset-load failures on real GPUs.
- Audible synthesis and gain transitions on actual devices, starting at a low volume.
- Touch interaction, resize/DPR, safe areas, reduced motion, pause, and UI restoration.

The [publication smoke check](../README.md#test) used Chrome for Testing 153 on
Linux. It covered gallery navigation, the Realistic scene's Play control, and
loading Puddle and its composition gallery. The browser ran with muted audio.
