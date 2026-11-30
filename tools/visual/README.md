# BFit Chromatic Biofluid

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

The atmospheric buffer uses 50%, 42%, or 30% of the viewport per axis on High, Balanced, and Low, adjusted by a device pixel ratio capped at 1.12. It updates at up to 36, 26, or 19 Hz while reusing its last result between updates. The governor samples browser frame cadence and CPU render work. Touch and lower-capability hardware can start lower. Layer weights change gradually, and dust and secondary detail step down before the main canvas resolution drops. The primary logo mesh stays mounted and keeps its original detail through these changes. A static composition is available for reduced motion and unavailable WebGL.

The swatches, transition centers, atmospheric density, thin-film strength, and emission for each chapter live in [spectrum.ts](../../src/experience/spectrum.ts). The live renderer interpolates the swatches in OKLab and shares them with the materials, studio lights, volumetric pass, and GPU-driven particles. The position within a transition comes from scroll progress and can be traversed in either direction. The reduced-motion and WebGL fallback uses compact WebP captures of the atmosphere for Origin, Body, Mind, Time, and BANA. Update those captures when revising these palettes.

One persistent renderer handles the scene. It batches the dust, DNA signals, and distant ribbons, culls deep DNA slabs, and prepares expensive geometry near upcoming chapters. Sweeps calculate their center and tangent frame once per row. The atmosphere uses a small periodic density texture and reuses its offscreen buffer between updates. The projected Cycles frames use a bounded, directional decode window. The original Blender/GLB masters feed the live materials and optimized stills. Optical highlights stay within the existing scene and atmosphere passes.

## Capture and QA

Install Playwright outside the production dependencies and set `BFIT_PLAYWRIGHT_PATH` to its package directory if it is unavailable from this workspace. The scripts use installed Chrome. Run `npm run build` and serve the static export with `npm run preview -- --listen 3047`. To reproduce the monochrome Cosmic Biofluid baseline, build commit `9f6f198` in a separate checkout and serve its export on port 3055.

```powershell
node tools/visual/benchmark.cjs http://127.0.0.1:3055/ review/chromatic-biofluid/before
node tools/visual/benchmark.cjs http://127.0.0.1:3047/ review/chromatic-biofluid/after
node tools/visual/benchmark.cjs http://127.0.0.1:3047/ review/chromatic-biofluid/recordings --record
node tools/visual/smoke.cjs http://127.0.0.1:3047/ review/chromatic-biofluid/smoke.json
```

Run each profile in isolation, with the same browser and power mode. The benchmark saves frame statistics and 14 matched views per layout. The recording command saves the cinematic opening and a full forward and reverse pass. GPU data depends on `EXT_disjoint_timer_query_webgl2`. Mobile viewport testing here uses desktop Chrome touch emulation.
