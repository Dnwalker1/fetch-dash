import Phaser from 'phaser';
import { PALETTES } from './pets';
import { BANDANAS, BREED_FIT, BREED_ORIGIN_X, BREED_RES, CELL, type CoatLayer } from './breeds';
import { neckLayers, type NeckPick } from './neck';
import { faceLayers, type FacePick } from './face';
import { backLayers, type BackPick } from './cape';
import { isMyPetLayer, myPetLayer, myPetMeta, myPetUrl } from '../mypet/frames';

/**
 * The painted cat (see docs/painted-pets.md). It replaces the code-drawn cat
 * (drawCat in pets.ts), which stays only as the stand-in while these load.
 *
 * Cat bodies are painted in layers with the same cells as the dog sheets:
 * run 1512x112 (8 cells of 189x112), jump 176x150, slide 198x79, painted at
 * 2x, nose on the right and paws on the bottom edge. The back-view states
 * for the horizon runs use the same cells: back-run, back-lean-left and
 * back-lean-right 1512x112 (8 cells), back-jump 176x150. The extra poses
 * (ready, catch, swim, dive) are in petLook.ts.
 *
 * The cat's coat is the player's PALETTES pick, the same 7 colors the drawn
 * cat used, mapped the way drawCat used them:
 *   coat        tinted with the palette's fur color (body, head, legs)
 *   coat-black  painted black, used instead of coat for dark furs (black)
 *   mark-light  tinted with the palette's light color (muzzle, chest, belly)
 *   mark-dark   tinted with the palette's dark color (the tail, darker toward the tip)
 *   detail      never tinted: green eyes, pink nose and inner ears, white whiskers, paw pads
 *
 * Coat patterns (CAT_PATTERNS) add one or two mark-* layers over those. Each
 * pattern layer is painted light gray with the coat's own shading, so a tint
 * multiplies it to any color and it still reads over coat-black (no separate
 * -black files are needed):
 *   mark-tabby          mackerel stripes, tinted with the palette's dark color
 *   mark-points         face, ears, legs and tail, tinted a deeper dark color
 *   mark-calico-orange  calico's orange patches (fixed orange)
 *   mark-calico-dark    calico's dark patches (fixed near-black)
 *   mark-tortie         tortoiseshell mottle: orange over a black coat, and a
 *                       red-cream (the light color mixed with orange) over the others
 *   mark-tuxedo         white bib, belly, chin and paws (fixed white)
 *   mark-bicolor        white lower half, legs and face blaze (fixed white)
 *
 * Cat bodies (CAT_BODIES) each have every layer above in all states, in their
 * own folder: cat (shorthair, the default), cat-longhair, cat-persian, cat-chunky,
 * cat-exotic, cat-fold, cat-slim.
 *
 * Wardrobe neck items (neck.ts) add acc-<item> and acc-<item>-detail layers
 * (and acc-bandana plus acc-goodwookie-detail for the GoodWookie bandana)
 * just before detail.
 *
 * Files: public/art/pets/<body dir>/<layer>-<state>.webp. Keys:
 * pet-<body dir>-<layer>-<state> (the default body's dir is 'cat', so the
 * keys are the same as before: pet-cat-<layer>-<state>).
 */

export type CatState = 'run' | 'jump' | 'slide' | 'back-run' | 'back-jump' | 'back-lean-left' | 'back-lean-right';
export const CAT_SIDE: readonly CatState[] = ['run', 'jump', 'slide'];
export const CAT_BACK: readonly CatState[] = ['back-run', 'back-jump', 'back-lean-left', 'back-lean-right'];
/** States that are 8-frame strips (the rest are single pictures). */
const STRIPS: readonly CatState[] = ['run', 'back-run', 'back-lean-left', 'back-lean-right'];

export const CAT_FIT = BREED_FIT;
export const CAT_RES = BREED_RES;
export const CAT_ORIGIN_X = BREED_ORIGIN_X;

/** What the cat functions need from the player's choice. A plain palette name still works (the default body, no pattern). */
export type CatPick = string | { palette: string; catPattern?: string; catBody?: string; catBandana?: string; neck?: NeckPick; face?: FacePick; back?: BackPick; myPet?: string };

export interface CatPattern {
  id: string;
  label: string;
  /** palettes the pattern reads best over (for the picker and the My Pet rig) */
  palettes: readonly string[];
}

/** Coat patterns, in picker order. 'none' is the plain cat. */
export const CAT_PATTERNS: readonly CatPattern[] = [
  { id: 'none', label: 'Plain', palettes: Object.keys(PALETTES) },
  { id: 'tabby', label: 'Mackerel tabby', palettes: ['brown', 'golden', 'grey', 'ginger', 'cream'] },
  { id: 'calico', label: 'Calico', palettes: ['white', 'cream'] },
  { id: 'tortie', label: 'Tortoiseshell', palettes: ['black', 'brown', 'grey'] },
  { id: 'tuxedo', label: 'Tuxedo', palettes: ['black', 'grey'] },
  { id: 'bicolor', label: 'Bicolor', palettes: ['black', 'grey', 'ginger', 'brown'] },
  { id: 'pointed', label: 'Pointed', palettes: ['cream', 'white'] },
];

export interface CatBody {
  id: string;
  label: string;
  /** folder under public/art/pets/, and the texture key prefix */
  dir: string;
  /** size setting on top of CAT_FIT (1 = as painted); the hit box does not change */
  fit: number;
}

/** Cat bodies, in picker order. The first is the default. */
export const CAT_BODIES: readonly CatBody[] = [
  { id: 'shorthair', label: 'Shorthair', dir: 'cat', fit: 1 },
  // Maine Coon, Persian, Ragdoll, Norwegian Forest, long-haired mixes: long coat, neck ruff, belly fringe, plumed tail
  { id: 'longhair', label: 'Long-hair', dir: 'cat-longhair', fit: 1 },
  // Persian, Himalayan, Exotic long-hair: flat face, small low ears, long coat (grown from the long-hair body, Dec 3 2026)
  { id: 'persian', label: 'Persian', dir: 'cat-persian', fit: 1 },
  // British Shorthair, Exotic, Scottish Fold, round-faced cats: deeper body, rounder head, shorter-looking legs
  { id: 'chunky', label: 'Chunky', dir: 'cat-chunky', fit: 1.05 },
  // Exotic Shorthair and flat-faced short-hair cats: grown from the Chunky body (Dec 3 2026)
  { id: 'exotic', label: 'Exotic', dir: 'cat-exotic', fit: 1.05 },
  // Scottish Fold: ears folded flat on a round head, grown from the Chunky body (Dec 4 2026)
  { id: 'fold', label: 'Fold', dir: 'cat-fold', fit: 1.05 },
  // Siamese, Oriental, Abyssinian, Sphynx-shaped cats: slim body, tucked belly, longer-looking legs, bigger ears, longer finer tail
  { id: 'slim', label: 'Slim', dir: 'cat-slim', fit: 0.95 },
];

/** Fixed pattern colors. */
const CALICO_ORANGE = 0xd9782f;
const CALICO_DARK = 0x3a3330;
const TORTIE_ORANGE = 0xc8692a;
const PATTERN_WHITE = 0xf6f2ea;
/** what the points are mixed toward from the palette's dark color */
const POINT_DEEP = 0x3a2a22;

/** Same rule as sheets.ts: furs darker than this get the painted black coat instead of a tint. */
function isDark(fur: number): boolean {
  return ((fur >> 16) & 255) * 0.3 + ((fur >> 8) & 255) * 0.59 + (fur & 255) * 0.11 < 90;
}

function mix(a: number, b: number, t: number): number {
  let out = 0;
  for (const s of [16, 8, 0]) out |= Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s;
  return out;
}

function pickOf(pick: CatPick): { palette: string; catPattern?: string; catBody?: string; catBandana?: string; neck?: NeckPick; face?: FacePick; back?: BackPick; myPet?: string } {
  return typeof pick === 'string' ? { palette: pick } : pick;
}

export function catPatternById(id: string | undefined): CatPattern {
  return CAT_PATTERNS.find((p) => p.id === id) ?? CAT_PATTERNS[0];
}

export function catBodyById(id: string | undefined): CatBody {
  return CAT_BODIES.find((b) => b.id === id) ?? CAT_BODIES[0];
}

/** The body a pick draws (the default body for a plain palette or an unknown id). */
export function catBodyOf(pick: CatPick): CatBody {
  return catBodyById(pickOf(pick).catBody);
}

/**
 * Layers back to front, with tints. layers[0] is the base, the one that animates.
 * catLayersFor('grey') is the plain cat, as before.
 */
export function catLayersFor(pick: CatPick): CoatLayer[] {
  const { palette, catPattern, catBandana, neck, face, back, myPet } = pickOf(pick);
  // round the neck: the Wardrobe item, else the colored bandana from the pet maker (painted for every cat body on 4 Dec)
  const neckFor = (dir: string): CoatLayer[] => {
    const worn = neckLayers(neck, dir);
    if (worn.length) return worn;
    return catBandana && BANDANAS[catBandana] !== undefined ? [{ layer: 'acc-bandana', tint: BANDANAS[catBandana] }] : [];
  };
  // a My Pet: its own painted pictures (coat, pattern, eyes in one), then the wardrobe on top
  const m = myPetMeta(myPet);
  if (m && myPet && m.species === 'cat' && m.body.palette === palette && (m.body.catPattern ?? 'none') === catPatternById(catPattern).id && catBodyById(m.body.catBody).id === catBodyOf(pick).id) {
    const dir = catBodyOf(pick).dir;
    const dark = isDark((PALETTES[palette as keyof typeof PALETTES] ?? PALETTES.grey).fur);
    return [{ layer: myPetLayer(myPet) }, ...backLayers(back, dir), ...neckFor(dir), ...faceLayers(face, dir, dark)];
  }
  const p = PALETTES[palette as keyof typeof PALETTES] ?? PALETTES.grey;
  const pattern = catPatternById(catPattern).id;
  const out: CoatLayer[] = [isDark(p.fur) ? { layer: 'coat-black' } : { layer: 'coat', tint: p.fur }];
  // stripes sit under the light chest and the dark tail, like a real tabby's coat
  if (pattern === 'tabby') out.push({ layer: 'mark-tabby', tint: p.dark });
  out.push({ layer: 'mark-light', tint: p.light }, { layer: 'mark-dark', tint: p.dark });
  if (pattern === 'pointed') out.push({ layer: 'mark-points', tint: mix(p.dark, POINT_DEEP, 0.5) });
  if (pattern === 'calico') out.push({ layer: 'mark-calico-orange', tint: CALICO_ORANGE }, { layer: 'mark-calico-dark', tint: CALICO_DARK });
  // black: the classic orange mottle; lighter coats get the softer red-cream (chocolate and blue-cream torties)
  if (pattern === 'tortie') out.push({ layer: 'mark-tortie', tint: isDark(p.fur) ? TORTIE_ORANGE : mix(p.light, CALICO_ORANGE, 0.5) });
  if (pattern === 'tuxedo') out.push({ layer: 'mark-tuxedo', tint: PATTERN_WHITE });
  if (pattern === 'bicolor') out.push({ layer: 'mark-bicolor', tint: PATTERN_WHITE });
  // the Wardrobe hero cape (cape.ts): on the body, under the neck item. A cat's tail is in the coat, so the cape art leaves it clear
  out.push(...backLayers(back, catBodyOf(pick).dir));
  // the Wardrobe neck item (neck.ts): cat ears are in the coat and sit above the neck, so both slots go here
  out.push(...neckFor(catBodyOf(pick).dir));
  out.push({ layer: 'detail' });
  // the Wardrobe face item (face.ts): last, over the eyes
  out.push(...faceLayers(face, catBodyOf(pick).dir, isDark(p.fur)));
  return out;
}

/** Texture key for a layer in a state (any painted pose name works too). */
export function catKey(layer: string, st: string, pick: CatPick = 'grey'): string {
  return `pet-${catBodyOf(pick).dir}-${layer}-${st}`;
}

/** File for a layer in a state, relative to public/. */
export function catUrl(layer: string, st: string, pick: CatPick = 'grey'): string {
  if (isMyPetLayer(layer)) return myPetUrl(layer, st);
  return `art/pets/${catBodyOf(pick).dir}/${layer}-${st}.webp`;
}

/** True once every layer this cat draws is loaded for the given states. */
export function catReady(scene: Phaser.Scene, pick: CatPick, states: readonly CatState[] = CAT_SIDE): boolean {
  return catLayersFor(pick).every((l) => states.every((st) => scene.textures.exists(catKey(l.layer, st, pick))));
}

/** Queues only the sheets this cat draws (side states by default). Returns true if anything was queued. */
export function queueCat(scene: Phaser.Scene, pick: CatPick, states: readonly CatState[] = CAT_SIDE): boolean {
  let queued = false;
  for (const { layer } of catLayersFor(pick)) {
    for (const st of states) {
      const k = catKey(layer, st, pick);
      if (scene.textures.exists(k)) continue;
      const url = catUrl(layer, st, pick);
      if (STRIPS.includes(st)) scene.load.spritesheet(k, url, { frameWidth: CELL.frameWidth, frameHeight: CELL.frameHeight });
      else scene.load.image(k, url);
      queued = true;
    }
  }
  return queued;
}

/** Makes (once) an 8-frame animation on the base layer's strip. Returns its key. */
export function makeCatAnim(scene: Phaser.Scene, pick: CatPick, st: CatState = 'run'): string {
  const k = catKey(catLayersFor(pick)[0].layer, st, pick);
  if (!scene.anims.exists(k)) {
    scene.anims.create({ key: k, frames: scene.anims.generateFrameNumbers(k, { start: 0, end: CELL.frames - 1 }), frameRate: CELL.frameRate, repeat: -1 });
  }
  return k;
}

/** The back-view keys for the horizon runs (queue them first with queueCat(scene, pick, CAT_BACK)). */
export function catBackLook(scene: Phaser.Scene, pick: CatPick) {
  const [base, ...rest] = catLayersFor(pick);
  const k = (layer: string) => ({ run: catKey(layer, 'back-run', pick), jump: catKey(layer, 'back-jump', pick), leanLeft: catKey(layer, 'back-lean-left', pick), leanRight: catKey(layer, 'back-lean-right', pick) });
  return {
    anim: makeCatAnim(scene, pick, 'back-run'),
    leanLeft: makeCatAnim(scene, pick, 'back-lean-left'),
    leanRight: makeCatAnim(scene, pick, 'back-lean-right'),
    jump: catKey(base.layer, 'back-jump', pick),
    tint: base.tint,
    marks: rest.map((l) => ({ ...k(l.layer), tint: l.tint, alpha: l.alpha })),
  };
}

/** The run frames as picture URLs for the cards' flipbook: every layer, tinted, stacked. */
export function catFrameUrls(scene: Phaser.Scene, pick: CatPick): string[] {
  const layers = catLayersFor(pick);
  const tmp = document.createElement('canvas');
  return Array.from({ length: CELL.frames }, (_, i) => {
    const cv = document.createElement('canvas');
    cv.width = CELL.frameWidth;
    cv.height = CELL.frameHeight;
    const g = cv.getContext('2d')!;
    for (const l of layers) {
      const fr = scene.textures.getFrame(catKey(l.layer, 'run', pick), i);
      tmp.width = fr.cutWidth;
      tmp.height = fr.cutHeight;
      const t = tmp.getContext('2d')!;
      t.clearRect(0, 0, tmp.width, tmp.height);
      t.drawImage(fr.source.image as CanvasImageSource, fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight, 0, 0, fr.cutWidth, fr.cutHeight);
      if (l.tint !== undefined) {
        // multiply by the tint, then keep only the layer's own shape
        t.globalCompositeOperation = 'multiply';
        t.fillStyle = `#${l.tint.toString(16).padStart(6, '0')}`;
        t.fillRect(0, 0, tmp.width, tmp.height);
        t.globalCompositeOperation = 'destination-in';
        t.drawImage(fr.source.image as CanvasImageSource, fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight, 0, 0, fr.cutWidth, fr.cutHeight);
        t.globalCompositeOperation = 'source-over';
      }
      g.globalAlpha = l.alpha ?? 1;
      g.drawImage(tmp, 0, 0);
      g.globalAlpha = 1;
    }
    return cv.toDataURL();
  });
}
