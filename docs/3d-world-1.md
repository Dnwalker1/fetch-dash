# 3D World 1: Hometown in 3D (December 2026)

All five Hometown levels and the Bandit chase have a 3D version, played from the trail map's
"3D ▶" button (test builds and `?3d=1` only; dogs only, as the chihuahua, for now). 2D stays the
default. Test page: `3d.html` (all five levels and the chase, either camera).

| Level | Camera | What's 3D about it |
| --- | --- | --- |
| 1 Park Trail | side | as before |
| 2 Dog Show Agility | behind | mown show ring with chalk lines, white show fence and grandstands along the course; bar jumps, tyres (jump through), weave poles down a lane (change lanes), tunnels (slide through), cones |
| 3 Open Meadow | behind | the trail bends left and right ahead, gentle real hills, springboards (run up one for a big jump) |
| 4 Hilltop Trail | side | real hills up to 4 m: slower uphill, faster down, the pet tips with the slope |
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
hills ahead. The run starts at 7 m/s (behind view: 9), and a jump lasts 0.75 s (0.56 s). A jump pressed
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

Chewy and ten popular breeds (Lab, Golden, Shepherd, Frenchie, Doodle, Dachshund, Beagle, Bulldog,
Corgi, ginger cat) plus the first chihuahua, all rigged Meshy quadrupeds with run clips, on the models
site as `<name>.glb`. `pet3d` in GameScene.ts picks one: Chewy for Chewy, each pet maker body its nearest
breed (`BREED_3D`), any other dog by size, every cat the ginger cat. Coats aren't matched yet. The test
page (3d.html) has a pet picker. A long, low pet is sized by its length (`PET_LONG` in runner.ts).
