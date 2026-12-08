// node tools/mypet/webtest/run.mjs <look> <dir>   (vite dev server on :5173)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFileSync, writeFileSync } from 'node:fs';
const [look = 'lab/yellow', dir = `dry-${look.replace(/\//g, '_')}`, throttle = '1'] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage();
p.on('console', (m) => m.type() === 'error' && console.log('console:', m.text()));
if (throttle !== '1') { const c = await p.context().newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: Number(throttle) }); }
await p.goto(`http://localhost:5173/tools/mypet/webtest/clean-test.html?look=${encodeURIComponent(look)}&dir=${dir}`);
await p.waitForFunction(() => window.result, null, { timeout: 600000 });
const r = await p.evaluate(() => window.result);
await b.close();
if (r.error) { console.log(r.error); process.exit(1); }
const py = JSON.parse(readFileSync(new URL(`../out/${dir}/report.json`, import.meta.url)));
const rig = JSON.parse(readFileSync(new URL('../rig.json', import.meta.url))).looks.map((l) => l.id);
console.log('look ids match rig.json:', JSON.stringify(rig) === JSON.stringify(r.ids), rig.length, r.ids.length);
console.log('ms', r.ms);
let worst = {};
for (const [k, m] of Object.entries(r.cells)) {
  const pm = py.cells[k];
  for (const f of ['fit', 'holes', 'spill', 'scale', 'drift']) worst[f] = Math.max(worst[f] ?? 0, Math.abs(m[f] - pm[f]));
}
console.log('max |TS - Python| per measure:', worst);
console.log('TS fails:', Object.entries(r.cells).filter(([, m]) => m.fails.length).map(([k, m]) => k + ':' + m.fails));
for (const [pose, url] of Object.entries(r.strips)) writeFileSync(new URL(`../out/${dir}/ts-${pose}.png`, import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
