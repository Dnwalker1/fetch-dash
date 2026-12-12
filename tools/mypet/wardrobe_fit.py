"""Fit Elon's Wardrobe layers (neck items, sunglasses, cape, plain bandana) to a body grown from another.

The bodies made with newbody.py keep their base body's poses, so each frame's
accessory can be moved over from the base body: it is shifted so the head
(neck items and sunglasses) or the whole body (cape) lines up with the new
outline, then trimmed to that outline (plus a small margin, for a scarf end or
a cape's flutter).

  python wardrobe_fit.py pug bulldog ... [--out DIR]    (default: writes into public/art/pets/<body>/)
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
from PIL import Image

import rig
from refine import PETS

BASE = {
    'pug': 'frenchie', 'bulldog': 'bully', 'dane': 'athletic', 'jrt': 'smallsmooth', 'papillon': 'fluffy',
    'bullterrier': 'bully', 'sighthound': 'athletic', 'walker': 'athletic', 'setter': 'golden', 'afghan': 'sighthound', 'lhasa': 'fluffy', 'mastiff': 'dane', 'tibetan': 'spitz', 'cat-fold': 'cat-chunky', 'cat-persian': 'cat-longhair', 'cat-exotic': 'cat-chunky', 'corgi': 'doxie',
}
# layer -> which part of the outline lines it up
HEAD = ['acc-bandana', 'acc-goodwookie-detail', 'acc-collar', 'acc-collar-detail', 'acc-bowtie', 'acc-bowtie-detail',
        'acc-scarf', 'acc-scarf-detail', 'acc-sunglasses']
BODY = ['acc-cape', 'acc-cape-detail']
MARGIN = {'acc-scarf': 6, 'acc-scarf-detail': 6, 'acc-cape': 4, 'acc-cape-detail': 4}


def load(p: Path) -> np.ndarray:
    return np.asarray(Image.open(p).convert('RGBA'), dtype=np.float32) / 255.0


def region(a: np.ndarray, back: bool, head: bool) -> np.ndarray:
    """The part of the outline to line up: the front 40% (side) or the top half (back) for the head; all of it for the body."""
    m = a > 0.5
    if not head or not m.any():
        return m
    ys, xs = np.nonzero(m)
    out = np.zeros_like(m)
    if back:
        y0, y1 = ys.min(), ys.max()
        out[: int(y0 + 0.5 * (y1 - y0)) + 1] = True
    else:
        x0, x1 = xs.min(), xs.max()
        out[:, int(x1 - 0.4 * (x1 - x0)):] = True
    return m & out


def shift(x: np.ndarray, dy: int, dx: int) -> np.ndarray:
    out = np.zeros_like(x)
    h, w = x.shape[:2]
    ys, yd = (slice(0, h - dy), slice(dy, h)) if dy >= 0 else (slice(-dy, h), slice(0, h + dy))
    xs, xd = (slice(0, w - dx), slice(dx, w)) if dx >= 0 else (slice(-dx, w), slice(0, w + dx))
    out[yd, xd] = x[ys, xs]
    return out


def best_shift(a: np.ndarray, b: np.ndarray, r: int = 18) -> tuple[int, int]:
    """The shift of a that overlaps b best (both boolean masks)."""
    if not a.any() or not b.any():
        return 0, 0
    best, arg = -1.0, (0, 0)
    for dy in range(-r, r + 1, 2):
        for dx in range(-r, r + 1, 2):
            s = (shift(a, dy, dx) & b).sum()
            if s > best:
                best, arg = s, (dy, dx)
    y0, x0 = arg
    for dy in range(y0 - 1, y0 + 2):
        for dx in range(x0 - 1, x0 + 2):
            s = (shift(a, dy, dx) & b).sum()
            if s > best:
                best, arg = s, (dy, dx)
    return arg


def dilate(m: np.ndarray, n: int) -> np.ndarray:
    out = m.copy()
    for _ in range(n):
        o = out.copy()
        o[1:] |= out[:-1]; o[:-1] |= out[1:]; o[:, 1:] |= out[:, :-1]; o[:, :-1] |= out[:, 1:]
        out = o
    return out


def fit(body: str, dest: Path) -> list[str]:
    base = BASE[body]
    made = []
    for pose, spec in rig.poses().items():
        w, n = spec['w'], spec['n']
        back = pose.startswith('back')
        bc = load(PETS / base / f'coat-{pose}.webp')[..., 3]
        nc = load(PETS / body / f'coat-{pose}.webp')[..., 3]
        shifts = {}
        for head in (True, False):
            shifts[head] = [best_shift(region(bc[:, i * w:(i + 1) * w], back, head), region(nc[:, i * w:(i + 1) * w], back, head)) for i in range(n)]
        for layer in HEAD + BODY:
            src = PETS / base / f'{layer}-{pose}.webp'
            if not src.exists():
                continue
            im = load(src)
            out = np.zeros_like(im)
            for i in range(n):
                cell = im[:, i * w:(i + 1) * w]
                dy, dx = shifts[layer in HEAD][i]
                moved = shift(cell, dy, dx)
                keep = dilate(nc[:, i * w:(i + 1) * w] > 0.05, MARGIN.get(layer, 1))
                moved[~keep] = 0
                out[:, i * w:(i + 1) * w] = moved
            dest.mkdir(parents=True, exist_ok=True)
            Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA').save(dest / f'{layer}-{pose}.webp', lossless=True)
            made.append(f'{layer}-{pose}')
    return made


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('bodies', nargs='+', choices=list(BASE))
    ap.add_argument('--out')
    a = ap.parse_args()
    for b in a.bodies:
        dest = Path(a.out) / b if a.out else PETS / b
        print(b, len(fit(b, dest)), 'files')


if __name__ == '__main__':
    main()
