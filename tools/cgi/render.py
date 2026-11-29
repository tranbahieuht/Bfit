"""Run with Blender in background mode, or from the official bpy Python module."""

import argparse
import json
import sys
import time
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import subjects
from studio import initialize, surface


PLATES = {
    "logo": ("01-logo", 1250, 1000, .0, subjects.logo),
    "dna": ("02-dna", 1100, 1250, .28, subjects.dna),
    "neuron": ("03-neuron", 1440, 1000, .42, subjects.neuron),
    "infinity": ("04-infinity", 1440, 1000, .0, subjects.infinity),
    "bana": ("05-bana", 1200, 1200, .15, subjects.bana),
    "logo-macro": ("06-logo-macro", 1440, 1000, -.12, subjects.logo_macro),
}


def options():
    parser = argparse.ArgumentParser(description="BFit Cycles stills")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--monogram", type=Path, required=True)
    parser.add_argument("--plates", nargs="+", choices=PLATES, default=list(PLATES))
    parser.add_argument("--samples", type=int, default=48)
    parser.add_argument("--scale", type=float, default=1.0)
    parser.add_argument("--threads", type=int, default=12)
    parser.add_argument("--save-scenes", action="store_true")
    parser.add_argument("--logo-gltf", action="store_true")
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    return parser.parse_args(args)


def export_logo(out, ribbons):
    # Browser handoff uses standard PBR parameters. Cycles brush detail stays in the source scene.
    realtime = surface("Titanium / real-time handoff", .41, .31, 1)
    nodes = realtime.node_tree.nodes
    for node in list(nodes):
        if node.type not in {"OUTPUT_MATERIAL", "BSDF_PRINCIPLED"}:
            nodes.remove(node)
    bpy.ops.object.select_all(action='DESELECT')
    for ribbon in ribbons:
        ribbon.data.materials[0] = realtime
        ribbon.select_set(True)
    bpy.context.view_layer.objects.active = ribbons[0]
    bpy.ops.export_scene.gltf(
        filepath=str(out / "monogram.glb"), export_format='GLB', use_selection=True,
        export_animations=False, export_morph=True, export_morph_normal=True,
    )


def main(args):
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    report = {}
    for plate in args.plates:
        filename, width, height, exposure, build = PLATES[plate]
        start = time.perf_counter()
        scene = initialize(round(width * args.scale), round(height * args.scale),
                           args.samples, args.threads, exposure)
        if plate in {"logo", "logo-macro"}:
            ribbons = build(json.loads(args.monogram.read_text(encoding="utf-8")))
        else:
            build()
        scene.render.filepath = str(out / (filename + ".png"))
        if args.save_scenes:
            bpy.context.preferences.filepaths.save_version = 0
            bpy.ops.wm.save_as_mainfile(filepath=str(out / (filename + ".blend")), compress=True)
        bpy.ops.render.render(write_still=True)
        if plate == "logo" and args.logo_gltf:
            export_logo(out, ribbons)
        report[plate] = {
            "file": filename + ".png",
            "width": scene.render.resolution_x,
            "height": scene.render.resolution_y,
            "samples": args.samples,
            "seconds": round(time.perf_counter() - start, 2),
        }
    (out / "render-report.json").write_text(json.dumps({
        "blender": bpy.app.version_string, "engine": "Cycles", "device": "CPU", "plates": report,
    }, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main(options())
