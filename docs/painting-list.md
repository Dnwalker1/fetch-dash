# Painting list (OpenAI)

The one list of pictures waiting to be painted. From 3 December 2026 all painting goes to
OpenAI (Don). **Nothing is sent until Don says the OpenAI account is funded.** Until then
each picture below is painted in code as a stand-in, at the same size and pose, so the game
runs and a painted file drops in later with no code change.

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

Rough cost: about 15 to 30 cents a picture.

## New bosses (PR 2, folder `boss`)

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

## Still to add

- The last five new levels' scenery, props and critters (PR 4).
- The six new bonus games' art (PR 5).
- Earlier wishes still open: rear-view slides (docs/horizon-3d.md, rear-view notes in
  project memory), horizon depth art.
