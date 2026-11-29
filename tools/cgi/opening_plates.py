"""Render camera-matched Cycles radiance plates for the live monogram."""

import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from studio import initialize
from subjects import logo


def matrix_from_three(values):
    return Matrix([values[i::4] for i in range(4)])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--camera", type=Path, required=True)
    parser.add_argument("--monogram", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--samples", type=int, default=28)
    parser.add_argument("--scale", type=float, default=.9)
    parser.add_argument("--frame", type=int, nargs="+")
    argv = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else sys.argv[1:]
    args = parser.parse_args(argv)
    shot = json.loads(args.camera.read_text(encoding="utf-8"))
    args.out.mkdir(parents=True, exist_ok=True)
    scene = initialize(round(shot["width"] * args.scale), round(shot["height"] * args.scale),
                       args.samples, 12, 0)
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = 'RGBA'
    ribbons = logo(json.loads(args.monogram.read_text(encoding="utf-8")))
    for obj in scene.objects:
        if obj.type == 'MESH' and obj not in ribbons:
            obj.hide_render = True
    camera = scene.camera
    camera.data.sensor_fit = 'VERTICAL'
    camera.data.sensor_height = 24
    basis = Matrix.Rotation(math.pi * .5, 4, 'X')
    rotation = basis.to_quaternion()
    inverse_basis = basis.inverted()
    for frame in shot["frames"]:
        index = frame["index"]
        if args.frame is not None and index not in args.frame:
            continue
        rig = frame["camera"]
        camera.location = basis @ Vector(rig["position"])
        x, y, z, w = rig["quaternion"]
        camera.rotation_mode = 'QUATERNION'
        camera.rotation_quaternion = rotation @ Quaternion((w, x, y, z))
        camera.data.lens = 12 / math.tan(math.radians(rig["fov"]) * .5)
        camera.data.clip_start = rig["near"]
        camera.data.clip_end = rig["far"]
        for band, state in zip(ribbons, frame["bands"]):
            band.matrix_world = basis @ matrix_from_three(state["model"]) @ inverse_basis
            band.data.shape_keys.key_blocks["Aperture"].value = frame["aperture"]
        scene.render.filepath = str(args.out.resolve() / f'{index:02}.png')
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
