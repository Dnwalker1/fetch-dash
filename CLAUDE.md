# Fetch Dash: notes for Claude Code

A pet runner game from Goodwookie Productions: the player's own pet is the hero, tied to the
Design Your Pet app and goodwookie.com. Phaser 3 + TypeScript + Vite for the game; an Expo
(React Native) app in `mobile/` wraps it for iPhone and Android. Don owns the design.

**This repo is public.** Private notes, Wix site code and art sources live in the private
`fetch-dash-notes` repo, cloned next to this one (`../fetch-dash-notes`). Read
`../fetch-dash-notes/notes/INDEX.md` and `../fetch-dash-notes/OPEN-ITEMS.md` before starting
work, and update the notes there at the end of each piece of work. Never copy anything from
that repo into this one.

## Commands
- `npm install`, then `npm run dev`: the game in the browser at http://localhost:5173
  (add `?debug=1` for the debug overlay).
- `npm run build`: type check and web build (`dist/`).
- `npm run build:app`: type check and the phone build (`dist-app/`, one classic script, because
  phones load the game from `file://`).
- `npm run test:wix`: tests for the Wix backend pieces in `wix-backend/`.
- `npm run smoke` (`tools/smoke.mjs`) plays every level, boss
  chase, bonus game and the tower for a few seconds in a headless browser and fails on any page
  error; `npm run smoke -- --quick` for a short run, `-- --3d` for only the 3D runs. Needs Playwright's Chromium. CI runs it on
  every pull request (`.github/workflows/smoke-test.yml`).
- `npm run check-events`: checks the seasonal event packs in `hosting/public/events/`.
- 3D test slice: with `npm run dev` running, open http://localhost:5173/3d.html
  (`?pet=<name>` for another model in `public/art/3d/`).
- Phone app, from `mobile/`: `npm run game` bundles the web game into `mobile/game/` (not
  committed), `npm start` runs it in Expo, `npm run typecheck`. See `mobile/README.md`.

## Where things are
- `src/main.ts` boots Phaser; `src/config.ts` holds the tuning (pet, speed, spawns,
  distractions, `CLIMB`, `TUNNEL`, `SWIM`, `HORIZON`, `BONUS`, `BOOST` and more).
- `src/levels.ts` levels and `WORLDS`; `src/bosses.ts`, `src/tower.ts`, `src/challenges.ts`,
  `src/missions.ts`, `src/daily.ts`, `src/awards.ts` game systems.
- `src/scenes/`: `GameScene.ts` (the run), `horizon.ts` (runs into the screen), `BonusScene.ts`,
  `TowerScene.ts`, `MiniScene.ts`, `SkyScene.ts`; `src/scenes/game/` holds the parts split out of
  `GameScene.ts` (boss chase, swim, tunnels, rides, powers, tutorial, endless, season and more).
- `3d.html` + `src/three3d/` the three.js 3D runner and its test page; `catMotion.ts` moves the cats, `coat.ts` paints a pet's coat onto its
  model, `src/art/coats3d.ts` picks the model and coat for a pet (a new model needs a `MODELS` line in `coat.ts`). Pet `.glb` models in
  `public/art/3d/` are gitignored: they come from photos and stay out of this public repo.
- `src/art/` art painted in code and the painted-art loaders; `public/art/` painted
  backgrounds and sprites; `src/ui/` cards and screens; `src/hero/` hero portraits;
  `src/mypet/` My Pet (the pet made from the player's photo); `src/wardrobe.ts`, `src/store.ts`,
  `src/ads.ts`, `src/analytics.ts`, `src/remote.ts`, `src/cloudSave.ts`.
- `mobile/` the Expo app (WebView around the game, ads, analytics, store, Play Games / Game
  Center); `.github/workflows/` the Android and iOS EAS build workflows (started by hand), the
  smoke test, and the `hosting/` deploy (runs when `hosting/` changes on `main`).
- `wix-backend/` the public, testable pieces of the goodwookie.com backend (the rest lives only
  on the Wix site). `hosting/` the Firebase Hosting site (`app-ads.txt`, seasonal event packs). `site/` the Fetch
  Dash web page kit. `tools/` art and pet-making scripts (`tools/mypet/`, `tools/wardrobe/`,
  `tools/render3d/` 3D model to sprite sheets, `play-games-pack.mjs`). `docs/` how each feature works.

## Standing rules (Don's)
- **No Expo (EAS) build without Don's OK for that build.** Batch changes; at most one build round
  a day. Merging a PR does not mean a build.
- **Ads:** tester builds use Google's TEST ads. Only real-ads (production profile) builds go to
  the stores, and those never go to testers.
- **Wix:** no live Wix changes without Don's sign-off; he pastes and publishes site code himself.
  Never rotate `DESIGN_APP_KEY` for Fetch Dash alone (other apps share it).
- **Secrets:** never commit keys, tokens, `.env.local` (or any `.env*`), or Firebase config files.
  No pet or customer photos, private notes or personal data in this repo.
- **Art:** pets and breeds are painted with OpenAI (keep a running spend tally in the notes repo);
  backgrounds, obstacles, bosses and other non-pet art go to Elon, Don's artist.
- **Git:** new work on a branch with a pull request; ask Don before merging to `main`.
- **Words:** never show "Frisbee" on screen; the game says Beach Disc Toss.
- Before building a list of fixes Don sends, reply with change / skip / size for each and wait
  for his pick.
