/**
 * The game's pets as pictures for My Pet: every look the game can draw (each
 * breed, coat, ear and tail option, and each cat body, palette and pattern),
 * with the same ids as tools/mypet/rig.json (made by export-rig.mjs), and
 * each look's layers tinted and stacked the way the game draws them, cut into
 * cells per pose. A port of tools/mypet/rig.py.
 */

import { BREEDS, layersFor, type CoatLayer, type DogChoice } from '../art/breeds';
import { CAT_BODIES, CAT_PATTERNS, catLayersFor } from '../art/cats';
import { PALETTES } from '../art/pets';
import { blank, crop, loadImg, over, type Img } from './img';

/** Every pose painted per pet: frame size and frame count (export-rig.mjs, petLook.ts). */
export const POSES = {
  run: { w: 189, h: 112, n: 8 },
  jump: { w: 176, h: 150, n: 1 },
  slide: { w: 198, h: 79, n: 1 },
  ready: { w: 189, h: 150, n: 4 },
  catch: { w: 189, h: 150, n: 4 },
  swim: { w: 189, h: 112, n: 6 },
  dive: { w: 189, h: 112, n: 1 },
  'back-run': { w: 189, h: 112, n: 8 },
  'back-lean-left': { w: 189, h: 112, n: 8 },
  'back-lean-right': { w: 189, h: 112, n: 8 },
  'back-jump': { w: 176, h: 150, n: 1 },
} as const;
export type RigPose = keyof typeof POSES;
export const SIDE_POSES: RigPose[] = ['run', 'jump', 'slide', 'ready', 'catch', 'swim', 'dive'];
export const BACK_POSES: RigPose[] = ['back-run', 'back-lean-left', 'back-lean-right', 'back-jump'];
export const ALL_POSES: RigPose[] = [...SIDE_POSES, ...BACK_POSES];

/** What a look sets on the player's pet when it is picked. */
export interface LookChoice {
  breed?: string;
  coat?: string;
  ears?: string;
  tail?: string;
  muzzle?: boolean;
  palette?: string;
  catPattern?: string;
  catBody?: string;
}

export interface Look {
  id: string;
  species: 'dog' | 'cat';
  label: string;
  /** folder of the layer pictures, relative to the game's page: art/pets/<body>/ */
  dir: string;
  choice: LookChoice;
  layers: CoatLayer[];
}

let all: Look[] | undefined;

/** Every look, in the same order and with the same ids as rig.json. */
export function looks(): Look[] {
  if (all) return all;
  const out: Look[] = [];
  for (const b of BREEDS) {
    const ears = b.variants.ears ?? [undefined];
    const tails = b.variants.tail ?? [undefined];
    for (const [coat, c] of Object.entries(b.coats)) {
      for (const e of ears) {
        for (const t of tails) {
          const choice: DogChoice = { breed: b.id, coat, ...(e ? { ears: e } : {}), ...(t ? { tail: t } : {}) };
          const id = [b.id, coat, e && `ears-${e}`, t && `tail-${t}`].filter(Boolean).join('/');
          const label = [b.label, c.label.toLowerCase(), e && `${e} ears`, t && `${t} tail`].filter(Boolean).join(', ');
          const dir = `art/pets/${b.id}/`;
          out.push({ id, species: 'dog', label, dir, choice: { ...choice }, layers: layersFor(choice) });
          if (b.features.muzzle) {
            const m = { ...choice, muzzle: true };
            out.push({ id: `${id}/gray-muzzle`, species: 'dog', label: `${label}, gray muzzle`, dir, choice: { ...m }, layers: layersFor(m) });
          }
        }
      }
    }
  }
  CAT_BODIES.forEach((body, bi) => {
    const base = bi === 0 ? 'cat' : `cat-${body.id}`;
    const bodyLabel = bi === 0 ? 'Cat' : `Cat (${body.label.toLowerCase()})`;
    const dir = `art/pets/${body.dir}/`;
    for (const [p, pal] of Object.entries(PALETTES)) {
      const choice = { palette: p, ...(bi ? { catBody: body.id } : {}) };
      out.push({ id: `${base}/${p}`, species: 'cat', label: `${bodyLabel}, ${pal.label.toLowerCase()}`, dir, choice, layers: catLayersFor(choice) });
    }
    for (const pat of CAT_PATTERNS) {
      if (pat.id === 'none') continue;
      for (const p of pat.palettes) {
        const choice = { palette: p, catPattern: pat.id, ...(bi ? { catBody: body.id } : {}) };
        const pl = PALETTES[p as keyof typeof PALETTES];
        out.push({ id: `${base}/${p}/${pat.id}`, species: 'cat', label: `${bodyLabel}, ${pl.label.toLowerCase()}, ${pat.label.toLowerCase()}`, dir, choice, layers: catLayersFor(choice) });
      }
    }
  });
  all = out;
  return out;
}

export function lookById(id: string | undefined): Look | undefined {
  return id ? looks().find((l) => l.id === id) : undefined;
}

/** The list the photo match picks from: "id: label" per line. */
export function lookListing(): { id: string; label: string }[] {
  return looks().map((l) => ({ id: l.id, label: l.label }));
}

const cache = new Map<string, Promise<Img>>();
function layerImg(url: string): Promise<Img> {
  let p = cache.get(url);
  if (!p) {
    p = loadImg(url);
    cache.set(url, p);
    p.catch(() => cache.delete(url));
  }
  return p;
}

/** Frees the layer pictures kept from the last sheets (a few MB). */
export function forgetLayers(): void {
  cache.clear();
}

/**
 * The whole strip for a pose: every layer, tinted (multiply) and stacked.
 * `only` / `skip` pick out one layer ('detail': the eyes, nose and whiskers).
 */
export async function compose(look: Look, pose: RigPose, opts: { only?: string; skip?: string } = {}): Promise<Img> {
  const p = POSES[pose];
  let out: Img | undefined;
  for (const l of look.layers) {
    if (opts.only && !isDetail(l.layer, opts.only)) continue;
    if (opts.skip && isDetail(l.layer, opts.skip)) continue;
    const src = await layerImg(`${look.dir}${l.layer}-${pose}.webp`);
    const im: Img = { w: src.w, h: src.h, d: new Float32Array(src.d) };
    if (l.tint !== undefined) {
      const r = ((l.tint >> 16) & 255) / 255;
      const g = ((l.tint >> 8) & 255) / 255;
      const b = (l.tint & 255) / 255;
      for (let i = 0; i < im.d.length; i += 4) {
        im.d[i] *= r;
        im.d[i + 1] *= g;
        im.d[i + 2] *= b;
      }
    }
    if (l.alpha !== undefined) for (let i = 3; i < im.d.length; i += 4) im.d[i] *= l.alpha;
    if (!out) out = im;
    else over(out, im);
  }
  return out ?? blank(p.w * p.n, p.h);
}

/** 'detail' also names the per-coat ball layers of bodies with ears in the coat (detail-ears-...). */
function isDetail(layer: string, name: string): boolean {
  return layer === name || (name === 'detail' && layer.startsWith('detail-'));
}

export function cells(stripImg: Img, pose: RigPose): Img[] {
  const p = POSES[pose];
  return Array.from({ length: p.n }, (_, i) => crop(stripImg, i * p.w, 0, p.w, p.h));
}

export type PoseCells = Partial<Record<RigPose, Img[]>>;

/** (full cells, cells without the eyes and nose, eyes-and-nose-only cells) per pose. */
export async function cellsFor(look: Look, poses: RigPose[] = ALL_POSES): Promise<{ full: PoseCells; body: PoseCells; det: PoseCells }> {
  const full: PoseCells = {};
  const body: PoseCells = {};
  const det: PoseCells = {};
  for (const p of poses) {
    full[p] = cells(await compose(look, p), p);
    body[p] = cells(await compose(look, p, { skip: 'detail' }), p);
    det[p] = cells(await compose(look, p, { only: 'detail' }), p);
  }
  return { full, body, det };
}
