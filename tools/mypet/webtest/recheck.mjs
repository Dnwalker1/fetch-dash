// Free re-check of live test results (no OpenAI calls). `npm run dev` running.
//   [MYPET_URL=http://localhost:5174] node tools/mypet/webtest/recheck.mjs <live out folder> [photo folder]
// For each pet folder with result.json + painted-side.png: writes contact.png
// and measures.json next to them, and prints a summary.
import { createRequire } from 'node:module';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [outDir, photos] = process.argv.slice(2);
const data = (f, mime = 'image/png') => (existsSync(f) ? `data:${mime};base64,${readFileSync(f).toString('base64')}` : null);
let browser;
for (const channel of ['msedge', 'chrome', undefined]) {
  try { browser = await chromium.launch(channel ? { channel } : {}); break; } catch (e) { /* next */ }
}
const page = await browser.newPage();
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text()));
await page.goto(`${process.env.MYPET_URL ?? 'http://localhost:5173'}/tools/mypet/webtest/recheck.html`);
await page.waitForFunction(() => window.recheck, null, { timeout: 60000 });
const all = [];
for (const d of readdirSync(outDir).sort()) {
  const dir = join(outDir, d);
  if (!existsSync(join(dir, 'result.json')) || !existsSync(join(dir, 'painted-side.png'))) continue;
  const res = JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8'));
  let photo = null;
  if (photos) for (const sub of ['', 'done']) for (const ext of ['.jpg', '.jpeg', '.png', '.webp']) photo ??= data(join(photos, sub, d + ext), 'image/jpeg');
  const r = await page.evaluate((a) => window.recheck(...a), [res.look, data(join(dir, 'painted-side.png')), data(join(dir, 'painted-back.png')), photo, data(join(dir, 'card.png'))]);
  if (r.error) { console.log(d, r.error); continue; }
  writeFileSync(join(dir, 'contact.png'), Buffer.from(r.contact.split(',')[1], 'base64'));
  writeFileSync(join(dir, 'measures.json'), JSON.stringify(r.measures, null, 1));
  const worst = (k) => Math.max(...Object.values(r.measures).map((m) => m[k] ?? 0));
  const line = { pet: d, look: res.look, sideFailed: r.sideFailed, backFailed: `${r.backFailed}/${r.backCells}`, worstHoles: worst('holes'), worstSpill: worst('spill'), minFit: Math.min(...Object.values(r.measures).map((m) => m.fit)) };
  all.push(line);
  console.log(JSON.stringify(line));
}
writeFileSync(join(outDir, 'recheck.json'), JSON.stringify(all, null, 1));
await browser.close();
