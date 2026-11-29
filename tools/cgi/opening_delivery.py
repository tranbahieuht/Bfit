"""Export the monogram and titanium helix for the browser."""

import argparse
import json
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from dna_sculpture import sculpture
from mesh import monogram_ribbon


def write_glb(path, morphs=False):
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", export_animations=False,
        export_morph=morphs, export_morph_normal=morphs,
        export_attributes=not morphs,
    )


def material_pbr(material):
    nodes = material.node_tree.nodes
    for node in list(nodes):
        if node.type not in {"OUTPUT_MATERIAL", "BSDF_PRINCIPLED"}:
            nodes.remove(node)
    shader = nodes.get("Principled BSDF")
    shader.inputs["Transmission Weight"].default_value = 0
    shader.inputs["Subsurface Weight"].default_value = 0


def make_logo(data, out, stride):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    material = bpy.data.materials.new("Cycles satin titanium")
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (.41, .41, .41, 1)
    shader.inputs["Roughness"].default_value = .31
    shader.inputs["Metallic"].default_value = 1
    for part in data:
        monogram_ribbon(part, material, shape_keys=True, stride=stride)
    write_glb(out, morphs=True)


def make_dna(rails, out, compact):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sculpture(rails, compact=compact)
    bpy.context.view_layer.update()
    by_material = {}
    for obj in list(bpy.context.scene.objects):
        by_material.setdefault(obj.data.materials[0], []).append(obj)
    for material, objects in by_material.items():
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        if len(objects) > 1:
            bpy.ops.object.join()
        objects[0].name = material.name
        material_pbr(material)
    write_glb(out)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--camera", type=Path, required=True)
    parser.add_argument("--monogram", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    argv = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else sys.argv[1:]
    args = parser.parse_args(argv)
    args.out.mkdir(parents=True, exist_ok=True)
    rails = json.loads(args.camera.read_text(encoding="utf-8"))["rails"]
    data = json.loads(args.monogram.read_text(encoding="utf-8")) if args.monogram else None
    for name, stride in [("studio",2),("compact",4)]:
        if data:
            make_logo(data, args.out.resolve()/f"logo-{name}.glb", stride)
        make_dna(rails, args.out.resolve()/f"dna-{name}.glb", compact=name=="compact")


if __name__ == "__main__":
    main()
