"""Paint white markings (chest, socks, blaze, tail tip) for a dog body, as layers the game can turn on.

The body's coat is sent tinted a mid brown (with its default ears and tail and
its eyes), the image model adds the four white markings, and the white it
painted is cut out of every frame and split by where it sits:

  socks    the lowest part of the body (the paws and lower legs)
  tail tip the back end of the body (pets face right; from behind, the top)
  blaze    the front top of the body (the face)
  chest    the rest (the chest and throat, under the head)

  python whitemarks.py pug bulldog dane ...   # writes OUT/<body>/mark-<chest|socks|blaze|tailtip>-<pose>.webp
  python whitemarks.py pug --reuse            # cut the saved pictures again (free)
  python whitemarks.py pug --reuse --install  # and copy the layers into public/art/pets/<body>/
"""
from __future__ import annotations

import argparse
import io
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

import grid as G
import openai_api as O
import rig
from newbody import compose, take_cells
from refine import PETS, _png, style_ref

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
KINDS = ['chest', 'socks', 'blaze', 'tailtip']
BROWN = '#9a6a45'

SIDE_PROMPT = """Image 1 is a sheet of {n} small game sprites of one brown dog, each in its own box on a transparent background: frames of the same dog running, jumping, sliding, standing, catching, swimming and diving. Image 2 shows pets from the same game.

Add white markings to every sprite, and change nothing else:
- {chest};
- {socks};
- {blaze};
- a white tip on the end of the tail.

Rules, for every sprite:
- The markings sit on the same body parts in every frame, the same size, so the frames still animate together.
- Keep the brown fur, the outline, the pose, the size, the eye, the nose and the place in the box exactly as in image 1. Only paint white over those four areas.
- Pure clean white with a soft painted edge, a little light gray shading on the shadow side. No other white anywhere.
- Keep the background fully transparent. No glow, no shadows, no ground, no text, no frames, no collars."""

BACK_PROMPT = """Image 1 is a sheet of {n} small game sprites of one brown dog seen from behind (running away, leaning left, leaning right, jumping), each in its own box on a transparent background. Image 3 is the same dog from the side with its white markings.

Add the white markings you can see from behind to every sprite, and change nothing else:
- white socks: the back paws and lower back legs (and the front paws where they show);
- a white tip on the end of the tail.

Rules, for every sprite:
- The same size and place on every frame. Keep the brown fur, the outline, the pose and the place in the box exactly as in image 1.
- Pure clean white with a soft painted edge. No other white anywhere.
- Keep the background fully transparent. No glow, no shadows, no ground, no text, no frames."""


# the markings in the words above; a body can have its own (the breed's real pattern)
MARKS = {
    'chest': 'a white chest: a white bib on the throat and the front of the chest, under the chin',
    'socks': 'four white socks: white paws and lower legs, up to about the wrist and hock',
    'blaze': 'a white blaze: a narrow white stripe down the middle of the face, from the forehead to the nose',
}
MARKS_FOR = {
    'corgi': {
        'chest': 'a wide white Corgi collar and chest: white under the jaw, on the throat, round the front of the neck and over the whole front of the chest, down between the front legs',
        'socks': 'white legs: the short legs white from the paws up to the elbows and hocks',
        'blaze': 'a white muzzle and a narrow white blaze running up the middle of the face between the eyes',
    },
}


def default_stack(body: str) -> list[str]:
    """The coat plus the body's default ear and tail layers (the first option in breeds.ts)."""
    src = (ROOT / 'src' / 'art' / 'breeds.ts').read_text()
    m = re.search(r"id: '" + re.escape(body) + r"',.*?variants: \{([^}]*)\}", src, re.S)
    stack = ['coat']
    if m:
        for g, opts in re.findall(r"(ears|tail): \[([^\]]*)\]", m.group(1)):
            first = re.findall(r"'([^']+)'", opts)
            if first and (PETS / body / f'{g}-{first[0]}-run.webp').exists():
                stack.append(f'{g}-{first[0]}')
    return stack


def has_tail_options(body: str) -> bool:
    src = (ROOT / 'src' / 'art' / 'breeds.ts').read_text()
    m = re.search(r"id: '" + re.escape(body) + r"',.*?variants: \{([^}]*)\}", src, re.S)
    return bool(m and 'tail:' in m.group(1))


def split(white: np.ndarray, body: np.ndarray, back: bool) -> dict[str, np.ndarray]:
    """White pixels sorted into the four markings by where they sit in the body's box."""
    ys, xs = np.nonzero(body)
    out = {k: np.zeros_like(white) for k in KINDS}
    if not len(ys):
        return out
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    h, w = max(1, y1 - y0), max(1, x1 - x0)
    yy, xx = np.mgrid[0:white.shape[0], 0:white.shape[1]]
    fy, fx = (yy - y0) / h, (xx - x0) / w
    low = fy > 0.68
    if back:
        out['socks'] = white * low
        out['tailtip'] = white * ~low
        return out
    rear = fx < 0.22
    face = (fx > 0.62) & (fy < 0.42)
    out['socks'] = white * low
    out['tailtip'] = white * (~low & rear)
    out['blaze'] = white * (~low & ~rear & face)
    out['chest'] = white * (~low & ~rear & ~face)
    return out


def white_of(rgb: np.ndarray, a: np.ndarray) -> np.ndarray:
    """How white each pixel is (0-1): bright and gray, against the brown coat."""
    lum = rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    sat = rgb.max(-1) - rgb.min(-1)
    wv = np.clip((lum - 0.62) / 0.16, 0, 1) * np.clip((0.26 - sat) / 0.12, 0, 1)
    return wv * (a > 0.5)


def run(body: str, args, budget, ref: bytes) -> None:
    dest = Path(args.out) / body
    dest.mkdir(parents=True, exist_ok=True)
    stack = default_stack(body)
    cells = {p: rig.cells(compose(body, stack, BROWN, p), p) for p in rig.poses()}
    res, side_png, cost0 = {}, None, budget.total
    for g in G.plan('one') + G.plan('back'):
        tag = 'back' if g['back'] else 'side'
        gin = G.build(cells, g, transparent=True)
        Image.fromarray(np.clip(gin * 255 + 0.5, 0, 255).astype(np.uint8)).save(dest / f'{tag}-sent.png')
        got_path = dest / f'{tag}-back.png'
        if args.reuse and got_path.exists():
            png = got_path.read_bytes()
        else:
            prompt = (BACK_PROMPT if g['back'] else SIDE_PROMPT).format(n=len(g['cells']), **{**MARKS, **MARKS_FOR.get(body, {})})
            png, _ = O.repaint(_png(gin), ref, prompt, f'{g["size"][0]}x{g["size"][1]}', args.quality, budget, f'whitemarks {body} {tag}', 'transparent', side_png if g['back'] else None)
            got_path.write_bytes(png)
        if not g['back']:
            side_png = png
        got = Image.open(io.BytesIO(png)).convert('RGBA')
        if got.size != g['size']:
            got = got.resize(g['size'], Image.LANCZOS)
        res.update(take_cells(np.asarray(got, dtype=np.float32) / 255.0, g, cells))
    tail_ok = not has_tail_options(body)
    share = {k: [] for k in KINDS}
    for p, ps in rig.poses().items():
        w = ps['w']
        base = compose(body, ['coat'], None, p, face=False)
        layers = {k: [] for k in KINDS}
        for i in range(ps['n']):
            bc = base[:, i * w:(i + 1) * w]
            inside = bc[..., 3] > 0.5
            r = res[(p, i)]
            wv = white_of(r['rgb'], r['alpha'])
            # soft edge, kept inside the body's own outline
            wv = np.asarray(Image.fromarray((wv * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6)), dtype=np.float32) / 255.0
            wv = np.where(wv > 0.12, wv, 0) * inside
            parts = split(wv, inside, p.startswith('back'))
            if not tail_ok:
                # no tail tip layer on a body with tail options: white at the back end is the
                # hind legs in the stretched-out poses (jump, slide, swim), so it goes with the socks
                parts['socks'] = parts['socks'] + parts['tailtip']
            for k in KINDS:
                m = parts[k] if (k != 'tailtip' or tail_ok) else np.zeros_like(wv)
                share[k].append(float((m > 0.5).sum() / max(inside.sum(), 1)))
                layer = np.zeros_like(bc)
                layer[..., :3] = 1.0
                layer[..., 3] = m * bc[..., 3]
                layers[k].append(layer)
        for k in KINDS:
            rig.to_image(rig.strip_of(layers[k])).save(dest / f'mark-{k}-{p}.webp', lossless=True)
    report = {'body': body, 'stack': stack, 'tailtip': tail_ok, 'cost': round(budget.total - cost0, 4),
              'share': {k: round(float(np.mean(v)), 4) for k, v in share.items()}}
    (dest / 'report.json').write_text(json.dumps(report, indent=1))
    sheet(body, dest)
    print(f'{body}: ${report["cost"]:.3f}  share {report["share"]}', flush=True)
    if args.install:
        for f in dest.glob('mark-*.webp'):
            (PETS / body / f.name).write_bytes(f.read_bytes())


def sheet(body: str, dest: Path) -> None:
    """Every side pose and the back run: brown coat, then with all four markings on."""
    rows = []
    for p in ['run', 'jump', 'slide', 'ready', 'catch', 'swim', 'dive', 'back-run']:
        brown = compose(body, default_stack(body), BROWN, p)
        marked = brown.copy()
        for k in KINDS:
            f = dest / f'mark-{k}-{p}.webp'
            if f.exists():
                marked = rig.over(marked, np.asarray(Image.open(f).convert('RGBA'), dtype=np.float32) / 255.0)
        rows += [brown, marked]
    W = max(r.shape[1] for r in rows)
    H = sum(r.shape[0] + 4 for r in rows)
    out = Image.new('RGBA', (W, H), (214, 228, 205, 255))
    y = 0
    for r in rows:
        out.alpha_composite(rig.to_image(r), (0, y))
        y += r.shape[0] + 4
    out.convert('RGB').save(dest / 'sheet.png')


def main(argv=None) -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('bodies', nargs='+')
    ap.add_argument('--quality', default='medium')
    ap.add_argument('--reuse', action='store_true')
    ap.add_argument('--install', action='store_true')
    ap.add_argument('--budget', type=float, default=3.0)
    ap.add_argument('--spend', default=str(HERE / 'out' / 'spend.json'))
    ap.add_argument('--out', default=str(HERE / 'out' / 'whitemarks'))
    args = ap.parse_args(argv)
    budget = O.Budget(Path(args.spend), args.budget)
    ref = style_ref()
    for b in args.bodies:
        if not (PETS / b / 'coat-run.webp').exists():
            raise SystemExit(f'{b}: no such body in {PETS}')
        run(b, args, budget, ref)


if __name__ == '__main__':
    main()
