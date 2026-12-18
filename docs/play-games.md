# Achievements, leaderboards, Play Games and Game Center

Added 1 Dec 2026. Don asked for Google Play's social features (leaderboards
and achievements), tied to the ghost-run idea.

## What players get

- **25 achievements** (`src/awards.ts`, `AWARDS`), from First Fetch (catch the
  ball on the Park Trail) to the four bosses, the space trails and a few long
  collections. 2 are secret (Squirrel Brain, Comeback Kid). Play Games advice
  is 15+ achievements with ~5 reachable in the first 2 hours; about 6 are.
  Total 410 points (Play Games allows up to 1,000 per game).
- **4 leaderboards** (`BOARDS`): Trail Score (best scores on every trail added
  up), Most Stars, Daily Trail (today's best; Play Games and Game Center keep
  daily, weekly and all-time lists by themselves) and Treats Caught.
- **Zoomies Run (14 Dec 2026)**: leaderboard `zoomies_run` (Zoomies Run,
  today's longest endless run in meters, larger is better). Create it in Play
  Console as "Zoomies Run" (so the IDs file names it `leaderboard_zoomies_run`)
  and in App Store Connect as `fetchdash.zoomies_run`, then put the new IDs
  file in mobile/games/. Until then the game keeps the score on the phone and
  sends nothing for it.
- **Boss Tower (11 Dec 2026)**: achievement `top_of_the_tower` (Top of the
  Tower, 50 points, win the Boss Tower) and leaderboard `tower_time` (Tower
  Time, seconds of the fastest climb from the bottom in one go). Tower Time
  is the one board where **smaller is better**: set it that way in Play
  Console and App Store Connect. Nothing is sent until a player has a time.
- **An Awards screen**: the trophy button on the home screen. It lists every
  achievement with its progress bar, the player's four scores, and in the
  phone app a Play Games / Game Center row (Sign in, or Achievements and
  Leaderboards buttons that open Google's or Apple's own screens).
- **A note that slides in** at the top when an achievement is earned, unless
  the player is signed in to Play Games / Game Center (they show their own).

Everything works without signing in, and on the web: the list and numbers
live on the phone (`localStorage` key `fetch-dash-awards`).

## Privacy

- Only numbers leave the game: an achievement's progress and a score. Never
  the pet's name, photo or portrait.
- Leaderboards show the player's own Play Games / Game Center name and
  avatar, which they chose with Google or Apple. Our game never sees or
  stores it.
- Players who told the age screen they are under 13 are never connected.
  Players who never saw the age screen (it comes before the first portrait)
  are connected; Google and Apple apply their own rules for children's
  accounts.
- The privacy policy needs one line, e.g. "If you sign in to Google Play
  Games or Game Center, Fetch Dash sends your achievement progress and scores
  to Google or Apple so they can show them to you and on leaderboards. We
  never send your pet's name, photo or portrait."

## How it fits together

```
src/scenes/GameScene.ts  endRun ──recordRun(progress, run)──┐
src/scenes/BonusScene.ts endRound ──recordBonus(...)────────┤
                                                            ▼
                         src/awards.ts  (achievements, scores, Awards note)
                                   │ postMessage {fd:'games', type:'sync', awards, scores}
                                   ▼
                         mobile/games.ts  (sends only what changed; under 13 = off)
                                   │
                         mobile/modules/fetch-games  (local Expo module)
                           android: Play Games Services v2 (play-services-games-v2 21.0.0)
                           ios:     GameKit (Game Center)
```

Messages from the game: `hello` (with the age band), `sync`, `signin`,
`show` (achievements | leaderboards). The app answers with
`window.__fetchDashGames.status({ service, available, signedIn, off })`.

### IDs

Each achievement and leaderboard has a key, e.g. `first_fetch`.

- **Android**: Play Console makes its own IDs. Its "Get resources" button
  gives an XML file; save it as `mobile/games/games-ids.xml`. The config
  plugin (`mobile/plugins/withFetchGames.js`) copies it into the app and puts
  its `app_id` in the manifest. The module looks each one up as
  `achievement_<key>` / `leaderboard_<key>`, which Play Console builds from the
  name ("First Fetch" -> `achievement_first_fetch`). So the names in Play
  Console must match `AWARDS` / `BOARDS` exactly. With no file, Android builds
  carry on without Play Games and the Awards screen says "Coming soon".
  An entry may be left empty (`<string name="leaderboard_zoomies_run" ...></string>`)
  while it waits for its console ID: the module treats empty as missing and
  sends nothing for it. As of 18 Dec 2026 `top_of_the_tower`, `tower_time` and
  `zoomies_run` are empty: create them in Play Console (Tower Time with
  smaller is better), then paste their IDs in or download a fresh file.
- **iPhone**: the IDs are typed in App Store Connect as `fetchdash.<key>`
  (`fetchdash.first_fetch`, `fetchdash.trail_score`).

### Changing the list

Once published, a Play Games achievement can't be deleted and its type
(incremental or not) and initial state can't change. So: add new
achievements at the end of `AWARDS`, never rename a key or change `steps`.
The game tracks everything from the moment it is added; for achievements
based on saved progress (trails done, stars, bosses), players get credit
for what they did before.

### The Play Console import

`node tools/play-games-pack.mjs` builds, from `src/awards.ts`:
`achievements-import.zip` (Play Console > Achievements > Import: CSV with no
header, 512 x 512 icons), the icons on their own (App Store Connect wants
them too), leaderboard icons, and `list.csv` with both IDs for every item.
The current pack is in the project files under `play-games/`. The icons use
game art (bosses, bone, ball, squirrel) or an emoji; Elon can repaint them
any time (512 x 512 PNG, no text) and they can be swapped in the console.

## Ghost runs

Play Games and Game Center don't store ghost runs, so ghosts are our own
feature. The plan:

1. **Race your best** (on the phone only): record the pet's height every
   tenth of a second on each trail's best run (a few KB), and replay it as a
   see-through copy of your own pet. No server, nothing shared.
2. **Daily Trail ghosts**: one trail for everyone each day (today the trail
   depends on how far the player has got, so it would need to change),
   ghosts uploaded to a new Wix collection with only the path, the score and
   the breed and coat, deleted after 7 days. Shown as "a golden retriever",
   never a name. Race the day's best or someone near your score.
3. **Friends' ghosts**: needs Play Games player IDs and the friends list
   permission. More privacy weight; not planned.

## Testing

- PC link / `npm run dev`: the Awards screen, the note and every counter work
  (no Play Games on the web).
- Fake app bridge in a browser: set `window.ReactNativeWebView = { postMessage }`
  before the page loads, then call
  `__fetchDashGames.status({ service: 'play', available: true, signedIn: true })`;
  the game sends `sync` with every achievement and score.
- On a phone: needs a new EAS build (after Don's Expo upgrade) with
  `mobile/games/games-ids.xml` in place, and the tester's Google account on
  the Play Games testers list until the Play Games setup is published.
