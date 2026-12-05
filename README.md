# Rain

Thirteen browser-based rain studies combining real-time graphics, synthesized
sound, and shallow-water experiments. Built with Canvas 2D, WebGL2, Three.js, and
the Web Audio API; no build step or backend is required.

**Status: Experimental.** Rain explores how rendering and sound design change
the atmosphere of the same subject. It is a collection of working visual studies,
not a calibrated weather or fluid simulator. The interface is mostly Japanese.

**[Development Preview](https://e1a2c905.named-rain.pages.dev/)** is a deployment
of the development branch. Its gallery and Puddle entry pages matched this
source snapshot when checked.

## A look at the project

![Blue Hour: a small warm reflection in a blue-grey puddle](docs/puddle3d/looks/blue-hour.webp)

*Existing offline EGL diagnostic of the Puddle scene, using the project's terrain,
water shaders, and licensed textures. This is not a browser screenshot: it omits
the UI, airborne spray, and indirect ground lighting. Live rendering can differ.*

## What is implemented

- **Thirteen visual variants:** nine side-on rain scenes and four top-down water
  studies, with a gallery and scene-specific audio controls.
- **Procedural rain audio:** layered noise, filtered drops, optional reverb,
  bit crushing, gust modulation, and delayed thunder. Sound is synthesized in the
  browser; no prerecorded rain audio is needed.
- **Real-time water rendering:** WebGL2 height fields drive normals, reflection,
  refraction, highlights, and splash responses in Surface, Mirror, and Macro.
- **A separate Three.js Puddle scene:** a shallow basin, PBR ground, HDR reflection,
  local ripples, wetness and absorption, falling rain, and an original leaf mesh.
- **Puddle composition studies:** three primary moods plus experiments with paired
  drips, changing water level, wind, soaking edges, deliberate taps, and changing
  daylight. Most share a fixed overhead camera.
- **Playback and visual controls:** audio mixer, rain intensity and area controls
  on water scenes, pause, immersive UI hiding, and labelled rendering fallbacks.

| Scene | Focus |
| --- | --- |
| Realistic | Layered rain, mist, and ground ripples |
| Storm | Wind-driven rain, lightning, and delayed thunder |
| Window | Glass droplets and blurred city lights |
| Anime | Deliberate 12 fps animation and hard-edged splashes |
| Pixel | Low-resolution rendering and bit-crushed sound |
| Sumi-e | Ink-like strokes and paper texture |
| Zen | Sparse ripples, brushwork, and tuned drops |
| Neon | Additive colored rain and street reflections |
| Mono | Thin lines, a grid, and a restrained sound palette |
| Surface | A dark water surface with refraction and highlights |
| Puddle | Three.js terrain, shallow water, and composition studies |
| Mirror | A water surface reflecting a procedural sky |
| Macro | Slower, close-up water impacts |

## Run locally

Download the source and, from the project directory, start a static HTTP server:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open <http://127.0.0.1:8000/> in a modern browser. Python 3 is needed only for this
server example; any static HTTP server can serve the project. ES modules do not
work by opening the HTML files directly with `file://`.

There is no package installation or build command. Three.js and the required
textures/HDR are included locally, with their original licenses and provenance.
The application does not require an API key, account, or runtime CDN.

## Use

1. Choose a scene from the gallery. Visuals start independently of audio.
2. Press **Play** to start sound. Use **DEBUG** to open the scene's audio mixer;
   begin with a comfortable device volume.
3. On water scenes, use the rain controls to adjust intensity, placement, or pause.
4. In Puddle, compare moods through the look selector or open `/v/puddle/looks/`.
   The gathering and soaking-edge studies also expose a stage control.
5. In **Touch the Rain**, tap the water or use the drop button. This does not start
   audio. The immersive control hides the UI; **H** toggles it and **Esc** restores it.

The earlier Puddle renderer remains available at `/v/puddle/?renderer=legacy`;
the earlier perspective composition is `/v/puddle/?look=study`.

## Technical structure

| Path | Responsibility |
| --- | --- |
| `index.html`, `core/hub.*`, `core/versions.js` | Gallery and scene metadata |
| `core/scene.js`, `v/*/scene.js` | Shared Canvas lifecycle and scene implementations |
| `core/rain-audio.js`, `core/noise.js` | Web Audio synthesis and mixer controls |
| `core/water-*.js` | Top-down rainfall model, GPU water renderer, and fallback |
| `core/puddle3d/` | Three.js scene, local wave solver, shading, and studies |
| `assets/puddle3d/`, `vendor/three/` | Licensed local media and dependency |
| `tests/`, `tools/` | Existing regression tests and optional diagnostic tools |

See [technical notes](docs/TECHNICAL_NOTES.md) and
[Puddle composition notes](docs/PUDDLE_LOOKS.md) for the rendering approach.

## Test

The portable suite uses Node.js 24 and its built-in test runner:

```sh
node --test tests/*.test.mjs
```

It checks simulation bounds, input handling, lifecycle recovery, normalized audio
gain values, deterministic solver fixtures, and delivered-media integrity.
The audio tests use a fake AudioContext and do not play sound.

The current publication snapshot passed **113 tests on Node.js 24.22.3**.
A smoke check in Chrome for Testing 153 on Linux verified that the gallery
listed all 13 scenes, each scene URL responded, and the Realistic scene's Play
control entered the playing state. The check also loaded Puddle and its
composition gallery. The browser ran with muted audio.

See [test instructions](tests/README.md) for optional EGL diagnostics and the
remaining manual checks.

## Known limitations

- Desktop and mobile GPU appearance, frame times, context recovery, and audible
  sound quality still need device testing. High-resolution water shading can be
  demanding on slower devices.
- WebGL2 and appropriate floating-point render targets are needed for the full
  water effects. Fallbacks are intentionally lower fidelity; Puddle may show a
  labelled static diagnostic image instead of live 3D.
- The shipped diagnostic images and videos document earlier states of the same
  studies. They do not demonstrate every later change to falling-rain rendering.
- Water, wetting, and lighting are artistic approximations. They are not validated
  physical predictions, and some reflected-light settings are deliberately styled.
- Audio starts after a user gesture. The audio ambience and individual rendered
  droplets are not synchronized one for one.
- Most interface text is Japanese. A full translation, automated browser suite,
  and measured cross-device performance targets are not implemented.

## License

Original project code, documentation, and project-rendered diagnostic media are
available under the [MIT License](LICENSE). This grant does not relicense the
third-party materials:

- **Three.js 0.180.0 and HDRLoader:** MIT; their copyright notice and full license
  remain in [`vendor/three/LICENSE`](vendor/three/LICENSE).
- **Poly Haven textures and HDR:** CC0-1.0; see
  [`assets/puddle3d/LICENSES.md`](assets/puddle3d/LICENSES.md) and the source/hash manifest.

See [third-party notices](THIRD_PARTY_NOTICES.md) for the complete scope.
