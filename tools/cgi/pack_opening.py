"""Encode the transparent Cycles plates and their compact projection manifest."""

import argparse
import json
from pathlib import Path

from PIL import Image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("camera", type=Path)
    parser.add_argument("frames", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("manifest", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    frames = []
    plan = json.loads(args.camera.read_text(encoding="utf-8"))
    for frame in plan["frames"]:
        filename = f'{frame["index"]:02}'
        with Image.open(args.frames / (filename + ".png")) as image:
            if not image.getchannel('A').getbbox():
                continue
            image.save(args.output / (filename + ".webp"), quality=86, method=6, exact=True)
        frames.append({
            "file": filename,
            "progress": frame["p"],
            "pose": frame["aperture"],
            "bands": [{key: band[key] for key in ("clip", "eye")} for band in frame["bands"]],
        })
    args.manifest.write_text(json.dumps(frames, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(frames)} plates packed")


if __name__ == '__main__':
    main()
