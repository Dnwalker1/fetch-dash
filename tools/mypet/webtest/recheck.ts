// Free: runs the phone clean-up again on sheets the live test kept
// (painted-side.png, painted-back.png) and draws one contact sheet per pet:
// photo + card, then every pose strip (side, then the painted back even if
// the game fell back to the stock one). Failed cells get a red frame with
// their failing measures. Driven by recheck.mjs.
import { ALL_POSES, BACK_POSES, SIDE_POSES, cellsFor, lookById } from '../../../src/mypet/rig';
import { plan } from '../../../src/mypet/grid';
import { CHECKS, cleanGrid, finish } from '../../../src/mypet/clean';
import { imageToImg, loadHtmlImage, resize, toCanvas, type Img } from '../../../src/mypet/img';

const img = async (u: string): Promise<Img> => imageToImg(await loadHtmlImage(u));

(window as any).recheck = async (lookId: string, side: string, back: string | null, photo: string | null, card: string | null) => {
  const look = lookById(lookId);
  if (!look) return { error: `no look ${lookId}` };
  const { body, det } = await cellsFor(look, ALL_POSES);
  const sg = plan('side');
  const bg = plan('back');
  let sp = await img(side);
  if (sp.w !== sg.w || sp.h !== sg.h) sp = resize(sp, sg.w, sg.h);
  const raw = await cleanGrid(sp, sg, body);
  if (back) {
    let bp = await img(back);
    if (bp.w !== bg.w || bp.h !== bg.h) bp = resize(bp, bg.w, bg.h);
    raw.push(...(await cleanGrid(bp, bg, body)));
  }
  const done = finish(raw, det, 0.5);
  const poses = [...SIDE_POSES, ...(back ? BACK_POSES : [])];
  // contact sheet
  const rowH = 160;
  const W = 8 * 200 + 20;
  const H = 200 + poses.length * (rowH + 18) + 20;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#e9eef2';
  g.fillRect(0, 0, W, H);
  g.font = '13px sans-serif';
  let x = 10;
  if (photo) {
    const p = await loadHtmlImage(photo);
    const w = (p.width / p.height) * 190;
    g.drawImage(p, x, 5, w, 190);
    x += w + 10;
  }
  if (card) g.drawImage(await loadHtmlImage(card), x, 5);
  let y = 200;
  for (const pose of poses) {
    const cells = done.filter((c) => c.pose === pose).sort((a, b) => a.i - b.i);
    g.fillStyle = '#333';
    g.fillText(pose, 10, y + 12);
    let cx = 10;
    for (const c of cells) {
      const cc = toCanvas(c.cell);
      const s = Math.min(1, 195 / cc.width, rowH / cc.height);
      g.drawImage(cc, cx, y + 16, cc.width * s, cc.height * s);
      if (c.m.fails?.length) {
        g.strokeStyle = '#e00';
        g.lineWidth = 3;
        g.strokeRect(cx, y + 16, cc.width * s, cc.height * s);
        g.fillStyle = '#e00';
        g.fillText(c.m.fails.map((f) => `${f} ${(c.m as any)[f]}`).join(' '), cx + 2, y + 30);
      }
      cx += 200;
    }
    y += rowH + 18;
  }
  const measures = Object.fromEntries(done.map((c) => [`${c.pose}-${c.i}`, c.m]));
  const backCells = done.filter((c) => c.pose.startsWith('back'));
  return {
    checks: CHECKS,
    measures,
    backFailed: backCells.filter((c) => c.m.fails?.length).length,
    backCells: backCells.length,
    sideFailed: done.filter((c) => !c.pose.startsWith('back') && c.m.fails?.length).length,
    contact: cv.toDataURL('image/png'),
  };
};
document.getElementById('out')!.textContent = 'loaded';
