"""Paint out the stray eye socket some coat layers have on the cheek (Husky, Shepherd).

The eyes and nose come from the detail layer; a few coat layers also carry an
old round eye socket lower on the cheek, so the dog shows two eyes and the image
model paints both. For each side-view frame this finds the ring near the real eye
(a dark dot inside a lighter ring) and covers it with fur from just behind it.

  python ghosteye.py spitz gsd --out OUT      (writes OUT/<breed>/<layer>-<pose>.webp and a sheet)
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
from PIL import Image

import rig
from refine import PETS

LAYERS = ['coat', 'coat-black']


def eye_of(dc: np.ndarray):
    ys, xs = np.nonzero(dc[..., 3] > 0.3)
    if len(xs) == 0:
        return None
    u = np.unique(xs)
    if len(u) < 2 or np.diff(u).max() < 3:
        return None
    cut = u[np.argmax(np.diff(u))]
    m = xs <= cut
    return float(ys[m].mean()), float(xs[m].mean())


def _gblur(x: np.ndarray, s: float) -> np.ndarray:
    k = np.arange(-int(3 * s), int(3 * s) + 1)
    g = np.exp(-k ** 2 / (2 * s * s)); g /= g.sum()
    x = np.apply_along_axis(lambda v: np.convolve(v, g, 'same'), 0, x)
    return np.apply_along_axis(lambda v: np.convolve(v, g, 'same'), 1, x)


def _disk(h, w, cy, cx):
    yy, xx = np.mgrid[0:h, 0:w]
    return np.sqrt((yy - cy) ** 2 + (xx - cx) ** 2)


def find_ring(lum: np.ndarray, a: np.ndarray, eye) -> tuple[float, float, float] | None:
    ey, ex = eye
    h, w = lum.shape
    best = None
    for cy in range(int(ey) + 1, int(ey) + 16):
        for cx in range(int(ex) - 24, int(ex) - 1):
            if not (0 <= cy < h and 0 <= cx < w) or a[cy, cx] < 0.9:
                continue
            r = _disk(h, w, cy, cx)
            ctr, ring = (r <= 1.5) & (a > 0.9), (r >= 3.5) & (r <= 6) & (a > 0.9)
            if ctr.sum() < 4 or ring.sum() < 20:
                continue
            s = lum[ring].mean() - lum[ctr].mean()
            if best is None or s > best[2]:
                best = (cy, cx, s)
    return best


def patch(cell: np.ndarray, cy: float, cx: float, rad: float = 10, shift: int = 17) -> np.ndarray:
    """Fill the ring smoothly from the fur around it, then put back a little fur grain from behind it."""
    from PIL import ImageFilter
    import clean as C
    h, w = cell.shape[:2]
    r = _disk(h, w, cy, cx)
    solid = cell[..., 3] > 0.9
    inner = (r <= rad) & solid
    have = (solid & ~inner).astype(np.float32)
    num = np.stack([_gblur(cell[..., k] * have, 4) for k in range(3)], -1)
    den = _gblur(have, 4)[..., None]
    fill = num / np.maximum(den, 1e-4)
    src = np.roll(cell[..., :3], shift, axis=1)
    blur = np.asarray(Image.fromarray((src * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2)), dtype=np.float32) / 255.0
    grain = np.clip(src - blur, -0.05, 0.05)
    wgt = np.clip((rad + 2 - r) / 2.0, 0, 1)[..., None] * solid[..., None]
    out = cell.copy()
    out[..., :3] = np.clip(cell[..., :3] * (1 - wgt) + (fill + grain) * wgt, 0, 1)
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('breeds', nargs='+')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    for b in a.breeds:
        dest = Path(a.out) / b
        dest.mkdir(parents=True, exist_ok=True)
        before, after = [], []
        for pose, spec in rig.poses().items():
            if pose.startswith('back'):
                continue
            w = spec['w']
            det = np.asarray(Image.open(PETS / b / f'detail-{pose}.webp').convert('RGBA'), dtype=np.float32) / 255.0
            rings = []
            ref = np.asarray(Image.open(PETS / b / f'coat-{pose}.webp').convert('RGBA'), dtype=np.float32) / 255.0
            for i in range(spec['n']):
                e = eye_of(det[:, i * w:(i + 1) * w])
                c = ref[:, i * w:(i + 1) * w]
                rings.append(find_ring(c[..., :3].mean(-1), c[..., 3], e) if e else None)
            for layer in LAYERS:
                f = PETS / b / f'{layer}-{pose}.webp'
                if not f.exists():
                    continue
                im = np.asarray(Image.open(f).convert('RGBA'), dtype=np.float32) / 255.0
                cells = []
                for i in range(spec['n']):
                    c = im[:, i * w:(i + 1) * w]
                    rg = rings[i]
                    cells.append(patch(c, rg[0], rg[1]) if rg and rg[2] > 0.04 else c)
                new = rig.strip_of(cells)
                rig.to_image(new).save(dest / f'{layer}-{pose}.webp', lossless=True)
                if layer == 'coat':
                    before.append(rig.to_image(im)); after.append(rig.to_image(new))
                    print(b, pose, [(round(r[0]), round(r[1]), round(r[2], 3)) if r else None for r in rings])
        W = max(x.width for x in before)
        sheet = Image.new('RGBA', (W, sum(x.height * 2 + 8 for x in before)), (120, 170, 120, 255))
        y = 0
        for x, z in zip(before, after):
            sheet.alpha_composite(x, (0, y)); sheet.alpha_composite(z, (0, y + x.height + 2)); y += x.height * 2 + 8
        sheet.convert('RGB').save(dest / 'sheet.png')


if __name__ == '__main__':
    main()
