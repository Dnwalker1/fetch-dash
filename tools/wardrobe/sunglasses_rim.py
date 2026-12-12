"""Sunglasses that show on dark coats (Don, 11 Dec 2026: "Black coats hide the sunglasses").

The sunglasses layers (public/art/pets/<body>/acc-sunglasses-<pose>.webp) are
near-black lenses with a small shine, never tinted, so on a black coat they
disappear. This writes acc-sunglasses-dark-<pose>.webp next to each one: the
same glasses with the lenses lifted to a mirrored steel blue (the shine kept)
and a soft silver edge round the frame. breeds.ts / cats.ts draw it instead of
the plain glasses on dark coats (darkCoat in face.ts).

No painting, no spend: python3 tools/wardrobe/sunglasses_rim.py [body ...]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2] / 'public' / 'art' / 'pets'
LENS = np.array((110, 150, 200), float)  # mirrored steel blue
LIFT = 0.45  # share of LENS mixed into the glasses' own colors
EDGE = (200, 200, 210, 90)  # soft silver, one pixel round the glasses


def dark_version(src: Path) -> Image.Image:
    im = np.asarray(Image.open(src).convert('RGBA')).astype(float)
    a = im[..., 3]
    out = np.zeros(im.shape, np.uint8)
    # the edge first, under the glasses
    mask = Image.fromarray(((a > 40) * 255).astype(np.uint8))
    grown = np.asarray(mask.filter(ImageFilter.MaxFilter(3)))
    out[(grown > 0) & (a <= 40)] = EDGE
    lifted = im.copy()
    lifted[..., :3] = im[..., :3] * (1 - LIFT) + LENS * LIFT
    # glasses over the edge (alpha "over")
    la = lifted[..., 3:4] / 255
    ea = out[..., 3:4].astype(float) / 255
    oa = la + ea * (1 - la)
    rgb = np.where(oa > 0, (lifted[..., :3] * la + out[..., :3] * ea * (1 - la)) / np.maximum(oa, 1e-6), 0)
    res = np.dstack([rgb, oa * 255]).clip(0, 255).astype(np.uint8)
    return Image.fromarray(res, 'RGBA')


def main(bodies: list[str]) -> None:
    n = 0
    for d in sorted(ROOT.iterdir()):
        if not d.is_dir() or (bodies and d.name not in bodies):
            continue
        for src in sorted(d.glob('acc-sunglasses-*.webp')):
            if src.name.startswith('acc-sunglasses-dark-'):
                continue
            pose = src.name[len('acc-sunglasses-'):-len('.webp')]
            dark_version(src).save(d / f'acc-sunglasses-dark-{pose}.webp', 'WEBP', quality=88, alpha_quality=100, method=6)
            n += 1
    print(f'{n} dark-coat sunglasses layers written')


if __name__ == '__main__':
    main(sys.argv[1:])
