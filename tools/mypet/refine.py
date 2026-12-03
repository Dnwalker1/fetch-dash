"""Refine a breed's own layers with the image model (no photo).

The breed keeps working exactly as before in the game: the neutral coat layer
is still tinted to every coat, ears and tails still swap, markings and the
bandana still sit on top. Only the paint inside each outline gets cleaner.

  python refine.py golden                 # both coats (neutral + black), side and back
  python refine.py terrier --only coat    # just the neutral coat jobs
  python refine.py golden --reuse         # clean the saved pictures again (free)

For each job (a coat layer plus one ear and one tail option):
 1. compose it tinted to a natural coat, without the eyes and nose,
 2. image model repaints the side grid, then the back grid, with the game's
    best-painted dogs as a style reference,
 3. clean.py lines each cell back up with the rig outline,
 4. the result goes back into each layer's own outline; a neutral layer is
    turned back to gray and matched to the old layer's brightness so the tints
    still give the same coat colors; the eyes-and-nose area keeps the old paint
    so no second face shows under the detail layer.
Writes new layer files to OUT/<breed>/layers/ and a before/after sheet.
"""
from __future__ import annotations

import argparse
import io
import json
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

import clean as C
import grid as G
import openai_api as O
import rig

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
PETS = ROOT / 'public' / 'art' / 'pets'

# breed -> (words for the fur, tint for the neutral coat job, ear options, tail options)
BREEDS = {
    'golden': ('a Golden Retriever: long soft feathered coat, feathering on the chest, belly, backs of the legs and a plumed tail, soft drop ears', '#e0a458', [], []),
    'terrier': ('a wire-haired terrier (Schnauzer / Airedale type): wiry coat, bushy eyebrows and beard, furnished legs', '#9c9a96', ['folded', 'prick'], ['docked', 'natural']),
    'spitz': ('a Husky / spitz-type dog: thick plush double coat, a ruff round the neck, a curled bushy tail', '#9c9a96', ['prick', 'soft'], []),
    'fluffy': ('a small long-coated fluffy dog (Maltese / Shih Tzu / Havanese type): soft flowing silky coat, fluffy ears and a plumed tail', '#ead3a8', ['drop', 'prick'], []),
    'spaniel': ('a spaniel (Cocker / Springer type): silky wavy coat, long feathered ears, feathering on the chest, belly and legs', '#b5652e', [], []),
    'doodle': ('a curly-coated doodle / poodle mix in a teddy-bear cut: soft round curls all over, fluffy ears', '#d9a066', [], []),
    'cat-longhair': ('a long-haired cat (Maine Coon / Persian type): soft long flowing fur, a ruff round the neck, fluffy britches and a big plume tail', '#b9773f', [], []),
    'athletic': ('a short-coated athletic dog (Rottweiler / Doberman / Pointer type): sleek short coat with clear muscle shading', '#7b4a2c', ['drop', 'cropped'], ['docked', 'natural']),
    'bully': ('a bully-type dog (Pit Bull / Staffy / Boxer type): sleek short coat, broad head, muscular chest', '#d8b080', ['rose', 'cropped'], []),
    'smallsmooth': ('a small smooth-coated dog (Chihuahua / Min Pin / Jack Russell type): short sleek coat', '#d8b080', ['upright', 'folded'], []),
    'corgi': ('a Corgi: dense medium coat, a fluffy rump and chest', '#c8763c', ['up', 'tipped'], ['stub', 'full']),
    'cat': ('a short-haired cat: short sleek fur', '#b9773f', [], []),
    'cat-chunky': ('a stocky short-haired cat (British Shorthair type): dense plush short fur', '#b9773f', [], []),
    'cat-slim': ('a slim short-haired cat (Siamese / Oriental type): very short sleek fur', '#b9773f', [], []),
}

STYLE_REF = ['lab/card-yellow.webp', 'gsd/card-black-and-tan.webp', 'collie/card-black-white.webp', 'beagle/card-tricolor.webp']

SIDE_PROMPT = """Image 1 is a sheet of {n} small game sprites of one {what}, each in its own box on a transparent background. They are frames of the same animal running, jumping, sliding, standing, catching a ball, swimming and diving. Image 2 shows four dogs from the same game, painted in the look we want.

Repaint every sprite in image 1 as a clean, high-quality painting in the style of image 2: soft painted fur with clear direction and texture that suits {what_short}, gentle light from the upper left, a soft belly highlight, outlines a darker shade of the fur (never black outlines). Remove any blockiness, pixel stair-steps, scratchy noise, smudges or doubled features. {color_rule}

Rules, for every sprite:
- Keep each sprite's exact outline, pose, size and position in its box. Each sprite must fill the same area as in image 1: do not shrink, move, resize, redraw or add legs, ears or tails. Only the paint inside each outline changes.
- One face per head, in the same place as image 1. Keep the eye and nose where they are.
- Keep the background fully transparent everywhere outside the sprites. No glow, no halo, no shadows, no ground, no text, no frames, no collars."""

BACK_PROMPT = """Image 1 is a sheet of {n} small game sprites of one {what} seen from behind (running away, leaning left, leaning right, jumping), each in its own box on a transparent background. Image 2 shows four dogs from the same game, painted in the look we want. Image 3 is the same animal already repainted from the side.

Repaint every sprite in image 1 as a clean, high-quality painting in the style of images 2 and 3, seen from behind: back, rump, tail, back of the head and ears, back legs. Soft painted fur with clear direction, light from the upper left, outlines a darker shade of the fur (never black outlines). Remove any blockiness, pixel stair-steps, scratchy noise or smudges. {color_rule}

Rules, for every sprite:
- Keep each sprite's exact outline, pose, size and position in its box. Do not shrink, move, resize, redraw or add legs, ears or tails. Only the paint inside each outline changes.
- Keep the background fully transparent everywhere outside the sprites. No glow, no halo, no shadows, no ground, no text, no frames."""


def _hex(c: str) -> np.ndarray:
    c = c.lstrip('#')
    return np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32) / 255.0


def _png(a: np.ndarray) -> bytes:
    buf = io.BytesIO()
    Image.fromarray(np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)).save(buf, 'PNG')
    return buf.getvalue()


def _load(breed: str, layer: str, pose: str) -> np.ndarray:
    return np.asarray(Image.open(PETS / breed / f'{layer}-{pose}.webp').convert('RGBA'), dtype=np.float32) / 255.0


def style_ref() -> bytes:
    ims = [Image.open(PETS / f).convert('RGBA') for f in STYLE_REF]
    sheet = Image.new('RGBA', (512 * len(ims), 512), (0, 0, 0, 0))
    for k, im in enumerate(ims):
        sheet.alpha_composite(im.resize((512, 512), Image.LANCZOS), (512 * k, 0))
    buf = io.BytesIO()
    sheet.save(buf, 'PNG')
    return buf.getvalue()


def jobs_for(breed: str, only: str | None) -> list[dict]:
    what, tint, ears, tails = BREEDS[breed]
    out = []
    for coat in ('coat', 'coat-black'):
        if only and coat != only:
            continue
        sfx = '-black' if coat == 'coat-black' else ''
        n = max(len(ears), len(tails), 1)
        for k in range(n):
            layers = [coat] if k == 0 else []
            stack = [coat]
            for group, opts in (('ears', ears), ('tail', tails)):
                if opts:
                    o = opts[min(k, len(opts) - 1)]
                    stack.append(f'{group}-{o}{sfx}')
                    if k == 0 or k < len(opts):
                        layers.append(f'{group}-{o}{sfx}')
            out.append({'name': f'{coat}-{k}', 'stack': stack, 'write': layers, 'black': coat == 'coat-black',
                        'tint': None if coat == 'coat-black' else tint})
    return out


def compose(breed: str, stack: list[str], tint: str | None, pose: str) -> np.ndarray:
    out = None
    for i, l in enumerate(stack):
        im = _load(breed, l, pose).copy()
        if tint and not l.endswith('-black'):
            im[..., :3] *= _hex(tint)
        out = im if out is None else rig.over(out, im)
    return out


def run_job(breed: str, job: dict, args, budget, dest: Path, ref_png: bytes) -> dict:
    what = BREEDS[breed][0]
    what_short = what.split(':')[0]
    if job['black']:
        color_rule = 'The coat is a deep, true black (like a black Labrador): rich black fur with soft cool blue-gray highlights where light hits, never gray-brown or washed out.'
    else:
        color_rule = 'Keep the same coat color as image 1, one even color all over (no white patches, no added markings).'
    body = {p: rig.cells(compose(breed, job['stack'], job['tint'], p), p) for p in rig.poses()}
    res, side_png = {}, None
    for k, g in enumerate(G.plan('one') + G.plan('back')):
        gin = G.build(body, g, transparent=True)
        tag = f'{job["name"]}-{"back" if g["back"] else "side"}'
        Image.fromarray(np.clip(gin * 255 + 0.5, 0, 255).astype(np.uint8)).save(dest / f'{tag}-sent.png')
        back = dest / f'{tag}-back.png'
        if args.reuse and back.exists():
            png = back.read_bytes()
        else:
            prompt = (BACK_PROMPT if g['back'] else SIDE_PROMPT).format(n=len(g['cells']), what=what, what_short=what_short, color_rule=color_rule)
            png, _ = O.repaint(_png(gin), ref_png, prompt, f'{g["size"][0]}x{g["size"][1]}', args.quality, budget, f'refine {breed} {tag}', 'transparent', side_png if g['back'] else None)
            back.write_bytes(png)
        if not g['back']:
            side_png = png
        got = Image.open(io.BytesIO(png)).convert('RGBA')
        if got.size != g['size']:
            got = got.resize(g['size'], Image.LANCZOS)
        res.update(C.clean_grid(np.asarray(got, dtype=np.float32) / 255.0, g, body))
    return res


def to_layers(breed: str, job: dict, res: dict, dest: Path) -> dict:
    """Puts the repainted cells back into each layer's own file and outline."""
    report = {}
    for layer in job['write']:
        for p, spec in rig.poses().items():
            old = _load(breed, layer, p)
            det = _load(breed, 'detail', p)
            cells_out = []
            for i in range(spec['n']):
                w = spec['w']
                oc = old[:, i * w:(i + 1) * w].copy()
                r = res.get((p, i))
                if r is None:
                    cells_out.append(oc)
                    continue
                rgb = r['rgb'].copy()
                a = oc[..., 3]
                m = a > 0.5
                if m.sum() < 8:
                    cells_out.append(oc)
                    continue
                if job['black']:
                    # keep the old layer's darkness: match mean and spread per channel
                    mu, sd = rgb[m].mean(0), rgb[m].std(0) + 1e-3
                    omu, osd = oc[..., :3][m].mean(0), oc[..., :3][m].std(0) + 1e-3
                    new = np.clip((rgb - mu) / sd * np.maximum(osd, sd * 0.8) + omu, 0, 1)
                else:
                    # back to a neutral gray, with the old layer's brightness and contrast
                    lum = rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
                    olum = oc[..., :3].mean(-1)
                    mu, sd = lum[m].mean(), lum[m].std() + 1e-3
                    omu, osd = olum[m].mean(), olum[m].std() + 1e-3
                    g = np.clip((lum - mu) / sd * max(osd, sd * 0.85) + omu, 0, 1)
                    new = np.repeat(g[..., None], 3, -1)
                # under the eyes and nose keep the old paint, so no second face shows
                d = Image.fromarray((det[:, i * w:(i + 1) * w, 3] * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.2))
                keep = (np.asarray(d, dtype=np.float32) / 255.0)[..., None]
                new = new * (1 - keep) + oc[..., :3] * keep
                cells_out.append(np.concatenate([new, oc[..., 3:4]], -1))
            strip = rig.strip_of(cells_out)
            (dest / 'layers').mkdir(exist_ok=True)
            rig.to_image(strip).save(dest / 'layers' / f'{layer}-{p}.webp', lossless=True)
        report[layer] = 'written'
    return report


def main(argv=None) -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('breeds', nargs='+')
    ap.add_argument('--only', choices=['coat', 'coat-black'])
    ap.add_argument('--quality', default='medium')
    ap.add_argument('--reuse', action='store_true')
    ap.add_argument('--budget', type=float, default=40.0)
    ap.add_argument('--spend', default=str(HERE / 'out' / 'spend.json'))
    ap.add_argument('--out', default=str(HERE / 'out' / 'refine'))
    ap.add_argument('--model', default=None)
    args = ap.parse_args(argv)
    if args.model:
        O.RATES[args.model] = O.RATES[O.IMAGE_MODEL]
        O.IMAGE_MODEL = args.model
    budget = O.Budget(Path(args.spend), args.budget)
    ref = style_ref()
    for breed in args.breeds:
        dest = Path(args.out) / breed
        dest.mkdir(parents=True, exist_ok=True)
        t0 = budget.total
        all_m = {}
        for job in jobs_for(breed, args.only):
            res = run_job(breed, job, args, budget, dest, ref)
            to_layers(breed, job, res, dest)
            all_m[job['name']] = {f'{p}-{i}': v['m'] for (p, i), v in res.items()}
        (dest / 'report.json').write_text(json.dumps({'breed': breed, 'cost': round(budget.total - t0, 4), 'cells': all_m}, indent=1))
        print(f'{breed}: ${budget.total - t0:.3f} (total ${budget.total:.2f})', flush=True)


if __name__ == '__main__':
    main()
