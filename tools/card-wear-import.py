"""Import Elon's card wardrobe layers (Dec 10 2026) into public/art/pets/<body>/wear/.

Usage: python3 tools/card-wear-import.py <folder with <body>/<base>--acc-<item>.png> <bases.csv> <round2-list.csv>

Writes each layer as WebP next to its body's card pictures, and src/art/cardWear.gen.ts:
which painted base picture each card picture uses, and which bases have their own layers.
A card picture uses its base's layers when that base was painted (round 1, or round 2 "all
layers"), its base's sunglasses only when round 2 painted just those, and otherwise the
body's round 1 base (they line up, checked Dec 10).
"""
import csv, json, os, sys
from PIL import Image

src, bases_csv, r2_csv = sys.argv[1:4]
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rows = list(csv.DictReader(open(bases_csv)))
r2 = {(r['body'], r['base picture'][:-4]): r['paint'] for r in csv.DictReader(open(r2_csv))}
first, card_base, own = {}, {}, {}
for r in rows:
    body, base = r['body'], r['base picture to paint on'][:-4]
    if r['round'] == '1':
        first[body] = base
        own[f'{body}/{base}'] = 'all'
    elif (body, base) in r2:
        own[f'{body}/{base}'] = 'all' if r2[(body, base)] == 'all layers' else 'sunglasses'
    for card in r['those card pictures'].split():
        card_base[f'{body}/{card[:-5]}'] = base
n = size = 0
for body in sorted(os.listdir(src)):
    d = os.path.join(src, body)
    if not os.path.isdir(d):
        continue
    out = os.path.join(root, 'public/art/pets', body, 'wear')
    os.makedirs(out, exist_ok=True)
    for f in sorted(os.listdir(d)):
        if not f.endswith('.png') or '--acc-' not in f:
            continue
        im = Image.open(os.path.join(d, f)).convert('RGBA')
        assert im.size == (512, 512), f
        p = os.path.join(out, f[:-4] + '.webp')
        im.save(p, 'WEBP', quality=88, method=6, alpha_quality=90)
        n += 1
        size += os.path.getsize(p)
# detail layers left empty on purpose (the bow tie's, Chewy's cape clasp): drawn as nothing
DETAILS = ['acc-goodwookie-detail', 'acc-collar-detail', 'acc-bowtie-detail', 'acc-scarf-detail', 'acc-cape-detail']
empty = sorted(
    f'{k}--{d}'
    for k, v in own.items()
    if v == 'all'
    for d in DETAILS
    if not os.path.exists(os.path.join(root, 'public/art/pets', k.split('/')[0], 'wear', f"{k.split('/')[1]}--{d}.webp"))
)
gen = f"""// Made by tools/card-wear-import.py from Elon's card wardrobe layers (Dec 10 2026). Don't edit by hand.

/** Each card picture ('<body dir>/<card name>') and the painted base picture its Wardrobe layers line up with. */
export const CARD_BASE: Record<string, string> = {json.dumps(card_base, indent=0, sort_keys=True)};

/** Each body's first base picture: its layers fit every card picture of the body that has none of its own. */
export const FIRST_BASE: Record<string, string> = {json.dumps(first, indent=0, sort_keys=True)};

/** Base pictures with their own layers: all of them, or only the sunglasses. */
export const OWN_LAYERS: Record<string, 'all' | 'sunglasses'> = {json.dumps(own, indent=0, sort_keys=True)};

/** Detail layers that were left empty ('<body>/<base>--<layer>'): nothing to draw. */
export const EMPTY_LAYERS: ReadonlySet<string> = new Set({json.dumps(empty, indent=0)});
"""
open(os.path.join(root, 'src/art/cardWear.gen.ts'), 'w').write(gen)
print(n, 'layers,', round(size / 1e6, 2), 'MB;', len(card_base), 'card pictures')
