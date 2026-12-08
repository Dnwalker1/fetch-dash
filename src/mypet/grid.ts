/**
 * Lays a pet's cells out in one picture for the image model, and cuts the
 * model's picture back into the same cells. A port of tools/mypet/grid.py:
 * every cell sits centered in its own slot at 2x, on a transparent
 * background, so the model has room for detail and background all round.
 */

import { blank, double, paste, type Img } from './img';
import { BACK_POSES, POSES, SIDE_POSES, type PoseCells, type RigPose } from './rig';

export const UP = 2;
/** slot size at 1x; 2x is 448 x 352 (multiples of 16) */
export const SLOT = { w: 224, h: 176 };

export interface Cell {
  pose: RigPose;
  i: number;
  /** the cell at 2x: x, y, w, h */
  box: [number, number, number, number];
  /** its slot: x, y, w, h */
  slot: [number, number, number, number];
}

export interface Grid {
  w: number;
  h: number;
  back: boolean;
  cells: Cell[];
}

/** The side views and extra poses (25 cells), and the views from behind (25 cells), each 2240 x 1760. */
export function plan(which: 'side' | 'back'): Grid {
  const poses = which === 'side' ? SIDE_POSES : BACK_POSES;
  const cols = 5;
  const rows = 5;
  const sw = SLOT.w * UP;
  const sh = SLOT.h * UP;
  const slots = poses.flatMap((p) => Array.from({ length: POSES[p].n }, (_, i) => ({ p, i })));
  const cells: Cell[] = slots.map(({ p, i }, k) => {
    const col = k % cols;
    const row = Math.floor(k / cols);
    const w = POSES[p].w * UP;
    const h = POSES[p].h * UP;
    return { pose: p, i, box: [col * sw + Math.floor((sw - w) / 2), row * sh + Math.floor((sh - h) / 2), w, h], slot: [col * sw, row * sh, sw, sh] };
  });
  return { w: cols * sw, h: rows * sh, back: which === 'back', cells };
}

/** The picture the model gets: each cell at 2x in its box, transparent everywhere else. */
export function build(cells: PoseCells, g: Grid): Img {
  const out = blank(g.w, g.h);
  for (const c of g.cells) paste(out, double(cells[c.pose]![c.i]), c.box[0], c.box[1]);
  return out;
}

/** The rig cell's alpha at 2x, placed in its slot (slot-sized). */
export function rigAlphaInSlot(cell: Img, c: Cell): Float32Array {
  const [sx, sy, sw, sh] = c.slot;
  const [x, y, w, h] = c.box;
  const up = double(cell);
  const out = new Float32Array(sw * sh);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out[(y - sy + j) * sw + (x - sx + i)] = up.d[(j * w + i) * 4 + 3];
  return out;
}
