# BFit Cosmic Biofluid

## Visual controls

[cosmic-controls.ts](../../src/experience/cosmic-controls.ts) is the starting point for adjusting the look across the journey.

| Control | Effect |
| --- | --- |
| `dustPerBank`, `dustSpeed` | Particle population per depth bank and drift speed. Keep the dust behind areas with body copy. |
| `nebulaIntensity`, `backgroundBrightness` | Silver veil density and overall graphite light level. The chapter-by-chapter color, focus, and bend are keyed in [cosmic-volume.ts](../../src/experience/cosmic-volume.ts). |
| `lightingIntensity` | Multiplier on sculpture key, rim, and strip lights. The `studio` cues in [world.ts](../../src/experience/world.ts) also shape exposure, fog, and reflection direction. |
| `cameraDamping`, `scrollSensitivity` | Damping time and maximum normalized tracking lag. Shot positions, lenses, and portrait composition are authored in [camera.ts](../../src/experience/camera.ts). |
| `cosmicQuality` | Atmospheric render scale, update rate, layer count, dust fraction, secondary geometry visibility, and idle pacing. |
| `qualityWindow`, `slowFrameShare`, `steadyFrameShare`, `cpuBudgetMs`, cooldowns | How much sustained pressure triggers a downgrade and how long steady performance must persist before recovery. |

The atmospheric buffer runs at 54%, 42%, or 30% of the main viewport per axis on High, Balanced, and Low. It updates at up to 36, 26, or 19 Hz while reusing its last result between updates. The governor samples browser frame cadence and CPU render work. Touch and lower-capability hardware can start lower. Layer weights change gradually, and dust and secondary detail step down before the main canvas resolution drops. The primary logo mesh stays mounted and keeps its original detail through these changes. A static composition is available for reduced motion and unavailable WebGL.

One persistent renderer handles the scene. It batches the dust and distant ribbons, culls deep DNA slabs, and defers and prewarms expensive geometry near upcoming chapters. The projected Cycles frames use a bounded, directional decode window. The original Blender/GLB releases are reused, with runtime detail and optimized stills. The main renderer uses no full-resolution bloom or post-processing stack.

## Capture and QA

Install Playwright outside the production dependencies and set `BFIT_PLAYWRIGHT_PATH` to its package directory if it is unavailable from this workspace. The scripts use installed Chrome. Run `npm run build` and serve the static export with `npm run preview -- --listen 3047`. To reproduce the baseline, build commit `c5afccf` in a separate checkout and serve its export on port 3054.

```powershell
node tools/visual/benchmark.cjs http://127.0.0.1:3054/ review/cosmic-biofluid/before
node tools/visual/benchmark.cjs http://127.0.0.1:3047/ review/cosmic-biofluid/after
node tools/visual/benchmark.cjs http://127.0.0.1:3047/ review/cosmic-biofluid/recordings --record
node tools/visual/smoke.cjs http://127.0.0.1:3047/ review/cosmic-biofluid/smoke.json
```

Run each profile in isolation, with the same browser and power mode. The benchmark saves frame statistics and 14 matched views per layout. The recording command saves the cinematic opening and a full forward and reverse pass. GPU data depends on `EXT_disjoint_timer_query_webgl2`. Mobile viewport testing here uses desktop Chrome touch emulation.
