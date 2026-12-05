# Technical notes

Rain is a set of browser graphics and sound studies. The implementation keeps
Canvas scenes, GPU water, and the Three.js Puddle experiment separate so that the
variants can be compared without a build system or backend.

## Scene lifecycle

`core/versions.js` is the gallery's source of metadata. Each `v/<id>/scene.js`
exports `Scene`; the gallery imports it for a preview. Shared scene helpers
manage device-pixel ratio, resize, animation, pause, and disposal. Page wiring
connects playback, previous/next navigation, and scene controls.

## Top-down GPU water

Surface, Mirror, and Macro use WebGL2. A pair of floating-point textures stores
water height and velocity. Impacts add localized impulses; a damped wave update
advances the field. The optical pass derives normals from height gradients and
combines reflected sky, refracted background, and highlights. Spray uses instanced
geometry and creates secondary impacts when it lands.

These are screen-space artistic simulations. They use bounded work and reduced
simulation/rendering resolutions, but no cross-device frame-rate target is claimed.
Context and floating-point capability failures are handled by labelled fallbacks.

## Three.js Puddle

Puddle uses Three.js 0.180.0 and local assets. A displaced ground surface intersects
a separate shallow water mesh. The ground uses PBR material maps; a forest HDR
supports reflection and lighting. A local fixed-step ripple field supplies water
displacement and normals. A ground/depth prepass supports refraction.

The three primary looks and seven additional studies use a common overhead camera.
Their changes include light/color composition, paired drips, slow water accumulation,
an original leaf, an analytic wind packet, a separate absorption field, manual drops,
and a continuous daylight cycle. These models are visual approximations. They are
not calibrated hydrological or weather models.

Falling rain uses a bounded pool and camera-facing ribbons. The visible drop descends
before triggering one impact at its landing point; exposure tails clip at the
surface. Older shipped diagnostics predate this latest rendering detail.

## Audio

`RainAudio` builds a Web Audio graph from each page's preset: filtered noise layers,
scheduled drop bursts, optional thunder, convolution reverb, gust modulation, and
bit crushing. Audio starts only after the Play gesture. Gain controls are normalized
and clamped before initialization and resume, and changes are smoothed.

The preset's controls determine the mixer UI. The engine keeps state in memory;
it does not persist listening settings or send them to a service. Perceived loudness
has not been validated on real devices. The ambient sound is not a recording and
does not follow every rendered droplet individually.

## Network and storage

The site serves its modules, textures, HDR, and diagnostic media from its own
directory. No analytics, account flow, remote API, or runtime CDN is implemented
in the application code. It does not use cookies, localStorage, or IndexedDB.
The hosting provider may handle ordinary HTTP access logs independently.

## Verification boundaries

Portable tests exercise simulation, input, lifecycle, numerical audio gain, and
asset integrity. Existing EGL tools can compile and render selected actual shaders
without a browser, but omit parts of the browser scene. EGL renders and fake-audio
tests do not establish live GPU appearance, real-device speed, or audible quality.
See [test instructions](../tests/README.md).
