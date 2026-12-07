"""Put the regrown Corgi (Dec 6 2026) into public/art/pets/corgi/.

newbody.py paints three Corgis from the Dachshund body (side and back, light and black):
  corgi         up ears, stub tail        -> coat, coat-black, detail
  corgi-tipped  tipped ears, stub tail    -> coat-ears-tipped, coat-ears-tipped-black
  corgi-full    up ears, full tail        -> tail-full, tail-full-black (the tail cut out
                                             as an overlay that goes on either coat)
The ears are painted into the coat (breeds.ts earsInCoat), so there are no ear layers, and
the stub tail is in the coat too, so tail-stub is an empty layer.

  python newbody.py corgi corgi-tipped corgi-full --out OUT    # paid, about $0.62
  python corgi.py --src OUT                                    # free
  python wardrobe_fit.py corgi                                 # free (from the Dachshund's)
  python whitemarks.py corgi --install                         # paid, about $0.10
  python corgi.py --marks                                      # free: trims the markings so
                                                               # they fit the tipped-ears coat too
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

import rig
from refine import PETS

HERE = Path(__file__).resolve().parent
DEST = PETS / 'corgi'


def load(p: Path) -> np.ndarray:
    return np.asarray(Image.open(p).convert('RGBA'), dtype=np.float32) / 255.0


def save(a: np.ndarray, name: str) -> None:
    rig.to_image(a).save(DEST / name, lossless=True)


def tail_mask(a: np.ndarray, f: np.ndarray) -> np.ndarray:
    """Soft mask of the full tail: what the full-tail Corgi has behind the body that the stub one hasn't."""
    body = a > 0.5
    if not body.any():
        return np.zeros_like(a)
    xs = np.nonzero(body)[1]
    x0, x1 = xs.min(), xs.max()
    diff = (f > 0.5) & (a < 0.5)
    lab, n = ndimage.label(diff)
    keep = np.zeros_like(diff)
    for k in range(1, n + 1):
        m = lab == k
        if m.sum() < 15:
            continue
        cx = np.nonzero(m)[1].mean()
        if cx < x0 + 0.4 * (x1 - x0):   # pets face right: the tail is at the back (left)
            keep |= m
    if not keep.any():
        return np.zeros_like(a)
    # reach a few pixels into the rump so the tail grows out of it, feathered
    grown = ndimage.binary_dilation(keep, iterations=3)
    soft = np.asarray(Image.fromarray((grown * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), dtype=np.float32) / 255.0
    return np.maximum(soft, keep.astype(np.float32))


def clip_marks() -> None:
    for p in rig.poses():
        t = load(DEST / f'coat-ears-tipped-{p}.webp')[..., 3]
        for k in ('chest', 'socks', 'blaze', 'tailtip'):
            f = DEST / f'mark-{k}-{p}.webp'
            if not f.exists():
                continue
            m = load(f)
            m[..., 3] *= t
            save(m, f.name)


# newbody matches the gray coat to the Dachshund's, which is darker than the old Corgi's;
# the Corgi's coat tints (breeds.ts) were picked for the old one, so lift it back to that
COAT_LUM = 0.83


def lift(a: np.ndarray, k: float) -> np.ndarray:
    out = a.copy()
    v = a[..., :3] * k
    knee = 0.9   # soft roll-off so the highlights don't flatten to white
    out[..., :3] = np.where(v > knee, knee + (1 - knee) * (1 - np.exp(-(v - knee) / (1 - knee))), v)
    return out


def main(argv=None) -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=str(HERE / 'out' / 'newbody'))
    ap.add_argument('--marks', action='store_true')
    args = ap.parse_args(argv)
    if args.marks:
        clip_marks()
        return
    src = Path(args.src)
    S, T, F = src / 'corgi' / 'layers', src / 'corgi-tipped' / 'layers', src / 'corgi-full' / 'layers'
    for p, ps in rig.poses().items():
        w, n = ps['w'], ps['n']
        coat, coatb = load(S / f'coat-{p}.webp'), load(S / f'coat-black-{p}.webp')
        body = coat[..., 3] > 0.5
        k = COAT_LUM / max(float(coat[..., :3].mean(-1)[body].mean()), 1e-3)
        coat = lift(coat, k)
        save(coat, f'coat-{p}.webp')
        save(coatb, f'coat-black-{p}.webp')
        save(load(S / f'detail-{p}.webp'), f'detail-{p}.webp')
        save(lift(load(T / f'coat-{p}.webp'), k), f'coat-ears-tipped-{p}.webp')
        save(load(T / f'coat-black-{p}.webp'), f'coat-ears-tipped-black-{p}.webp')
        empty = np.zeros_like(coat)
        save(empty, f'tail-stub-{p}.webp')
        save(empty, f'tail-stub-black-{p}.webp')
        full, fullb = lift(load(F / f'coat-{p}.webp'), k), load(F / f'coat-black-{p}.webp')
        tl, tb = [], []
        for i in range(n):
            sl = slice(i * w, (i + 1) * w)
            m = np.zeros(coat.shape[:2], np.float32)[:, sl] if p.startswith('back') else tail_mask(coat[:, sl, 3], full[:, sl, 3])
            for src_, out in ((full, tl), (fullb, tb)):
                c = src_[:, sl].copy()
                c[..., 3] *= m
                out.append(c)
        save(rig.strip_of(tl), f'tail-full-{p}.webp')
        save(rig.strip_of(tb), f'tail-full-black-{p}.webp')
    gone = [f for pat in ('ears-up-*', 'ears-tipped-*', 'painted-*') for f in DEST.glob(pat)]
    for f in gone:
        f.unlink()
    print(f'corgi: layers written, {len(gone)} old files removed')


if __name__ == '__main__':
    main()
