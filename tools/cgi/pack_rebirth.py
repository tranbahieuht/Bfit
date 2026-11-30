"""Grade the sky, assemble review frames and compress the alpha shots for the website."""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, ImageOps


GRADES = {
    "origin": ((.50,.45), False, .07, (.57,.55,1), .79),
    "body": ((.83,.67), True, .86, (.19,.71,.69), .57),
    "mind": ((.24,.26), False, .63, (.54,.39,.91), .58),
    "time": ((.71,.52), True, .56, (.42,.51,1), .55),
    "bana": ((.60,.64), False, .61, (.37,.53,.86), .58),
}


def sky(image, size, grade, portrait=False):
    center, mirror, chroma, hue, exposure = GRADES[grade]
    if portrait and grade=="origin":
        center = (.29,.46)
        exposure = .76
    if mirror:
        image = ImageOps.mirror(image)
    image = ImageOps.fit(image,size,Image.Resampling.LANCZOS,centering=center)
    if grade != "origin":
        image = image.filter(ImageFilter.GaussianBlur(.65 if portrait else 1.15))
    rgb = np.asarray(image, dtype=np.float32) / 255
    luma = rgb @ (.22,.66,.12)
    hue_light = (.47*np.array(hue) + .51) if grade=="bana" else (.74*np.array(hue)+.24)
    tint = luma[:,:,None] * hue_light
    yy,xx = np.mgrid[0:1:complex(size[1]),0:1:complex(size[0])]
    corners = np.maximum(.54,1-.25*((xx-.51)**2+(yy-.43)**2)*2)
    floor = 1 - np.clip((yy-.52)/.49,0,1)**1.6 * (.46 if portrait else .58)
    graded = (rgb*(1-chroma) + tint*chroma)*(corners*floor*exposure)[:,:,None]
    graded += np.asarray((.009,.012,.023))
    return Image.fromarray((np.clip(graded,0,1)*255).astype("uint8"))


def save(image, filepath, quality=92):
    image.save(filepath,format="WEBP",quality=quality,method=6,exact=False)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--renders", type=Path, required=True)
    parser.add_argument("--review", type=Path, required=True)
    parser.add_argument("--public", type=Path)
    args = parser.parse_args()
    source = Image.open(args.source).convert("RGB")
    args.review.mkdir(parents=True, exist_ok=True)
    if args.public:
        args.public.mkdir(parents=True, exist_ok=True)
    for name in GRADES:
        subject = Image.open(args.renders/(name+".png")).convert("RGBA")
        background = sky(source,subject.size,name).convert("RGBA")
        background.alpha_composite(subject)
        background.convert("RGB").save(args.review/(name+".jpg"),quality=95,subsampling=0)
        if not args.public:
            continue
        if name != "origin":
            save(subject,args.public/(name+".webp"),92)
            # Dedicated small fallback plates stay close to the appearance of the live grade.
            save(sky(source,(900,562),name), args.public/("sky-"+name+".webp"),87)
    if args.public:
        save(sky(source,(1600,1000),"origin"),args.public/"nebula.webp",92)
        save(sky(source,(744,1240),"origin",portrait=True),args.public/"nebula-portrait.webp",89)
        for frame in sorted(args.renders.glob("bana-*.png")):
            save(Image.open(frame).convert("RGBA"),args.public/(frame.stem+".webp"),90)


if __name__ == "__main__":
    main()
