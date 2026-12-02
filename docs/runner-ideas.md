# Ideas from the runner ads (1 December)

Don sent five runner-game ads and approved every suggestion that came out of them
(warning signs and mini-challenges first). This page lists what is built, where the
code lives, and what can be painted. Leaderboards and achievements are a separate job.

## Warning signs

A little road sign pops up over a hard obstacle as it comes on screen and fades once it
is close. Yellow with an up arrow: jump it. Blue with a down arrow: slide (or dive) under it.

- Side-on: over things to slide or dive under (also tunnel roots), tall things (`WARN.tall`),
  wide things like creeks and ponds (`WARN.wide`), tumbleweeds, and the first of each kind
  in a run. Levels 1 to 3 (`WARN.allUntilLevel`) warn about everything.
- Into the screen: over every obstacle coming in the pet's lane, from when it comes out
  of the haze (`WARN.hzFrom`) until it's close (`WARN.hzGone`). It fades if the pet changes lanes.
- Not shown in the tutorial or in boss chases.

Code: `updateWarnings` in GameScene, `placeWarnings` in horizon.ts, art in `src/art/warnArt.ts`,
tuning in `WARN` (config.ts).

## Mini-challenges

Every level has two small goals counted during one run, like "Slide under 4 awnings" or
"Catch 4 treats in mid-air". They show under "Tap to run", as a counter at the top right
during the run, on the end card, and as "Challenges 1 of 2" on the trail map. The first time
each one is done it puts 50 treats in the jar (`CHALLENGE_TREATS`); after that it shows a tick.
Not on the Daily Trail or boss chases.

The list is in `src/challenges.ts`, by level name, so it is easy to change. Targets are about
half of what a run of that level has (counted by playing every level headless).

Counted: clean jumps over each kind of obstacle, slides and dives under, treats in mid-air,
treats, treats while flying, springboards, digging into a tunnel, Burrow Run's glow-worm caves,
and quick call-backs.

## Save me

Once a run, when the last paw is lost, the game stops and a "Save me!" card offers to keep
going from right there: 100 treats from the jar (`SAVE_ME.treats`), or "Watch a short video"
in the phone app when a video ad is ready. Saying yes brings all three paws back, clears the
obstacles just ahead and makes the pet blink (safe) for 2.5 seconds. The card closes by itself
after 6 seconds ("no thanks"). Its buttons ignore taps for the first half second, and Space
does nothing on it, so a tap meant as a jump never spends treats. Not offered in boss chases
or the tutorial, or when the jar is short and there's no video.

Video ads: `showRewarded` / `rewardedReady` in `src/ads.ts`; the app side is `loadReward` /
`showReward` in `mobile/ads.ts`. Test builds use Google's test video. **For store builds Don
needs a Rewarded ad unit in AdMob** (call it "Save me"); its ID goes in `SAVE_ME_UNIT` in
`mobile/ads.ts`. Until then store builds offer only the treats option.

## Treat streak

Catching treats in a row builds a streak. At 10, 25 and 50 in a row (`STREAK.steps`) every treat
is worth x2, x3 and then x4, shown as a red "x2 streak" pill at the top. Losing a paw or letting a
treat in your lane go by (into the screen) ends the streak. Code: `addToStreak` / `breakStreak` in GameScene.

## Win moment

On a win the pet hops and spins, gold stars pop up over it one by one, and the end card comes in
a beat later (1.5 seconds) with its stars slamming in. Code: `happySpin` in GameScene, `starslam` in cards.css.

## Springboards and speed strips

On side-on trails, now and then (`boost` on the level in levels.ts, tuning in `BOOST` in config.ts):

- **Springboard:** run onto it without jumping and it throws the pet into a big, floaty jump
  (about 290 px high, 1.9 seconds), with seven treats along the arc and an obstacle to sail over
  under the top. Jumping early skips it, and the obstacle is then jumped the usual way.
  Counts for "Ride springboards" challenges.
- **Speed strip:** a glowing strip of arrows in the trail. Running over it gives a 2.6 second burst
  of the Zoomies (faster, and obstacles go flying), with a line of ten treats to zoom through.

Levels: springboards on Sunset Beach, Snowy Night, Sunny Farm, Open Meadow and Moon Run; strips on
Main Street, Desert Canyon, Fireworks Pier and Sunflower Road; both on Autumn Orchard and Blossom Garden.
Code: `spawnSpring`, `spawnStrip`, `updateBoosts` in GameScene, art in `src/art/boostArt.ts`.


Fairer springboards (2 Dec, after Don's playtest: jumping for the board sailed right over it). The board now catches the pet in the air too: anywhere above it up to 300 px, and up to 46 px past its far end, so running onto it, jumping onto it or jumping too early all give the big bounce (thrown to the same top either way). A bobbing "Run on!" marker sits above each board. In tests a bot that jumped at a random moment 40 to 280 px before the board bounced 13 times out of 13.

## Rides

A ride waits on the trail now and then: jump on (or just run up to it and the pet hops on by
itself), stand on top while it goes 30% faster than running, catch the treats up there (rows to
run through, arcs to jump for), and hop off when it stops. Nothing comes along the ground under it.

| Level | Ride |
|---|---|
| Main Street | the bus roof |
| Sunny Farm | a hay wagon behind a little red tractor |
| Snowy Night | a big wooden toboggan |
| Fireworks Pier | a swan paddle boat (the pier gives way to water for the ride) |

The first comes after 110 m, then one every 230 to 300 m. Tuning and where the pet stands on
each picture: `src/rides.ts`. Code: `spawnRide`, `updateRide`, `spawnOnRide`, `endRide` in
GameScene; stand-in art in `src/art/rideArt.ts`. Boarding sends a `ride` event for challenges.

## Near things and treat arcs over obstacles

- **Near things:** every 6 to 11 seconds on a side-on trail, something right in front of the camera
  whips past at 2.3 times the trail's speed: a tall dark clump of grass, a lamp post (Main Street),
  a snowy post (Snowy Night) or a pier post (Fireworks Pier). Not on dark levels, the Moon, tunnels,
  runs into the screen or the tutorial. Tuning in `NEAR` (config.ts), art in `src/art/nearArt.ts`.
- **Treat arcs over obstacles:** about a third of the treat groups now hang in an arc right over
  something to jump (a fence, a rock, a creek), along a full jump, so a well-timed jump gets all five.

## Runs into the screen: ducks, the woods and the boardwalk

- **Duck crossings (Open Meadow):** now and then a mother duck and three ducklings waddle across
  the lanes from a pond beside the trail, timed to cross near the pet. Jump them or steer around.
  (`ducks` in the level's `horizon.extras`.)
- **Into the woods (Open Meadow):** halfway along each run the meadow turns into woods: the ground
  becomes a mossy forest floor with fallen leaves and trees crowd close to the trail.
- **Raised boardwalk (Sunflower Road):** from about a third to two thirds of each run, the trail
  is a plank boardwalk over a marsh, with gaps in the planks to jump.

Zones are `horizon.zones` on the level (`from` and `to` are shares of the run). The land and
trail tiles change where a zone starts, so its edge comes toward the pet. Code: `zoneAt`,
`spawnBoardwalkRow`, `addDucks`, `addZoneScenery` in horizon.ts; art in `src/art/horizon3d.ts`
(`zoneTiles`, `paintZoneArt`).

## Main Street's run down the sidewalk

Main Street now turns into the screen too (after 150 m, 150 m long, then every 160 to 210 m):
the pet runs down a wide sidewalk with the street on both sides, past lamp posts, shop fronts
and trees, jumping trash cans, fire hydrants, traffic cones and mailboxes. "Jump fire hydrants"
went from 6 to 5, since some of the level is now this run. Look `street` in horizon3d.ts
(`streetGround`, `streetRoad`, `paintStreetArt`), scenery in `addStreetScenery` (horizon.ts).

## Swimming: lily pad chains and duck families

- **Lily pad chain (Lake Crossing, Jungle Falls):** four big lily pads in a row, one hop apart.
  Hop up onto the first (it's bigger) and along them pad to pad; on a pad the pet runs at full
  speed instead of swimming, and treats hang over each hop. All four is "Hop chain! +50".
- **Duck family (Lake Crossing, Thunderstorm Trail):** a mother duck and three ducklings paddle
  ahead, about half the pet's pace, leaving a trail of treats. Catch up and they flap off:
  "Quack! Thanks for following! +30".

`swim.extras` on the level (`chain`, `ducks`). Code: `spawnLilyChain`, `updateChain`,
`spawnDuckFamily`, `updateDuckFamily` in GameScene. The pads are the painted `lily`, bigger;
the ducks are `hz-duck` and `hz-duckling`. Events `chain` and `ducks` can be used for challenges.

## Short dark runs into the screen: Night Woods and Burrow Run

Night Woods now turns into the screen for a short run (110 m) through the trees, and Burrow Run does the same deep in the tunnels (100 m), in the dark. The pet's light becomes a cone reaching up the trail from the pet, so things show up only as they come into the light. The score text turns light for the dark and back after. In Burrow Run the turn into the screen happens only underground, never in the deep caves, and never up on the grass.

## Space: boost rings for the rocket pack

On Mars Dash and Ring Planet, about half of the treat trails in the sky (never the first one after grabbing a pack) now end in a glowing hoop, with a straight line of treats leading into it. Fly through the middle for 20 m more fuel (at most 60 m more per pack, so a flight never takes over the level), a short burst of zoomies that knocks rocks out of the way, and 10 bonus points. Miss it and it fades. Ring Planet's second challenge is now "Fly through 4 boost rings" (Mars Dash keeps "Grab 15 treats while flying"). In tests the bot flew through 5 to 8 rings a level and both levels finished.

## Painting list

| Key | Size | What |
|---|---|---|
| `warn-jump` | 88x104 | Yellow diamond road sign with "!", a small up arrow underneath. Transparent background. In `public/art/props/`, add to `PROPS` in artFiles.ts. |
| `warn-duck` | 88x104 | The same in sky blue with a down arrow. |
| `springboard` | 152x60 | Side view: a wooden board with yellow stripes on a big red coil spring, on a small dark base. Transparent background. |
| `speed-strip` | 300x32 | Side view, very flat: a dark pad set into the trail with glowing yellow-orange arrows pointing right. |
| `ride-bus` | 480x240 | Side view, facing right: a city trolley bus, flat roof (the pet stands on it), windows lit warm for dusk. Wheels touch the bottom edge. |
| `ride-wagon` | 500x200 | A hay wagon stacked with bales (flat top 60 px from the top), pulled by a small red tractor on the right. |
| `ride-sled` | 340x96 | A long wooden toboggan with a curled front on the right; flat deck 52 px from the top. |
| `ride-boat` | 400x192 | A white swan paddle boat, swan head at the front (right), flat deck 104 px from the top; the bottom 36 px sits under the water. |
| `near-<level art>` | 220x400 | One per side-on level: something very close to the camera, dark and a little soft, standing on the bottom edge (tall grass, a lamp post, a snowy post, a pier post). |
| `hz-ground-forest` | 512x512 | Tiles both ways, seen from straight above: mossy forest floor with fallen leaves and twigs. In `public/art/horizon/`. |
| `hz-ground-marsh` | 512x512 | Tiles both ways, from above: marsh water with lily pads and reeds (under the boardwalk). |
| `hz-road-boards` | 512x512 | Tiles top to bottom, from above: boardwalk planks running across, edge beams at the same edges as the other trail tiles. |
| `hz-gap` | 300x68 | A gap in the boardwalk, seen from behind: broken plank ends, water far below. |
| `hz-pond` | 600x140 | A duck pond beside the trail, seen from behind, reeds along the back. |
| `hz-duck` / `hz-duckling` | 80x68 / 44x36 | A mother duck and a duckling, side view facing right, waddling. |
| `hz-ground-street` | 512x512 | Tiles both ways, from above: the street's asphalt with yellow lane paint and a manhole. |
| `hz-road-street` | 512x512 | Tiles top to bottom, from above: sidewalk slabs, curbs at the same edges as the other trail tiles. |
| `hz-lamp` | 80x300 | A street lamp, lit for dusk. |
| `hz-shop` | 340x300 | A shop front: brick, a warm lit window, a striped awning, a door. |
| `cone` / `mailbox` | 68x88 / 76x104 | A traffic cone, and a blue mailbox, seen from the front. In `public/art/props/`. |
| `hz-ground-burrow` | 512x512 | Tiles both ways, from above: dark packed earth with roots and pebbles. In `public/art/horizon/`. |
| `hz-road-burrow` | 512x512 | Tiles top to bottom, from above: a worn tunnel floor, edges at the same place as the other trail tiles. |
| `boost-ring-back` / `boost-ring-front` | 120x320 each | A glowing hoop seen almost edge-on (a tall thin ellipse), in two halves: the left half alone (a little dimmer) and the right half alone (bright), each on the same 120x320 canvas so they line up. In `public/art/props/`. |
