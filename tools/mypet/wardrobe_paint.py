"""Paint the plain bandana and the hero cape on each body with the image model.

For each body and each key pose, the pet (in one natural coat) is drawn big on
a plain canvas and the image model adds the item in one flat chroma green, so
it is painted the way the animal really wears it: the bandana round the base
of the neck, under the jaw and behind the ears; the cape fastened at the
neck and lying over the back. Only the green is kept. It becomes the neutral
gray layer the game tints (acc-bandana-<pose>.webp, acc-cape-<pose>.webp).

The other frames of a pose get the key frame's item moved and turned to fit
that frame (lined up on the neck and head, or on the back for the cape). The
cape then flutters: its loose end waves a little from frame to frame.

The GoodWookie paw (acc-goodwookie-detail-<pose>.webp) is stamped on the
bandana's hanging point in the standing and running poses where it has room,
and left off in the slide, dive and the views from behind.

  python wardrobe_paint.py lab chewy --items bandana cape         # paint (uses the cache when it can)
  python wardrobe_paint.py lab --items bandana --reuse            # rebuild from saved paintings only (free)
  python wardrobe_paint.py lab --items bandana --repaint run      # paint that key pose again

Paintings are saved in --cache (default ~/.cache/fetch-dash-wardrobe) with the
spend log, so rebuilding layers never pays twice.
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import time
import uuid
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import openai_api as O
import rig

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
PETS = ROOT / 'public' / 'art' / 'pets'

CANVAS = (1536, 1024)
BG = np.array([0.96, 0.96, 0.95], dtype=np.float32)

# the pose each key painting is made in; the rest of the pose's frames, and the
# poses listed under it, are fitted from it
KEYS = {
    'run': ('run', 0), 'run2': ('run', 2), 'run4': ('run', 4), 'run6': ('run', 6),
    'ready': ('ready', 0), 'catch': ('catch', 0), 'swim': ('swim', 0), 'swim3': ('swim', 3),
    'jump': ('jump', 0), 'slide': ('slide', 0), 'dive': ('dive', 0),
    'back': ('back-run', 0), 'back4': ('back-run', 4),
}
# poses with no painting of their own: fitted from this pose's paintings (same frame number)
FROM = {'back-lean-left': 'back-run', 'back-lean-right': 'back-run', 'back-jump': 'back-run'}
POSES = ['run', 'ready', 'catch', 'swim', 'jump', 'slide', 'dive', 'back-run', 'back-lean-left', 'back-lean-right', 'back-jump']


def kind(key: str) -> str:
    """'run4' -> 'run': the prompt a key painting uses."""
    return key.rstrip('0123456789')


# body -> the look painted (a natural coat; the item is the same for every coat)
LOOK = {
    'lab': 'lab/yellow', 'gsd': 'gsd/black-and-tan/ears-up', 'collie': 'collie/red-white/ears-tipped', 'doxie': 'doxie/red',
    'beagle': 'beagle/tricolor', 'frenchie': 'frenchie/fawn/tail-stub', 'pug': 'pug/fawn', 'bulldog': 'bulldog/fawn',
    'dane': 'dane/fawn', 'jrt': 'jrt/tan', 'papillon': 'papillon/red', 'bullterrier': 'bullterrier/red',
    'sighthound': 'sighthound/fawn', 'walker': 'walker/tan', 'setter': 'setter/red', 'afghan': 'afghan/gold',
    'lhasa': 'lhasa/gold', 'mastiff': 'mastiff/fawn', 'tibetan': 'tibetan/red', 'golden': 'golden/golden', 'smallsmooth': 'smallsmooth/tan/ears-folded',
    'cat': 'cat/ginger', 'cat-longhair': 'cat-longhair/ginger', 'cat-persian': 'cat-persian/cream',
    'cat-chunky': 'cat-chunky/grey', 'cat-exotic': 'cat-exotic/cream', 'cat-fold': 'cat-fold/grey', 'cat-slim': 'cat-slim/cream',
}

WHAT = {
    'cat': 'cat', 'cat-longhair': 'long-haired cat', 'cat-persian': 'Persian cat', 'cat-chunky': 'stocky cat',
    'cat-exotic': 'flat-faced cat', 'cat-fold': 'Scottish Fold cat', 'cat-slim': 'slim cat',
    'chewy': 'red-brown retriever with a toy sloth hugging the top of its head',
}

GREEN_RULE = (
    'Paint the {item} in ONE flat, fully saturated chroma-key green (#00E000) fabric: soft painted folds and shading '
    'in darker and lighter greens only, no pattern, no logo, no print, no stitching in other colors, no black outline. '
    'Do not change the animal in any other way: the same pose, size, position, fur, colors and face, and the same plain background. '
    'No other green anywhere in the picture.'
)

BANDANA = {
    'side': (
        'This is one frame of a hand-painted storybook 2D game sprite: a {what} seen from the side, facing right. '
        'Put a small classic triangle bandana on it, worn the way a real pet wears one: a narrow band wraps snugly around the BASE '
        'of the neck, where the neck meets the shoulders and chest (well below and behind the jaw), with a small knot on top of the '
        'neck behind the head, and the triangle hangs down over the front of the chest. It follows the curve of the neck and the fur. '
        'It must never cover any part of the ear, eye, cheek, jaw, mouth or face; a hanging ear stays in front of it. Keep it small '
        'and neat, the size a real bandana is on this animal.'
    ),
    'slide': (
        'This is one frame of a hand-painted storybook 2D game sprite: a {what} seen from the side, sliding forward on its belly '
        'with its chin low, facing right. It wears a bandana that has been pushed back and scrunched up by the slide: the fabric is '
        'bunched into a soft ruffled roll of folds hugging the base of the neck, like a crumpled scarf or a neck gaiter pushed '
        'down. There is NO hanging triangle: the point is tucked under and hidden, so the whole bandana is one thick wrinkled band '
        'around the neck. It sits behind the jaw and below the ear, never over the ear, cheek, jaw or face.'
    ),
    'dive': (
        'This is one frame of a hand-painted storybook 2D game sprite: a {what} diving underwater, seen from the side. '
        'Put a small triangle bandana snugly around the base of its neck, pressed flat against the fur by the water, the triangle '
        'point streaming back along the chest. Never over the ear, cheek, jaw or face.'
    ),
    'back': (
        'This is one frame of a hand-painted storybook 2D game sprite: a {what} seen from directly behind, running away from us. '
        'It wears a triangle bandana. From behind only the narrow band around the base of the neck shows, with a small neat knot '
        'at the back of the neck, just below the ears and the back of the head; the triangle hangs down in front where we cannot '
        'see it. It never covers the ears or the head.'
    ),
}

CAPE = {
    'side': (
        'This is one frame of a hand-painted storybook 2D game sprite: a {what} seen from the side, facing right, {doing}. '
        'Give it a small superhero cape made for a pet: fastened snugly around the base of the neck (behind the jaw, below the ears), '
        'then lying over the shoulders and the back and {flow}. It ends at the hips, before the tail, and never covers the head, '
        'ears, face, legs or tail; the tail stays fully in front of it. Make it light, soft fabric that moves naturally with the body.'
    ),
    'back': (
        'This is one frame of a hand-painted storybook 2D game sprite: a {what} seen from directly behind, running away from us. '
        'Give it a small superhero cape made for a pet, fastened at the base of the neck below the ears, covering the shoulders and '
        'the upper back and rippling a little in the wind, ending before the tail. The ears, head and tail stay in front of it '
        'and fully visible.'
    ),
}
CAPE_DOING = {
    'run': ('running fast', 'streaming back behind it, rippling and fluttering in the wind'),
    'ready': ('standing still', 'hanging softly down its side with gentle folds'),
    'catch': ('standing up to catch a ball', 'hanging softly down its back with gentle folds'),
    'swim': ('swimming with its head above the water', 'floating flat on top of the water behind it'),
    'jump': ('leaping through the air', 'billowing up and back behind it in the wind'),
    'slide': ('sliding forward on its belly', 'trailing back flat along its back, flapping in the wind'),
    'dive': ('diving underwater', 'streaming back along its back in the water'),
}


# ---------------------------------------------------------------- the pet, drawn

def load_rgba(p: Path) -> np.ndarray:
    return np.asarray(Image.open(p).convert('RGBA'), dtype=np.float32) / 255.0


def pet_cells(body: str, pose: str) -> list[np.ndarray]:
    """The pet without any Wardrobe item, as float RGBA cells."""
    if body == 'chewy':
        return rig.cells(load_rgba(PETS / 'chewy' / f'{pose}.webp'), pose)
    look = rig.look_by_id(LOOK.get(body) or next(l['id'] for l in rig.looks() if l['dir'].rstrip('/').endswith('/' + body)))
    return rig.cells(rig.compose(look, pose), pose)


def what(body: str) -> str:
    if body in WHAT:
        return WHAT[body]
    return 'dog'


# ---------------------------------------------------------------- one painting

def canvas_for(cell: np.ndarray) -> tuple[np.ndarray, float, tuple[int, int]]:
    """The cell drawn big in the middle of a plain canvas: (RGB float canvas, scale, top-left)."""
    h, w = cell.shape[:2]
    s = min(CANVAS[0] / w, CANVAS[1] / h) * 0.86
    big = cv2.resize(cell, (round(w * s), round(h * s)), interpolation=cv2.INTER_CUBIC)
    big = np.clip(big, 0, 1)
    H, W = CANVAS[1], CANVAS[0]
    out = np.tile(BG, (H, W, 1))
    y0, x0 = (H - big.shape[0]) // 2, (W - big.shape[1]) // 2
    a = big[..., 3:4]
    out[y0:y0 + big.shape[0], x0:x0 + big.shape[1]] = big[..., :3] * a + out[y0:y0 + big.shape[0], x0:x0 + big.shape[1]] * (1 - a)
    return out, s, (x0, y0)


def png(rgb: np.ndarray) -> bytes:
    b = io.BytesIO()
    Image.fromarray(np.clip(rgb * 255 + 0.5, 0, 255).astype(np.uint8)).save(b, 'PNG')
    return b.getvalue()


def edit(image_png: bytes, prompt: str, budget: O.Budget, note: str, quality: str) -> bytes:
    budget.check('image')
    boundary = '----wardrobe' + uuid.uuid4().hex
    parts: list[bytes] = []

    def field(name: str, value: str) -> None:
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())

    field('model', O.IMAGE_MODEL)
    field('prompt', prompt)
    field('size', f'{CANVAS[0]}x{CANVAS[1]}')
    field('quality', quality)
    field('output_format', 'png')
    field('n', '1')
    parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="image[]"; filename="pet.png"\r\nContent-Type: image/png\r\n\r\n'.encode())
    parts.append(image_png)
    parts.append(b'\r\n')
    parts.append(f'--{boundary}--\r\n'.encode())
    last = None
    for attempt in range(10):
        try:
            j = O._post('/images/edits', b''.join(parts), f'multipart/form-data; boundary={boundary}')
            break
        except O.OpenAIError as e:  # the per-minute limit (20 pictures a minute), a safety false alarm or a busy server
            last = e
            if e.status == 429 and attempt < 9:
                time.sleep(12 + attempt * 6)
                continue
            if e.status in (400, 500, 502, 503) and attempt < 2:
                time.sleep(4 + attempt * 6)
                continue
            raise
        except OSError as e:  # a dropped connection
            last = e
            if attempt < 2:
                time.sleep(4 + attempt * 6)
                continue
            raise
    else:
        raise last  # type: ignore[misc]
    budget.add('image', O.IMAGE_MODEL, j.get('usage') or {}, note)
    return base64.b64decode(j['data'][0]['b64_json'])


def prompt_for(body: str, item: str, key: str) -> str:
    w = what(body)
    if item == 'bandana':
        key = kind(key)
        view = key if key in BANDANA else 'side'
        text = BANDANA[view].format(what=w)
        return text + '\n\n' + GREEN_RULE.format(item='bandana')
    key = kind(key)
    view = 'back' if key == 'back' else 'side'
    doing, flow = CAPE_DOING.get(key, CAPE_DOING['run'])
    text = CAPE[view].format(what=w, doing=doing, flow=flow)
    return text + '\n\n' + GREEN_RULE.format(item='cape')


# ---------------------------------------------------------------- the green, kept

def green_of(rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """(alpha, brightness) of the chroma green in a float RGB picture."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    lead = g - np.maximum(r, b)
    hsv = cv2.cvtColor((np.clip(rgb, 0, 1) * 255).astype(np.uint8), cv2.COLOR_RGB2HSV)
    hue = hsv[..., 0].astype(np.float32) * 2  # degrees
    in_hue = np.clip(1 - np.abs(hue - 115) / 62, 0, 1)
    a = np.clip((lead - 0.12) / 0.18, 0, 1) * np.minimum(in_hue * 2, 1)
    return a, g


def align(src: np.ndarray, dst: np.ndarray, mask: np.ndarray, motion=cv2.MOTION_AFFINE) -> np.ndarray:
    """2x3 warp taking src's pixels to dst's (both gray float32), matched where mask is set."""
    warp = np.eye(2, 3, dtype=np.float32)
    try:
        _, warp = cv2.findTransformECC(dst.astype(np.float32), src.astype(np.float32), warp, motion,
                                       (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-5), mask.astype(np.uint8), 5)
    except cv2.error:
        pass
    return warp


def extract(raw_png: bytes, canvas: np.ndarray, scale: float, origin: tuple[int, int], cell_shape: tuple[int, int], pet_alpha: np.ndarray) -> np.ndarray:
    """The painted item, back at cell size: float RGBA (gray, light neutral)."""
    rgba = np.asarray(Image.open(io.BytesIO(raw_png)).convert('RGBA'), dtype=np.float32) / 255.0
    # the model sometimes answers with a see-through background: lay it on the plain one first
    # (the color under fully clear pixels is left over and often green)
    out = rgba[..., :3] * rgba[..., 3:4] + BG * (1 - rgba[..., 3:4])
    if out.shape[:2] != canvas.shape[:2]:
        out = cv2.resize(out, (canvas.shape[1], canvas.shape[0]), interpolation=cv2.INTER_AREA)
    a, g = green_of(out)
    # line the painting up with what was sent (the model can nudge the animal a little): match the
    # two silhouettes (the pet plus the item, against each picture's own background)
    q = 4

    def silhouette(rgb: np.ndarray, extra: np.ndarray | None = None) -> np.ndarray:
        border = np.concatenate([rgb[:8].reshape(-1, 3), rgb[-8:].reshape(-1, 3), rgb[:, :8].reshape(-1, 3), rgb[:, -8:].reshape(-1, 3)])
        d = np.abs(rgb - np.median(border, 0)).max(-1)
        sil = np.clip((d - 0.08) / 0.1, 0, 1)
        if extra is not None:
            sil = np.maximum(sil, extra)
        sil = cv2.resize(sil.astype(np.float32), None, fx=1 / q, fy=1 / q, interpolation=cv2.INTER_AREA)
        return cv2.GaussianBlur(sil, (0, 0), 2)

    so = silhouette(out, a)
    sc = silhouette(canvas)
    warp = align(so, sc, np.ones_like(sc), cv2.MOTION_AFFINE)
    lin = warp[:, :2]
    if np.abs(lin - np.eye(2)).max() > 0.08 or np.abs(warp[:, 2]).max() > 30 / q:
        warp = np.eye(2, 3, dtype=np.float32)  # the fit wandered off: trust the layout as painted
    warp[:, 2] *= q
    H, W = canvas.shape[:2]
    a = cv2.warpAffine(a, warp, (W, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
    g = cv2.warpAffine(g, warp, (W, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
    # keep the green that touches the pet (drop stray specks)
    x0, y0 = origin
    h, w = cell_shape
    bw, bh = round(w * scale), round(h * scale)
    a = a[y0:y0 + bh, x0:x0 + bw]
    g = g[y0:y0 + bh, x0:x0 + bw]
    lab, n = ndi.label(a > 0.4)
    if n:
        near = cv2.dilate((cv2.resize(pet_alpha, (bw, bh)) > 0.3).astype(np.uint8), np.ones((int(scale * 3),) * 2, np.uint8)) > 0
        sizes = ndi.sum(np.ones_like(a), lab, range(1, n + 1))
        touch = ndi.maximum(near.astype(np.float32), lab, range(1, n + 1))
        keep = np.zeros(n + 1, bool)
        for i in range(n):
            keep[i + 1] = touch[i] > 0 and sizes[i] > (scale * 1.5) ** 2
        body = keep[lab]
        body = cv2.dilate(body.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
        a = a * body
    else:
        a = a * 0
    # brightness: the fabric's own shading, made light and neutral for the tint
    sel = a > 0.6
    ref = np.percentile(g[sel], 92) if sel.sum() > 20 else 1.0
    v = np.clip(g / max(ref, 1e-3), 0, 1.15)
    v = np.clip(0.30 + 0.70 * v, 0.25, 1.0)
    # back to cell size (premultiplied, so edges stay clean)
    small_a = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)
    small_v = cv2.resize(v * a, (w, h), interpolation=cv2.INTER_AREA) / np.maximum(small_a, 1e-4)
    small_a = np.where(small_a < 0.06, 0, np.clip((small_a - 0.06) / 0.88, 0, 1))
    rgba = np.zeros((h, w, 4), np.float32)
    rgba[..., :3] = np.clip(small_v, 0, 1)[..., None]
    rgba[..., 3] = small_a
    return rgba


# ---------------------------------------------------------------- the other frames

def gray(cell: np.ndarray) -> np.ndarray:
    return cv2.cvtColor(cell[..., :3] * cell[..., 3:4] + (1 - cell[..., 3:4]) * 0.5, cv2.COLOR_RGB2GRAY).astype(np.float32)


def _anchor_match(K: np.ndarray, F: np.ndarray, p: tuple[float, float], half: int = 11, reach: int = 18) -> tuple[float, float, float]:
    """Where the patch of K around point p (x, y) is in F: (x, y, score)."""
    H, W = K.shape
    x, y = int(round(p[0])), int(round(p[1]))
    x0, y0 = max(0, x - half), max(0, y - half)
    x1, y1 = min(W, x + half + 1), min(H, y + half + 1)
    tpl = K[y0:y1, x0:x1]
    sx0, sy0 = max(0, x0 - reach), max(0, y0 - reach)
    sx1, sy1 = min(W, x1 + reach), min(H, y1 + reach)
    win = F[sy0:sy1, sx0:sx1]
    if tpl.std() < 1e-3 or win.shape[0] < tpl.shape[0] or win.shape[1] < tpl.shape[1]:
        return p[0], p[1], 0.0
    r = cv2.matchTemplate(win, tpl, cv2.TM_CCOEFF_NORMED)
    _, score, _, loc = cv2.minMaxLoc(r)
    return p[0] + (sx0 + loc[0] - x0), p[1] + (sy0 + loc[1] - y0), float(score)


def fit_to(item: np.ndarray, key: np.ndarray, frame: np.ndarray, region_pad: int = 0, scored: bool = False):
    """The key frame's item moved onto another frame: the pet around each end of the item is
    found in the other frame, and the item is moved and turned to match (no stretching)."""
    kh, kw = key.shape[:2]
    fh, fw = frame.shape[:2]
    # put both on the same canvas (cells can differ in size): bottom-centred
    H, W = max(kh, fh), max(kw, fw)

    def pad(x: np.ndarray) -> tuple[np.ndarray, int, int]:
        h, w = x.shape[:2]
        oy, ox = H - h, (W - w) // 2
        out = np.zeros((H, W) + x.shape[2:], np.float32)
        out[oy:oy + h, ox:ox + w] = x
        return out, oy, ox

    K, _, _ = pad(key)
    F, foy, fox = pad(frame)
    I, _, _ = pad(item)
    ys, xs = np.nonzero(I[..., 3] > 0.3)
    if len(ys) < 4:
        z = np.zeros(frame.shape[:2] + (4,), np.float32)
        return (z, 0.0) if scored else z
    # the item's two ends, along its long axis, pushed a little past it onto the pet
    pts = np.stack([xs, ys], 1).astype(np.float32)
    c = pts.mean(0)
    _, _, vt = np.linalg.svd(pts - c, full_matrices=False)
    axis = vt[0]
    t = (pts - c) @ axis
    ends = [c + axis * (t.min() - 3), c + axis * (t.max() + 3)]
    kf = gray(K) * 0.6 + K[..., 3] * 0.4
    ff = gray(F) * 0.6 + F[..., 3] * 0.4
    got = [_anchor_match(kf, ff, (float(e[0]), float(e[1]))) for e in ends]
    src = np.array([[e[0], e[1]] for e in ends], np.float32)
    dst = np.array([[g[0], g[1]] for g in got], np.float32)
    if min(g[2] for g in got) < 0.3:  # one end not found: move by the better one only
        best = max(range(2), key=lambda i: got[i][2])
        d = dst[best] - src[best]
        warp = np.array([[1, 0, d[0]], [0, 1, d[1]]], np.float32)
    else:
        a0 = np.arctan2(*(src[1] - src[0])[::-1])
        a1 = np.arctan2(*(dst[1] - dst[0])[::-1])
        ang = float(np.clip((a1 - a0 + np.pi) % (2 * np.pi) - np.pi, -0.45, 0.45))
        cs, sn = np.cos(ang), np.sin(ang)
        R = np.array([[cs, -sn], [sn, cs]], np.float32)
        mc_s, mc_d = src.mean(0), dst.mean(0)
        tr = mc_d - R @ mc_s
        warp = np.array([[R[0, 0], R[0, 1], tr[0]], [R[1, 0], R[1, 1], tr[1]]], np.float32)
    moved = cv2.warpAffine(I, warp, (W, H), flags=cv2.INTER_LINEAR)[foy:foy + fh, fox:fox + fw]
    return (moved, min(g[2] for g in got)) if scored else moved


def flutter(item: np.ndarray, pet: np.ndarray, phase: float, amp: float, back: bool = False) -> np.ndarray:
    """The cape's loose end waved: pixels further back from the neck move more."""
    h, w = item.shape[:2]
    ys, xs = np.nonzero(item[..., 3] > 0.1)
    if not len(xs) or amp <= 0:
        return item
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    if back:
        y0, y1 = ys.min(), ys.max()
        t = np.clip((yy - y0) / max(1, y1 - y0), 0, 1)
        dx = amp * t ** 1.5 * np.sin(phase + t * 3.0)
        dy = np.zeros_like(dx)
    else:
        x1, x0 = xs.max(), xs.min()  # the neck is at the front (right)
        t = np.clip((x1 - xx) / max(1, x1 - x0), 0, 1)
        dy = amp * t ** 1.6 * np.sin(phase - t * 4.0)
        dx = 0.35 * amp * t ** 2 * np.cos(phase - t * 4.0)
    out = cv2.remap(item, (xx - dx).astype(np.float32), (yy - dy).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
    return out


# ---------------------------------------------------------------- the GoodWookie paw

def paw_stamp() -> np.ndarray:
    p = HERE / 'goodwookie-paw.png'
    return load_rgba(p)


def place_paw(band: np.ndarray, paw: np.ndarray) -> np.ndarray:
    """The paw on the bandana's hanging point, or nothing if it has no room there."""
    h, w = band.shape[:2]
    out = np.zeros((h, w, 4), np.float32)
    a = band[..., 3] > 0.6
    if a.sum() < 40:
        return out
    ys, xs = np.nonzero(a)
    # the hanging point: the lowest third of the bandana
    cut = ys.min() + 0.55 * (ys.max() - ys.min())
    low = a & (np.arange(h)[:, None] >= cut)
    if low.sum() < 25:
        return out
    dist = ndi.distance_transform_edt(low)
    r = dist.max()
    if r < 2.6:
        return out
    cy, cx = np.unravel_index(np.argmax(dist), dist.shape)
    size = int(round(min(r * 1.7, 9)))
    if size < 5:
        return out
    stamp = cv2.resize(paw, (size, size), interpolation=cv2.INTER_AREA)
    y0, x0 = cy - size // 2, cx - size // 2
    ya, xa = max(0, y0), max(0, x0)
    yb, xb = min(h, y0 + size), min(w, x0 + size)
    out[ya:yb, xa:xb] = stamp[ya - y0:yb - y0, xa - x0:xb - x0]
    out[..., 3] *= band[..., 3]
    return out


# ---------------------------------------------------------------- one body

def build(body: str, item: str, cache: Path, budget: O.Budget, reuse: bool, repaint: set[str], quality: str, keys: list[str]) -> dict[str, np.ndarray]:
    """{pose: strip} for the item's tinted layer."""
    painted: dict[str, list[tuple[int, np.ndarray, np.ndarray]]] = {}  # pose -> [(frame, pet cell, item)]
    for key in keys:
        kpose, kframe = KEYS[key]
        kcell = pet_cells(body, kpose)[kframe]
        canvas, s, origin = canvas_for(kcell)
        raw_path = cache / body / f'{item}-{key}.png'
        kept = raw_path.with_suffix('.webp')  # the archived copy (project files keep them as WebP)
        if raw_path.exists() and key not in repaint:
            raw = raw_path.read_bytes()
        elif kept.exists() and key not in repaint:
            b = io.BytesIO()
            Image.open(kept).save(b, 'PNG')
            raw = b.getvalue()
        elif reuse:
            print(f'  {body} {item} {key}: no saved painting, skipped')
            continue
        else:
            raw_path.parent.mkdir(parents=True, exist_ok=True)
            (cache / body / f'{item}-{key}-sent.png').write_bytes(png(canvas))
            raw = edit(png(canvas), prompt_for(body, item, key), budget, f'{body} {item} {key}', quality)
            raw_path.write_bytes(raw)
            print(f'  {body} {item} {key}: painted (${budget.total:.2f} so far)')
        painted.setdefault(kpose, []).append((kframe, kcell, extract(raw, canvas, s, origin, kcell.shape[:2], kcell[..., 3])))
    strips: dict[str, np.ndarray] = {}
    for pose in POSES:
        src = pose if pose in painted else FROM.get(pose)
        if src not in painted:
            continue
        pcells = pet_cells(body, pose)
        n = len(pcells)
        out = []
        for i, c in enumerate(pcells):
            # the nearest painting of the cycle
            m = len(pet_cells(body, src)) if src != pose else n
            dist = lambda k: min(abs(k[0] - i), m - abs(k[0] - i))
            near = sorted(painted[src], key=dist)
            kf, kc, ki = near[0]
            if pose == src and kf == i:
                it = ki
            else:
                # the nearest painting, or the next one if the pet around the item matches it clearly better
                tries = [fit_to(k[2], k[1], c, scored=True) + (dist(k),) for k in near[:2]]
                it = max(tries, key=lambda t: t[1] - 0.04 * t[2])[0]
            if item == 'cape':
                amp = {'run': 1.6, 'swim': 0.8, 'ready': 0.5, 'catch': 0.5}.get(pose, 1.2 if pose.startswith('back') else 0)
                if n > 1 and amp:
                    it = flutter(it, c, i / n * 2 * np.pi, amp, back=pose.startswith('back'))
            out.append(it)
        strips[pose] = rig.strip_of(out)
    return strips


def write(body: str, layer: str, strips: dict[str, np.ndarray], dest: Path) -> None:
    d = dest / body
    d.mkdir(parents=True, exist_ok=True)
    for pose, a in strips.items():
        rig.to_image(a).save(d / f'{layer}-{pose}.webp', lossless=True, quality=100, method=6)


def empty_like(pose: str) -> np.ndarray:
    p = rig.poses()[pose]
    return np.zeros((p['h'], p['w'] * p['n'], 4), np.float32)


def main(argv=None) -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('bodies', nargs='+')
    ap.add_argument('--items', nargs='+', default=['bandana', 'cape'])
    ap.add_argument('--keys', nargs='+', default=list(KEYS))
    ap.add_argument('--cache', type=Path, default=Path.home() / '.cache' / 'fetch-dash-wardrobe')
    ap.add_argument('--out', type=Path, default=PETS)
    ap.add_argument('--budget', type=float, default=20.0)
    ap.add_argument('--quality', default='medium')
    ap.add_argument('--reuse', action='store_true')
    ap.add_argument('--repaint', nargs='*', default=[])
    args = ap.parse_args(argv)
    budget = O.Budget(args.cache / 'spend.json', args.budget)
    paw = paw_stamp()
    for body in args.bodies:
        for item in args.items:
            strips = build(body, item, args.cache, budget, args.reuse, set(args.repaint), args.quality, args.keys)
            layer = 'acc-bandana' if item == 'bandana' else 'acc-cape'
            write(body, layer, strips, args.out)
            if item == 'bandana':
                det = {}
                for pose, st in strips.items():
                    if pose in ('slide', 'dive') or pose.startswith('back'):
                        det[pose] = empty_like(pose)
                        continue
                    det[pose] = rig.strip_of([place_paw(c, paw) for c in rig.cells(st, pose)])
                write(body, 'acc-goodwookie-detail', det, args.out)
            else:
                write(body, 'acc-cape-detail', {p: empty_like(p) for p in strips}, args.out)
        print(f'{body}: done (${budget.total:.2f} spent in this log)')


if __name__ == '__main__':
    main()
