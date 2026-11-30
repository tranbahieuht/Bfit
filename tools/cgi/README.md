# BFit · CGI stills

## Project Rebirth 2.0

`living_universe.py` stages five Cycles keyframes and exports the editable anatomy as world-space meshes. The Blender and Three.js cameras share a basis and scale. Body includes the `_DNA_CENTER` attribute for aperture growth. Mind, Time, and BANA export the exact paths used by their running light signals.

```powershell
node tools/cgi/export-monogram.cjs review/cgi/monogram.json
node tools/cgi/export-opening.cjs review/rebirth-2/camera.json
python -B tools/cgi/living_universe.py --camera review/rebirth-2/camera.json --monogram review/cgi/monogram.json --out review/rebirth-2/renders --width 1152 --samples 48 --save-scenes
python -B tools/cgi/living_universe.py --camera review/rebirth-2/camera.json --monogram review/cgi/monogram.json --out review/rebirth-2/delivery --delivery
$ratios = @{ body = .70; mind = .39; time = .88; bana = .60 }
foreach ($subject in 'body', 'mind', 'time', 'bana') {
    $ratio = $ratios[$subject].ToString([Globalization.CultureInfo]::InvariantCulture)
    $delivery = 'review/rebirth-2/delivery'
    npx --yes --package=@gltf-transform/cli@4.5.1 gltf-transform simplify "$delivery/$subject.glb" "$delivery/$subject-reduced.glb" --ratio $ratio --error 0.008
    npx --yes --package=@gltf-transform/cli@4.5.1 gltf-transform meshopt "$delivery/$subject-reduced.glb" "public/cgi/universe/$subject.glb" --quantize-position 16 --quantize-normal 12
    if ($subject -ne 'body') { Copy-Item -LiteralPath "$delivery/$subject-tracks.json" -Destination public/cgi/universe/ }
}
python -B tools/cgi/pack_rebirth.py --source review/rebirth-2/source/nebula.png --renders review/rebirth-2/renders --review review/rebirth-2/keyframes --public public/cgi/universe
```

Use Blender 5.3 with Cycles and Pillow and NumPy for packing. The ImageGen source and prompt are retained in `review/rebirth-2/source/`. The sky is sampled as the distant layer in the live renderer. The other WebPs are the fallback skies and chapter stills. The inner atmospheres and subjects are rendered within the persistent Three.js world.

## Project Rebirth (archived)

`rebirth.py` stages five new Cycles shots with the approved monogram, translucent DNA, layered somas and dendrites, an iridescent infinity ribbon, and BANA's three open membranes. The PNGs have alpha for the browser compositor. Save editable Blender scenes separately from the web delivery. The six additional BANA frames use the same lighting and geometry with authored camera positions and optical signals.

```powershell
node tools/cgi/export-monogram.cjs review/cgi/monogram.json
python -B tools/cgi/rebirth.py --monogram review/cgi/monogram.json --out review/rebirth/renders --width 1152 --samples 54 --save-scenes
python -B tools/cgi/rebirth.py --monogram review/cgi/monogram.json --out review/rebirth/renders --width 832 --samples 36 --bana-sequence
python -B tools/cgi/pack_rebirth.py --source review/rebirth/source/nebula.png --renders review/rebirth/renders --review review/rebirth/keyframes --public public/cgi/rebirth
```

The first Project Rebirth staged grades under `review/rebirth/keyframes/` and used a scrolled composition of interior WebP frames. Its renderer is available in the `ba63bbd` baseline.

The scene builders produce five Cycles plates and a macro view of the monogram. Each scene has its own camera, studio lighting, and materials.

## Render

Use Blender 5.3 with Cycles. Run from the repo root after `npm ci`.

```powershell
node tools/cgi/export-monogram.cjs review/cgi/monogram.json
blender -b --python tools/cgi/render.py -- --monogram review/cgi/monogram.json --out review/cgi/final --save-scenes --logo-gltf
```

The same script runs with the official `bpy==5.3.0` module in Python 3.13.

```powershell
python tools/cgi/render.py --monogram review/cgi/monogram.json --out review/cgi/final --save-scenes --logo-gltf
```

Use `--plates logo dna neuron infinity bana logo-macro` to select shots. For draft lighting, use `--scale .6 --samples 24`. The default takes up to 48 adaptive samples on the CPU. The reviewed full-resolution batch used 64. A render report records the dimensions, engine and per-plate times. Generated media and editable Blender scenes go under the local `review/` directory.

## Monogram handoff

`export-monogram.cjs` samples the approved Bézier construction and the aperture deformation in `src/experience/geometry.ts`. Blender rebuilds the two rims as mostly quad surfaces, with welded tips, continuous brush coordinates, and a named Aperture shape key. Its light cards and anisotropic material are authored independently of the web shader.

`monogram.glb` is a 5.3 MB geometry and morph handoff with standard PBR parameters. At 560 × 412, Chrome WebGL rendered identical thresholded silhouettes for the existing web geometry and the imported GLB at aperture weights of 0, .25, .5, .75, and 1. The comparison measures the two web silhouettes. The photographic reference is reviewed in a separate side-by-side crop. A mobile asset still needs mesh reduction and texture baking. Windows Application Control blocked the optional native Meshopt encoder in this environment.

## Integrated opening

The opening uses a single live canvas and the existing normalized scroll timeline. The camera moves toward the titanium crown, resolves the brushed Cycles radiance on that surface, and travels through the aperture into the Blender-derived DNA. Each plate is sampled through its captured camera matrix, on the live foil surface. The mesh supplies the silhouette, aperture pose, and occlusion while the camera moves between plates. Disoccluded or uncached areas use the real-time titanium material.

Regenerate the opening from the repo root. The plate packer uses Pillow. The delivery command uses the glTF Transform CLI for Meshopt.

```powershell
node tools/cgi/export-monogram.cjs review/cgi/monogram.json
node tools/cgi/export-opening.cjs review/cgi/opening-camera.json
python tools/cgi/opening_plates.py --camera review/cgi/opening-camera.json --monogram review/cgi/monogram.json --out review/cgi/phase-ii/raw
python tools/cgi/opening_delivery.py --camera review/cgi/opening-camera.json --monogram review/cgi/monogram.json --out review/cgi/phase-ii/delivery
python tools/cgi/pack_opening.py review/cgi/opening-camera.json review/cgi/phase-ii/raw public/cgi/opening src/experience/opening-plates.json
foreach ($model in 'logo-studio', 'logo-compact', 'dna-studio', 'dna-compact') {
    npx --yes --package=@gltf-transform/cli@4.5.1 gltf-transform meshopt "review/cgi/phase-ii/delivery/$model.glb" "public/cgi/opening/$model.glb" --quantize-position 16 --quantize-normal 12
}
```

The camera export contains normalized progress, position, quaternion, vertical FOV, focal length, source aspect, near and far planes, and each ribbon transform. The Blender camera uses a 24 mm vertical gate and derives its lens from the same FOV. The basis maps Three.js `(x, y, z)` to Blender `(x, -z, y)` at unit scale. The manifest retains the per-band clip matrix, local camera position and morph weight for each photographed frame.

The master GLB remains in the CGI review directory. The runtime selects a studio or compact derivative and batches DNA by material. Meshopt carries the vertex attributes and morphs together. The 12 alpha WebP plates are loaded near the playhead, with at most five retained textures and two concurrent loads. The memory budget and random access requirements favor image plates for this short shot. KTX2 is a candidate for persistent material maps, and Draco is a candidate for static geometry without aperture morphs. Reduced-motion mode uses the existing static art.

## Renderer selection for the journey

| Shot | Candidate renderer | Reason |
| --- | --- | --- |
| Logo arrival and aperture | Hybrid in the opening | Cycles supplies the projected look on the interactive Three.js monogram and aperture shape key. |
| DNA interior | Three.js in the opening | Two Blender-sculpted titanium ribbons grow along the camera path while finer ligatures and filaments fill the space between them. |
| Neural macro | Cycles candidate | Dense fine branches and shallow focus benefit from offline rendering. |
| Infinity and BANA | Three.js with baked assets | Both use continuous surfaces with comparatively light shading. Export reduced meshes and match the first and last frames to the offline shots. |

Use the same camera export for later handoffs. Measure image decode and seek latency on a physical phone before choosing the size or frame rate of longer sequences.

## Phase III titanium DNA

`dna_sculpture.py` lofts a matched pair of thin foils from the two fully opened monogram anchors. It follows the staged helix samples in `opening-camera.json`. The curved silver ligatures, fine translucent filaments, and occasional small bond ridges occupy three secondary materials. The studio preview uses the same loft and materials as the delivery builder.

```powershell
node tools/cgi/export-opening.cjs review/cgi/opening-camera.json
python -B tools/cgi/dna_sculpture.py --camera review/cgi/opening-camera.json --out review/cgi/phase-iii/studio
python -B tools/cgi/opening_delivery.py --camera review/cgi/opening-camera.json --out review/cgi/phase-iii/delivery
foreach ($variant in 'studio', 'compact') {
    npx --yes --package=@gltf-transform/cli@4.5.1 gltf-transform meshopt "review/cgi/phase-iii/delivery/dna-$variant.glb" "public/cgi/opening/dna-$variant.glb" --quantize-position 16 --quantize-normal 12
}
```

Run the DNA-only export with the camera and output paths shown above. Pass `--monogram` to regenerate the logo deliveries in the same run. `_DNA_CENTER` stores each foil vertex's offset toward its centerline. Three.js collapses the cross-section onto that line at the growth front, and the ligatures follow at a later position on the same scroll timeline. The portrait camera moves laterally with the helix and frames the larger crossings above the BODY copy.

Carry this hierarchy forward from the monogram. Keep one primary sculptural silhouette, curve secondary fibers through its structure, and place the finest marks only where the camera can resolve them. The future neural forms can receive those fibers as soft dendrites. The Infinity surface can gather them into a single foil, and BANA can fold that foil into connected volumes.
