#!/usr/bin/env node
// Turns a rigged 3D model (GLB, e.g. from Meshy) into Fetch Dash sprite sheets.
//
//   node tools/render3d/render.mjs --glb chewy.glb --out public/art/pets/chewy3d \
//     --run Run:8 --pose jump:Jump@0.45 --pose slide:Crouch@0.5 --back-run Run:8
//
// It renders in headless Chromium with three.js, so no Blender or Godot is needed.
// The run comes out like the painted sheets: one row of frames in 189x112 cells
// (2x game size), nose at the right edge of the cell and paws on the bottom edge.
// Every other pose uses the same scale, so the pet keeps its size from pose to pose.
//
// Options
//   --glb <file>          the model (textured, rigged, facing +Z)
//   --out <dir>           where run.webp, jump.webp ... and render3d.json go
//   --list                print the model's animation clips and stop
//   --run <clip>:<n>      the run cycle and how many frames (default Run:8)
//   --cell <w>x<h>        run cell size (default 189x112, Chewy's)
//   --pose <name>:<clip>@<0-1>   a one-frame pose at that point of the clip
//                         (repeatable; clip "rest" = the bind pose)
//   --back-run <clip>:<n> the run seen from behind, for the runs into the screen
//   --style toon|lit      toon = 3 painted-style light bands (default), lit = as modeled
//   --outline <px>        dark rim width (default 2; 0 = none)
//   --outline-color <css> rim color (default rgba(46,30,20,0.85))
//   --yaw <deg>           turn the model first, if it doesn't face +Z
//   --in-place            remove forward travel from the clip (root motion)
//   --ss <n>              supersampling (default 3)
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');

function args(argv) {
  const a = { pose: [], run: 'Run:8', cell: '189x112', style: 'toon', outline: 2, outlineColor: 'rgba(46,30,20,0.85)', yaw: 0, ss: 3 };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, '');
    const key = k.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    if (k === 'list' || k === 'in-place') a[key] = true;
    else if (k === 'pose') a.pose.push(argv[++i]);
    else a[key] = argv[++i];
  }
  return a;
}

const o = args(process.argv);
if (!o.glb) {
  console.error('Usage: node tools/render3d/render.mjs --glb model.glb --out <dir> [--list] [--run Run:8] [--pose jump:Jump@0.45] ...');
  process.exit(1);
}
const glb = resolve(o.glb);
if (!existsSync(glb)) throw new Error(`No file ${glb}`);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const threeDir = join(root, 'node_modules/three');
const server = createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file;
  if (url === '/' || url === '/page.html') file = join(here, 'page.html');
  else if (url === '/model.glb') file = glb;
  else if (url.startsWith('/three/')) file = join(threeDir, url.slice(7));
  else if (url.startsWith('/model/')) file = join(dirname(glb), url.slice(7)); // textures next to a .gltf
  if (!file || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = await import('playwright')); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto(`http://127.0.0.1:${port}/page.html`);
await page.waitForFunction(() => window.r3dReady === true);

try {
  const clips = await page.evaluate(([url, opt]) => window.r3d.load(url, opt), ['/model.glb', { style: o.style, yaw: Number(o.yaw), inPlace: !!o.inPlace }]);
  console.log('Clips:', clips.map((c) => `${c.name} (${c.duration.toFixed(2)} s)`).join(', ') || 'none');
  if (o.list) process.exit(0);
  if (!o.out) throw new Error('--out is needed');
  mkdirSync(o.out, { recursive: true });

  const durationOf = (name) => {
    if (name === 'rest') return 0;
    const c = clips.find((c) => c.name === name) ?? clips.find((c) => c.name.toLowerCase().includes(name.toLowerCase()));
    if (!c) throw new Error(`No clip "${name}"`);
    return c.duration;
  };
  const cycle = (spec) => {
    const [clip, n] = spec.split(':');
    const frames = Math.max(1, Number(n) || 8);
    const d = durationOf(clip);
    return { clip, times: Array.from({ length: frames }, (_, i) => (d * i) / frames) };
  };

  const [cellW, cellH] = o.cell.split('x').map(Number);
  const ss = Number(o.ss);
  const outline = Number(o.outline);
  const m = outline + 1; // margin, so the rim never touches the cell edge
  const meta = { model: o.glb, style: o.style, cells: {} };

  // Scale from the run: the whole cycle fits the cell, nose right, paws down.
  const run = cycle(o.run);
  const rb = await page.evaluate(([c, t]) => window.r3d.measure('side', c, t), [run.clip, run.times]);
  const ppu = Math.min((cellW - 2 * m) / (rb.x1 - rb.x0), (cellH - 2 * m) / (rb.y1 - rb.y0));
  meta.ppu = ppu;

  const save = (name, dataUrl, w, h, frames) => {
    writeFileSync(join(o.out, `${name}.webp`), Buffer.from(dataUrl.split(',')[1], 'base64'));
    meta.cells[name] = { w, h, frames };
    console.log(`${name}.webp  ${frames} x ${w}x${h}`);
  };
  const strip = (view, clip, times, box, w, h) =>
    page.evaluate((a) => window.r3d.strip(...a), [view, clip, times, box, w, h, ss, outline, o.outlineColor]);

  {
    const box = { x0: rb.x1 - (cellW - m) / ppu, y0: rb.y0 - m / ppu, ppu };
    save('run', await strip('side', run.clip, run.times, box, cellW, cellH), cellW, cellH, run.times.length);
  }

  for (const spec of o.pose) {
    const [name, rest] = spec.split(':');
    const [clip, at] = rest.split('@');
    const t = durationOf(clip) * Math.min(0.999, Math.max(0, Number(at ?? 0)));
    const b = await page.evaluate(([c, tt]) => window.r3d.measure('side', c, tt), [clip, [t]]);
    const w = Math.ceil((b.x1 - b.x0) * ppu) + 2 * m;
    const h = Math.ceil((b.y1 - b.y0) * ppu) + 2 * m;
    save(name, await strip('side', clip, [t], { x0: b.x0 - m / ppu, y0: b.y0 - m / ppu, ppu }, w, h), w, h, 1);
  }

  if (o.backRun) {
    const br = cycle(o.backRun);
    const b = await page.evaluate(([c, t]) => window.r3d.measure('back', c, t), [br.clip, br.times]);
    const cx = (b.x0 + b.x1) / 2;
    const box = { x0: cx - cellW / 2 / ppu, y0: b.y0 - m / ppu, ppu };
    save('back-run', await strip('back', br.clip, br.times, box, cellW, cellH), cellW, cellH, br.times.length);
  }

  writeFileSync(join(o.out, 'render3d.json'), JSON.stringify(meta, null, 2) + '\n');
} finally {
  await browser.close();
  server.close();
}
