// Makes the Play Console achievement import (a zip) and the achievement and
// leaderboard icons, straight from src/awards.ts, so the console always
// matches the game. See docs/play-games.md.
//
//   node tools/play-games-pack.mjs [out-dir]     (default: play-games-pack/)
//
// Needs Playwright with Chromium (it draws the 512 x 512 icons in a browser)
// and the `zip` command. Starts its own Vite dev server.
//
// Out:
//   achievements-import.zip  Play Console > Play Games Services > Achievements > Import
//   icons/<key>.png          the same icons, for App Store Connect (Game Center)
//   leaderboards/<key>.png   leaderboard icons (Play Console and App Store Connect)
//   list.csv                 every achievement and leaderboard with both IDs, for typing in

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

// (require, so a Playwright installed globally is found through NODE_PATH)
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.resolve(process.argv[2] ?? path.join(root, 'play-games-pack'));
const zipDir = path.join(out, 'zip');
fs.rmSync(out, { recursive: true, force: true });
for (const d of [zipDir, path.join(out, 'icons'), path.join(out, 'leaderboards')]) fs.mkdirSync(d, { recursive: true });

/** Game art for an achievement (in public/art), else its emoji is drawn. */
const ART = {
  first_fetch: 'props/ball.webp',
  treat_collector: 'props/bone.webp',
  treat_hoarder: 'props/bone.webp',
  bandit_busted: 'boss/bandit-dizzy.webp',
  goose_chase: 'boss/honk-dizzy.webp',
  mountain_king: 'boss/billy-dizzy.webp',
  vroom_vanquished: 'boss/vroom-dizzy.webp',
  squirrel_brain: 'critters/squirrel.webp',
  over_the_moon: 'props/moon-ball.webp',
  power_pup: 'props/rocket-pack.webp',
  top_of_the_tower: 'tower/tower-ball.webp',
};
const BOARD_ART = { treats_caught: 'props/bone.webp', zoomies_run: 'props/pw-zoomies.webp' };
const BOARD_EMOJI = { trail_score: '🏁', most_stars: '⭐', daily_trail: '🌅', tower_time: '⏱️' };

/** Background color by kind of achievement. */
function tint(a) {
  if (a.hidden) return '#6a3d8f';
  if (/busted|chase|king|vanquished/.test(a.key)) return '#a85433';
  if (a.key === 'top_of_the_tower') return '#7a5a12';
  if (/moon|space/.test(a.key)) return '#24346a';
  if (a.steps > 1) return '#c79a3e';
  return '#3c7a3e';
}

const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 600, height: 600 } });
  await page.goto(url);
  const { awards, boards } = await page.evaluate(async () => {
    const m = await import('/src/awards.ts');
    const strip = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v !== 'function'));
    return { awards: m.AWARDS.map(strip), boards: m.BOARDS.map(strip) };
  });

  const draw = async (file, { art, emoji, color, many }) => {
    const img = art ? `<img src="${url}art/${art}" style="width:64%;height:64%;object-fit:contain;filter:drop-shadow(0 14px 18px rgba(0,0,0,.35))">` : '';
    const imgs = many ? `<div style="position:relative;width:70%;height:70%;display:grid;place-items:center">${[[-60, 30, -18], [60, 30, 14], [0, -40, 0]].map(([x, y, r]) => `<img src="${url}art/${art}" style="position:absolute;width:62%;transform:translate(${x}px,${y}px) rotate(${r}deg);filter:drop-shadow(0 10px 14px rgba(0,0,0,.35))">`).join('')}</div>` : img;
    await page.setContent(`<html><body style="margin:0">
      <div id="b" style="width:512px;height:512px;display:grid;place-items:center;
        background:radial-gradient(circle at 50% 42%, #fffaf0 0 34%, ${color} 72%);">
        ${art ? imgs : `<span style="font:280px/1 'Noto Color Emoji';filter:drop-shadow(0 14px 18px rgba(0,0,0,.3))">${emoji}</span>`}
      </div></body></html>`);
    await page.waitForLoadState('networkidle');
    await page.locator('#b').screenshot({ path: file });
  };

  for (const a of awards) {
    await draw(path.join(out, 'icons', `${a.key}.png`), { art: ART[a.key], emoji: a.icon, color: tint(a), many: a.key === 'treat_hoarder' });
    fs.copyFileSync(path.join(out, 'icons', `${a.key}.png`), path.join(zipDir, `${a.key}.png`));
  }
  for (const b of boards) await draw(path.join(out, 'leaderboards', `${b.key}.png`), { art: BOARD_ART[b.key], emoji: BOARD_EMOJI[b.key], color: '#16202a' });

  // Play Console's import: no header rows, no commas in names or descriptions
  for (const a of awards) if (/,/.test(a.name + a.desc)) throw new Error(`Comma in ${a.key}`);
  const meta = awards.map((a, i) => [a.name, a.desc, a.steps > 1 ? 'True' : 'False', a.steps > 1 ? a.steps : '', a.hidden ? 'Hidden' : 'Revealed', a.points, i + 1].join(','));
  fs.writeFileSync(path.join(zipDir, 'AchievementsMetadata.csv'), meta.join('\n') + '\n');
  fs.writeFileSync(path.join(zipDir, 'AchievementsIconsMappings.csv'), awards.map((a) => `${a.name},${a.key}.png`).join('\n') + '\n');
  execFileSync('zip', ['-j', '-q', path.join(out, 'achievements-import.zip'), ...fs.readdirSync(zipDir).map((f) => path.join(zipDir, f))]);
  fs.rmSync(zipDir, { recursive: true });

  const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const rows = [
    ['Type', 'Name', 'Description', 'Steps', 'Shown', 'Points', 'Play Games resource name', 'Game Center ID'].map(q).join(','),
    ...awards.map((a) => ['Achievement', a.name, a.desc, a.steps, a.hidden ? 'Hidden' : 'Revealed', a.points, `achievement_${a.key}`, `fetchdash.${a.key}`].map(q).join(',')),
    ...boards.map((b) => ['Leaderboard', b.name, b.desc, '', '', '', `leaderboard_${b.key}`, `fetchdash.${b.key}`].map(q).join(',')),
  ];
  fs.writeFileSync(path.join(out, 'list.csv'), rows.join('\n') + '\n');
  const points = awards.reduce((s, a) => s + a.points, 0);
  console.log(`${awards.length} achievements (${points} points), ${boards.length} leaderboards -> ${out}`);
} finally {
  await browser.close();
  await server.close();
}
