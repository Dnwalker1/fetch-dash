// Smoke test (review action 8, Dec 14 2026): plays every part of the game for
// a few seconds in a headless browser and fails on any page error.
//
//   npm run smoke                 every level, boss chase, bonus game, the tower and the cards
//   npm run smoke -- --quick      levels 1, 9, 21 and 31, one boss, one bonus game
//   npm run smoke -- --levels 3,7 only those levels
//
// It starts its own Vite dev server (the test hooks such as window.__game only
// exist in dev), so nothing else needs to be running. It needs Playwright and
// its Chromium: `npx playwright install chromium` once, or the CI workflow.
//
// What it checks, for each part: it starts with no page error, the game keeps
// drawing, and a level's pet actually runs (its distance goes up). The pet
// can't lose paws while it's tested (it would end the run early), and it jumps
// now and then. It is a crash check, not a balance check.

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const quick = args.includes('--quick');
const only = args.includes('--levels') ? args[args.indexOf('--levels') + 1].split(',').map(Number) : undefined;
const PORT = 5199;
const URL = `http://127.0.0.1:${PORT}/`;
const RUN_MS = Number(process.env.SMOKE_RUN_MS ?? 5000);

const failures = [];
const log = (...a) => console.log(...a);

function startServer() {
  const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32' });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Vite did not start in 60 s')), 60000);
    const onData = (d) => {
      if (String(d).includes(String(PORT))) {
        clearTimeout(timer);
        resolve(vite);
      }
    };
    vite.stdout.on('data', onData);
    vite.stderr.on('data', onData);
    vite.on('exit', (code) => reject(new Error(`Vite exited (${code})`)));
  });
}

function stopServer(vite) {
  try {
    if (process.platform === 'win32') vite.kill();
    else process.kill(-vite.pid);
  } catch {
    // already gone
  }
}

/** A grown-up player who has seen the tutorial, the title and the age screen. */
const SETUP = () => {
  localStorage.setItem('fetch-dash-age', '18+');
  localStorage.setItem('fetch-dash-age-asked', '1');
  localStorage.setItem('fetch-dash-tutorial-done', '1');
  localStorage.setItem('fetch-dash-backup-checked', '1');
  localStorage.setItem('fetch-dash-hero', JSON.stringify({ name: 'Smoke' }));
  localStorage.setItem('fetch-dash-sloth', '1');
};

async function page(browser, query = '') {
  const ctx = await browser.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true });
  await ctx.addInitScript(SETUP);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|net::ERR|favicon/i.test(m.text())) errors.push(m.text());
  });
  await p.goto(URL + query);
  await p.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await p.waitForTimeout(2500);
  return { p, ctx, errors };
}

async function check(name, fn) {
  const t0 = Date.now();
  try {
    const note = await fn();
    log(`  ok   ${name}${note ? `  (${note})` : ''}  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  } catch (e) {
    failures.push(`${name}: ${e.message}`);
    log(`  FAIL ${name}: ${e.message}`);
  }
}

/** Starts a run of the game scene with these data, plays it for a while and reports how far the pet ran. */
async function playRun(browser, data) {
  const { p, ctx, errors } = await page(browser);
  try {
    await p.evaluate((d) => window.__game.scene.getScene('game').scene.start('game', d), data);
    await p.waitForFunction(() => window.__game.scene.getScene('game')?.state === 'ready', null, { timeout: 30000 });
    await p.waitForTimeout(500);
    await p.evaluate(() => {
      const s = window.__game.scene.getScene('game');
      s.startRun();
    });
    const t0 = Date.now();
    let first;
    while (Date.now() - t0 < RUN_MS) {
      const st = await p.evaluate(() => {
        const s = window.__game.scene.getScene('game');
        s.paws = 3; // never loses: the run keeps going for the whole test
        return { d: s.distancePx, state: s.state, frame: s.game.loop.frame };
      });
      first ??= st;
      if (Math.random() < 0.3) await p.keyboard.press('Space');
      await p.waitForTimeout(250);
      if (st.state === 'over') break;
    }
    const end = await p.evaluate(() => {
      const s = window.__game.scene.getScene('game');
      return { d: s.distancePx, m: s.meters(), frame: s.game.loop.frame, state: s.state };
    });
    if (errors.length) throw new Error(errors.slice(0, 3).join(' | '));
    if (end.frame <= first.frame) throw new Error('the game stopped drawing');
    if (end.d <= first.d && end.state !== 'over') throw new Error('the pet did not move');
    return `ran ${end.m} m, ${end.state}`;
  } finally {
    await ctx.close();
  }
}

async function main() {
  const vite = await startServer();
  const browser = await chromium.launch();
  try {
    const { p, ctx } = await page(browser);
    const info = await p.evaluate(async () => {
      const L = await import('/src/levels.ts');
      const B = await import('/src/bosses.ts');
      return { levels: L.LEVELS.map((l) => ({ id: l.id, name: l.name })), bosses: B.BOSSES.map((b) => ({ id: b.id, after: b.after })), bonus: L.WORLDS.map((w) => w.bonus) };
    });
    await ctx.close();

    const levels = only ? info.levels.filter((l) => only.includes(l.id)) : quick ? info.levels.filter((l) => [1, 9, 21, 31].includes(l.id)) : info.levels;
    log(`Levels (${levels.length})`);
    for (const l of levels) await check(`Level ${l.id} ${l.name}`, () => playRun(browser, { level: l.id, auto: true }));

    if (!only) {
      const bosses = quick ? info.bosses.slice(0, 1) : info.bosses;
      log(`Boss chases (${bosses.length})`);
      for (const b of bosses) await check(`Boss ${b.id}`, () => playRun(browser, { level: b.after, boss: b.id, auto: true }));

      log('Daily Trail');
      await check('Daily Trail', () => playRun(browser, { level: 1, daily: true, auto: true }));

      log('Zoomies Run');
      await check('Zoomies Run (3 trails)', async () => {
        const { p: zp, ctx: zc, errors } = await page(browser);
        try {
          await zp.evaluate(() => window.__game.scene.getScene('game').scene.start('game', { endless: true, auto: true }));
          await zp.waitForFunction(() => window.__game.scene.getScene('game')?.state === 'ready', null, { timeout: 30000 });
          await zp.evaluate(() => window.__game.scene.getScene('game').startRun());
          // run a little of each trail, then skip to its end: the next trail has to start by itself
          for (let leg = 0; leg < 3; leg++) {
            await zp.waitForTimeout(1500);
            await zp.evaluate(() => {
              const s = window.__game.scene.getScene('game');
              s.paws = 3;
              s.distancePx = s.goalPx() - 20;
            });
            await zp.waitForFunction((n) => { const s = window.__game.scene.getScene('game'); return s.endless?.leg === n && s.state === 'playing'; }, leg + 1, { timeout: 30000 });
          }
          const m = await zp.evaluate(() => {
            const s = window.__game.scene.getScene('game');
            const meters = s.endlessMeters();
            s.endRun('Bonk!');
            return meters;
          });
          await zp.waitForSelector('#ui .endlessend', { timeout: 10000 });
          if (errors.length) throw new Error(errors.slice(0, 3).join(' | '));
          return `ran ${m} m over 4 trails, end card shown`;
        } finally {
          await zc.close();
        }
      });

      log('Friend race');
      await check('Race a friend\'s ghost (level 1)', async () => {
        const { p: rp, ctx: rc, errors } = await page(browser);
        try {
          // a friend's 40-second run, as the link would bring it
          const code = await rp.evaluate(async () => {
            const R = await import('/src/race.ts');
            return R.encodeRace({ level: 1, ms: 40000, splits: [28, 57, 85, 113, 142, 170, 198, 227], name: 'Smoke Friend', cat: false });
          });
          await rp.evaluate((c) => window.__game.scene.getScene('game').scene.start('game', { race: c, auto: true }), code);
          await rp.waitForFunction(() => window.__game.scene.getScene('game')?.state === 'ready', null, { timeout: 30000 });
          await rp.evaluate(() => window.__game.scene.getScene('game').startRun());
          let seen = false;
          for (let i = 0; i < 24 && !seen; i++) {
            seen = await rp.evaluate(() => { const s = window.__game.scene.getScene('game'); s.paws = 3; return !!s.ghost?.sprite.visible; });
            await rp.waitForTimeout(250);
          }
          if (errors.length) throw new Error(errors.slice(0, 3).join(' | '));
          if (!seen) throw new Error("the friend's ghost never showed");
          return "friend's ghost runs beside the pet";
        } finally {
          await rc.close();
        }
      });

      log('3D');
      await check('3D card buttons work by touch (Bandit)', async () => {
        // (without the 3D models, as in CI, the card says 3D didn't load: its OK button is tapped instead of Run)
        const b3 = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
        try {
          const { p: tp } = await page(b3, '?3d=1');
          await tp.evaluate(() => window.__game.scene.getScene('game').scene.start('game', { level: 5, boss: 'bandit', auto: true, three: true }));
          await tp.waitForSelector('#fd3d button.go', { timeout: 60000 });
          await tp.tap('#fd3d button.go');
          await tp.waitForFunction(() => !document.querySelector('#fd3d .card3'), null, { timeout: 5000 }).catch(() => {
            throw new Error('the button did nothing when tapped');
          });
        } finally {
          await b3.close();
        }
      });

      log('Seasonal event');
      await check('Spring Fling pack (level 1)', async () => {
        // the pack from hosting/ as the phone app would hand it over, on a day of the event
        const pack = JSON.parse(readFileSync(new globalThis.URL('../hosting/public/events/spring-2027/event.json', import.meta.url), 'utf8'));
        const ctx = await browser.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true });
        await ctx.addInitScript(SETUP);
        await ctx.addInitScript((pk) => { window.__fdEvent = { pack: pk, base: '/hosting/public/events/spring-2027/' }; }, pack);
        const ep = await ctx.newPage();
        const errors = [];
        ep.on('pageerror', (e) => errors.push(e.message));
        try {
          await ep.goto(`${URL}?eventDate=${pack.start}`);
          await ep.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
          await ep.waitForTimeout(2500);
          await ep.evaluate(() => window.__game.scene.getScene('game').scene.start('game', { level: 1, auto: true }));
          await ep.waitForFunction(() => window.__game.scene.getScene('game')?.state === 'ready', null, { timeout: 30000 });
          const ev = await ep.evaluate(() => {
            const s = window.__game.scene.getScene('game');
            s.startRun();
            return { key: s.evKey, total: s.evTotal };
          });
          if (!ev.key || !ev.total) throw new Error('the event item did not load');
          // (the first blossoms come within the first 100 m or so)
          let left = ev.total;
          for (let i = 0; i < 60 && left >= ev.total; i++) {
            left = await ep.evaluate(() => { const s = window.__game.scene.getScene('game'); s.paws = 3; return s.evLeft; });
            if (i % 3 === 0) await ep.keyboard.press('Space');
            await ep.waitForTimeout(250);
          }
          if (errors.length) throw new Error(errors.slice(0, 3).join(' | '));
          if (left >= ev.total) throw new Error('no event items were placed on the trail');
          return `first blossom placed, ${ev.total} this run`;
        } finally {
          await ctx.close();
        }
      });

      const bonus = quick ? info.bonus.slice(0, 1) : info.bonus;
      log(`Bonus games (${bonus.length})`);
      for (const kind of bonus)
        await check(`Bonus ${kind}`, async () => {
          const { p: bp, ctx: bc, errors } = await page(browser, `?bonus=${kind}`);
          try {
            const f0 = await bp.evaluate(() => window.__game.loop.frame);
            await bp.mouse.click(450, 300);
            await bp.waitForTimeout(3000);
            const f1 = await bp.evaluate(() => window.__game.loop.frame);
            if (errors.length) throw new Error(errors.slice(0, 3).join(' | '));
            if (f1 <= f0) throw new Error('the game stopped drawing');
          } finally {
            await bc.close();
          }
        });

      log('Boss Tower');
      await check('Boss Tower', async () => {
        const { p: tp, ctx: tc, errors } = await page(browser, '?tower');
        try {
          await tp.keyboard.press('Space');
          await tp.waitForTimeout(3000);
          if (errors.length) throw new Error(errors.slice(0, 3).join(' | '));
        } finally {
          await tc.close();
        }
      });

      log('Cards');
      await check('Home, map, wardrobe, treats, missions, awards, merch, settings, end card', async () => {
        const { p: cp, ctx: cc, errors } = await page(browser);
        try {
          await cp.evaluate(async () => {
            const C = await import('/src/ui/cards.ts');
            const s = window.__game.scene.getScene('game');
            const host = s.cardHost();
            const wait = () => new Promise((r) => setTimeout(r, 400));
            C.openHome(host);
            await wait();
            for (const to of ['map', 'wardrobe', 'treats', 'missions', 'awards', 'merch', 'pet']) {
              C.openHome(host);
              await wait();
              document.querySelector(`#ui [data-open="${to}"]`)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
              await wait();
            }
            C.openHome(host);
            await wait();
            document.querySelector('#ui .settings')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            await wait();
            C.openEnd(host, { level: 1, won: true, reason: 'finish', score: 1000, best: 1000, newBest: true, meters: 600, treats: 20, treatsTotal: 30, goals: { finish: true, treats: true, clean: true }, stars: 3, bestStars: 3 });
            await wait();
          });
          await cp.waitForTimeout(1000);
          if (errors.length) throw new Error(errors.slice(0, 3).join(' | '));
        } finally {
          await cc.close();
        }
      });
    }
  } finally {
    await browser.close();
    stopServer(vite);
  }
  if (failures.length) {
    log(`\n${failures.length} failed:`);
    for (const f of failures) log(`  - ${f}`);
    process.exit(1);
  }
  log('\nAll smoke checks passed.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
