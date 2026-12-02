# Runs into the screen with depth (1 December)

The horizon stretches (Open Meadow L4, Sunflower Road L11, Canyon Highway L21) now look
and play more like a 3D runner, while keeping Fetch Dash's painted storybook look.
Ideas came from the runner ads Don sent (Dog Runner, Pet Run, a city runner): a low camera
right behind the hero, ground that streams toward you, a road that bends, things that
grow out of a haze, and springboards.

Code: `src/scenes/horizon.ts` (the run), `src/art/horizon3d.ts` (stand-in art),
tuning in `HORIZON` in `src/config.ts`.

## What changed

- **Ground in perspective.** The land and the trail are painted tiles laid out in
  ~100 strips from the horizon down. Each strip shows its slice of the tile, shrunk for
  its distance, and the tiles slide down as the pet runs, so the ground itself rushes
  at the camera (before, it was flat color with a few stripes).
- **The trail bends and rolls.** Every 2 to 4 seconds the far end swings left or right
  (`bendPx`) and rises or dips a little (`hillPx`). It is only a look: lanes, timing and
  hit checks are the same as a straight trail. The faraway hills slide the other way on a
  bend. The trail straightens out before the run ends. The pet leans into bends.
- **Haze.** A haze over the far end swallows things as they appear (`fogZ`, `fogAlpha`),
  so they come out of the distance instead of popping in.
- **Bigger pet, centered.** A pet seen from behind runs up the middle, drawn 1.5x (plus
  1.22x for the pet itself). Pets without back art keep the old offset view.
- **Big things whip past.** Every 900-1,700 px a big tree / sunflower / cactus stands right
  by the trail and slides off the edge of the screen (lane parallax).
- **Shadows** under scenery and floating treats, so heights read.
- **Springboards.** About 1 row in 5 has a springboard in an open lane. Run up it (don't
  jump) for a big, long jump; treats hang along its arc and an obstacle waits under the top.
  Streaks fly in from the screen edges during it (and during the Zoomies).

## Vroom-9000's chase into the screen (Don picked it, 1 December)

The boss after Canyon Highway (`view: 'horizon'` in `src/bosses.ts`) now runs its chase down
the 3D highway instead of side-on. Code: the "Boss chase" section of `src/scenes/horizon.ts`
(tuning in `BOSS_HZ` there); the game side is `startBoss` / `horizonBoss()` in GameScene.

1. Vroom zooms in from the horizon and rides ~640 px ahead, steering between lanes.
2. It spits things into the lanes, mostly the pet's: a dust bunny rolls at the pet fast (jump or
   change lanes), a sock lands and sits (jump or change lanes), a slipper flies at head height
   (swipe down to duck, or change lanes). Ground rings turn gold/blue when it's time.
3. After each round its battery runs low: it drifts back to just ahead of the pet with a gold
   ring under it. Get in its lane and jump into it: a tag (+points, a row of treats).
   Miss it and it shakes it off, throws two more and comes back.
4. Three tags and the ball pops out and rolls down the pet's lane; Vroom zooms off. Grab the
   ball to win. Bumps use the usual 3 paws; losing works as for the other bosses.

Played through headless: 3 tags, ball caught, "Your pup beat Vroom-9000!" card.

## Painting list for Don

All files go in `public/art/horizon/` as `.webp`, then add the key to `HORIZON_ART` in
`src/art/artFiles.ts`. Until a file is listed, the code stand-in is shown. Keep the
storybook painted look of the other levels.

| Key | Size | What |
|---|---|---|
| `hz-ground-meadow` | 512x512 | Meadow grass seen from straight above. **Tiles both ways** (left/right and top/bottom must wrap with no seam). Soft blotches, tufts, tiny flowers; no big single feature (it repeats). |
| `hz-ground-sunflowers` | 512x512 | Same for Sunflower Road: grass with yellow petals and specks. |
| `hz-ground-canyon` | 512x512 | Same for Canyon Highway: warm sand, pebbles, a few cracks. |
| `hz-road-meadow` | 512x512 | The dirt trail from straight above, **tiles top/bottom**. Fills the width: the dirt edges sit 26 px in from each side (5%), and outside that the picture is **transparent** apart from grass tufts overlapping the edge. Faint lane lines at x = 190 and 322 (light scuffed dashes); lane middles at x = 125, 256, 387. |
| `hz-road-sunflowers` | 512x512 | Same, Sunflower Road. |
| `hz-road-canyon` | 512x512 | Same, red-dirt road with edge stones. |
| `hz-ramp` | 300x192 | The springboard, seen from behind as the pet runs at it: a plank up onto a hay bale with bright arrows. Bottom edge = ground. Transparent background. |
| `hz-near-meadow` | 300x440 | A big round park tree right beside the trail (shown large near the camera). |
| `hz-near-sunflowers` | 300x440 | A clump of tall sunflowers. |
| `hz-near-canyon` | 240x440 | A red rock spire or giant saguaro. |

| `vroom-ride-back` | 432x320 | Vroom-9000 seen from behind, riding away with the ball on top (in `public/art/boss/`, add to `BOSS_ART`). Until then its side view is used. |
| `vroom-throw-back` | 432x320 | Same, spitting something out (a puff from its top). |
| `vroom-dizzy-back` | 432x320 | Same, battery low: sparks, droopy antenna. |

Tips: 512x512 exactly (the tiles repeat on the graphics card, which needs a power of two).
Paint the ground/road as if looking straight down; the game does the perspective.
If a tile shows an obvious repeat, soften the biggest shapes.

Still on the earlier list: a rear-view slide for each body (the crouch stand-in is in use).

## Tuning (HORIZON in config.ts)

`bendPx`, `bendEveryMs`, `bendRate`, `hillPx`, `bands`, `fogZ`, `fogAlpha`, `nearScale`,
`rampChance`, `bigJump`, `nearEvery`.
