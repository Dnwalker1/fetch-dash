# Fetch Dash

One-tap runner where the player's own pet is the hero, made by Goodwookie Productions and tied to the Design Your Pet merch shop (goodwookie.com). Live on Google Play and the App Store (bundle `com.goodwookie.fetchdash`).

**This repo is PUBLIC.** Private notes, open items, Wix site code and art sources live in the private sibling repo `Dnwalker1/fetch-dash-notes`. On Don's laptop it sits next to this one at `../fetch-dash-notes`. If it's there, read `../fetch-dash-notes/notes/INDEX.md` and `../fetch-dash-notes/OPEN-ITEMS.md` before starting, and update the relevant note there when a task is done. Never copy anything from it into this repo.

## Commands
- `npm install`, then `npm run dev`: web game at http://localhost:5173 (dev-only `window.__game` for headless tests).
- `npm run build`: type check + web build (`dist/`).
- `npm run build:app`: the build the phone app bundles (`dist-app/`).
- `npm run test:wix`: Node tests for the game's Wix backend modules (fake Wix in `wix-backend/test/fakes`).
- Smoke test (once on main): `npm run smoke` (`--quick`, `--levels 3,7`); runs on every PR.
- Phone app: `mobile/` (Expo SDK 58, react-native-webview loading the packed game). Builds run on EAS through the GitHub Actions workflows "Android test build" and "iOS TestFlight build".
- Useful URL flags in dev: `?debug=1`, `?bonus=<kind>`, `?tower`, `?mypet=stand`, `?w=960`, `?rs=1|2`, `?eventDate=YYYY-MM-DD`.

## Code map
- Phaser 3 + strict TypeScript + Vite. Tuning lives in `src/config.ts`; levels/worlds in `src/levels.ts`; bosses in `src/bosses.ts`.
- Scenes: `src/scenes/` (GameScene + `game/` method modules, horizon.ts, BonusScene, MiniScene, SkyScene, TowerScene).
- Cards/UI (DOM): `src/ui/` (cards.ts is the home, pet maker, end cards).
- Pets: `src/art/` (breeds.ts, petLook.ts, rider.ts for the sloth), art in `public/art/`. Painting tools in `tools/mypet/`, `tools/wardrobe/`.
- Docs: `docs/` (painting list, worlds, analytics events, Remote Config keys, store + coupon, data retention).

## Rules
- Never start an EAS build (Android APK/.aab or iOS) without Don's explicit OK for that build. Batch changes; at most one build round a day. Merging does not imply a build.
- Store submissions must be real-ads builds (production profile, `real_ads` tick). Tester builds use test ads and must never be submitted.
- Work on a branch and open a PR; ask Don before merging to main.
- Never commit keys, tokens, `.env.local`, Firebase config files (`google-services.json`, `GoogleService-Info.plist`), Wix site code beyond `wix-backend/`, or pet/customer photos. Never type the real Design Your Pet app key; it lives in `.env.local` and EAS env vars. Never rotate DESIGN_APP_KEY for Fetch Dash alone (shared with other Goodwookie apps).
- No live Wix (goodwookie.com) changes without Don's sign-off; Don pastes and publishes Wix code himself.
- Kids' photos and art must be deleted permanently, never moved to Wix trash.
- Pet/breed art is painted with OpenAI (report the spend); backgrounds, obstacles, bosses and other non-pet art go to Elon, Don's artist.
- Run new art through `tools/shrink-art.py` before committing; list new paintings in `docs/painting-list.md`.
- Anything placed against the right edge uses `GAME_WIDTH` (960-1280), not 960.
- Never show "Frisbee" to players (the bonus is Beach Disc Toss). Never print brand/character names on merch.
- Any new pause path must resume Phaser's global animations. Achievement/leaderboard keys never change once published.
- Playtest feedback from Don: reply with a prioritized list (change/skip/size) before building, unless he says go.
