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

## Still to add

- The new levels' scenery (sky, far and mid layers), props and critters, as each level is
  built (PRs 3 and 4).
- The six new bonus games' art (PR 5).
- Earlier wishes still open: rear-view slides (docs/horizon-3d.md, rear-view notes in
  project memory), horizon depth art.
