# BFit Rebirth

## Visual controls

[cosmic-controls.ts](../../src/experience/cosmic-controls.ts) is the starting point for adjusting the look across the journey.

| Control | Effect |
| --- | --- |
| `dustPerBank`, `dustSpeed` | Particle population per depth bank and drift speed. Keep the dust behind areas with body copy. |
| `nebulaIntensity`, `backgroundBrightness` | Nebula density and ambient light level. Chapter focus and lensing cues are keyed in [cosmic-volume.ts](../../src/experience/cosmic-volume.ts). |
| `exposure`, `lightingIntensity` | Global ACES exposure multiplier and sculpture light intensity. The `studio` cues in [world.ts](../../src/experience/world.ts) shape the local exposure, fog, and reflection direction. |
| `saturation`, `chapterTransitionWidth` | Chroma scale in OKLab and transition width on the normalized scroll timeline. |
| `iridescence`, `reflection`, `roughness` | Strength of the dielectric-film overlay, titanium reflection accent, and base satin roughness. |
| `emission`, `refraction` | Strength of biological pulses and the optical displacement of the atmosphere and inner membranes. |
| `cameraDamping`, `scrollSensitivity` | Damping time and maximum normalized tracking lag. Shot positions, lenses, and portrait composition are authored in [camera.ts](../../src/experience/camera.ts). |
| `motionIntensity`, `geometryDetail` | Ambient animation speed and procedural tessellation multipliers. Camera travel follows the scroll timeline. |
| `cosmicQuality` | Atmospheric render scale, update rate, layer count, dust fraction, secondary geometry visibility, and idle pacing. |
| `qualityWindow`, `slowFrameShare`, `steadyFrameShare`, `cpuBudgetMs`, cooldowns | How much sustained pressure triggers a downgrade and how long steady performance must persist before recovery. |

High samples the seven BANA frames across normalized scroll progress. Balanced uses the establishing frame and two intermediate frames. Low uses the establishing frame and a single sky layer. The governor samples browser frame cadence and CPU render work. Dust, the foreground sky layer, and photographed sequence detail step down before the main canvas resolution drops. The primary logo keeps its mesh detail. Reduced motion and unavailable WebGL get static figures and graded WebP skies.

The swatches, transition centers, atmospheric density, thin-film strength, and emission for each chapter live in [spectrum.ts](../../src/experience/spectrum.ts). The live renderer interpolates the swatches in OKLab and shares them with the materials, studio lights, volumetric pass, and GPU-driven particles. The position within a transition comes from scroll progress and can be traversed in either direction. The reduced-motion and WebGL fallback uses compact WebP captures of the atmosphere for Origin, Body, Mind, Time, and BANA. Update those captures when revising these palettes.

One persistent renderer composites the sky at two independently moving depths, then presents the photographed interiors together with the connecting 3D geometry. The scroll position selects the frame and its neighbor for BANA so seeking works in both directions. The photo loader requests at most two frames concurrently and releases frames outside the active region. The live renderer retains the interactive hero, the apertures and connecting pathways, and the return shot. See the [Cycles pipeline](../cgi/README.md) for regeneration.

## Capture and QA

Install Playwright outside the production dependencies and set `BFIT_PLAYWRIGHT_PATH` to its package directory if it is unavailable from this workspace. The scripts use installed Chrome. Run `npm run build` and serve the static export with `npm run preview -- --listen 3047`. For the baseline, build Chromatic Biofluid at commit `a0b00a3` in a separate checkout and serve its export on port 3055.

```powershell
node tools/visual/benchmark.cjs http://127.0.0.1:3055/ review/rebirth/before
node tools/visual/benchmark.cjs http://127.0.0.1:3047/ review/rebirth/after
node tools/visual/benchmark.cjs http://127.0.0.1:3047/ review/rebirth/recordings --record
node tools/visual/smoke.cjs http://127.0.0.1:3047/ review/rebirth/smoke.json
```

Run each profile in isolation, with the same browser and power mode. The benchmark saves frame statistics and 14 matched views per layout. The recording command saves the cinematic opening and a full forward and reverse pass. GPU data depends on `EXT_disjoint_timer_query_webgl2`. Mobile viewport testing here uses desktop Chrome touch emulation.
