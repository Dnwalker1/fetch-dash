"""How big the riding sloth is on each body, and a contact sheet to check it.

The game seats the sloth on the top of the head (rider.ts headTop) and sizes
him from the pet's standing height times SLOTH.size, times a per-body factor
(SLOTH.fit). This draws every body standing, at its in-game size, with the
sloth as the game would put him, so the factors can be judged by eye.

  python sloth_fit.py --png sheet.png [--old]

The per-body factors are read from SLOTH_FIT in src/art/rider.ts. --old
ignores them (the sizing before Dec 4).
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

import rig
from wardrobe_paint import LOOK, PETS, load_rgba

ROOT = Path(__file__).resolve().parent.parent.parent
SLOTH = ROOT / 'public' / 'art' / 'sloth' / 'side.webp'
SEAT = (154 / 256, 154 / 256)
SIZE = {'dog': 0.7, 'cat': 0.8}
SINK = 0.07
DOG_STAND, CAT_STAND = 2, 4

FIT = {
    'dane': 1.2, 'jrt': 0.8, 'papillon': 0.75, 'sighthound': 1.05, 'walker': 1.1, 'afghan': 1.05, 'lhasa': 0.8, 'mastiff': 1.2, 'tibetan': 1.2,
    'bully': 1.05, 'fluffy': 0.8, 'smallsmooth': 0.8, 'corgi': 0.9, 'athletic': 1.1,
    'cat-chunky': 1.05, 'cat-exotic': 1.05, 'cat-fold': 1.05, 'cat-slim': 0.95,
}

DOGS = ['lab', 'golden', 'gsd', 'collie', 'beagle', 'doxie', 'frenchie', 'pug', 'bulldog', 'dane', 'jrt', 'papillon', 'bullterrier',
        'sighthound', 'walker', 'setter', 'afghan', 'lhasa', 'mastiff', 'tibetan', 'terrier', 'bully', 'doodle', 'fluffy', 'smallsmooth', 'spitz', 'corgi',
        'spaniel', 'athletic']
CATS = ['cat', 'cat-longhair', 'cat-persian', 'cat-chunky', 'cat-exotic', 'cat-fold', 'cat-slim']


def rider_fit() -> dict[str, dict[str, float]]:
    """SLOTH_FIT from rider.ts: {body: {'size': x, 'sink': y}}."""
    import re
    src = (ROOT / 'src' / 'art' / 'rider.ts').read_text()
    block = src[src.index('export const SLOTH_FIT'):]
    block = block[:block.index('};')]
    out = {}
    for m in re.finditer(r"'?([\w-]+)'?: \{([^}]*)\}", block):
        out[m.group(1)] = {k: float(v) for k, v in re.findall(r"(size|sink): ([\d.]+)", m.group(2))}
    return out


def stand(body: str) -> np.ndarray:
    look = rig.look_by_id(LOOK.get(body) or next(l['id'] for l in rig.looks() if l['dir'].rstrip('/').endswith('/' + body)))
    return rig.cells(rig.compose(look, 'run'), 'run')[CAT_STAND if body.startswith('cat') else DOG_STAND]


def head_top(a: np.ndarray) -> tuple[float, int, int]:
    """(x, y, height) like rider.ts headTop, side view."""
    m = a[..., 3] > 0.5
    cols = np.nonzero(m.any(0))[0]
    x0, x1 = cols.min(), cols.max()
    bw = x1 - x0 + 1
    tops = np.where(m.any(0), m.argmax(0), -1)
    lo = int(np.ceil(x1 - bw * 0.4))
    seg = [(x, tops[x]) for x in range(lo, x1 + 1) if tops[x] >= 0]
    top = min(t for _, t in seg)
    xs = [x for x, t in seg if t <= top + 4]
    rows = np.nonzero(m.any(1))[0]
    return float(np.mean(xs)), int(top), int(rows.max() - rows.min() + 1)


def draw(body: str, fit: dict, sloth: Image.Image, scale: float) -> Image.Image:
    a = stand(body)
    x, y, h = head_top(a)
    species = 'cat' if body.startswith('cat') else 'dog'
    sh = SIZE[species] * h * fit.get('size', 1.0)
    k = sh / sloth.height
    pet = rig.to_image(a)
    W, H = pet.width + 60, pet.height + 90
    canvas = Image.new('RGBA', (W, H), (222, 230, 238, 255))
    ox, oy = 30, 80
    canvas.alpha_composite(pet, (ox, oy))
    s = sloth.resize((max(1, round(sloth.width * k)), max(1, round(sloth.height * k))), Image.LANCZOS)
    sx = ox + x - SEAT[0] * s.width
    sy = oy + y + fit.get('sink', SINK) * h - SEAT[1] * s.height
    canvas.alpha_composite(s, (round(sx), round(sy)))
    g = FIT.get(body, 1) * scale
    return canvas.resize((round(W * g), round(H * g)), Image.LANCZOS)


def sheet(fits: dict[str, dict], scale: float, cols: int = 7) -> Image.Image:
    sloth = Image.open(SLOTH).convert('RGBA')
    tiles = []
    for body in DOGS + CATS:
        t = draw(body, fits.get(body, {}), sloth, scale)
        lab = Image.new('RGBA', (t.width, t.height + 18), (255, 255, 255, 255))
        lab.alpha_composite(t, (0, 18))
        ImageDraw.Draw(lab).text((4, 2), f"{body}  size x{fits.get(body, {}).get('size', 1.0):.2f}", fill=(20, 20, 20, 255))
        tiles.append(lab)
    cw = max(t.width for t in tiles) + 6
    ch = max(t.height for t in tiles) + 6
    rows = (len(tiles) + cols - 1) // cols
    out = Image.new('RGBA', (cw * cols, ch * rows), (255, 255, 255, 255))
    for i, t in enumerate(tiles):
        out.alpha_composite(t, ((i % cols) * cw, (i // cols) * ch + ch - t.height))
    return out


def main(argv=None) -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--png', type=Path, required=True)
    ap.add_argument('--old', action='store_true')
    ap.add_argument('--scale', type=float, default=1.5)
    a = ap.parse_args(argv)
    fits = {} if a.old else rider_fit()
    sheet(fits, a.scale).convert('RGB').save(a.png)


if __name__ == '__main__':
    main()
