// The pet as it stands on the trail, for the home screen and the Wardrobe (10 Dec 2026).
//
// The big painted card pictures have no versions with the Wardrobe's neck,
// face and back items, so a dog wearing any of them is shown with its in-game
// "ready" picture instead: every layer it draws in the game (coat, markings,
// ears, tail, bandana or neck item, cape, sunglasses), tinted and stacked the
// way breeds.ts does for the run flipbook, cropped and centered like a card
// picture. Since Elon painted the items as card layers (cardWear.ts, 10 Dec)
// this is only used when a card picture has no layers, such as a My Pet's.

import { BANDANAS, breedLayerUrl, layersFor, type DogChoice } from '../art/breeds';
import type { PetChoice } from '../art/pets';
import { topperById, topperTint, type WornTopper } from '../art/topper';

/** The ready picture's frame size (petLook.ts POSES.ready) and how much larger the picture is made. */
const READY = { w: 189, h: 150, up: 4 };
/** Where the pet sits in its square, like the card pictures: this share of the width, feet this far down. */
const FRAME = { fill: 0.84, feet: 0.95 };

function dogWith(c: PetChoice): DogChoice | undefined {
  if (c.species !== 'dog' || !c.dog) return undefined;
  return c.neck || c.face || c.back || c.myPet ? { ...c.dog, neck: c.neck, face: c.face, back: c.back, myPet: c.myPet } : c.dog;
}

/** True when the pet wears something the card picture can't show (a bandana, a neck item, sunglasses or a cape). */
export function wantsGamePet(c: PetChoice): boolean {
  const d = c.species === 'dog' ? c.dog : undefined;
  if (!d) return false;
  return !!(c.neck || c.face || c.back || (d.bandana && BANDANAS[d.bandana] !== undefined));
}

function keyOf(d: DogChoice): string {
  return `${d.breed}|${layersFor(d)
    .map((l) => `${l.layer}:${l.tint ?? ''}:${l.alpha ?? ''}`)
    .join(',')}`;
}

const made = new Map<string, string>();
const making = new Map<string, Promise<string | undefined>>();

function load(url: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => no(new Error(url));
    img.src = url;
  });
}

/** The picture, if it's already made. */
export function gamePetNow(c: PetChoice): string | undefined {
  const d = dogWith(c);
  return d ? made.get(keyOf(d)) : undefined;
}

/** Makes the picture (once per look). Undefined if a layer is missing (the card picture stays). */
export function gamePet(c: PetChoice): Promise<string | undefined> {
  const d = dogWith(c);
  if (!d) return Promise.resolve(undefined);
  const key = keyOf(d);
  const hit = made.get(key);
  if (hit) return Promise.resolve(hit);
  let p = making.get(key);
  if (!p) {
    p = compose(d)
      .then((url) => {
        if (url) made.set(key, url);
        return url;
      })
      .catch(() => undefined)
      .finally(() => making.delete(key));
    making.set(key, p);
  }
  return p;
}

async function compose(d: DogChoice): Promise<string | undefined> {
  const layers = layersFor(d);
  const urls = layers.map((l) => breedLayerUrl(d.breed, l.layer, 'ready'));
  if (urls.some((u) => !u)) return undefined;
  const imgs = await Promise.all(urls.map(load));
  const { w, h, up } = READY;
  const W = w * up;
  const H = h * up;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  const tmp = document.createElement('canvas');
  tmp.width = W;
  tmp.height = H;
  const t = tmp.getContext('2d')!;
  t.imageSmoothingQuality = 'high';
  layers.forEach((l, i) => {
    const img = imgs[i];
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, W, H);
    // frame 0 of the strip
    t.drawImage(img, 0, 0, w, Math.min(h, img.height), 0, 0, W, Math.min(h, img.height) * up);
    if (l.tint !== undefined) {
      t.globalCompositeOperation = 'multiply';
      t.fillStyle = `#${l.tint.toString(16).padStart(6, '0')}`;
      t.fillRect(0, 0, W, H);
      t.globalCompositeOperation = 'destination-in';
      t.drawImage(img, 0, 0, w, Math.min(h, img.height), 0, 0, W, Math.min(h, img.height) * up);
      t.globalCompositeOperation = 'source-over';
    }
    g.globalAlpha = l.alpha ?? 1;
    g.drawImage(tmp, 0, 0);
    g.globalAlpha = 1;
  });
  // crop to the pet and set it in a square like a card picture
  const a = g.getImageData(0, 0, W, H).data;
  let x0 = W;
  let x1 = -1;
  let y0 = H;
  let y1 = -1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (a[(y * W + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return undefined;
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  const side = Math.ceil(Math.max(bw / FRAME.fill, bh / (FRAME.feet - 0.04)));
  const out = document.createElement('canvas');
  out.width = side;
  out.height = side;
  const o = out.getContext('2d')!;
  o.drawImage(cv, x0, y0, bw, bh, Math.round((side - bw) / 2), Math.round(side * FRAME.feet - bh), bw, bh);
  return out.toDataURL('image/png');
}

// ---------- Hats on a card picture ----------

const hats = new Map<string, Promise<string | undefined>>();

/** The worn hat's side picture, tinted the way the game tints it, as a picture address. */
export function hatPicture(worn: WornTopper): Promise<string | undefined> {
  const def = topperById(worn.id);
  if (!def) return Promise.resolve(undefined);
  const tint = topperTint(worn);
  const key = `${def.id}|${tint}`;
  let p = hats.get(key);
  if (!p) {
    p = (async () => {
      const main = await load(`art/wardrobe/${def.id}-side.webp`);
      if (!def.tint) return main.src;
      const detail = await load(`art/wardrobe/${def.id}-detail-side.webp`).catch(() => undefined);
      const cv = document.createElement('canvas');
      cv.width = main.naturalWidth;
      cv.height = main.naturalHeight;
      const g = cv.getContext('2d')!;
      g.drawImage(main, 0, 0);
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = `#${tint.toString(16).padStart(6, '0')}`;
      g.fillRect(0, 0, cv.width, cv.height);
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(main, 0, 0);
      g.globalCompositeOperation = 'source-over';
      if (detail) g.drawImage(detail, 0, 0);
      return cv.toDataURL('image/png');
    })().catch(() => undefined);
    hats.set(key, p);
  }
  return p;
}


