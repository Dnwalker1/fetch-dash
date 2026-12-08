// Free check of the phone clean-up (src/mypet/clean.ts) against the Python
// tool: run `python tools/mypet/mypet.py dry-run --look <id>` first, then open
// /tools/mypet/webtest/clean-test.html?look=<id>&dir=<out folder name> on `npm run dev`.
import { lookById, cellsFor, SIDE_POSES, looks } from '../../../src/mypet/rig';
import { plan } from '../../../src/mypet/grid';
import { cleanGrid, finish } from '../../../src/mypet/clean';
import { loadImg, strip, toCanvas } from '../../../src/mypet/img';

const q = new URLSearchParams(location.search);
const lookId = q.get('look') || 'lab/yellow';
const dir = q.get('dir') || `dry-${lookId.replace(/\//g, '_')}`;
(async () => {
  const look = lookById(lookId)!;
  const t0 = performance.now();
  const { body, det } = await cellsFor(look, SIDE_POSES);
  const t1 = performance.now();
  const pic = await loadImg(`/tools/mypet/out/${dir}/grid1-back.png`);
  const g = plan('side');
  const raw = await cleanGrid(pic, g, body);
  const t2 = performance.now();
  const done = finish(raw, det, 0.5);
  const t3 = performance.now();
  const strips: Record<string, string> = {};
  for (const p of SIDE_POSES) strips[p] = toCanvas(strip(done.filter((c) => c.pose === p).sort((a, b) => a.i - b.i).map((c) => c.cell))).toDataURL();
  (window as any).result = { ids: looks().map((l) => l.id), cells: Object.fromEntries(done.map((c) => [`${c.pose}-${c.i}`, c.m])), ms: { rig: t1 - t0, clean: t2 - t1, finish: t3 - t2 }, strips };
  document.getElementById('out')!.textContent = 'done';
})().catch((e) => { (window as any).result = { error: String(e && e.stack || e) }; });
