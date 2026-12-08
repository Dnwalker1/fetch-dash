/**
 * Turns the model's picture back into game-ready cells, on the phone (Don,
 * 4 Dec 2026: the clean-up runs on the phone, so the Wix backend only makes
 * the two OpenAI calls). A port of tools/mypet/clean.py. For each cell:
 *  1. find the pet in its slot (the picture's own transparency, or anything
 *     that isn't a flat background),
 *  2. line it back up with the rig's outline (image models nudge and resize
 *     what they repaint): from the centers and sizes, then a small search,
 *  3. shrink to game size and keep only the rig's outline, so paws, nose and
 *     hit box stay exactly where the game expects them,
 *  4. fill any gaps from nearby fur, take green fringe off the edges,
 *  5. pull each frame's colors toward run frame 2 so a marking can't change
 *     shade frame to frame,
 *  6. put the rig's eyes and nose back on top,
 *  7. measure it (CHECKS).
 */

import { blank, breathe, crop, half, over, warp, type Img } from './img';
import { rigAlphaInSlot, type Grid } from './grid';
import type { PoseCells, RigPose } from './rig';

/**
 * Same limits as clean.py (set from the real runs, 28 Nov to 8 Dec 2026).
 * Holes and scale_back loosened after the live test (8 Dec, 10 pets): every
 * cell flagged at holes up to 0.11 (side) / 0.22 (back) or back scale up to
 * 0.88 looked the same as its passing neighbours, because the gap is filled
 * from nearby fur and the cell is resized before it is cut.
 */
export const CHECKS = {
  fit: 0.72,
  holes: 0.12,
  holes_back: 0.24,
  spill: 0.28,
  scale: 0.5,
  scale_back: 0.95,
  drift: 28.0,
};
const REF = 'run:2';

export interface Measures {
  fit: number;
  holes: number;
  spill: number;
  scale: number;
  shift: [number, number];
  drift?: number;
  fails?: string[];
}

interface Raw {
  pose: RigPose;
  i: number;
  rgb: Float32Array; // 3 per pixel
  alpha: Float32Array;
  w: number;
  h: number;
  m: Measures;
}

export interface Cleaned {
  pose: RigPose;
  i: number;
  cell: Img;
  m: Measures;
}

export const keyOf = (pose: string, i: number) => `${pose}:${i}`;

/** True where the pet is on a flat (often green) background the model may shift a little. */
export function segment(slot: Img): Uint8Array {
  const { w, h, d } = slot;
  const border: number[][] = [];
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (j < 3 || j >= h - 3 || i < 3 || i >= w - 3) {
        const p = (j * w + i) * 4;
        border.push([d[p], d[p + 1], d[p + 2]]);
      }
    }
  }
  const med = [0, 1, 2].map((c) => {
    const v = border.map((b) => b[c]).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  });
  const out = new Uint8Array(w * h);
  for (let k = 0; k < w * h; k++) {
    const r = d[k * 4];
    const g = d[k * 4 + 1];
    const b = d[k * 4 + 2];
    const dist = Math.sqrt((r - med[0]) ** 2 + (g - med[1]) ** 2 + (b - med[2]) ** 2);
    const greenish = g - Math.max(r, b) > 0.35;
    out[k] = dist > 0.25 && !greenish ? 1 : 0;
  }
  return out;
}

function moments(m: Uint8Array, w: number, h: number): { x: number; y: number; n: number; box: [number, number, number, number] } {
  let sx = 0;
  let sy = 0;
  let n = 0;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (!m[j * w + i]) continue;
      sx += i;
      sy += j;
      n++;
      if (i < x0) x0 = i;
      if (i > x1) x1 = i;
      if (j < y0) y0 = j;
      if (j > y1) y1 = j;
    }
  }
  return n ? { x: sx / n, y: sy / n, n, box: [x0, y0, x1, y1] } : { x: 0, y: 0, n: 0, box: [0, 0, -1, -1] };
}

/**
 * (scale, ox, oy, iou): rig pixel (x, y) is at (ox + s*x, oy + s*y) in the
 * model's slot. Coarse search on every other pixel, then a fine one on all.
 */
export function align(mask: Uint8Array, target: Float32Array, W: number, H: number): { s: number; ox: number; oy: number; iou: number } {
  const t = new Uint8Array(W * H);
  for (let k = 0; k < t.length; k++) t[k] = target[k] > 0.5 ? 1 : 0;
  const mm = moments(mask, W, H);
  const tm = moments(t, W, H);
  if (!mm.n || !tm.n) return { s: 1, ox: 0, oy: 0, iou: 0 };
  const [mx0, my0, mx1, my1] = mm.box;
  const xs = new Int32Array(W);
  // the target's own size on each sampling
  const tsums: Record<number, number> = {};
  const sampled = (step: number) => {
    let n = 0;
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) n += t[y * W + x];
    return n;
  };
  const ys = new Int32Array(H);

  const iou = (s: number, ox: number, oy: number, step: number): number => {
    // only the result pixels that can land on the pet need looking at
    const xa = Math.max(0, Math.ceil((mx0 - 0.5 - ox) / s));
    const xb = Math.min(W - 1, Math.floor((mx1 + 0.5 - ox) / s));
    const ya = Math.max(0, Math.ceil((my0 - 0.5 - oy) / s));
    const yb = Math.min(H - 1, Math.floor((my1 + 0.5 - oy) / s));
    for (let x = xa; x <= xb; x++) {
      const f = ox + s * x;
      xs[x] = f >= 0 && f <= W - 1 ? Math.round(f) : -1;
    }
    for (let y = ya; y <= yb; y++) {
      const f = oy + s * y;
      ys[y] = f >= 0 && f <= H - 1 ? Math.round(f) : -1;
    }
    let wsum = 0;
    let inter = 0;
    for (let y = ya - (ya % step); y <= yb; y += step) {
      if (y < ya) continue;
      const sy = ys[y];
      if (sy < 0) continue;
      const row = sy * W;
      const trow = y * W;
      for (let x = xa - (xa % step); x <= xb; x += step) {
        if (x < xa) continue;
        const sx = xs[x];
        if (sx < 0 || !mask[row + sx]) continue;
        wsum++;
        inter += t[trow + x];
      }
    }
    const tsum = tsums[step] ?? (tsums[step] = sampled(step));
    return inter / (wsum + tsum - inter + 1e-6);
  };

  const s0 = Math.sqrt(mm.n / tm.n);
  let best = { v: -1, s: s0, ox: mm.x - s0 * tm.x, oy: mm.y - s0 * tm.y };
  for (const [stepS, stepP, reach, sample] of [
    [0.02, 3, 3, 2],
    [0.005, 1, 2, 1],
  ] as const) {
    const c = best;
    const cx = c.ox + c.s * tm.x;
    const cy = c.oy + c.s * tm.y;
    let local = { v: -1, s: c.s, ox: c.ox, oy: c.oy };
    for (let a = -reach; a <= reach; a++) {
      const s = c.s + a * stepS;
      for (let dx = -reach; dx <= reach; dx++) {
        for (let dy = -reach; dy <= reach; dy++) {
          const ox = cx - s * tm.x + dx * stepP;
          const oy = cy - s * tm.y + dy * stepP;
          const v = iou(s, ox, oy, sample);
          if (v > local.v) local = { v, s, ox, oy };
        }
      }
    }
    best = local;
  }
  return { s: best.s, ox: best.ox, oy: best.oy, iou: best.v };
}

/** Fills pixels in need but not have from their neighbors, a ring at a time. */
function fill(rgb: Float32Array, have: Uint8Array, need: Uint8Array, w: number, h: number, steps = 24): void {
  for (let n = 0; n < steps; n++) {
    const grow: number[] = [];
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const k = j * w + i;
        if (!need[k] || have[k]) continue;
        let r = 0;
        let g = 0;
        let b = 0;
        let c = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const x = i + dx;
            const y = j + dy;
            if (x < 0 || y < 0 || x >= w || y >= h) continue;
            const q = y * w + x;
            if (!have[q]) continue;
            r += rgb[q * 3];
            g += rgb[q * 3 + 1];
            b += rgb[q * 3 + 2];
            c++;
          }
        }
        if (c) grow.push(k, r / c, g / c, b / c);
      }
    }
    if (!grow.length) break;
    for (let z = 0; z < grow.length; z += 4) {
      const k = grow[z];
      rgb[k * 3] = grow[z + 1];
      rgb[k * 3 + 1] = grow[z + 2];
      rgb[k * 3 + 2] = grow[z + 3];
      have[k] = 1;
    }
  }
}

/**
 * Cleans every cell of one grid. `picture` is the model's answer at the
 * grid's size. `rigCells` are the matched look's cells without eyes and nose.
 */
export async function cleanGrid(picture: Img, g: Grid, rigCells: PoseCells, onCell?: () => void): Promise<Raw[]> {
  let transparent = 0;
  for (let k = 3; k < picture.d.length; k += 4) if (picture.d[k] < 0.5) transparent++;
  const useAlpha = transparent / (picture.w * picture.h) > 0.2;
  const out: Raw[] = [];
  for (const c of g.cells) {
    const rc = rigCells[c.pose]![c.i];
    const [sx, sy, sw, sh] = c.slot;
    const slot = crop(picture, sx, sy, sw, sh);
    const mask = useAlpha ? new Uint8Array(sw * sh).map((_, k) => (slot.d[k * 4 + 3] > 0.5 ? 1 : 0)) : segment(slot);
    for (let k = 0; k < sw * sh; k++) slot.d[k * 4 + 3] = mask[k];
    const target = rigAlphaInSlot(rc, c);
    const { s, ox, oy, iou } = align(mask, target, sw, sh);
    const [x, y, w, h] = c.box;
    // the slot, resampled into rig coordinates, then the cell's box at game size
    const aligned = warp(slot, sw, sh, s, ox, oy);
    const small = half(crop(aligned, x - sx, y - sy, w, h));
    const gw = small.w;
    const gh = small.h;
    const n = gw * gh;
    const rgb = new Float32Array(n * 3);
    const got = new Uint8Array(n);
    const inside = new Uint8Array(n);
    const alpha = new Float32Array(n);
    let bodyN = 0;
    let holesN = 0;
    let gotN = 0;
    let spillN = 0;
    for (let k = 0; k < n; k++) {
      const a = rc.d[k * 4 + 3];
      alpha[k] = a;
      inside[k] = a > 0.02 ? 1 : 0;
      const body = a > 0.5;
      got[k] = small.d[k * 4 + 3] > 0.5 ? 1 : 0;
      if (body) bodyN++;
      if (body && !got[k]) holesN++;
      if (got[k]) gotN++;
      if (got[k] && !body) spillN++;
      // despill: no green above the other two
      const r = small.d[k * 4];
      const gg = small.d[k * 4 + 1];
      const b = small.d[k * 4 + 2];
      rgb[k * 3] = r;
      rgb[k * 3 + 1] = Math.min(gg, Math.max(r, b) + 0.04);
      rgb[k * 3 + 2] = b;
    }
    const have = new Uint8Array(n).map((_, k) => got[k] & inside[k]);
    fill(rgb, have, inside, gw, gh);
    // anything still empty takes the matched look's own color
    for (let k = 0; k < n; k++) {
      if (inside[k] && !have[k]) {
        rgb[k * 3] = rc.d[k * 4];
        rgb[k * 3 + 1] = rc.d[k * 4 + 1];
        rgb[k * 3 + 2] = rc.d[k * 4 + 2];
      }
    }
    out.push({
      pose: c.pose,
      i: c.i,
      rgb,
      alpha,
      w: gw,
      h: gh,
      m: {
        fit: round(iou, 4),
        holes: round(holesN / Math.max(bodyN, 1), 4),
        spill: round(spillN / Math.max(gotN, 1), 4),
        scale: round(Math.abs(s - 1), 4),
        shift: [round(ox, 1), round(oy, 1)],
      },
    });
    onCell?.();
    await breathe();
  }
  return out;
}

function stats(rgb: Float32Array, a: Float32Array): { mean: number[]; std: number[]; area: number } {
  let n = 0;
  const sum = [0, 0, 0];
  const sq = [0, 0, 0];
  for (let k = 0; k < a.length; k++) {
    if (a[k] <= 0.5) continue;
    n++;
    for (let c = 0; c < 3; c++) {
      sum[c] += rgb[k * 3 + c];
      sq[c] += rgb[k * 3 + c] ** 2;
    }
  }
  if (n < 10) return { mean: [0, 0, 0], std: [1, 1, 1], area: 0 };
  const mean = sum.map((v) => v / n);
  const std = sq.map((v, c) => Math.sqrt(Math.max(0, v / n - mean[c] ** 2)) + 1e-3);
  return { mean, std, area: n };
}

const dist255 = (a: number[], b: number[]) => Math.sqrt(a.reduce((s, v, c) => s + ((v - b[c]) * 255) ** 2, 0));

/** Color steadiness, eyes and nose on top, and the checks, across every repainted cell. */
export function finish(raw: Raw[], detail: PoseCells, steady = 0.5): Cleaned[] {
  const ref = raw.find((r) => keyOf(r.pose, r.i) === REF) ?? raw[0];
  const R = stats(ref.rgb, ref.alpha);
  return raw.map((v) => {
    const S = stats(v.rgb, v.alpha);
    const drift0 = dist255(S.mean, R.mean);
    const sameView = R.area > 0 && S.area / R.area >= 0.6 && S.area / R.area <= 1.6;
    const rgb = v.rgb;
    if (steady > 0 && sameView) {
      for (let k = 0; k < v.alpha.length; k++) {
        for (let c = 0; c < 3; c++) {
          const x = rgb[k * 3 + c];
          const moved = ((x - S.mean[c]) / S.std[c]) * R.std[c] + R.mean[c];
          rgb[k * 3 + c] = Math.max(0, Math.min(1, x * (1 - steady) + moved * steady));
        }
      }
    }
    const drift = sameView ? dist255(stats(rgb, v.alpha).mean, R.mean) : 0;
    const cell = blank(v.w, v.h);
    for (let k = 0; k < v.alpha.length; k++) {
      cell.d[k * 4] = rgb[k * 3];
      cell.d[k * 4 + 1] = rgb[k * 3 + 1];
      cell.d[k * 4 + 2] = rgb[k * 3 + 2];
      cell.d[k * 4 + 3] = v.alpha[k];
    }
    const back = v.pose.startsWith('back');
    // the outline is the rig's (body plus eyes, nose, whiskers). From behind
    // the rig's detail is only a dark paw pad, which sat on top of the
    // painting as a brown blob (live test, 8 Dec): the painted pad stays.
    if (!back) over(cell, detail[v.pose]![v.i]);
    const m: Measures = { ...v.m, drift: round(drift, 1) };
    const fails: string[] = [];
    if (m.fit < CHECKS.fit) fails.push('fit');
    if (m.holes > (back ? CHECKS.holes_back : CHECKS.holes)) fails.push('holes');
    if (m.spill > CHECKS.spill) fails.push('spill');
    if (m.scale > (back ? CHECKS.scale_back : CHECKS.scale)) fails.push('scale');
    if ((m.drift ?? 0) > CHECKS.drift) fails.push('drift');
    m.fails = fails;
    void drift0;
    return { pose: v.pose, i: v.i, cell, m };
  });
}

function round(v: number, n: number): number {
  const f = 10 ** n;
  return Math.round(v * f) / f;
}
