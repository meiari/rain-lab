# Puddle 3D assets

All four source assets were retrieved on 2026-10-04 from Poly Haven's official
API and download service. They are **CC0-1.0**, including redistribution and
commercial use: <https://polyhaven.com/license>.

- `asphalt-*`: [Asphalt 02](https://polyhaven.com/a/asphalt_02), Rob Tuytel; original 3 × 3 metre material
- `concrete-*`: [Concrete Floor 02](https://polyhaven.com/a/concrete_floor_02), Rob Tuytel; original 2 × 2 metre material
- `pavers-*`: [Cobblestone Floor 08](https://polyhaven.com/a/cobblestone_floor_08), Rob Tuytel; original 2 × 2 metre material
- `forest-slope.hdr`: [Forest Slope](https://polyhaven.com/a/forest_slope), Andreas Mischok; original 1K unclipped RGBE HDR panorama

Texture diffuse, OpenGL normal, roughness, and displacement 1K JPG maps were
converted to WebP quality 88 for browser delivery. No photos were generated.
HDR bytes are unmodified. `manifest.json` contains verified source MD5s,
source URLs and distributed-file SHA-256s. All runtime assets are local.

Three.js 0.180.0 and HDRLoader are MIT, vendored from the official npm package.
See `vendor/three/LICENSE`; HDRLoader's import path alone is adjusted.

[NAGI](https://github.com/noxellab/nagi-ocean-sim) informed the architecture.
Its MIT license was verified, but no NAGI source code or assets were copied.
The local wave solver, basin, integration and water shader are original work.
