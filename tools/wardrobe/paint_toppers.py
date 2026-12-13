"""Paints new wardrobe toppers (hats) with OpenAI and fits them to the topper canvas.

Usage: python3 tools/wardrobe/paint_toppers.py paint <id> [<id> ...]   # side + back paintings
       python3 tools/wardrobe/paint_toppers.py fit <id> [<id> ...]     # webp files in public/art/wardrobe

The side painting is done first; the back painting gets it as a reference so the two match.
The flat (slide) picture and the menu icon are made from the side painting.
Fit rules come from docs/wardrobe-toppers.md: 256 x 256, seat at x 128, bottom at y ~248.
Reference sheets (side.png, back.png) are 2 x 2 sheets of existing toppers on white,
made in WORK/ref. Paintings land in WORK/out/<id>-<view>.png; spend in WORK/spend.csv.
"""
import base64, csv, datetime, json, os, sys, time, uuid, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

MODEL = 'gpt-image-2.5-sunburst'
WORK = os.environ.get('HATS_WORK', '/tmp/hats')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEST = os.path.join(ROOT, 'public', 'art', 'wardrobe')

# id: (what it is, side width on the 256 canvas, back width)
HATS = {
    'cowboy-hat': ('a tan-brown felt cowboy hat with a curled-up brim and a dark brown band', 200, 170),
    'pirate-hat': ('a black pirate tricorn hat with gold trim and a small white dog-bone emblem on the front', 190, 160),
    'top-hat': ('a tall black top hat with a red silk band', 150, 130),
    'viking-helmet': ('a round steel viking helmet with two short cream-coloured horns curving up', 180, 160),
    'propeller-cap': ('a rainbow-striped beanie cap with a small red propeller on top', 160, 130),
    'unicorn-horn': ('a pastel pink headband with a spiral golden-white unicorn horn standing up in the middle and two little pink flowers', 150, 130),
    'winter-beanie': ('a knitted blue winter beanie with a white snowflake pattern, folded cuff and a big white pom-pom', 165, 135),
    'heart-headband': ('a red headband with two shiny red hearts bobbing on springs', 160, 135),
    'shamrock-headband': ('a green headband with two bright green four-leaf clovers bobbing on springs', 160, 135),
    'bunny-ears': ('a headband with two tall white-and-pink fluffy bunny ears', 150, 130),
    'grad-cap': ('a black graduation mortarboard cap with a gold tassel hanging down', 180, 160),
    'sun-hat': ('a woven straw sun hat with a wide brim and a band of small yellow flowers', 210, 180),
    'star-headband': ('a blue headband with three shiny stars (red, white and gold) bobbing on springs like fireworks', 160, 135),
    'sailor-hat': ('a white sailor cap with a navy blue band and a small gold anchor badge', 170, 140),
    'leaf-crown': ('a crown of autumn leaves in orange, red and gold with two small acorns', 180, 150),
    'chef-hat': ('a tall puffy white chef toque', 150, 130),
}

STYLE = ("Same soft glossy 3D cartoon style, colours, shading and outline treatment as the reference hats "
         "(the Fetch Dash game art): lit from the upper left, outlines a darker shade of the item's own colour (never black). "
         "Only the hat itself: no head, no animal, no person, no stand. One single hat, centred, filling most of the picture. "
         "Transparent background, no shadow, no text, no border.")


def call(tag, prompt, refs, quality='medium'):
    bnd = uuid.uuid4().hex
    parts = []

    def field(k, v):
        parts.append(f'--{bnd}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())

    for k, v in [('model', MODEL), ('prompt', prompt), ('size', '1024x1024'), ('quality', quality), ('background', 'transparent'), ('n', '1')]:
        field(k, v)
    for f in refs:
        parts.append(f'--{bnd}\r\nContent-Disposition: form-data; name="image[]"; filename="{os.path.basename(f)}"\r\nContent-Type: image/png\r\n\r\n'.encode() + open(f, 'rb').read() + b'\r\n')
    parts.append(f'--{bnd}--\r\n'.encode())
    for attempt in range(6):
        req = urllib.request.Request('https://api.openai.com/v1/images/edits', data=b''.join(parts), headers={
            'Authorization': 'Bearer sk-dummy', 'Content-Type': f'multipart/form-data; boundary={bnd}'})
        try:
            with urllib.request.urlopen(req, timeout=400) as r:
                d = json.load(r)
            break
        except urllib.error.HTTPError as e:
            body = e.read().decode()[:300]
            if e.code == 429 or e.code >= 500:
                print('retry', tag, e.code, flush=True)
                time.sleep(20 * (attempt + 1))
                continue
            print('HTTP', e.code, tag, body, flush=True)
            return None
    else:
        return None
    u = d.get('usage', {})
    det = u.get('input_tokens_details', {})
    cost = det.get('image_tokens', 0) * 10e-6 + det.get('text_tokens', 0) * 5e-6 + u.get('output_tokens', 0) * 40e-6
    out = os.path.join(WORK, 'out', f'{tag}.png')
    open(out, 'wb').write(base64.b64decode(d['data'][0]['b64_json']))
    with open(os.path.join(WORK, 'spend.csv'), 'a', newline='') as fh:
        csv.writer(fh).writerow([datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None).isoformat(timespec='seconds') + 'Z', MODEL, tag, f'{cost:.4f}'])
    print('ok', tag, f'${cost:.4f}', flush=True)
    return out


def paint(hid):
    desc = HATS[hid][0]
    side = os.path.join(WORK, 'out', f'{hid}-side.png')
    if not os.path.exists(side):
        side = call(f'{hid}-side', f"A wearable hat for a cartoon dog in a side-scrolling game: {desc}. "
                    "Seen from the side, facing right (the front of the hat points right), very slightly from above, like the reference hats. " + STYLE,
                    [os.path.join(WORK, 'ref', 'side.png')])
    if not side:
        return
    back = os.path.join(WORK, 'out', f'{hid}-back.png')
    if not os.path.exists(back):
        call(f'{hid}-back', f"The same hat as in the first picture ({desc}), now seen straight from behind, symmetric left to right, "
             "very slightly from above, like the back views of the hats in the second picture. Same colours and details as the first picture. " + STYLE,
             [side, os.path.join(WORK, 'ref', 'back.png')])


HEADBANDS = {'heart-headband', 'shamrock-headband', 'star-headband', 'bunny-ears', 'unicorn-horn'}


def fade_legs(im, keep=0.18, fade=0.22):
    """Fades a headband's arch out below its top: the band apex is found in the middle column."""
    from PIL import Image
    w, h = im.size
    a = im.getchannel('A')
    px = a.load()
    mid = w // 2
    # from the bottom up, the first solid pixel in the middle few columns is the underside of the arch's apex
    apex = h - 1
    for y in range(h - 1, -1, -1):
        if any(px[x, y] > 128 for x in range(mid - 3, mid + 4)):
            apex = y
            break
    leg = h - apex  # how far the legs reach below the apex
    start = apex + keep * leg
    end = start + fade * leg
    ramp = Image.new('L', (1, h))
    for y in range(h):
        ramp.putpixel((0, y), 255 if y <= start else 0 if y >= end else round(255 * (end - y) / (end - start)))
    from PIL import ImageChops
    a = ImageChops.multiply(a, ramp.resize((w, h)))
    out = im.copy()
    out.putalpha(a)
    return out.crop(out.getbbox())


def fit(hid):
    from PIL import Image
    _, sw, bw = HATS[hid]

    def load(view):
        im = Image.open(os.path.join(WORK, 'out', f'{hid}-{view}.png')).convert('RGBA')
        # drop faint halo pixels the model sometimes leaves
        a = im.getchannel('A').point(lambda v: 0 if v < 12 else v)
        im.putalpha(a)
        return im.crop(im.getbbox())

    def place(im, width, bottom=248, maxh=236, angle=0.0, squash=1.0):
        w = width
        h = round(im.height * w / im.width * squash)
        if h > maxh:
            w = round(w * maxh / h)
            h = maxh
        im = im.resize((w, h), Image.LANCZOS)
        if angle:
            im = im.rotate(angle, resample=Image.BICUBIC, expand=True)
            im = im.crop(im.getbbox())
        c = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
        c.alpha_composite(im, (128 - im.width // 2, bottom - im.height))
        return c

    side = load('side')
    back = load('back')
    whole = side  # the menu icon shows the whole item
    if hid in HEADBANDS:
        # The band's legs would hang down over the face: fade them out below the top of the arch,
        # so the band seems to go round the head (Dec 13)
        side, back = fade_legs(side), fade_legs(back)
    save = lambda im, view: im.save(os.path.join(DEST, f'{hid}-{view}.webp'), 'WEBP', quality=88, method=6)
    save(place(side, sw), 'side')
    save(place(back, bw), 'back')
    # the slide: the hat tips forward a little and flattens, like the existing flat pictures
    save(place(side, sw, bottom=246, maxh=200, angle=-10, squash=0.85), 'flat')
    # the menu icon: as big as fits in 16..240
    icon = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
    s = min(224 / whole.width, 224 / whole.height)
    im = whole.resize((round(whole.width * s), round(whole.height * s)), Image.LANCZOS)
    icon.alpha_composite(im, (128 - im.width // 2, 128 - im.height // 2))
    save(icon, 'icon')
    print('fit', hid)


if __name__ == '__main__':
    cmd, ids = sys.argv[1], sys.argv[2:] or list(HATS)
    if cmd == 'paint':
        with ThreadPoolExecutor(4) as ex:
            list(ex.map(paint, ids))
    elif cmd == 'fit':
        for i in ids:
            fit(i)
