# Painting list

The one list of pictures waiting to be painted. On 3 December 2026 Don split the painting:
**Elon (Grok) paints the backgrounds, obstacles, props, bosses and bonus-game art** (all of
this list), and the pets stay with OpenAI. Elon's copy, in five batches by priority:
https://claude.ai/artifact/MxXb48b5SWmccRxsEyE2vj. Until a picture comes back it is painted
in code as a stand-in, at the same size and pose, so the game runs and a painted file drops in
later with no code change.

**All 165 are painted (Elon, batches 1 to 5, 3 December 2026) and in the game.** The new
levels' strips are in `public/art/l<art>/` (shown at `scale: 0.5`, so the 2048 px files show
at the stand-in's 1024 game px), the runs' tiles and near things in `public/art/horizon/`, and
the rest in `props/`, `bonus/` and `boss/`, all shrunk with `tools/shrink-art.py`. The painted
moon was taken out of Pumpkin Patch Night's far strip, since the level's own moon is drawn in code.

When a picture comes back:

- Save it as `public/art/<folder>/<key>.webp` at **exactly 2x** the size listed here (the
  sizes below are game pixels, the files are twice that), with a transparent background.
- Add its key to the folder's list in `src/art/artFiles.ts`. The code-painted stand-in then
  steps aside (and comes back by itself if the file ever fails to load).
- Match the house style of the bosses already painted (Bandit, Big Honk, Billy, Vroom-9000 in
  `public/art/boss/`): soft painted storybook look, warm outlines, lit from the upper left,
  friendly and cheeky rather than scary. Send one of those with each request as the style
  sample.
- Tick it off here.

## New bosses (PR 2, folder `boss`)

**Done:** all 22, plus Vroom-9000's three views from behind (`vroom-ride-back`,
`vroom-throw-back`, `vroom-dizzy-back`, 432 x 320 files), painted by Elon (batch 1, 3 December)
and listed in `BOSS_ART`.

The ride, throw and dizzy poses are one character in one framing (the throw and dizzy are
the ride picture with the pose changed), facing **left**. The run pose faces **right**.
The things they throw are small props, centered, facing left if they have a front.

### Ollie the River Otter (Seaside)

| Key | Size (game px) | What |
|---|---|---|
| `otter-ride` | 170 x 150 | A sleek brown river otter upright in the water, facing left, head and chest out, hugging a tennis ball to its chest, cheeky grin. The bottom 30 px are below the water line (paint the body down to the bottom edge; the water covers it). |
| `otter-throw` | 170 x 150 | Same, one paw flung up and forward (throwing), the ball tucked under the other arm. |
| `otter-dizzy` | 170 x 150 | Floating on its back, belly up, feet and tail in the air, swirly eyes, little stars round its head, the ball resting on its belly. |
| `otter-run` | 150 x 90 | Galloping along the riverbank facing right, the ball in its mouth (ball center at 86% across, 50% down). |
| `boss-driftwood` | 72 x 34 | A chunk of pale driftwood, floating (bottom 8 px under water). |
| `boss-pail` | 46 x 42 | A red sand pail with a handle and a yellow star, floating upright. |
| `boss-fish` | 54 x 30 | A silver-blue fish leaping, facing left, mid-flip. |

### Hoot the Night Owl (Winter Nights)

| Key | Size (game px) | What |
|---|---|---|
| `owl-ride` | 150 x 132 | A brown great horned owl flying toward the viewer and a little left, wings spread wide, big glowing yellow eyes with a scowl, a tennis ball held in its talons at the bottom. The eyes sit at 48% across, 30% down (the glow is drawn there). |
| `owl-throw` | 150 x 132 | Same, one wing swept forward (dropping something). |
| `owl-dizzy` | 150 x 132 | Landed in a heap on the ground, wings drooping, swirly eyes, stars round its head, the ball let go at its feet. |
| `owl-run` | 140 x 150 | Flying low facing right, the ball in its talons near the bottom (ball center at 46% across, 90% down); clear space under it. |
| `owl-eyes` | 64 x 30 | Just the two glowing yellow eyes with a soft glow (drawn over the dark). |
| `boss-pinecone` | 40 x 46 | A brown pinecone. |
| `boss-acorns` | 58 x 32 | A little heap of five acorns, standing on the bottom edge. |
| `boss-twig` | 62 x 26 | A twig with three leaves, flying left, a couple of speed lines. |

### Zorp's Space Saucer (Outer Space)

| Key | Size (game px) | What |
|---|---|---|
| `saucer-ride` | 190 x 140 | A classic silver flying saucer with a glass dome, a small green three-eyed alien (Zorp, eyes on stalks, cheeky) inside looking left, colored lights round the rim, a little claw underneath holding a tennis ball. The disc sits about 60% down. |
| `saucer-throw` | 190 x 140 | Same, tilted a touch, red lights flashing, a zapper poking out the front with a green glow. |
| `saucer-dizzy` | 190 x 140 | Tilted, sputtering grey smoke, Zorp with swirly eyes, stars round the dome, the claw hanging open (no ball). |
| `saucer-run` | 170 x 200 | Hovering at the top facing right, a pale green tractor beam down to the ground with the ball floating at its foot (ball center at 50% across, 92% down). |
| `boss-meteor` | 64 x 44 | A grey space rock with a flaming orange tail streaming to the right (it flies left). |
| `boss-junk` | 62 x 44 | A small broken satellite: gold body, two blue solar panels, a bent antenna. |
| `boss-zap` | 58 x 26 | A glowing green energy ring flying left, with speed lines. |

(The boss start and end cards use the ride picture, so nothing else is needed per boss.)

## New side-on levels (PR 3)

Scenery strips are seamless left to right (the right edge runs into the left), 1024 game px
wide, sky clear (transparent) above. Save them as `public/art/l<art>/far.webp` and
`mid.webp` and give the level's layer a `src` (as the older levels have); they are painted in
code in `src/art/worldArt.ts` until then. Props go in `public/art/props/` and are added to
`PROPS` in `src/art/artFiles.ts`. The three rides are not loaded from files yet: when they come
back, add them to `PROPS` and queue them with the level's other art (a small code change).

### Scenery (far and mid strips)

| Key | Size (game px) | What |
|---|---|---|
| `w24-far` | 1024 x 190 | Dog show: striped grandstands full of a cheering crowd, bunting and flags on top. |
| `w24-mid` | 1024 x 120 | White ring fence, rosette signs, a hedge behind. |
| `w26-far` | 1024 x 170 | Frozen pond at night: snowy pine hills under the moon. |
| `w26-mid` | 1024 x 110 | Snowy bank: little log cabins with warm windows, pines. |
| `w28-far` | 1024 x 230 | City skyline at sunset, lit windows, water towers. |
| `w28-mid` | 1024 x 150 | Nearer rooftops: water towers, antennas, satellite dishes, a stair hut. |
| `w29-far` | 1024 x 230 | Carnival at night: Ferris wheels, coaster track, big top tents, string lights. |
| `w29-mid` | 1024 x 130 | Game booths with striped awnings and prize plushies. |
| `w31-far` | 1024 x 230 | Misty rainforest canopy, tall trunks. |
| `w31-mid` | 1024 x 170 | Treehouse platforms with rope rails on the trunks, hanging vines. |
| `w32-far` | 1024 x 170 | Night farm hills, a barn silhouette, a big moon. |
| `w32-mid` | 1024 x 120 | Wooden fence, corn stalks, a few glowing pumpkins. |
| `w35-far` | 1024 x 440 | Print shop wall (indoors, no sky): steel beams, tall windows, shelves of folded shirts, a "Goodwookie Print Shop" sign. |
| `w35-mid` | 1024 x 150 | Print tables and a conveyor, a rack of printed shirts on hangers. |

### Props and rides

| Key | Size (game px) | What |
|---|---|---|
| `agility-bar` | 74 x 46 | Agility bar jump: two striped wings, a red and white bar. |
| `tyre` | 66 x 76 | Agility tyre jump: a tyre in a yellow frame. |
| `weave` | 96 x 42 | Weave poles: six striped poles on a base. |
| `agility-tunnel` | 130 x 44 | The top of a blue fabric agility tunnel (the pet slides under), hanging. |
| `tunnel-hoop` | 8 x 88 | The tunnel's support pole. |
| `judge-card` | 58 x 44 | A white score card held up (the score is written by the game). |
| `ice-hole` | 150 x 28 | A hole in the ice, dark water, cracked edges. |
| `ice-fish` | 40 x 16 | A fish shadow under the ice. |
| `chimney` | 48 x 72 | A brick chimney with a cap. |
| `ac-unit` | 62 x 42 | A rooftop air conditioner with a fan grille. |
| `roof-gap` | 140 x 34 | The gap between two roofs (dark drop, edges of both roofs). |
| `jack-o` | 42 x 40 | A carved, glowing jack-o'-lantern. |
| `lantern-glow` | 120 x 120 | A soft orange glow (drawn over the dark). |
| `scarecrow` | 56 x 82 | A friendly scarecrow on a post. |
| `press` | 124 x 60 | The print press head (the pet slides under it), facing down. |
| `press-leg` | 12 x 110 | The press's steel leg. |
| `paper-roll` | 52 x 46 | A big roll of white paper on its side. |
| `shirt-cart` | 66 x 52 | A wheeled cart piled with folded shirts. |
| `popcorn` | 50 x 66 | A red and white popcorn cart. |
| `print-shirt` | 56 x 52 | A plain white T-shirt (the pet's picture is put on it by the game). |
| `ride-lift` | 200 x 70 | A window washer's platform with rails, hung from two cables. |
| `ride-coaster` | 230 x 90 | A red roller coaster car on its rails, smiley face on the front. |
| `ride-zip` | 150 x 110 | A zip-line trolley with a wooden seat hung below. |

## The last five levels (PR 4)

Same rules as PR 3. The runs into the screen also need their ground tiles: 512 x 512
**files, not doubled** (the game tiles them texel for texel, and the graphics card needs a
power of two, so these are the one exception to the 2x rule), seen from straight above, tiling top to bottom (the trail tiles) or both ways (the
land); they go in `public/art/horizon/` and are listed in `HORIZON_ART` in
`src/art/artFiles.ts`.

| Key | Size (game px) | What |
|---|---|---|
| `w25-far` | 1024 x 230 | Ski Slope: snowy peaks against a blue sky. |
| `w25-mid` | 1024 x 150 | Snowy slope with chalets, pines and a chairlift (towers, cable, red chairs). |
| `w27-far` | 1024 x 200 | Coral Reef: deep blue rocks far off, shafts of light from the surface. |
| `w27-mid` | 1024 x 150 | Coral, brain coral and kelp on the sand, little bubbles. |
| `w30-far` | 1024 x 230 | Mine Cart Caverns: a rocky mountain with timber-framed mine entrances and a trestle. |
| `w30-mid` | 1024 x 150 | Cave wall with timber props, lanterns and crystals. |
| `w33-far` | 1024 x 260 | Asteroid Belt: stars, a big ringed purple planet, far rocks. |
| `w33-mid` | 1024 x 140 | A band of tumbling rocks. |
| `w34-far` | 1024 x 240 | Comet Run: stars, a little blue planet, the comet's glowing tail. |
| `w34-mid` | 1024 x 140 | Icy ridges and ice spires. |
| `hz-ground-snow` / `hz-road-snow` | 512 x 512 | Deep snow; a groomed piste with ski tracks down each of the three lanes. |
| `hz-ground-mine` / `hz-road-mine` | 512 x 512 | Rocky cave floor with crystal chips; three mine-cart tracks on sleepers. |
| `hz-ground-comet` / `hz-road-comet` | 512 x 512 | Icy crust with craters; a smooth ice lane with glowing lane lines. |
| `hz-flag` | 30 x 70 | A slalom flag on a pole (white; the game tints it red or blue). |
| `mine-beam` | 180 x 150 | A timber frame over one track, low enough to duck under, seen from behind. |
| `mine-post` | 40 x 150 | A timber prop with a hanging lantern. |
| `crystal` | 60 x 70 | A cluster of glowing crystals. |
| `hz-cart` | 110 x 70 | The mine cart from behind (the pet rides in it; its legs are hidden by the tub). |
| `jelly` | 50 x 60 | A friendly pink jellyfish. |
| `puffer` | 52 x 46 | A puffed-up pufferfish, facing left. |
| `asteroid` | 70 x 60 | A lumpy space rock with craters. |
| `fuel-cell` | 34 x 44 | A glowing green fuel canister with a lightning bolt. |

## The six bonus games (PR 5)

Same rules: stand-ins are painted in code (`src/art/bonusArt2.ts`) and step aside for a
file. Beach Disc Toss's and Space Fetch's yards are the same sizes and shapes as Backyard
Toss's (see the list at the top of `src/scenes/BonusScene.ts`: the lawn is a trapezoid, 470
wide at the back fence and full width at the bottom of the screen; the side picture is
flipped for the right side). They go in `public/art/bonus/` with the Backyard Toss pictures
and are added to the bonus art list in `src/art/artFiles.ts`. The side-on games' backdrops
are 1280 wide (wide enough for the widest phone) with the ground from y 462.

| Key | Size (game px) | What |
|---|---|---|
| `beach-sky` | 960 x 140 | Beach Disc Toss: blue sky with puffy clouds, the sea out to the horizon with a sailboat, a line of surf along the bottom (where the sand starts, y about 118). |
| `beach-lawn` | 960 x 422 | Smooth sand, a few shells and pebbles, faint ripples; the same trapezoid as the lawn. |
| `beach-hedge` | 300 x 422 | A sand dune with beach grass down the left side (flipped for the right). |
| `frisbee` | 28 x 28 | A bright orange flying disc seen from above at a slight angle. |
| `moon-sky` | 960 x 140 | Space Fetch: black sky full of stars, Earth hanging in it, the Moon's grey horizon along the bottom. |
| `moon-lawn` | 960 x 422 | Grey moon dust with craters of all sizes, the same trapezoid. |
| `moon-hedge` | 300 x 422 | A ridge of grey boulders down the left side. |
| `mini-rain-bg` | 1280 x 540 | Treat Rain: a sunny backyard with a soft rainbow, green hills, a white picket fence; grass from y 462. |
| `mini-firefly-bg` | 1280 x 540 | Firefly Catch: a summer night, stars and a big moon, dark trees, a dark lawn from y 462. |
| `mini-snow-bg` | 1280 x 540 | Snow Dig: a snowy yard, a snowman on the left, a little red house with a snowy roof and lit windows on the right; snow from y 462. |
| `mini-flirt-bg` | 1280 x 540 | Flirt Pole / Feather Wand: a park at golden hour, low sun, round trees; grass from y 462. |
| `broccoli` | 32 x 36 | A head of broccoli (falls in Treat Rain: not a treat!). |
| `sponge` | 34 x 26 | A yellow bath sponge with a green scrub side. |
| `snow-mound` | 90 x 34 | A small snow pile with a faint golden glow (something is buried in it). |
| `toy-duck` | 30 x 28 | A yellow rubber duck. |
| `toy-ring` | 30 x 30 | A red and white rubber ring toy. |
| `toy-rope` | 34 x 22 | A knotted rope toy. |
| `lure-pom` | 28 x 28 | The flirt pole's pink fluffy pom (dogs). |
| `lure-feather` | 26 x 40 | The feather wand's blue feather (cats). |
| `mini-star` | 28 x 28 | A gold star to collect. |
| `mini-glow` | 40 x 40 | A firefly: a small body with a soft yellow-green glow (the game tints the gold ones). |

## The secret sky run (3 December, folder `bonus`)

A super bounce on a level's gold springboard (one per world: Open Meadow, Sunset
Beach, Blossom Garden, Sunny Farm, Snowy Night, Carnival Midway, Moon Run) throws
the pet up to a short run along the tops of the clouds (`src/scenes/SkyScene.ts`). All five
painted by Elon (batch 6, 3 December) and in the game; the code stand-ins stay as the fallback:

| Key | Size (game px) | What it is |
| --- | --- | --- |
| `springboard-gold` | same as `springboard` | The springboard in gold and cream, a little sparkly (today the game tints the plain one and adds a glow). |
| `sky-cloud` | 300 x 90 | A fluffy white cloud to run on, seen from the side, its flat walkable top 18 px down, soft blue shadow underneath. Laid side by side for long clouds, so the left and right ends should blend. |
| `sky-puff` | 220 x 80 | A soft far-off cloud for the backdrop (the game fades and tints it). |
| `sky-star` | 40 x 40 | The big gold treat: a shiny gold star. |
| `sky-bg` | 1280 x 540 | Optional: the sky above the clouds, blue at the top to warm gold low down, a big soft sun upper right. |

## The Boss Tower (11 December, folder `tower`)

The final level (`src/scenes/TowerScene.ts`, plan in `src/tower.ts`): a climb up a tower
of 7 floors, one per world, each with its boss throwing from a balcony, and the Golden
Ball on top. **All 21 painted by Elon (11 December) and in the game** (`public/art/tower/`,
listed in `TOWER_FILES` in `src/art/artFiles.ts`); the code stand-ins in `src/art/towerArt.ts`
stay as the fallback. The bosses
and their thrown things are the existing `boss` pictures. Same house style; no copying
any other game's look (no girders, barrels or apes): Fetch Dash's own materials per world.

| Key | Size (game px) | What it is |
| --- | --- | --- |
| `tower-ramp-1` | 420 x 48 | Hometown floor's ramp piece: backyard fence boards and porch roof shingles, top edge 8 px down. Tiled end to end along a slope, so the left and right ends must join. |
| `tower-ramp-2` | 420 x 48 | Seaside: weathered pier planks with rope (lifeguard-stand colors on the balcony). |
| `tower-ramp-3` | 420 x 48 | Wild Trails: a jungle branch wrapped in vines and leaves. |
| `tower-ramp-4` | 420 x 48 | Farm and Mountains: a hay-loft beam with tufts of hay. |
| `tower-ramp-5` | 420 x 48 | Winter Nights: an icy branch with snow on top and a tiny lantern glow. |
| `tower-ramp-6` | 420 x 48 | Big City: scaffolding planks and fire-escape grating, warm brick red and teal. |
| `tower-ramp-7` | 420 x 48 | Outer Space: a moon-rock ledge, pale grey with craters (a little satellite dish on the balcony). |
| `tower-balcony-1` .. `-7` | 260 x 80 each | The small ledge a boss throws from, sticking out of the tower's side, one per world in the same materials, top 14 px down, underside tapering in. |
| `tower-spring` | 80 x 40 | The spring pad at each ramp's high end: a red cushioned top on a coiled spring, sitting on the bottom edge. |
| `tower-flag-0` / `tower-flag-1` | 60 x 90 each | The checkpoint flag: down (furled, grey) and raised (a paw-print pennant flying). Pole at x 10, on the bottom edge. |
| `tower-pedestal` | 180 x 120 | The Golden Ball's stand at the summit: a gold and cream plinth with a paw print. |
| `tower-ball` | 64 x 64 | The Golden Ball: a shiny gold tennis ball with a paw print. |
| `tower-top` | 1024 x 300 | The summit platform seen from the side, walkable floor 220 px down, bunting and two poles; sky shows through above. |
| `tower-wall` | 256 x 256 | The tower's wall behind the ramps, tiled every way: pale stone blocks (the game tints it per floor), so keep it light and low in contrast. |

## Still to add

- Earlier wishes still open: rear-view slides (docs/horizon-3d.md, rear-view notes in
  project memory), horizon depth art.
