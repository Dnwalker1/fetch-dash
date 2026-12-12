// The Wardrobe on the big card pictures (home screen, Wardrobe, pet maker), Dec 10 2026.
//
// Elon painted every Wardrobe item (bandana, GoodWookie paw, collar, bow tie,
// scarf, sunglasses, hero cape) as its own transparent 512 x 512 layer that
// lines up with a card picture: public/art/pets/<body>/wear/<base>--acc-<item>.webp.
// The neutral layers are light gray and are tinted here by multiplying with the
// item's color, the way the game tints its own layers; the -detail layers keep
// their colors. A card picture uses the layers of the base picture it was
// matched to (cardWear.gen.ts); bodies whose other coats line up share the
// first base's layers.

import { layersFor, type CoatLayer } from '../art/breeds';
import { catLayersFor } from '../art/cats';
import type { PetChoice } from '../art/pets';
import { sheetFor, sheetNeckLayers } from '../art/sheets';
import { CARD_BASE, EMPTY_LAYERS, FIRST_BASE, OWN_LAYERS } from '../art/cardWear.gen';

const SIZE = 512;

/** The Wardrobe layers this pet wears, back to front (cape, neck item or bandana, sunglasses). */
function wornLayers(c: PetChoice): CoatLayer[] {
  let all: CoatLayer[] = [];
  const sheet = sheetFor(c);
  if (sheet) all = sheetNeckLayers(sheet, c);
  else if (c.species === 'dog' && c.dog) all = layersFor({ ...c.dog, neck: c.neck, face: c.face, back: c.back, myPet: c.myPet });
  else if (c.species === 'cat') all = catLayersFor(c);
  return all.filter((l) => l.layer.startsWith('acc-'));
}

/** '<body dir>/<card name>' for a card picture url like art/pets/golden/card-red.webp. */
function cardKey(card: string): string | undefined {
  const m = /art\/pets\/([^/]+)\/(card[^/]*)\.webp$/.exec(card);
  return m ? `${m[1]}/${m[2]}` : undefined;
}

/**
 * The layer picture for one item on this card picture: its url, null when the
 * layer was left empty on purpose (a detail layer), or undefined if none lines up.
 */
export function wearLayerUrl(card: string, layer: string): string | null | undefined {
  // (the dark-coat glasses of the game are the same card layer, lifted when it's drawn: see compose)
  layer = layer.replace(/^acc-sunglasses-dark$/, 'acc-sunglasses');
  const key = cardKey(card);
  const base = key && CARD_BASE[key];
  if (!key || !base) return undefined;
  const body = key.split('/')[0];
  const own = OWN_LAYERS[`${body}/${base}`];
  const use = own === 'all' || (own === 'sunglasses' && layer === 'acc-sunglasses') ? base : FIRST_BASE[body];
  if (!use) return undefined;
  return EMPTY_LAYERS.has(`${body}/${use}--${layer}`) ? null : `art/pets/${body}/wear/${use}--${layer}.webp`;
}

/** True when this card picture has its own sunglasses layer (Elon painted those to show on its coat). */
function ownSunglasses(card: string): boolean {
  const key = cardKey(card);
  const base = key && CARD_BASE[key];
  if (!key || !base) return false;
  const own = OWN_LAYERS[`${key.split('/')[0]}/${base}`];
  return own === 'all' || own === 'sunglasses';
}

/** True when this pet wears Wardrobe items that can be painted on its card picture. */
export function wearsOnCard(c: PetChoice, card: string | undefined): boolean {
  if (!card) return false;
  const layers = wornLayers(c);
  return layers.length > 0 && layers.every((l) => wearLayerUrl(card, l.layer) !== undefined);
}

function keyOf(c: PetChoice, card: string): string {
  return `${card}|${wornLayers(c)
    .map((l) => `${l.layer}:${l.tint ?? ''}`)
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

/** The dressed card picture, if it's already made. */
export function cardWearNow(c: PetChoice, card: string): string | undefined {
  return made.get(keyOf(c, card));
}

/** Makes the dressed card picture (once per look). Undefined if a picture is missing (the plain card stays). */
export function cardWear(c: PetChoice, card: string): Promise<string | undefined> {
  if (!wearsOnCard(c, card)) return Promise.resolve(undefined);
  const key = keyOf(c, card);
  const hit = made.get(key);
  if (hit) return Promise.resolve(hit);
  let p = making.get(key);
  if (!p) {
    p = compose(card, wornLayers(c))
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

async function compose(card: string, layers: CoatLayer[]): Promise<string | undefined> {
  const urls = layers.map((l) => wearLayerUrl(card, l.layer));
  if (urls.some((u) => u === undefined)) return undefined;
  const [base, ...imgs] = await Promise.all([card, ...urls].map((u) => (u ? load(u) : Promise.resolve(null))));
  if (!base) return undefined;
  const cv = document.createElement('canvas');
  cv.width = SIZE;
  cv.height = SIZE;
  const g = cv.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(base, 0, 0, SIZE, SIZE);
  const tmp = document.createElement('canvas');
  tmp.width = SIZE;
  tmp.height = SIZE;
  const t = tmp.getContext('2d')!;
  layers.forEach((l, i) => {
    const img = imgs[i];
    if (!img) return;
    if (l.layer === 'acc-sunglasses-dark' && !ownSunglasses(card)) {
      // A dark coat: the near-black lenses vanished on black fur (Don, 11 Dec), so they're
      // lifted to a mirrored steel blue with a soft silver edge, like the game's -dark layers
      t.globalCompositeOperation = 'source-over';
      t.clearRect(0, 0, SIZE, SIZE);
      t.drawImage(img, 0, 0, SIZE, SIZE);
      t.globalCompositeOperation = 'source-atop';
      t.fillStyle = 'rgba(110, 150, 200, 0.45)';
      t.fillRect(0, 0, SIZE, SIZE);
      t.globalCompositeOperation = 'source-over';
      g.save();
      g.shadowColor = 'rgba(205, 205, 215, 0.85)';
      g.shadowBlur = 5;
      g.drawImage(tmp, 0, 0);
      g.restore();
      return;
    }
    if (l.tint === undefined) {
      g.drawImage(img, 0, 0, SIZE, SIZE);
      return;
    }
    // multiply the light gray layer by the item's color, keeping the layer's own shape
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, SIZE, SIZE);
    t.drawImage(img, 0, 0, SIZE, SIZE);
    t.globalCompositeOperation = 'multiply';
    t.fillStyle = `#${l.tint.toString(16).padStart(6, '0')}`;
    t.fillRect(0, 0, SIZE, SIZE);
    t.globalCompositeOperation = 'destination-in';
    t.drawImage(img, 0, 0, SIZE, SIZE);
    t.globalCompositeOperation = 'source-over';
    g.drawImage(tmp, 0, 0);
  });
  return cv.toDataURL('image/webp', 0.92);
}
