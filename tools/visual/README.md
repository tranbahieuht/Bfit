# BFit Hyperfluid

The opening uses a right-weighted sculpture at landscape sizes and a stacked portrait composition. [camera.ts](../../src/experience/camera.ts) and [opening.css](../../src/app/opening.css) share the opening frame. [currents.ts](../../src/experience/currents.ts) builds the translucent streams at their scene coordinates. Body and Time take guide points from their subjects. Mind and BANA keep signals attached to sampled paths with the same deformation as the surfaces. The distant matte, atmospheric banks, currents, signals, and reflection lighting run on the same clock with different rates.

The ambient clock follows visible time and the renderer observes the actual animation-frame interval. All quality tiers start at the available cadence. Rendering gets simpler before the governor changes the drawing buffer or uses an integer frame divisor. Membership uses every other callback after scrolling settles. A hidden document stops rendering and resumes from its previous ambient time.

## Visual controls

[cosmic-controls.ts](../../src/experience/cosmic-controls.ts) is the starting point for adjusting the look across the journey.

| Control | Effect |
| --- | --- |
| `dustPerBank`, `dustSpeed` | Particle population per depth bank and drift speed. Keep the dust behind areas with body copy. |
| `nebulaIntensity`, `backgroundBrightness` | Nebula density and ambient light level. Chapter focus and lensing cues are keyed in [cosmic-volume.ts](../../src/experience/cosmic-volume.ts). |
| `exposure`, `lightingIntensity` | Global ACES exposure multiplier and sculpture light intensity. The `studio` cues in [world.ts](../../src/experience/world.ts) shape the local exposure, fog, and reflection direction. |
| `saturation`, `chapterTransitionWidth` | Chroma scale in OKLab and transition width on the normalized scroll timeline. |
| `iridescence`, `reflection`, `roughness` | Thin-film interference strength, metallic reflection, and base roughness. |
| `emission`, `refraction` | Strength of local biological light and the optical displacement of the atmosphere. |
| `cameraDamping`, `scrollSpeedLimit` | Approach time and maximum normalized camera speed per second. Shot positions, lenses, and portrait composition are authored in [camera.ts](../../src/experience/camera.ts). |
| `motionIntensity`, `geometryDetail` | Ambient animation speed and procedural tessellation multipliers. Camera travel follows the scroll timeline. |
| `cosmicQuality` | Dust fraction, secondary geometry visibility, atmospheric layers, and idle pacing. |
| `qualityWindow`, `slowFrameShare`, `steadyFrameShare`, `cpuBudgetMs`, cooldowns | How much sustained pressure triggers a downgrade and how long steady performance must persist before recovery. |

The governor samples active frame cadence and CPU render work. Dust and secondary geometry step down first. Low also drops the nearest atmospheric sheet. Canvas resolution can step down after these reductions, and the primary meshes use the same geometry in every tier. Reduced motion and unavailable WebGL get static figures and graded WebP skies.

The swatches, transition centers, atmospheric density, thin-film strength, and emission for each chapter live in [spectrum.ts](../../src/experience/spectrum.ts). The live renderer interpolates the swatches in OKLab and shares them with the materials, studio lights, volumetric pass, and GPU-driven particles. The position within a transition comes from scroll progress and can be traversed in either direction. The reduced-motion and WebGL fallback uses compact WebP captures of the atmosphere for Origin, Body, Mind, Time, and BANA. Update those captures when revising these palettes.

One renderer draws a distant sky, atmospheric sheets in world space, and the opening and chapter meshes. The viewport camera uses one normalized progress value. Body, Mind, Time, and BANA load near their scroll ranges, with a live fallback while each model prepares. Signals run on curves sampled from the authored subjects. See the [Cycles pipeline](../cgi/README.md) for regeneration.

## Capture and QA

Install Playwright outside the production dependencies and set `BFIT_PLAYWRIGHT_PATH` to its package directory if it is unavailable from this workspace. Run `npm run build` and serve the static export with `npm run preview -- --listen 3047`. Build Living Canvas at commit `2d78286` in a separate checkout and serve that export on port 3067 for the baseline.

```powershell
node tools/visual/benchmark.cjs http://127.0.0.1:3067/ review/hyperfluid/before --long-idle
node tools/visual/benchmark.cjs http://127.0.0.1:3047/ review/hyperfluid/after --long-idle
node tools/visual/benchmark.cjs http://127.0.0.1:3047/ review/hyperfluid/recordings --record --long-idle
node tools/visual/smoke.cjs http://127.0.0.1:3047/ review/hyperfluid/smoke.json
```

Run each profile in isolation with the same browser and power mode. The benchmark saves both rendered and animation-callback cadence, stall timestamps, and 14 matched views per layout. The recording command saves the opening and a full forward and reverse pass. GPU timer results depend on `EXT_disjoint_timer_query_webgl2`. Texture storage estimates cover recognized 2D formats. JavaScript shader submission timings measure calls into WebGL. Mobile viewport testing uses desktop Chrome touch emulation.
