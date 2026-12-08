// My Pet live test (PAID, about 12-15 cents a pet). Needs `npm run dev`
// running with live settings in .env.local, and playwright in reach
// (npm i --no-save playwright). Uses the computer's Edge or Chrome.
//
//   [MYPET_URL=http://localhost:5174] node tools/mypet/webtest/live.mjs <photo folder> <output folder> [max pets] [match-only]
//
// One fresh browser profile per photo (a new "phone"), age set to 18+.
// Photos and results stay in the folders you give: never commit them.
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, extname, basename } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [photos, outDir, max = '10', mode = 'paint'] = process.argv.slice(2);
if (!photos || !outDir) { console.log('usage: live.mjs <photos> <out> [max] [match-only]'); process.exit(1); }
const files = readdirSync(photos).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort().slice(0, Number(max));
mkdirSync(outDir, { recursive: true });
let browser;
for (const channel of ['msedge', 'chrome', undefined]) {
  try { browser = await chromium.launch(channel ? { channel } : {}); console.log('browser:', channel ?? 'playwright chromium'); break; } catch (e) { /* next */ }
}
if (!browser) { console.log('no browser found'); process.exit(1); }
const summary = [];
for (const f of files) {
  const name = basename(f, extname(f)).replace(/[^A-Za-z0-9 ]/g, ' ').trim().slice(0, 18) || 'Pet';
  const dir = join(outDir, basename(f, extname(f)));
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => localStorage.setItem('fetch-dash-age', '18+'));
  const page = await ctx.newPage();
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && console.log(`  [${name}] ${m.type()}: ${m.text()}`));
  await page.goto(`${process.env.MYPET_URL ?? 'http://localhost:5173'}/tools/mypet/webtest/live-test.html`);
  await page.waitForFunction(() => window.runPet, null, { timeout: 60000 });
  const mime = /png$/i.test(f) ? 'image/png' : /webp$/i.test(f) ? 'image/webp' : 'image/jpeg';
  const photo = `data:${mime};base64,${readFileSync(join(photos, f)).toString('base64')}`;
  console.log(`${f}: running…`);
  const r = await page.evaluate(([p, n, paint]) => window.runPet(p, n, paint), [photo, name, mode !== 'match-only']);
  const save = (k, url) => writeFileSync(join(dir, `${k}.png`), Buffer.from(url.split(',')[1], 'base64'));
  for (const [k, u] of Object.entries(r.sheets ?? {})) save(`painted-${k}`, u);
  for (const [k, u] of Object.entries(r.strips ?? {})) save(`strip-${k}`, u);
  if (r.card) save('card', r.card);
  const brief = { photo: f, error: r.error, look: r.look, match: r.match, meta: r.meta, before: r.before, after: r.after, ms: r.ms };
  writeFileSync(join(dir, 'result.json'), JSON.stringify(brief, null, 2));
  summary.push({ photo: f, error: r.error, look: r.look, species: r.match?.species, confidence: r.match?.confidence, stockBack: r.meta?.stockBack, failedCells: r.meta ? Object.keys(r.meta.fails ?? {}).length : undefined, seconds: Math.round((r.ms?.total ?? 0) / 1000) });
  console.log(JSON.stringify(summary.at(-1)));
  await ctx.close();
}
await browser.close();
writeFileSync(join(outDir, 'summary.json'), JSON.stringify(summary, null, 2));
console.log('done:', summary.length, 'photos');
