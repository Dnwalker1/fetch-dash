# Fetch Dash

A pet runner game from Goodwookie Productions, where the hero is the player's own dog or cat. It ties into the Design Your Pet app and goodwookie.com.

Your pet runs on its own. You keep it out of trouble, catch the treats, and fetch the ball at the end of the trail.

## Your pet is the hero

1. **Play first.** A new player goes from the title (and the one-time age question) straight to level 1 with Chewy, the Goodwookie golden retriever, and a short tutorial.
2. **Make this YOUR pet.** Until they make their own, the end cards offer the pet maker: dog or cat, breed body (42 of them), coat, markings, name and the Wardrobe. Grown-ups can add a photo: the game matches the body and coat, and Design Your Pet paints a hero portrait (3 free per pet, 9 in all) or the player's own pet for the run (My Pet).
3. **The sloth.** The Goodwookie sloth rides along on the pet's back (the "Bring the sloth along" box). He's on by default for Chewy.
4. **Share and shop.** End cards share a tall picture (9:16, for stories) through the phone's share sheet, and link to the Design Your Pet shop to put the pet on a shirt, sticker or poster.

## Worlds and levels

35 levels in 7 worlds of 5. At the end of each world's last level its boss steals the ball; beat the boss in a chase to open the next world and play the world's bonus game as the reward. Beat all 7 and the Boss Tower opens. Levels, worlds and their order are in `src/levels.ts` (see `docs/worlds.md`); bosses in `src/bosses.ts`; the tower in `src/tower.ts` and `src/scenes/TowerScene.ts`.

| World | Levels | Boss | Bonus game |
| --- | --- | --- | --- |
| 🏡 Hometown | 1 Park Trail · 2 Dog Show Agility · 3 Open Meadow · 4 Hilltop Trail · 5 Main Street | Bandit the Raccoon | Backyard Toss |
| 🌊 Seaside | 6 Sunset Beach · 7 Lake Crossing · 8 Fireworks Pier · 9 Coral Reef · 10 Rainy Riverside | Ollie the River Otter | Beach Disc Toss |
| 🌿 Wild Trails | 11 Desert Canyon · 12 Jungle Falls · 13 Rainforest Zip-line · 14 Thunderstorm Trail · 15 Blossom Garden | Big Honk the Goose | Treat Rain |
| 🌻 Farm and Mountains | 16 Sunflower Road · 17 Sunny Farm · 18 Autumn Orchard · 19 Pumpkin Patch Night · 20 Mountain Switchbacks | Billy the Mountain Goat | Firefly Catch |
| ❄️ Winter Nights | 21 Burrow Run · 22 Snowy Night · 23 Ski Slope · 24 Frozen Pond · 25 Night Woods | Hoot the Night Owl | Snow Dig |
| 🏙️ Big City | 26 Print Shop · 27 Mine Cart Caverns · 28 City Rooftops · 29 Carnival Midway · 30 Canyon Highway | Vroom-9000 | Flirt Pole (Feather Wand for cats) |
| 🚀 Outer Space | 31 Mars Dash · 32 Moon Run · 33 Ring Planet · 34 Comet Run · 35 Asteroid Belt | Zorp's Space Saucer | Space Fetch |
| 🏰 The Boss Tower | One climb past all 7 bosses, then Start over (Lap 2) | All of them | |

Each world mixes the ways of playing: the side-on trail, runs into the screen (swipe between three lanes), swimming and diving, climbing ledges, dig spots and tunnels, rides (mine cart, zip-line, window washer's lift, roller coaster, hay ride), low gravity, dark levels lit by the pet's little light, ice, and rocket-pack flights. Levels get longer and faster as you go (600 m to 2,250 m).

## How to play

| Action | Phone | Keyboard |
| --- | --- | --- |
| Jump (hold for higher) | Tap | Space |
| Slide (and fast-fall in the air) | Swipe down | Down arrow |
| Keep your pet on task (call it back) | Swipe up | Up arrow |
| Change lanes on a run into the screen | Swipe left or right | Left and right arrows |
| Stop (and go again when you let go) | Hold a finger down | Hold the left arrow |
| Pause | Pause button | P or Esc |

- **Three paws per run.** The first two bumps make the pet stumble; the third ends the run, unless the player takes **Save me** (a video or 200 treats).
- **Stars.** Catch the ball, grab most of the treats, and finish with no bumps.
- **Distractions.** Squirrels, birds, cats, bunnies and the rest, picked for dogs or cats. Swipe up during the warning for a focus bonus; wait and the pet runs off after them.
- **Treats** go in the treat jar, for the Wardrobe (hats, bandanas in special colors, a seasonal hat each month), Save me, and a $3 coupon at the Design Your Pet shop (3,000 treats).
- **Extras on the trail:** power bonuses, the F-E-T-C-H letters and sniff spots, springboards to a secret sky level, neighbors holding out treats, mini-challenges, and a treat streak.
- **Ghost run.** A see-through copy of the pet runs at the pace of your best time on the level.
- **Daily Trail.** A short run on a level you've already won, with a power to start and a streak reward. It opens after level 3.
- **Zoomies Run.** An endless run from trail to trail (the trails you've opened, in an order set by the date), a little faster on each trail, until the paws run out. Meters are the score, with its own leaderboard. It opens after level 5 (`src/endless.ts`, `src/scenes/game/endless.ts`).
- **Merch funnel.** Shop links say where in the game they were tapped; boss wins, the tower and a 7-day streak show the shirt; players under 18 get "Show a grown-up" with a QR code (`src/ui/merch.ts`).
- **Missions.** 3 daily and 3 weekly, paid in treats.
- **Friend races.** After a win, "Challenge a friend" sends a link (apps.goodwookie.com/race/#code) with the level, the time, the pace and the pet's name (no name for under-13s). The friend's game runs a pink ghost at that pace. No server: the race lives in the link (`src/race.ts`, the Races card in `src/ui/cards.ts`, the page in `hosting/public/race/`, the app's `fetchdash://` link in `mobile/App.tsx`).
- **Seasonal events.** For a few weeks an event item (Spring Fling: blossoms) turns up in place of some treats on every trail, with a reward track, a mission a day and a trophy. Events are downloaded packs of pictures and settings, never code, so a new one needs no store update. Rewards are earned only. See [docs/events.md](docs/events.md).
- **Awards.** 26 achievements and 5 leaderboards (Google Play Games and Game Center).

## Bonus games

Each world has one: Backyard Toss, Beach Disc Toss, Treat Rain, Firefly Catch, Snow Dig, Flirt Pole (Feather Wand for cats) and Space Fetch. You can't lose; the treats go in the jar. Open one straight away with `?bonus=toss` (or `frisbee`, `rain`, `firefly`, `snowdig`, `flirt`, `spacefetch`) on the address. Code: `src/scenes/BonusScene.ts` (the throwing games) and `src/scenes/MiniScene.ts` (the side-on four). The code id for Beach Disc Toss stays `frisbee`, but players only ever see "disc" (Frisbee is a Wham-O trademark).

## The phone app

The iPhone and Android app lives in [mobile/](mobile/README.md): an Expo app that ships this game in a WebView and builds with EAS. The app adds ads (AdMob, with a one-time Remove ads), treat packs and bundles (RevenueCat), the share sheet, store ratings, opt-in reminders, Firebase Analytics, Crashlytics and Remote Config (`docs/remote-config.md`), and Play Games / Game Center. Cloud save keeps progress and treats on goodwookie.com, so a reinstall or a new phone loses nothing.

Settings has **Bigger text** (cards and the words in a run about 20% larger) and **Less motion** (no screen shake or flashes, less confetti, still card decorations; on by default when the phone asks for reduced motion), in `src/access.ts`.

Players under 13, and players who haven't said their age, get child-safe ads; a grown-up check stands before purchases and outside links. Photos and portraits are for players 18 and over. See `docs/data-retention.md`.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev
```

Then open the address it prints, usually http://localhost:5173. To try it on your phone, run `npm run dev -- --host` and open the "Network" address on a phone that is on the same Wi-Fi.

`npm run build` checks the code and makes a web-ready copy of the game in `dist/`.

### Smoke test

`npm run smoke` plays every level, boss chase, bonus game, the Daily Trail, a Zoomies Run over 4 trails, the Boss Tower and the main cards for a few seconds each in a headless browser, and fails on any error. `npm run smoke -- --quick` does a few of each; `npm run smoke -- --levels 3,7` only those levels. It starts its own dev server. It needs Playwright's Chromium once: `npx playwright install chromium`. The "Smoke test" GitHub workflow runs it on every pull request.

Useful addresses while developing: `?bonus=toss` opens a bonus game, `?tower` the Boss Tower, `?debug=1` shows frames per second and the speed, `?eventDate=2027-03-20` pretends it's that day for seasonal events.

## Tech

[Phaser 3](https://phaser.io) with TypeScript, built with [Vite](https://vite.dev), wrapped in an Expo app for iOS and Android.

The run itself is `src/scenes/GameScene.ts`. Each way of playing has its own file in `src/scenes/game/` (swimming, tunnels, rides and springboards, the rocket pack, boss chases, power bonuses, secrets, the tutorial, the ghost run, and the level extras); their methods are added to GameScene, so they can use all of it. Shared types and tuning numbers are in `src/scenes/game/shared.ts`, and the numbers that control how the game feels are in `src/config.ts`. Runs into the screen are `src/scenes/horizon.ts`. The cards (home, pet maker, end cards, Wardrobe, shop) are HTML over the game: `src/ui/cards.ts`.

## Art specs

Every obstacle and gopher-hole picture, with its size, placement and hit box, is listed in [docs/art-specs.md](docs/art-specs.md), so painted replacements drop in without code changes.

## 3D test slice (Park Trail)

`3d.html` (code in `src/three3d/`) is a separate test page: Level 1 in three.js, seen from behind the pet, with
three lanes. It doesn't touch the 2D game or the phone app build. Run `npm run dev` and open
`http://localhost:5173/3d.html`. Controls: tap or Space to jump, swipe down or ↓ to slide, swipe left/right or ← → to
change lanes, swipe up or ↑ to call your pet back from a squirrel.

Props are Meshy models made from the painted 2D props, at `public/art/3d/props/fdp_<name>.glb` (drawn stand-ins are used if missing). The pet is a rigged Meshy model at `public/art/3d/<name>.glb` (`?pet=<name>`, default `chihuahua`). Pet models are
kept out of this public repo for now, like the props (see `.gitignore`); copy them in from the private notes before running it.

The runner (`src/three3d/runner.ts`) is also played from the game itself: on the trail map, the World 1 levels and Bandit get a **3D ▶**
button next to Play for dogs and cats. The run saves stars, treats and best score like a 2D
run and ends on the usual end card (`GameScene.run3d` / `finish3d`). three.js and the models load only when a 3D run starts (its own
chunk on the web, `assets/three3d.js` in the phone build: `src/three3d/load.ts`). Phone builds have the button (Remote Config
`three_d_on` = false hides it); on the web it is hidden until the game is opened once with `?3d=1` (`?3d=0` hides it again).
Built versions download the models from
`https://fetch-dash-3d.web.app/v1/` (`MODELS_BASE` in `runner.ts`, `VITE_MODELS_BASE` overrides it); that site is published
from the private notes repo, so the models never enter this repo. If they can't be downloaded, the player is told and
goes back to the 2D level.
