"""Repaint the pet maker's card pictures (512 x 512, standing pet) from the game's own
layers, four cards per image-model call, in the style of the first six breeds' cards.

  python cards.py terrier spitz cat-longhair
Writes OUT/<dir>/card-*.webp and a sheet of old vs new.
"""
from __future__ import annotations

import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image

import openai_api as O
import rig
from refine import STYLE_REF, PETS, style_ref, BREEDS

HERE = Path(__file__).resolve().parent

PROMPT = """Image 1 holds {n} pictures of pets from a game, one in each quarter, on a transparent background. Image 2 shows four dogs from the same game, painted in the look we want.

Repaint each pet in image 1 as a clean, detailed storybook painting in the style of image 2: soft painted fur with clear direction and texture, gentle light from the upper left, a soft belly highlight, outlines a darker shade of the fur (never black outlines), a friendly face with a clear eye and nose. Remove any blockiness, stair-stepped edges, scratchy noise, smudges or doubled features.

Rules, for every pet:
- Keep the same animal: the same body shape, pose, ears, tail, coat color and markings (no new white patches, no new collars), the same size and the same place in its quarter.{breed}
- Smooth, clean outline. Keep the background fully transparent around every pet. No glow, no shadow, no ground, no text, no frames."""


def card_name(lk: dict) -> tuple[str, str] | None:
    """(folder, file name) of the card this look is shown with, or None."""
    ch = lk['choice']
    if lk['species'] == 'cat':
        if ch.get('catPattern'):
            return None
        return lk['dir'].rstrip('/').split('/')[-1], f'card-{ch["palette"]}.webp'
    from_dir = lk['dir'].rstrip('/').split('/')[-1]
    name = f'card-{ch["coat"]}'
    defaults = DEFAULT_SHAPES.get(ch['breed'], {})
    for g in ('ears', 'tail'):
        if ch.get(g) and ch[g] != defaults.get(g):
            name += f'-{g}-{ch[g]}'
    return from_dir, name + '.webp'


# first option of each shape group (the default, no suffix in the card name)
DEFAULT_SHAPES = {b: {'ears': e[0] if e else None, 'tail': t[0] if t else None} for b, (_, _, e, t) in BREEDS.items()}
DEFAULT_SHAPES.update({'corgi': {'ears': 'up', 'tail': 'stub'}})


def ready_picture(lk: dict) -> Image.Image:
    cell = rig.cells(rig.compose(lk, 'ready'), 'ready')[0]
    im = rig.to_image(cell)
    bb = im.getbbox()
    im = im.crop(bb)
    s = min(468 / im.width, 330 / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    out = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
    out.alpha_composite(im, ((512 - im.width) // 2, 486 - im.height))
    return out


def main_blob(a: np.ndarray) -> np.ndarray:
    """1 on the pet (the biggest connected shape, wisps included), 0 on stray specks."""
    from PIL import ImageDraw, ImageFilter
    mk = Image.fromarray(((a > 40) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))
    arr = np.asarray(mk)
    ys, xs = np.nonzero(arr)
    cy, cx = ys.mean(), xs.mean()
    k = np.argmin((ys - cy) ** 2 + (xs - cx) ** 2)
    ImageDraw.floodfill(mk, (int(xs[k]), int(ys[k])), 128)
    return (np.asarray(mk) == 128).astype(np.float32)


def _breed_rule(d: str) -> str:
    from newbody import NEW
    nid = {'cat-persian': 'persian', 'cat-exotic': 'exotic', 'cat-fold': 'fold'}.get(d, d)
    if nid not in NEW:
        return ''
    return f"\n- Every pet here is {NEW[nid]['what']}. Keep exactly that breed's head, ears and build as image 1 shows them."


def main(argv=None) -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('dirs', nargs='+')
    ap.add_argument('--quality', default='medium')
    ap.add_argument('--budget', type=float, default=10)
    ap.add_argument('--spend', default=str(HERE / 'out' / 'spend.json'))
    ap.add_argument('--out', default=str(HERE / 'out' / 'cards'))
    ap.add_argument('--reuse', action='store_true')
    ap.add_argument('--fresh', action='store_true', help='paint again even when a saved picture exists')
    args = ap.parse_args(argv)
    budget = O.Budget(Path(args.spend), args.budget)
    ref = style_ref()
    for d in args.dirs:
        dest = Path(args.out) / d
        dest.mkdir(parents=True, exist_ok=True)
        todo = {}
        for lk in rig.looks():
            cn = card_name(lk)
            if cn and cn[0] == d and cn[1] not in todo:
                todo[cn[1]] = lk
        names = sorted(todo)
        t0 = budget.total
        for k in range(0, len(names), 4):
            group = names[k:k + 4]
            real = len(group)
            # always four pets per picture: the model blows a lone pet up to fill the picture
            group = group + [n for n in names if n not in group][:4 - len(group)]
            sheet = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
            for j, n in enumerate(group):
                sheet.alpha_composite(ready_picture(todo[n]), ((j % 2) * 512, (j // 2) * 512))
            sent = dest / f'batch{k // 4}-sent.png'
            sheet.save(sent)
            back = dest / f'batch{k // 4}-back.png'
            if args.reuse and back.exists():
                png = back.read_bytes()
            else:
                buf = io.BytesIO(); sheet.save(buf, 'PNG')
                png, _ = O.repaint(buf.getvalue(), ref, PROMPT.format(n=len(group), breed=_breed_rule(d)), '1024x1024', args.quality, budget, f'cards {d} {k // 4}', 'transparent')
                back.write_bytes(png)
            got = Image.open(io.BytesIO(png)).convert('RGBA').resize((1024, 1024), Image.LANCZOS)
            for j, n in enumerate(group[:real]):
                q = got.crop(((j % 2) * 512, (j // 2) * 512, (j % 2) * 512 + 512, (j // 2) * 512 + 512))
                # clear stray specks far from the pet: keep the biggest blob's box, padded
                a = np.asarray(q)[..., 3]
                if a.max() > 0:
                    m = main_blob(a)
                    arr = np.asarray(q).copy(); arr[..., 3] = (arr[..., 3] * m).astype(np.uint8)
                    q = Image.fromarray(arr, 'RGBA')
                    # same place and size as the game's other cards: 468 wide at most, standing on y=486
                    bb = q.getbbox(); q = q.crop(bb)
                    s = min(468 / q.width, 370 / q.height)
                    q = q.resize((round(q.width * s), round(q.height * s)), Image.LANCZOS)
                    out = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
                    out.alpha_composite(q, ((512 - q.width) // 2, 486 - q.height))
                    q = out
                q.save(dest / n, lossless=False, quality=90)
        print(f'{d}: {len(names)} cards, ${budget.total - t0:.3f} (total ${budget.total:.2f})', flush=True)


if __name__ == '__main__':
    main()
