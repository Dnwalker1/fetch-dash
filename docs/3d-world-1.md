# 3D World 1: Hometown in 3D (December 2026)

All five Hometown levels and the Bandit chase have a 3D version, played from the trail map's
"3D ▶" button (every phone build from 1.3.0 on, dogs and cats; on the web, after opening the game once with `?3d=1`;
Remote Config `three_d_on` = false hides it). 2D stays the
default. Test page: `3d.html` (all five levels and the chase, either camera).

| Level | Camera | What's 3D about it |
| --- | --- | --- |
| 1 Park Trail | side | as before |
| 2 Dog Show Agility | behind | mown show ring with chalk lines, white show fence and grandstands along the course; bar jumps, tyres (jump through), weave poles down a lane (change lanes), tunnels (slide through), cones |
| 3 Open Meadow | behind | the trail bends left and right ahead, gentle real hills, springboards (run up one for a big jump) |
| 4 Hilltop Trail | side | real hills, about 2 m high: slower uphill, faster down, the pet tips with the slope |
| 5 Main Street | behind | dusk: shop fronts both sides, street lamps, people on the sidewalk; trash cans, hydrants, signs, mailboxes, cones, awnings (slide under) |
| Bandit chase | side | Bandit rides his cart ahead throwing lids (jump the rolling ones, slide under the flying ones) and peels; when he's dizzy he drifts back: jump into him. 3 tags and he drops the ball |

## Code

- `src/three3d/levels3d.ts`: one entry per level (by art number): camera, sky, ground, faraway
  hills, haze, light, obstacle mix, scenery, painted rows along the trail, critter, hills, bends,
  springboards. A new world is mostly a new entry here.
- `src/three3d/runner.ts`: draws and plays them. `KINDS` says how each obstacle is drawn and cleared
  (jump, slide, either, flat, change lanes). Anything without a Meshy model is Elon's 2D painting
  stood up on a card facing the camera (`paintedCard`), so a level plays before its models exist; a
  model takes over once it is on the models site.
- Boss chase: "a boss chase" section of runner.ts; `src/three3d/boss3d.ts` passes a boss from
  `bosses.ts` (`BOSS_LEVEL3D` says which 3D level it runs on). GameScene `run3d` / `finishBoss3d`
  save it like the 2D chase (`endBoss`).
- Screenshots: `npm run dev`, then `node tools/shots3d/shots.mjs /tmp/shots` (needs Playwright).
  `DIST=150` starts each run 150 m in (to see the hills). The page has a test bot (`window.__fd3dBot`)
  and `window.__fd3dTest.spawn(kind, z)` to put one obstacle in front of the pet.

## Side view tuning

The side view (2.5D) plays closer to the 2D levels than the behind view: `SIDE` in runner.ts. The camera
stands 8 m back with the pet a fifth of the way across the screen, so about 11 m of trail shows ahead in a
16:9 window and more on a wide phone (the first version showed about 6 m), and it rises and falls with the
hills ahead. The run starts at 7 m/s (behind view: 9), and a jump lasts 0.6 s (0.56 s). A jump pressed
just before landing happens on landing (`jumpBufferS`, both views). The fence turns its face to the camera.
`VW=915 VH=412 node tools/shots3d/shots.mjs /tmp/shots 2,side` shows a phone-shaped window.

## Models

All of World 1 has its Meshy models (Dec 19): the nine obstacles (`fdp_agility`, `tyre`, `cone`, `log`,
`stump`, `trashcan`, `hydrant`, `sign`, `mailbox`), the street lamp (`fdp_streetlamp`), the rigged rabbit
and cat (`rabbit.glb`, `cat.glb`, run clips) and Bandit's cart, lid and peel. Bandit himself stays a
painting: the top of each pose sits in the 3D cart (`CART` in runner.ts), so his poses still show.
Things with a front (agility jump, tyre, log, sign, mailbox, hydrant) keep it to the camera
(`models(..., turn)`); `PROP_YAW` turns a model whose front faces another way.
The weave poles, tunnel, awning and springboard are made in code and can stay that way.
`SPAWN=cone,tyre node tools/shots3d/shots.mjs /tmp/shots 24,behind` photographs each one up close,
and `bandit,side` the chase.

## Stock 3D pets

Every body in the pet maker has its own 3D model (Dec 27): Chewy, the 29 dogs and the 7 cats, all rigged Meshy
quadrupeds on the models site as `<name>.glb`. `pet3d` in `src/art/coats3d.ts` picks the model (named after the
body; `smallsmooth` is `chihuahua`, cats are `cat_<body>`, the shorthair `cat_ginger`) and the coat. The test
page (3d.html) has the same bodies, coats and markings to pick from. A long, low pet is sized by its length
(`PET_LONG` in runner.ts).

### How the cats move
The cats don't play Meshy's clips: it has no cat, and its leopard ran stiff-backed and landed level. `src/three3d/catMotion.ts`
works out the run, jump and landing in code from the model's standing pose, and solves the legs so each paw goes
where it belongs. It works on every cat rig so far; a rig it can't use falls back to the clips.
- The run's timing is in `LANDS` and `SWEEP`, its body in `update()` (`run`); the jump's poses are the `AIR` table
  (leaving the ground, rising, top, coming down, touching down); the landing is `LAND_PHASE` and `ABSORB`.
- The slide and the stops (sniff spots, neighbors) are the same as the dogs'.

## Coats

Each model was made in one coat. The others are painted in code when the pet loads (`src/three3d/coat.ts`), so a
coat needs no new model and no download: `paintCoat` draws the model's texture again, once, recoloring every
point by what the texture shows there (fur, black or white areas, eyes, nose) and where on the body it is.
- Colors come from the 2D pet maker (`breeds.ts`, `pets.ts`); `COATS` in coats3d.ts holds the coats of more than one color.
- Patterns: black and tan, brindle, mackerel tabby, merle and dapple, calico, tortoiseshell, points, tuxedo, bicolor.
  Markings: white chest, socks, blaze, tail tip, gray muzzle.
- A new model needs a line in `MODELS` (coat.ts): its fur color, and where an eye and the nose are, in body heights.
  Without one it keeps its own coat.
- The painted texture keeps only two smaller sizes: further down, neighboring pieces blend and draw thin lines along the seams.
- Not done yet: ear and tail options (cropped, docked), bandanas and the wardrobe, hats and the sloth on 3D pets.

## Natural pet motion (Dec 20)
`src/three3d/petMotion.ts` layers natural movement on Meshy's clips for every 3D pet:
- `smoothClip` resamples the run and jump clips on curves (Meshy's run has about 10 keys, so legs snapped from key to key);
- `strideScale` measures how fast a planted paw sweeps back in the clip, and the runner plays the run at the speed
  that keeps paws planted on the ground (clamped 0.6 to 2.4; short-legged pets such as the corgi skated the most before);
- `PetMotion` steadies the head (about half the gallop's nod) and lets the ears and tail trail behind the body.
The test page has a Natural motion On/Off switch (or `?motion=off`) to compare with the clips as they come.

## Wolf run and jump (Dec 20)
Don picked Meshy's Wolf run (1257) and Wolf jump (1256/1255/1254: start, loop, end) for every dog. The pets keep
Meshy's dog run too: the runner (`runner.ts`) plays the newer run for the body and shares the tail between the
two by speed (`TAIL_SPEEDS`): the dog run's raised tail at a steady pace, the wolf's trailing tail when fast.
A jump with `*_jump_start/_loop/_end` clips plays takeoff, air and a short landing (`startJump`, `land`,
`jumpParts`); a long takeoff starts near its end. Root motion forwards or sideways is removed (`inPlace`).
Changed pet models live in `v2/` on the models site (`PETS_BASE`); props and critters stay in `v1/`.

## Breed review fixes (Dec 21)
Don's videos showed three breeds sinking into the ground, the Dachshund's legs going too fast and the Bulldog's
neck stretched. Fixed for every pet:
- **Ground**: `groundLift` now measures the skin (`pawPoints`, `lowestPaw`: the skinned vertices of the lowest
  quarter of the body), not the toe bones; the paw pads sit 3 to 7% of the pet's height below them. `liftNow`
  counts only clips that are playing (a jump clip that hadn't played yet still said weight 1).
- **Slide**: the legs are aimed (`aimLegs`, `SLIDE_LEGS`) instead of turned by fixed amounts, because Meshy's rigs
  differ by breed (no upper front leg bone on the Lab, none on the Dachshund), and the drop stops where the
  lowest point of the body meets the ground (`slideDrop`). The run's lift and the drop cross over late in the blend.
- **Stride**: the legs cycle at most `MAX_STRIDE_HZ` (4) strides a second; past that a short-legged pet takes
  longer strides instead of faster ones.
- **Head**: short-necked breeds (`DOG_HEAD`: bulldog, frenchie) keep the dog run's head and neck under the wolf
  run, which carries the head below the shoulders.

## Livelier pets (Dec 24)
From Don's list after the 12-pet video. `PetPose` (petMotion.ts) turns bones in code after the mixer and
before `PetMotion`, so the follow-through smooths it:
- **Tails** sway side to side once a stride and bob twice, a wave down every `tail*` bone, on top of the
  raised dog-run tail; they lift at takeoff and dip on landing (`tailLiftNow`).
- **Distracted**: the head and neck turn about 30 degrees to the squirrel and the body only about 7, easing in
  and out, so the legs keep running straight (`lookNow`, `bodyLook`).
- **Bump**: a 0.35 s flinch (`FLINCH_S`): head and shoulders dip, the body rocks back; the blink starts after it.
- **Short-legged jumps** (`SHORT_LEGS`): no wolf takeoff (it reared the corgi upright); straight into the air
  pose, with the run kept in the mix (`JUMP_RUN_MIX`) so the bulldog stays stocky. `liftNow` shares the lifts
  out by weight, as the mixer does.
- **Hills**: the body takes 70% of the slope (`SLOPE_TILT`); the pet rises by half the remaining gap.
- **Cat**: moves by its own code now (see "How the cats move").
- The shadow blob is darker (0.3).

## Readability round (Dec 25)
From Don's gameplay clips. These replace the older values above where they differ.
- **Touch**: the game cancels touches outside its own cards, so taps on the 3D layer's buttons (Run, Quit, OK) did
  nothing on phones. `isUiEvent` (src/ui/cards.ts) now leaves everything in `#fd3d` alone. Always try 3D buttons with
  touch in the real game: a mouse, or 3d.html, doesn't show this. The smoke test taps one.
- **Side view**: higher camera (`SIDE.camH`), lower jump (1.2 m), so a jump stays over the dirt on screen.
- **Behind view**: the camera follows nearly square behind the pet in every lane, so it doesn't show its flank.
- **Jumps**: every pet jumps compact (this was the short-legged breeds only), nose up a little, then down.
- **Puddles** are drawn after the trail with their own depth offset; without it the trail hides them.
- **Slide cues**: `slideCue` puts yellow ground arrows on the awning, branch and tunnel.
- **Treats** are 0.42 m, sit above the obstacle they arc over, and shrink away once past the pet.
- **Bumps**: hits count from 0.35 m before to 0.15 m past, at 80% of an obstacle's height (`EASY`). The obstacle
  flashes red, and from behind it fades as it passes the pet (`showObstacle`).
- **Loading**: plain sky and grass behind the card until the level's pictures are in.

## Second round (Dec 25)
From Don's play of the test app.
- **Tap and swipe up always jump.** The pet is called back with the paw button (`.call`), up only while a critter
  is out. 3D only: the 2D levels still use swipe up.
- **Clear stretches**: `putNext` puts critters and places to stop where nothing needs dodging (at least 2.4 s for a critter).
- **Hold to stop** (`STOP`, `stopping`): a held finger glides the pet to a stand right at the next sniff spot or neighbor,
  in its lane, and it runs on by itself. A quick tap still jumps. With no stop near, holding does nothing.
- **Sniff spots**: two a level. The first one dug digs up a missing F-E-T-C-H letter (saved at once,
  `GameScene.letter3d`), the next gold treats (+100). (Since Dec 27: gold treats or a bonus, see below.)
- **Neighbors**: three on Main Street (`neighbors` in levels3d.ts), +75 and a treat.
- **Signs** (`showSign`): the 2D game's painted signs, one on screen at a time (the "Hold" labels count too), the jump sign
  only for the first of each kind of obstacle in a run, the slide sign every time, fading as the pet gets close.
- **Treats**: toasted color with a dark outline (`outlinedBone`).
- **Side view jumps** last 0.6 s (same 1.2 m); **Hilltop** hills are half as high.
- **Calls** now count in the score (50 each) and toward the call missions; a 3D run used to pass on 1 each.
- **Gaps** between obstacles go by the run's own speed (`S.cruise`), so a stumble or a stop no longer bunches them up.

## Pause, sounds and statistics (Dec 27)
- **Pause** (`pause3d` in runner.ts): the pause button, P, Esc, Android's Back button (`src/back.ts` presses it) and by
  itself when the game is no longer in front. `S.paused` stops `update`, so anything timed in a run must count `dt`,
  not `setTimeout` or the clock. Back never closes the app while the 3D layer is up.
- **Sounds**: the runner calls `sound(name)` (`Sound3d`); `GameScene.sound3d` plays the 2D game's sound for it. Don't import
  `src/audio` in the runner: on phones it is a script of its own and would get a second copy that ignores the mute setting.
- **Staying in 3D**: after a 3D run the end card's buttons open the 3D version of the next level or boss, where there is
  one (`onward` in cards.ts).
- **Statistics**: `level_start`, `level_end` and `level_fail` carry `view: '3d'`. The 3D Bandit chase now also counts for
  achievements and missions (`finishBoss3d` never called `recordRun`).

## The rest of the 2D levels' play (Dec 27)
- **Mini-challenges**: the runner sends the events of `src/challenges.ts` (`event('jump:log')`, `duck:`, `treat`, `air-treat`, `spring`,
  `ride`, `sky`) through `Play3d.onEvent`; the game counts and pays them (`countChallenge`) and `goals` draws them. `watchClear`
  decides that an obstacle was cleared: jumped or slid under without a bump, not passed overhead on a ledge or the bus.
- **Judges** (Dog Show, `judges` in levels3d.ts): 5 points for each course piece cleared, 10 for a 10.
- **Lane lesson**: the first run from behind starts with a clear stretch and shows the swipe until it's done or 8 s are up
  (`fetch-dash-3d-lanes` in localStorage).
- **Bandit steals the ball** at the end of Main Street until his chase is won (`Play3d.thief`, `updateThief`).
- **Features** (`features` in levels3d.ts, `putFeature`): each gets a clear stretch before and after it.
  - `climb` (Hilltop): four ledges up to 2.2 m. A `Deck` is anything to run on top of; the pet jumps up through it and lands on it from
    above, so a missed jump costs nothing. The low road runs in front of the ledges with two things to jump. A golden treat (100 points)
    ends the top one.
  - `bus` (Main Street): waits in the right lane behind a springboard, carries the pet 75 m over the street, then drives off ahead.
    The other lanes go on as usual. Built in code (`makeBus`).
  - `strip` (Main Street): 2.6 s at 1.35 times the speed, with ten treats after it.
- **Ducks** (Open Meadow, an obstacle kind): cross two lanes at a waddle; jump them or steer around.
- **Super bounce**: a jump that lands right on a springboard. The second board of an Open Meadow run is gold: it goes to the 2D game's
  secret sky run (`Play3d.sky`, `GameScene.sky3d`) and back into the 3D run. On other boards the 2D prizes are paid at once.
- **Smoke test**: `npm run smoke -- --3d` plays all five levels and Bandit to the end card with the runner's bot
  (`__fd3dTest.play`), checks Back, the ledges and the bus, and goes up to the sky run and back. It uses painted cards and a
  box for the pet, as the models aren't in the repo.

## Bonuses and power-ups (Dec 27)
The 2D rules, with the 2D numbers (`src/powerBonuses.ts`, which has no imports, so the runner can share it).
- **Power bones**: the first at about 130 m, then every 230 to 330 m. One takes the place of the treats at its spot (`addPower`), so
  the trail never holds more than before. Zoomies, Magnet Bone, Bubble Shield and Double Treats, each with a badge under Quit (`P`,
  `startPower`, `updateBonuses`). Speed strips start a short burst of the Zoomies.
- **Letters**: four on the trail in place of a treat (`letterInto`), one buried at the first sniff spot; let past there, it comes back
  on the trail. A second full set in a day's replay wins the replay chest. The second sniff spot has gold treats or a bonus.
- **Treat streak**: x2, x3 and x4 points from 10, 25 and 50 treats in a row. A bump or a treat let past in the pet's lane ends it.
- **Start card** (`openReady3d` in cards.ts): the 2D bonus shop, same prices; paid when the run begins (`onStart`). Not on the very
  first run or a boss chase. After a loss it can offer the free bonus for a video.
- **Save me** (`GameScene.saveMe3d`, `askSave`): the 2D card over the stopped 3D run (`#ui.over3d`), once a run.
- **Double Treats** adds `extraTreats` to the jar, not to the treats star.

Treats offered per run, the average of 40 runs. `treats` (share of gaps with treats) and `treatRow` in levels3d.ts set the 3D
figures. The treat packs and wardrobe were priced from the 2D ones, so measure again (`__fd3dTest.measure(art, meters)`) after
changing what is on the trail.

| Level | 2D | 3D before | 3D now |
|---|---|---|---|
| Park Trail | 51 | 52 | 52 |
| Dog Show Agility | 66 | 48 | 69 |
| Open Meadow | 74 | 74 | 76 |
| Hilltop | 103 | 69 | 103 |
| Main Street | 101 | 53 | 102 |

Not in 3D: seasonal event items.

## A fairer Bandit chase (Dec 28)
Don's clip: Bandit rode 6 m ahead and his things reached the pet in about 0.5 s (1.2 s in 2D). `BOSS` in runner.ts:
- He rides at 84% of the screen's width, whatever the phone's shape (`bossHome`).
- A rolling or flying thing takes about 1.25 s to arrive on any screen (`throwV`), after a wind-up pose of 0.35 s; what he drops lies there.
- `gapMs` counts from one thing reaching the pet to the next, and the chase keeps one speed, both as in 2D.
- Signs: slide over each thing that flies, jump over the first of the others. The lid and peel are lit so they show on the dusky street.
