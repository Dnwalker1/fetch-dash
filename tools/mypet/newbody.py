"""Grow a new pet body from the closest one the game already has (no photo).

The image model redraws every frame of the base body as the new breed: same pose,
legs and place in the box, new head, face, ears and build. Unlike refine.py, the
new picture's own outline is kept, so a pug gets a flat face instead of the
Frenchie's muzzle.

  python newbody.py pug persian          # side and back, light coat and black coat
  python newbody.py pug --reuse          # clean the saved pictures again (free)

Writes OUT/<id>/layers/<layer>-<pose>.webp in the game's layer scheme:
coat (neutral gray, tinted in the game; the face and its mask are painted in),
coat-black (painted black), detail (empty: the eyes and nose are in the coat),
and for cats the base body's pattern layers cut to the new outline.
"""
from __future__ import annotations

import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

import clean as C
import grid as G
import openai_api as O
import rig
from refine import PETS, style_ref, _hex, _png, _load

HERE = Path(__file__).resolve().parent

CORGI = ('a Pembroke Welsh Corgi: a long, low, sturdy body set close to the ground on very short, thick legs '
         '(the chest hangs low between the front legs, the legs are only about a quarter of the dog\'s height), '
         'a level back, a deep chest, rounded hindquarters, a fox-like head with a medium tapering muzzle and a clear stop, '
         '{ears}, and {tail}. A smooth medium double coat that lies flat and follows the body: '
         'NO ruff, mane, bib or fluffy patch of fur on the neck, throat or chest; only the hindquarters are a little fluffy')
CORGI_UP = 'very large, wide, upright pointed ears with slightly rounded tips, standing straight up'
CORGI_TIPPED = 'large upright ears whose top third folds over forward at the tip'
CORGI_STUB = 'no visible tail (only a tiny stub hidden in the fluffy rump fur)'
CORGI_FULL = 'a long, full, fluffy fox-like tail carried low behind, reaching about to the hocks'

# id -> base folder, base layers (back to front), tint for the base, words, light-coat words, species
NEW = {
    'pug': dict(base='frenchie', stack=['coat', 'tail-screw'], tint='#ead2a8', species='dog',
                what='a Pug: a round head with a very short flat muzzle that barely sticks out past the eye, soft folds of skin on the forehead, a dark brown-black muzzle, small soft folded ears that hang forward (button ears, never upright bat ears), big dark round eyes, a thick neck, a compact square body and a tight curled tail over the hip',
                light='a pale cream coat with a dark muzzle and dark ears'),
    'persian': dict(base='cat-longhair', stack=['coat'], tint='#d8d2c8', species='cat',
                    what='a Persian cat: a round head with a completely flat face, the nose pushed in level with the big round eye (no muzzle sticking out), full round cheeks, small round ears set low and far apart and half hidden in the fur, a long thick coat with a big neck ruff and a plumed tail',
                    light='a pale silver-cream coat, one even color'),
    'bulldog': dict(base='bully', stack=['coat', 'ears-rose'], tint='#e6cfa8', species='dog',
                    what='an English Bulldog: a massive round head with a very short, flat, pushed-in face, an undershot lower jaw, heavy hanging jowls and soft folds over the nose, small folded rose ears, a very wide chest, short sturdy bowed legs and a short low tail',
                    light='a pale cream coat, one even color'),
    'dane': dict(base='athletic', stack=['coat', 'ears-drop', 'tail-natural'], tint='#c9b79c', species='dog',
                 what='a Great Dane: a long, deep, rectangular head with a big square snout and soft drop ears, a long elegant neck, a deep chest, long lean legs and a long thin tail',
                 light='a pale fawn coat, one even color'),
    'jrt': dict(base='smallsmooth', stack=['coat', 'ears-folded'], tint='#ece4d6', species='dog',
                what='a Jack Russell Terrier: a flat skull, a medium snout, small V-shaped ears folded forward, a sturdy compact body with a deep chest, straight legs and a short tail held up',
                light='a pale cream coat, one even color'),
    'papillon': dict(base='fluffy', stack=['coat', 'ears-prick'], tint='#ece4d6', species='dog',
                     what='a Papillon / long-haired toy dog: a tiny fine-boned dog with a small round head, a short pointed snout, very large upright butterfly ears with long silky fringes, a silky coat and a plumed tail curled over the back',
                     light='a pale cream coat, one even color'),
    'bullterrier': dict(base='bully', stack=['coat', 'ears-cropped'], tint='#ece4d6', species='dog',
                        what='a Bull Terrier: a long egg-shaped head whose forehead runs straight down to the nose in one smooth curve (no step at the eyes), small narrow triangular eyes, small upright pointed ears, a strong muscular body and a short tapering tail',
                        light='a pale cream coat, one even color'),
    'sighthound': dict(base='athletic', stack=['coat', 'tail-natural'], tint='#c9b79c', species='dog',
                       what='a Greyhound / Whippet, much leaner than the dog in image 1: a long, narrow, pointed wedge-shaped head with a long fine snout and no stop, tiny rose ears folded flat back along the neck (no hanging ears), a long arched neck, a very deep narrow chest, a waist tucked up very high like an hourglass, visible ribs and hip bones, very thin long legs, and a long thin whip tail held low. Thin it down: the belly line rises sharply behind the chest',
                       light='a pale fawn coat, one even color'),
    'walker': dict(base='athletic', stack=['coat', 'ears-drop', 'tail-natural'], tint='#c9b79c', species='dog',
                   what='a Treeing Walker Coonhound / American Foxhound, a tall leggy scent hound: a long square muzzle with a slight stop, soft loose lips, long thin drop ears hanging well below the jaw, a lean deep-chested body, long straight legs, tight feet, and a long tail carried up in a gentle curve',
                   light='a pale cream coat, one even color'),
    'setter': dict(base='golden', stack=['coat'], tint='#e3c9a0', species='dog',
                   what='an Irish Setter / English Setter, finer and leaner than the retriever in image 1: a long narrow head with a long refined muzzle and a clear stop, long low-set ears covered in long silky feathering, a long elegant neck, a lean athletic body with a tucked belly, longer finer legs with feathering on the backs of the legs and the chest, and a long feathered flag tail carried level',
                   light='a pale cream coat, one even color'),
    'exotic': dict(base='cat-chunky', stack=['coat'], tint='#d8d2c8', species='cat',
                   what='an Exotic Shorthair / flat-faced short-haired cat: a big round head with a completely flat face, the nose pushed in level with the big round eye (no snout sticking out), full round cheeks, small rounded ears set far apart, a cobby body and a thick plush short coat',
                   light='a pale silver-cream coat, one even color'),
    'afghan': dict(base='sighthound', stack=['coat'], tint='#d8c4a0', species='dog',
                   what='a long-coated show sighthound: a tall, lean sighthound covered in a very long, silky, flowing coat that hangs from the body and legs almost to the ground in straight curtains, a long narrow refined head with a silky topknot on the skull, long ears covered in silky fur that falls past the jaw, a shorter smooth saddle along the back, big feathered paws, and a thin tail with a ring curl at the tip. The long hair must sway and flow with each pose',
                   light='a pale cream coat, one even color'),
    'lhasa': dict(base='fluffy', stack=['coat', 'ears-drop'], tint='#ece4d6', species='dog',
                  what='a Lhasa Apso / Shih Tzu in a long show coat: a small sturdy dog whose straight, heavy, silky coat parts down the middle of the back and falls to the ground on both sides hiding the legs, long hair falling over the eyes and a long beard and moustache on a short muzzle, long heavily coated drop ears that blend into the coat, and a plumed tail carried over the back with long hair falling over the side. The long hair must sway and flow with each pose',
                  light='a pale cream coat, one even color'),
    # Corgi regrown Dec 6 2026 from the Dachshund (the old Corgi stood too tall, with a fluffy
    # ruff on the neck). Three paintings: the body (up ears, stub tail) is the coat; the tipped
    # ears one is its own coat; the full tail is cut out of the third as an overlay (corgi.py).
    'corgi': dict(base='doxie', stack=['coat'], tint='#e6cfa8', species='dog',
                  what=CORGI.format(ears=CORGI_UP, tail=CORGI_STUB),
                  light='a pale cream coat, one even color'),
    'corgi-tipped': dict(base='doxie', stack=['coat'], tint='#e6cfa8', species='dog',
                         what=CORGI.format(ears=CORGI_TIPPED, tail=CORGI_STUB),
                         light='a pale cream coat, one even color'),
    'corgi-full': dict(base='doxie', stack=['coat'], tint='#e6cfa8', species='dog',
                       what=CORGI.format(ears=CORGI_UP, tail=CORGI_FULL),
                       light='a pale cream coat, one even color'),
    # Giant mastiffs (Dec 10 2026): English Mastiff / Cane Corso / Bullmastiff from the Great Dane, and the
    # Tibetan Mastiff (heavy mane, curled bushy tail) from the Husky. `extra` paints more coats in full color,
    # kept as their own untinted layers (coat-<name>) on the light coat's outline.
    'mastiff': dict(base='dane', stack=['coat'], tint='#dcb57c', species='dog', own_ball=True,
                    what='an English Mastiff / Cane Corso: a giant, massive, heavy-boned dog, clearly heavier and more powerful than the dog in image 1: a huge broad square head with a short, deep, blunt square muzzle (about a third of the head), a clear stop, a few soft wrinkles on the forehead, heavy hanging upper lips and droopy jowls below the jaw line, small soft drop ears hanging flat against the cheeks, a thick muscular neck with a little loose skin at the throat, a very broad deep chest down to the elbows, a wide strong back, thick straight heavy-boned legs with big round paws, and a thick tapering tail carried low. A short smooth coat that lies flat. No collar',
                    light='a pale fawn coat with a dark black mask over the whole muzzle, around the eyes and on the ears; no other markings',
                    extra={'brindle': 'A brindle coat: a warm fawn base covered all over the body, neck, legs and tail with many irregular dark black-brown tiger stripes running from the back down the sides, the same dark black mask over the muzzle and on the ears. No white patches.'}),
    'tibetan': dict(base='spitz', stack=['coat', 'ears-soft'], tint='#c27a45', species='dog', own_ball=True,
                    what='a Tibetan Mastiff: a giant, massive, heavy-boned guardian dog, clearly bigger and heavier than the dog in image 1, covered in a very thick, long, coarse double coat: a huge lion-like mane of long fur round the neck, throat and shoulders that frames the head, a broad massive head with a short deep square muzzle and slightly droopy lips, medium V-shaped drop ears hanging close to the head and half hidden in the mane, thick feathered trousers of long fur on the backs of the hind legs, thick straight heavy legs with big paws, and a big bushy plumed tail curled up over the back. The long fur must sway and flow with each pose. No collar',
                    light='a pale cream coat, one even color',
                    extra={'blacktan': 'A black-and-tan coat: deep rich black fur on the head, mane, back, sides and tail, with warm tan points: a tan spot over the eye, tan on the sides of the muzzle and the throat, tan lower legs and paws, and tan under the tail. The eye stays a warm dark brown with a small light catchlight. No white patches.'}),
    'fold': dict(base='cat-chunky', stack=['coat'], tint='#d8d2c8', species='cat',
                 what='a Scottish Fold cat: a big perfectly round head with round cheeks, big round eyes, a short nose, and small ears folded flat forward and down against the skull like a cap, so the head reads as a round ball with no ear points sticking up; a round cobby body, a thick plush short coat and a thick tail',
                 light='a pale silver-cream coat, one even color'),
}

SIDE_PROMPT = """Image 1 is a sheet of {n} small game sprites of one {species}, each in its own box on a transparent background. They are frames of the same animal running, jumping, sliding, standing, catching a ball, swimming and diving. Image 2 shows pets from the same game, painted in the look we want.

Redraw every sprite in image 1 as {what}.

Rules, for every sprite:
- Keep the same pose, the same legs and paws, the same body size and the same place in its box as image 1, so the frames still animate together. Change the head, face, ears, coat and build only as much as this breed needs.
- Strict side view: every head is seen exactly from the side, as in image 1, facing right, with ONE eye showing and the nose at the front of the face. Never turn the face toward the viewer and never paint a second eye.
- The same head shape in every frame.
- {color_rule}
- Style of image 2: soft painted fur with clear direction, gentle light from the upper left, a soft belly highlight, outlines a darker shade of the fur (never black outlines).
- Keep the background fully transparent everywhere outside the sprites. No glow, no halo, no shadows, no ground, no text, no frames, no collars."""

BACK_PROMPT = """Image 1 is a sheet of {n} small game sprites of one {species} seen from behind (running away, leaning left, leaning right, jumping), each in its own box on a transparent background. Image 2 shows pets from the same game, painted in the look we want. Image 3 is the new breed already painted from the side.

Redraw every sprite in image 1 as the {species} of image 3, {what_short}, seen from behind: its back, hindquarters, tail, the back of the head and the ears.

Rules, for every sprite:
- Keep the same pose, legs, size and place in its box as image 1. Change the ears, head and tail only as much as this breed needs.
- {color_rule}
- Soft painted fur, light from the upper left, outlines a darker shade of the fur (never black outlines).
- Keep the background fully transparent everywhere outside the sprites. No glow, no halo, no shadows, no ground, no text, no frames."""

BLACK_RULE = 'The coat is a deep, true black: rich black fur with soft cool blue-gray highlights where light hits, never gray-brown or washed out. The eye stays a warm dark brown with a small light catchlight so it still shows.'


def compose(base: str, stack: list[str], tint: str | None, pose: str, face: bool = True) -> np.ndarray:
    out = None
    for l in stack + (['detail'] if face else []):
        im = _load(base, l, pose).copy()
        if tint and l != 'detail' and not l.endswith('-black'):
            im[..., :3] *= _hex(tint)
        out = im if out is None else rig.over(out, im)
    return out


def take_cells(out_rgba: np.ndarray, grid: dict, rig_cells: dict) -> dict:
    """Each cell lined up with the base body (scale and shift only), keeping the model's own outline."""
    res = {}
    rgb_all, a_all = out_rgba[..., :3], out_rgba[..., 3]
    for c in grid['cells']:
        pose, i = c['pose'], c['i']
        rc = rig_cells[pose][i]
        sx, sy, sw, sh = c['slot']
        slot_rgb = rgb_all[sy:sy + sh, sx:sx + sw]
        slot_a = a_all[sy:sy + sh, sx:sx + sw]
        target = G.rig_alpha_in_slot(rc, c)
        s, ox, oy, iou = C.align(slot_a > 0.5, target)
        rgba = np.concatenate([slot_rgb, slot_a[..., None]], -1)
        im = Image.fromarray(np.clip(rgba * 255 + 0.5, 0, 255).astype(np.uint8), 'RGBA')
        aligned = im.transform((sw, sh), Image.AFFINE, (s, 0, ox, 0, s, oy), resample=Image.BICUBIC)
        x, y, w, h = c['box']
        box = (x - sx, y - sy, x - sx + w, y - sy + h)
        gw, gh = w // G.UP, h // G.UP
        # premultiplied resize so the edge keeps the fur color, not the black background
        a8 = np.asarray(aligned.crop(box), dtype=np.float32) / 255.0
        pm = Image.fromarray(np.clip(np.concatenate([a8[..., :3] * a8[..., 3:4], a8[..., 3:4]], -1) * 255 + 0.5, 0, 255).astype(np.uint8), 'RGBA')
        small = np.asarray(pm.resize((gw, gh), Image.LANCZOS), dtype=np.float32) / 255.0
        a = np.clip(small[..., 3], 0, 1)
        rgb = np.where(a[..., None] > 1e-3, small[..., :3] / np.maximum(a[..., None], 1e-3), 0)
        a = np.where(a < 0.06, 0, a)
        # drop stray specks: keep shapes touching the biggest one
        mk = Image.fromarray(((a > 0.3) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
        arr = np.asarray(mk)
        if arr.any():
            from PIL import ImageDraw
            ys, xs = np.nonzero(arr)
            k = np.argmin((ys - ys.mean()) ** 2 + (xs - xs.mean()) ** 2)
            ImageDraw.floodfill(mk, (int(xs[k]), int(ys[k])), 128)
            a = a * (np.asarray(mk) == 128)
        body = rc[..., 3] > 0.5
        got = a > 0.5
        res[(pose, i)] = {'rgb': np.clip(rgb, 0, 1), 'alpha': a, 'm': {
            'fit': round(iou, 4), 'scale': round(float(abs(s - 1)), 4),
            'new_area': round(float(got.sum() / max(body.sum(), 1)), 3)}}
    return res


def paint(nid: str, black: bool, args, budget, dest: Path, ref: bytes, extra: str | None = None) -> dict:
    spec = NEW[nid]
    base, species = spec['base'], spec['species']
    has_black = (PETS / base / 'coat-black-run.webp').exists()
    if extra:
        stack, tint = spec['stack'], spec['tint']
    elif black and has_black:
        stack = [('coat-black' if l == 'coat' else (f'{l}-black' if (PETS / base / f'{l}-black-run.webp').exists() else l)) for l in spec['stack']]
        tint = None
    else:
        stack, tint = spec['stack'], ('#3b3632' if black else spec['tint'])
    cells = {p: rig.cells(compose(base, stack, tint, p), p) for p in rig.poses()}
    color_rule = spec['extra'][extra] if extra else (BLACK_RULE if black else f'Paint {spec["light"]}. No white patches, no other markings.')
    res, side_png = {}, None
    tag0 = extra or ('black' if black else 'light')
    for g in G.plan('one') + G.plan('back'):
        tag = f'{tag0}-{"back" if g["back"] else "side"}'
        gin = G.build(cells, g, transparent=True)
        Image.fromarray(np.clip(gin * 255 + 0.5, 0, 255).astype(np.uint8)).save(dest / f'{tag}-sent.png')
        back = dest / f'{tag}-back.png'
        if args.reuse and back.exists():
            png = back.read_bytes()
        else:
            what_short = spec['what'].split(':')[0]
            prompt = (BACK_PROMPT if g['back'] else SIDE_PROMPT).format(n=len(g['cells']), species=species, what=spec['what'], what_short=what_short, color_rule=color_rule)
            png, _ = O.repaint(_png(gin), ref, prompt, f'{g["size"][0]}x{g["size"][1]}', args.quality, budget, f'newbody {nid} {tag}', 'transparent', side_png if g['back'] else None)
            back.write_bytes(png)
        if not g['back']:
            side_png = png
        got = Image.open(io.BytesIO(png)).convert('RGBA')
        if got.size != g['size']:
            got = got.resize(g['size'], Image.LANCZOS)
        res.update(take_cells(np.asarray(got, dtype=np.float32) / 255.0, g, cells))
    return res


def _yellow(rgb: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """The tennis ball's yellow-green, never fawn, red or tan fur (only the front half of a catch cell holds it)."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    m = (alpha > 0.3) & (g > 0.45) & (b < 0.45 * g) & (g > 0.85 * r)
    m[:, : m.shape[1] // 2] = False
    return m


def write_layers(nid: str, light: dict, black: dict, dest: Path, extras: dict | None = None) -> None:
    spec = NEW[nid]
    extras = extras or {}
    base = spec['base']
    L = dest / 'layers'
    L.mkdir(parents=True, exist_ok=True)
    for p, ps in rig.poses().items():
        w = ps['w']
        old = _load(base, 'coat', p)
        oldb = _load(base, 'coat-black', p) if (PETS / base / f'coat-black-{p}.webp').exists() else None
        bdet = _load(base, 'detail', p)
        coat, coatb, det, alphas = [], [], [], []
        ext = {k: [] for k in extras}
        for i in range(ps['n']):
            oc = old[:, i * w:(i + 1) * w]
            m0 = oc[..., 3] > 0.5
            # the ball (catch poses) is in the base's detail layer: keep it there, and out of the new coat
            bd = bdet[:, i * w:(i + 1) * w]
            mx, mn = bd[..., :3].max(-1), bd[..., :3].min(-1)
            ball = (bd[..., 3] > 0.2) & (mx - mn > 0.45) & (mx > 0.45) & (p == 'catch')
            ball_rgb = bd[..., :3][ball].mean(0) if ball.any() else np.array([9.0, 9.0, 9.0])
            ball_zone = np.asarray(Image.fromarray((ball * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9)), dtype=np.float32) / 255.0 > 0.5
            r = light[(p, i)]
            a = r['alpha'].copy()
            own = None
            if spec.get('own_ball') and p == 'catch':
                # the ball the model painted in the new mouth (the base's ball sits where the old mouth was):
                # it goes in the detail layer as painted, one pixel bigger, and out of every coat
                own = _yellow(r['rgb'], r['alpha'])
                if own.any():
                    from scipy import ndimage
                    lab, n = ndimage.label(own)
                    own = lab == (1 + int(np.argmax(ndimage.sum(own, lab, range(1, n + 1)))))
                    own = np.asarray(Image.fromarray((own * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)), dtype=np.float32) / 255.0 > 0.5
                    ball_px, _ = C._fill(r['rgb'], _yellow(r['rgb'], r['alpha']) & own, own, steps=3)
                    a[own] = 0
                else:
                    own = None
            else:
                red = ball_zone & (np.linalg.norm(r['rgb'] - ball_rgb, axis=-1) < 0.3)
                a[red | (ball & (a < 0.5))] = 0
            m = a > 0.5
            lum = r['rgb'] @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
            # the coat's own brightness (not the dark mask) lines up with the base coat's
            hi = m & (lum > np.percentile(lum[m], 35)) if m.sum() > 20 else m
            olum = oc[..., :3].mean(-1)
            mu, omu = lum[hi].mean() if hi.any() else 0.8, olum[m0].mean() if m0.any() else 0.8
            g = np.clip(lum * (omu / max(mu, 1e-3)), 0, 1)
            coat.append(np.concatenate([np.repeat(g[..., None], 3, -1), a[..., None]], -1))
            alphas.append(a)
            rb = black.get((p, i))
            if rb is not None:
                ab = rb['alpha']
                rgb = rb['rgb']
                if oldb is not None:
                    ob = oldb[:, i * w:(i + 1) * w]
                    mb, omb = ab > 0.5, ob[..., 3] > 0.5
                    if mb.sum() > 20 and omb.sum() > 20:
                        mu_, sd_ = rgb[mb].mean(0), rgb[mb].std(0) + 1e-3
                        omu_, osd_ = ob[..., :3][omb].mean(0), ob[..., :3][omb].std(0) + 1e-3
                        rgb = np.clip((rgb - mu_) / sd_ * np.maximum(osd_, sd_ * 0.8) + omu_, 0, 1)
                # same outline as the light coat, so every coat has one shape; edges the black
                # picture left empty take the black fur next to them
                rgb, _ = C._fill(rgb, (ab > 0.6) & (a > 0.02) & ~_yellow(rb['rgb'], ab), a > 0.02, steps=12)
                coatb.append(np.concatenate([rgb, a[..., None]], -1))
            for k, got in extras.items():
                re = got[(p, i)]
                # painted in full color on the light coat's outline (one shape for every coat)
                rgb, _ = C._fill(re['rgb'], (re['alpha'] > 0.6) & (a > 0.02) & ~_yellow(re['rgb'], re['alpha']), a > 0.02, steps=12)
                ext[k].append(np.concatenate([rgb, a[..., None]], -1))
            dc = np.zeros_like(oc)
            if own is not None:
                dc[own] = np.concatenate([ball_px, r['alpha'][..., None]], -1)[own]
            elif not spec.get('own_ball'):
                dc[ball] = bd[ball]
            det.append(dc)
        rig.to_image(rig.strip_of(coat)).save(L / f'coat-{p}.webp', lossless=True)
        if coatb:
            rig.to_image(rig.strip_of(coatb)).save(L / f'coat-black-{p}.webp', lossless=True)
        for k, strip in ext.items():
            rig.to_image(rig.strip_of(strip)).save(L / f'coat-{k}-{p}.webp', lossless=True)
        rig.to_image(rig.strip_of(det)).save(L / f'detail-{p}.webp', lossless=True)
        if spec['species'] == 'cat':
            # the base body's patterns, cut to the new outline
            for f in sorted((PETS / base).glob(f'mark-*-{p}.webp')):
                layer = f.name[:-len(f'-{p}.webp')]
                mk = _load(base, layer, p)
                cut = []
                for i in range(ps['n']):
                    c = mk[:, i * w:(i + 1) * w].copy()
                    c[..., 3] *= np.clip(alphas[i], 0, 1)
                    cut.append(c)
                rig.to_image(rig.strip_of(cut)).save(L / f'{layer}-{p}.webp', lossless=True)


def sheet(nid: str, dest: Path) -> None:
    """Base on top, new body under it, light and black, every pose, on a light background."""
    spec = NEW[nid]
    rows = []
    for p in rig.poses():
        b = rig.to_image(compose(spec['base'], spec['stack'], spec['tint'], p))
        n = Image.open(dest / 'layers' / f'coat-{p}.webp').convert('RGBA')
        tinted = np.asarray(n, dtype=np.float32) / 255.0
        tinted[..., :3] *= _hex(spec['tint'])
        nb = dest / 'layers' / f'coat-black-{p}.webp'
        rows += [b, rig.to_image(tinted)] + ([Image.open(nb).convert('RGBA')] if nb.exists() else [])
        rows += [Image.open(dest / 'layers' / f'coat-{k}-{p}.webp').convert('RGBA') for k in spec.get('extra', {})]
    W = max(r.width for r in rows)
    H = sum(r.height + 6 for r in rows)
    out = Image.new('RGBA', (W, H), (226, 232, 222, 255))
    y = 0
    for r in rows:
        out.alpha_composite(r, (0, y))
        y += r.height + 6
    out.convert('RGB').save(dest / 'sheet.png')


def main(argv=None) -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('ids', nargs='+', choices=list(NEW))
    ap.add_argument('--quality', default='medium')
    ap.add_argument('--reuse', action='store_true')
    ap.add_argument('--no-black', action='store_true')
    ap.add_argument('--budget', type=float, default=5.0)
    ap.add_argument('--spend', default=str(HERE / 'out' / 'spend.json'))
    ap.add_argument('--out', default=str(HERE / 'out' / 'newbody'))
    args = ap.parse_args(argv)
    budget = O.Budget(Path(args.spend), args.budget)
    ref = style_ref()
    for nid in args.ids:
        dest = Path(args.out) / nid
        dest.mkdir(parents=True, exist_ok=True)
        t0 = budget.total
        light = paint(nid, False, args, budget, dest, ref)
        black = {} if args.no_black else paint(nid, True, args, budget, dest, ref)
        extras = {k: paint(nid, False, args, budget, dest, ref, k) for k in NEW[nid].get('extra', {})}
        write_layers(nid, light, black, dest, extras)
        sheet(nid, dest)
        ms = {f'{p}-{i}': v['m'] for (p, i), v in light.items()}
        (dest / 'report.json').write_text(json.dumps({'id': nid, 'cost': round(budget.total - t0, 4), 'cells': ms}, indent=1))
        print(f'{nid}: ${budget.total - t0:.3f} (total ${budget.total:.2f})', flush=True)


if __name__ == '__main__':
    main()
