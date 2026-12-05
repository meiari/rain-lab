# Puddle composition studies

Puddle explores light, reflected surroundings, and quiet motion with a fixed
overhead composition. Open `v/puddle/looks/` for the comparison gallery.

The main camera looks downward at 76 degrees (14 degrees from vertical), with
azimuth 0 degrees and a 39-degree vertical field of view. Portrait framing changes
the distance, not the tilt. The earlier perspective study remains available at
`v/puddle/?look=study`; the earlier renderer is `v/puddle/?renderer=legacy`.

## Primary moods

| Look | Direction |
| --- | --- |
| `blue-hour` / 帰り道 | Blue-grey asphalt, a quiet sky reflection, and one small warm window |
| `lamplight` / 灯りの余韻 | Dark stone, amber reflected light, and a closer atmosphere |
| `rain-garden` / 雨庭 | Muted grey-green ground, foliage, and an open patch of pale sky |

![Blue Hour diagnostic](puddle3d/looks/blue-hour.webp)
![After the Light diagnostic](puddle3d/looks/lamplight.webp)
![A Quiet Garden diagnostic](puddle3d/looks/rain-garden.webp)

These images are **offline EGL diagnostics, not browser screenshots**. They use
the project's geometry, ground/water shaders, textures, and HDR; they omit PMREM
indirect ground light, airborne spray, and the web UI. The saved media document
earlier study checkpoints and do not include every subsequent rain-rendering change.

## Additional studies

| Look | Implemented experiment |
| --- | --- |
| `eaves` | Paired drops with a quiet interval |
| `gathering` | Slowly changing water level and a stage slider |
| `one-leaf` | An original small 3D leaf as a warm accent and scale cue |
| `passing-wind` | A narrow analytic wind packet across the water |
| `soaking-edge` | Ground absorption beside a fixed water body |
| `touch-rain` | Deliberate taps or a keyboard-accessible drop button |
| `rain-break` | Ground and water responding to a continuous daylight cycle |

`core/puddle3d/looks.js` contains the preset definitions. The gallery provides
same-camera comparisons and explicitly labelled silent diagnostic clips. On a
browser without a usable WebGL2 renderer, Puddle may display the matching static
diagnostic image. That fallback is not a live water simulation.

## Reproduce an offline diagnostic

```sh
node tests/puddle3d-export.mjs blue-hour
MESA_SHADER_CACHE_DIR=/tmp/rain-mesa-cache python3 tests/puddle3d-render.py
```

The optional renderer requires Linux EGL/GLES, Python, NumPy, and Pillow. It writes
to ignored `tests/output/`. See [test instructions](../tests/README.md) for scope
and prerequisites. Actual browser appearance, device performance, and audible
quality remain separate manual checks.

Poly Haven textures/HDR remain CC0; Three.js/HDRLoader remain MIT. Asset provenance
is in [LICENSES.md](../assets/puddle3d/LICENSES.md).
