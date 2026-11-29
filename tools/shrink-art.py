#!/usr/bin/env python3
"""Shrink the game's painted pictures without visible change.

    python3 tools/shrink-art.py              # public/art/pets (default)
    python3 tools/shrink-art.py public/art   # any folder of .webp files
    python3 tools/shrink-art.py --check      # report only, change nothing

Lossless webp files are re-saved as high-quality lossy webp (quality 90)
with the transparency kept exactly (alpha_quality 100), so outlines, hit
boxes and layer cut-outs stay pixel-identical; only colour inside the
picture changes, by about 2 of 255 on average. A file is replaced only
when it gets at least 10% smaller. Already-lossy files are left alone,
so running it twice does nothing the second time.

`detail-*` layers (outlines, eyes, noses) stay lossless: they are tiny
and fine dark lines are where lossy shows first.

Run it on new art before committing it (see docs/painted-art.md).
Needs Pillow with webp support (pip install pillow numpy).
"""
import glob
import io
import os
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image

QUALITY = 90
KEEP_LOSSLESS = ('detail-',)


def is_lossless(raw: bytes) -> bool:
    head = raw[:512]
    return raw[12:16] == b'VP8L' or (raw[12:16] == b'VP8X' and b'VP8L' in head and b'VP8 ' not in head)


def shrink(job):
    path, write = job
    raw = open(path, 'rb').read()
    if os.path.basename(path).startswith(KEEP_LOSSLESS) or not is_lossless(raw):
        return path, len(raw), len(raw), False
    im = Image.open(path)
    im.load()
    buf = io.BytesIO()
    im.save(buf, 'WEBP', quality=QUALITY, alpha_quality=100, method=5)
    new = buf.getvalue()
    if len(new) > len(raw) * 0.9:
        return path, len(raw), len(raw), False
    # Transparency must come back exactly, or a layer would shift its edge.
    a = np.asarray(im.convert('RGBA'))[..., 3]
    b = np.asarray(Image.open(io.BytesIO(new)).convert('RGBA'))[..., 3]
    if not np.array_equal(a, b):
        return path, len(raw), len(raw), False
    if write:
        with open(path, 'wb') as f:
            f.write(new)
    return path, len(raw), len(new), True


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    write = '--check' not in sys.argv
    root = args[0] if args else os.path.join(os.path.dirname(__file__), '..', 'public', 'art', 'pets')
    files = sorted(glob.glob(os.path.join(root, '**', '*.webp'), recursive=True))
    with Pool() as pool:
        out = pool.map(shrink, [(f, write) for f in files], chunksize=8)
    before = sum(r[1] for r in out)
    after = sum(r[2] for r in out)
    n = sum(r[3] for r in out)
    verb = 'Shrank' if write else 'Would shrink'
    print(f'{verb} {n} of {len(files)} files: {before / 1e6:.1f} MB -> {after / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
