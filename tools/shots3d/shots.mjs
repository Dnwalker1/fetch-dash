// Screenshots of the 3D levels (src/three3d/), for checking how they look.
// Start the dev server first (npm run dev), then: node tools/shots3d/shots.mjs [outDir] [art,view ...]
// e.g. node tools/shots3d/shots.mjs /tmp/shots 24,behind 4,behind 2,side
// Each run is given endless paws (bumps still stumble) and photographed after 3 s and 7 s.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

// (playwright from the project, or the one installed for the whole machine: NODE_PATH)
const { chromium } = createRequire(import.meta.url)('playwright');

const out = process.argv[2] || '/tmp/shots3d';
const runs = (process.argv.slice(3).length ? process.argv.slice(3) : ['1,side', '24,behind', '13,behind', '2,side', '4,behind']).map((s) => s.split(','));
const base = process.env.URL || 'http://localhost:5173';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.goto(`${base}/3d.html`);
await page.waitForSelector('button[data-v]', { timeout: 60000 });
for (const [art, view] of runs) {
  await page.click(`button[data-a="${art}"][data-v="${view}"]`);
  await page.waitForFunction(() => window.__fd3d?.playing, null, { timeout: 60000 });
  await page.evaluate(() => { const k = setInterval(() => { if (!window.__fd3d.playing) clearInterval(k); window.__fd3d.paws = 3; }, 100); });
  // DIST=<m>: start the run that far down the trail (to see the hills)
  if (process.env.DIST) await page.evaluate((d) => { window.__fd3d.dist = d; window.__fd3d.run = d; }, Number(process.env.DIST));
  for (const t of [3, 7]) {
    await page.waitForTimeout(t === 3 ? 3000 : 4000);
    await page.screenshot({ path: `${out}/l${art}-${view}-${t}s.png` });
  }
  await page.click('.quit');
  await page.waitForSelector('button.go', { timeout: 10000 });
  await page.click('button.go');
  await page.waitForSelector('button[data-v]');
}
await browser.close();
console.log('saved to', out);
