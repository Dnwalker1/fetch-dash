/**
 * Makes a My Pet from a photo and its match, on the phone: builds the two
 * sheets from the matched look, has them painted (live: goodwookie.com and
 * OpenAI; offline: a free stand-in), cleans every cell, and keeps the pet on
 * the phone (frames.ts). The steps and checks are tools/mypet's.
 */

import { HeroError, loadImage } from '../hero/api';
import { canvasBlob, imageToImg, resize, strip, toCanvas, type Img } from './img';
import { build, plan } from './grid';
import { cleanGrid, finish, type Cleaned } from './clean';
import { ALL_POSES, BACK_POSES, POSES, SIDE_POSES, cellsFor, forgetLayers, lookById, type Look, type RigPose } from './rig';
import { finishJobs, myPetMessage, paintSheet, upload, type MatchResult } from './api';
import { saveMyPet, type MyPetMeta } from './frames';

/** Paints one sheet: gets the sheet (PNG) and gives back the painted picture. */
export interface Painter {
  paint(kind: 'side' | 'back', sheet: Blob, retry: boolean): Promise<Blob>;
  /** the phone has everything: the server can delete its copies */
  done(): Promise<void>;
  /** true for the free stand-in (the result is labelled as a preview) */
  stand?: boolean;
}

/** The look a match points to, or the species' plain fallback (as mypet.py does). */
export function lookForMatch(m: MatchResult): Look {
  let id = m.look_id;
  // a short coat is never a Papillon: the Jack Russell in the nearest color (Dec 3 likeness test)
  if (id.startsWith('papillon/') && m.coat_length === 'short') {
    const coat = id.split('/')[1];
    id = coat === 'white' ? 'jrt/white' : coat === 'black' ? 'jrt/black' : 'jrt/tan';
  }
  return lookById(id) ?? lookById(m.species === 'cat' ? 'cat/grey' : 'lab/yellow')!;
}

/** True when a returned picture has (almost) nothing painted on it (an empty sheet, 8 Dec). */
function blankPicture(im: Img): boolean {
  let n = 0;
  for (let k = 3; k < im.d.length; k += 4) if (im.d[k] > 0.5) n++;
  return n / (im.w * im.h) < 0.005;
}

async function blobImg(b: Blob): Promise<Img> {
  const url = URL.createObjectURL(b);
  try {
    return imageToImg(await loadImage(url));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function newPetId(): string {
  return `p${Date.now().toString(36)}-${Math.floor(Math.random() * 36 ** 4).toString(36)}`;
}

export interface MakeSteps {
  (line: string, done: number): void;
}

/**
 * The whole run. `done` in onStep goes 0 to 1. Throws a HeroError with a
 * plain message if the side views can't be painted; views from behind that
 * fail fall back to the matched look's own (stockBack).
 */
export async function makeMyPet(opts: { name: string; match: MatchResult; painter: Painter; onStep: MakeSteps }): Promise<MyPetMeta> {
  const { painter, onStep } = opts;
  const look = lookForMatch(opts.match);
  onStep('Laying out the frames…', 0.02);
  const { full, body, det } = await cellsFor(look, ALL_POSES);

  // 1. the side views and extra poses
  const side = plan('side');
  const sideSheet = await canvasBlob(toCanvas(build(full, side)), 'image/png');
  let sidePic: Img | undefined;
  for (const retry of [false, true]) {
    onStep(retry ? 'Painting again…' : 'Painting your pet…', 0.06);
    sidePic = await blobImg(await painter.paint('side', sideSheet, retry));
    if (!blankPicture(sidePic)) break;
    sidePic = undefined;
  }
  if (!sidePic) throw new HeroError('mypet_failed', myPetMessage('mypet_failed'));
  if (sidePic.w !== side.w || sidePic.h !== side.h) sidePic = resize(sidePic, side.w, side.h);
  // 2. the views from behind, with the painted side as the third picture
  const back = plan('back');
  let stockBack = false;
  let backPic: Img | undefined;
  try {
    onStep('Painting the view from behind…', 0.35);
    const backSheet = await canvasBlob(toCanvas(build(full, back)), 'image/png');
    backPic = await blobImg(await painter.paint('back', backSheet, false));
    if (blankPicture(backPic)) throw new Error('empty sheet');
    if (backPic.w !== back.w || backPic.h !== back.h) backPic = resize(backPic, back.w, back.h);
  } catch (e) {
    // refused (OpenAI's safety check refuses some backs, e.g. Lhasa), empty or failed: the matched look's own
    console.warn('My Pet: views from behind not painted, using the matched look', e);
    stockBack = true;
    backPic = undefined;
  }

  // 3. fit every frame back onto the game's outlines
  let n = 0;
  const total = side.cells.length + (backPic ? back.cells.length : 0);
  const tick = () => onStep(`Fitting the frames… ${++n} of ${total}`, 0.6 + (0.33 * n) / total);
  const raw = await cleanGrid(sidePic, side, body, tick);
  if (backPic) raw.push(...(await cleanGrid(backPic, back, body, tick)));
  let cleaned: Cleaned[] = finish(raw, det, 0.5);
  if (!stockBack) {
    const backCells = cleaned.filter((c) => c.pose.startsWith('back'));
    // only a bad fit or a colour jump means a broken back: holes are filled and size is undone
    const broken = (c: Cleaned) => !!c.m.fails?.some((f) => f === 'fit' || f === 'drift');
    if (backCells.filter(broken).length > backCells.length / 3) {
      stockBack = true;
      cleaned = cleaned.filter((c) => !c.pose.startsWith('back'));
    }
  }

  // 4. strips, card, and keep it
  onStep('Saving your pet on this phone…', 0.94);
  const byPose = (p: RigPose): Img[] => {
    const mine = cleaned.filter((c) => c.pose === p).sort((a, b) => a.i - b.i);
    return mine.length === POSES[p].n ? mine.map((c) => c.cell) : full[p]!;
  };
  const strips: Record<string, Blob> = {};
  for (const p of [...SIDE_POSES, ...BACK_POSES]) strips[p] = await canvasBlob(toCanvas(strip(byPose(p))));
  const card = await canvasBlob(toCanvas(byPose('ready')[0]), 'image/png');
  const fails: Record<string, string[]> = {};
  for (const c of cleaned) if (c.m.fails?.length) fails[`${c.pose}-${c.i}`] = c.m.fails;
  const meta: MyPetMeta = { id: newPetId(), name: opts.name.trim().slice(0, 18), lookId: look.id, species: look.species, body: { ...look.choice }, created: Date.now(), fails, stockBack };
  await saveMyPet({ ...meta, strips, card });
  forgetLayers();
  await painter.done();
  onStep('Done!', 1);
  return meta;
}

/** The live painter: each sheet goes through goodwookie.com to OpenAI. */
export function livePainter(photoFileId: string, matchJobId: string, match: MatchResult, onTick?: (ms: number) => void): Painter {
  const jobs = [matchJobId];
  let sideJob: string | undefined;
  return {
    async paint(kind, sheet, retry) {
      const sheetFileId = await upload('sheet', sheet);
      const species = match.species === 'cat' ? 'cat' : 'dog';
      const r = await paintSheet({ kind, photoFileId, sheetFileId, sideJobId: kind === 'back' ? sideJob : undefined, species, markings: match.markings, matchJobId, retry }, onTick);
      jobs.push(r.jobId);
      if (kind === 'side') sideJob = r.jobId;
      const img = await loadImage(r.url);
      return canvasBlob(toCanvas(imageToImg(img)), 'image/png');
    },
    done: () => finishJobs(jobs),
  };
}

/**
 * The free stand-in painter (no goodwookie.com settings, or ?mypet=stand):
 * the sheet comes back with every pet nudged, resized and recolored toward
 * the matched coat, the way the image model does, so the clean-up and the
 * whole maker can be tried for nothing. Labelled "Preview art".
 */
export function standInPainter(match: MatchResult): Painter {
  const hex = (h: string | undefined, d: number[]) => (h && /^#[0-9a-f]{6}$/i.test(h) ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) : d);
  const base = hex(match.coat?.base, [0.75, 0.55, 0.35]);
  return {
    stand: true,
    async paint(kind, sheet) {
      await new Promise((r) => setTimeout(r, 600));
      const src = await blobImg(sheet);
      const g = plan(kind);
      const out = toCanvas({ w: src.w, h: src.h, d: new Float32Array(src.w * src.h * 4) });
      const ctx = out.getContext('2d')!;
      const tinted = toCanvas(src);
      const t = tinted.getContext('2d')!;
      t.globalCompositeOperation = 'multiply';
      t.fillStyle = `rgb(${base.map((v) => Math.round(v * 255 + 40)).join(',')})`;
      t.fillRect(0, 0, src.w, src.h);
      t.globalCompositeOperation = 'destination-in';
      t.drawImage(toCanvas(src), 0, 0);
      for (const c of g.cells) {
        const [sx, sy, sw, sh] = c.slot;
        const s = 0.8 + Math.random() * 0.1; // the model shrinks pets to 75-90%
        const dx = (Math.random() - 0.5) * 20;
        const dy = (Math.random() - 0.5) * 16;
        ctx.save();
        ctx.translate(sx + sw / 2 + dx, sy + sh / 2 + dy);
        ctx.scale(s, s);
        ctx.drawImage(tinted, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
        ctx.restore();
      }
      return canvasBlob(out, 'image/png');
    },
    done: async () => undefined,
  };
}
