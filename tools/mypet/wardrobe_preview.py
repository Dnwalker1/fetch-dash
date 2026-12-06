"""Before/after sheet for the Wardrobe bandana and cape, drawn the way the game stacks the layers.

  python wardrobe_preview.py lab chewy --after OUT_DIR --png sheet.png [--item bandana|cape]

"Before" reads the layers in public/art/pets, "after" reads them from --after
(the same body folders). The item goes right on the body, under the ear and
tail options and the face detail, as in the game.
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

import rig
from wardrobe_paint import LOOK, PETS, load_rgba

NAVY = '#1f3a63'
BLUE = '#2f6fb5'
SHOW = [('ready', 0), ('run', 2), ('run', 5), ('jump', 0), ('slide', 0), ('swim', 1), ('back-run', 0)]
BG = (222, 230, 238, 255)


def tint(a: np.ndarray, hexc: str | None) -> np.ndarray:
    a = a.copy()
    if hexc:
        a[..., :3] *= rig._hex(hexc)
    return a


def frame(body: str, pose: str, i: int, item: str, src: Path, color: str) -> np.ndarray:
    p = rig.poses()[pose]
    sl = slice(i * p['w'], (i + 1) * p['w'])
    if body == 'chewy':
        stack = [load_rgba(PETS / 'chewy' / f'{pose}.webp')[:, sl]]
        under, over_ = stack, []
    else:
        look = rig.look_by_id(LOOK.get(body) or next(l['id'] for l in rig.looks() if l['dir'].rstrip('/').endswith('/' + body)))
        under, over_ = [], []
        for l in look['layers']:
            img = tint(load_rgba(rig.layer_file(look, l['layer'], pose))[:, sl], l.get('tint'))
            (over_ if l['layer'].startswith(('ears-', 'tail-', 'detail')) else under).append(img)
    if item == 'bandana':
        acc = [tint(load_rgba(src / body / f'acc-bandana-{pose}.webp')[:, sl], color), load_rgba(src / body / f'acc-goodwookie-detail-{pose}.webp')[:, sl]]
    else:
        acc = [tint(load_rgba(src / body / f'acc-cape-{pose}.webp')[:, sl], color), load_rgba(src / body / f'acc-cape-detail-{pose}.webp')[:, sl]]
    out = None
    for img in under + acc + over_:
        out = img if out is None else rig.over(out, img)
    return out


def sheet(bodies: list[str], after: Path, item: str, scale: int) -> Image.Image:
    color = NAVY if item == 'bandana' else BLUE
    rows = []
    for body in bodies:
        for label, src in (('before', PETS), ('after', after)):
            cells = []
            for pose, i in SHOW:
                try:
                    f = frame(body, pose, i, item, src, color)
                except FileNotFoundError:
                    p = rig.poses()[pose]
                    f = np.zeros((p['h'], p['w'], 4), np.float32)
                img = rig.to_image(f)
                img = img.resize((img.width * scale, img.height * scale), Image.LANCZOS)
                bg = Image.new('RGBA', (189 * scale + 8, 150 * scale), BG)
                bg.alpha_composite(img, ((bg.width - img.width) // 2, bg.height - img.height))
                cells.append(bg)
            row = Image.new('RGBA', (110 + sum(c.width + 6 for c in cells), cells[0].height + 6), (255, 255, 255, 255))
            d = ImageDraw.Draw(row)
            d.text((8, row.height // 2 - 14), f'{body}\n{label}', fill=(30, 30, 30, 255))
            x = 110
            for c in cells:
                row.alpha_composite(c, (x, 3))
                x += c.width + 6
            rows.append(row)
    out = Image.new('RGBA', (max(r.width for r in rows), sum(r.height for r in rows)), (255, 255, 255, 255))
    y = 0
    for r in rows:
        out.alpha_composite(r, (0, y))
        y += r.height
    return out


def main(argv=None) -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('bodies', nargs='+')
    ap.add_argument('--after', type=Path, required=True)
    ap.add_argument('--item', default='bandana')
    ap.add_argument('--scale', type=int, default=2)
    ap.add_argument('--png', type=Path, required=True)
    a = ap.parse_args(argv)
    sheet(a.bodies, a.after, a.item, a.scale).convert('RGB').save(a.png)


if __name__ == '__main__':
    main()
