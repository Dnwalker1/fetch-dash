# Painted pet sprites

The in-game pet can be drawn from a painted sheet instead of the code-drawn
pet. The first one is Chewy, a golden retriever with a sloth riding on its back.
The code for it is in `src/art/sheets.ts`.

## The plan

A library of run sheets by body type, picked to match the photo and tinted to
the pet's colors:

- Dogs (about 11): retriever (feathered), lab (smooth), shepherd, husky,
  small fluffy, small smooth, doodle, bulldog or pit, dachshund, hound, spaniel.
- Cats (about 4): short-hair, long-hair, chunky, slim.

Each is painted in a light, neutral coat so the game can tint it. Markings
(white chest, socks, tabby stripes) are painted as separate layers that can be
turned on or off. Colors that don't tint well (black, dark brown) get a dark
version of the sheet.

Design Your Pet already looks at the photo, so it can return a body type and
the main colors with the portrait. The game then picks the sheet
(`sheetForBodyType`) and the tint, and the player can change either on the
hero card.

A character sheet like Chewy is one pet painted in its own colors. It's
shown as painted, without a tint.

## What each sheet needs

Put the files in `public/art/pets/<id>/`:

| File | What |
| --- | --- |
| `run.webp` | All run frames in one row, same size cells |
| `jump.webp` | The jump pose |
| `slide.webp` | The slide pose |
| `run-<marking>.webp`, `jump-<marking>.webp`, `slide-<marking>.webp` | One set per marking layer: the same cells, transparent except the marking |

- Paint at 2x the in-game size: the pet is 56 px tall in the game, so a run
  cell is 112 px tall.
- Paws on the bottom edge of each cell and the nose toward the right.
- Transparent background, with the body fully opaque. Chewy's first sprites
  came out partly see-through (about 80% opaque), so the scenery showed through
  the fur. I made them solid when adding them. Check the alpha on new sheets.
- 8 run frames worked well for Chewy (extend, front-land, contact, gather-a,
  gather-b, push, back-drive, reach), at 16 frames per second.

Then add an entry to `SHEETS` in `src/art/sheets.ts` with the cell size, frame
count, `coat` ('tint' or 'fixed'), any `markings`, the `dark` variant id, and
`fit` and `originX`. `fit` sets the size next to the drawn pets. `originX` sets
where the hit box sits across the picture. Long dogs sit back so the nose
doesn't reach far past it.

## Extra poses

Beyond run, jump and slide, each layer (and Chewy's sheet, and the cat) can
have these, named `<layer>-<pose>.webp` (Chewy: `<pose>.webp`). They load per
level (see `posesFor` in `GameScene.ts`) and each is used only once every
layer of it has loaded; otherwise the game falls back to the run, jump and
slide pictures.

| Pose | Cell | Frames | Used for |
| --- | --- | --- | --- |
| `back-run`, `back-lean-left`, `back-lean-right` | 189 x 112 | 8 | runs into the screen |
| `back-jump` | single | 1 | runs into the screen, in the air |
| `ready` | 189 x 150 | 4 (tail wag) | waiting to start, standing still |
| `catch` | 189 x 150 | 4 | the finish: 0-1 trot with the ball, 2-3 brake and stand |
| `swim` | 189 x 112 | 6 | paddling (water line 38 px above the bottom) |
| `dive` | single | 1 | diving under (same water line) |

Card pictures (512 x 512, fully painted, not tinted) are `card-<coat>.webp`,
plus `-<group>-<option>` for a shape that isn't the breed's first (for
example `card-blue-merle-ears-prick.webp`). Chewy's is `card.webp` and the
cat's `card-<palette>.webp`. The hero card and the photo box show them when
the player has no portrait.

## Refined bodies (3 Dec 2026)

Twelve of the later bodies (Golden, Terrier, Husky, Fluffy, Spaniel, Doodle,
Athletic, Bully, Small smooth, Corgi, Long-hair cat) were repainted with the
OpenAI image model by `tools/mypet/refine.py`. Each body's neutral coat layer
(and its black coat, ears and tails) was sent as one grid with the first six
breeds' cards as the style reference, cut back to the old outline, turned
back to gray at the old brightness (so every tint still gives the same coat
color) and kept the old paint under the eyes and nose. Outlines of every
coat, ear, tail, painted and bandana layer in those folders and the three
short-hair cat folders were anti-aliased (stair steps came from upscaling).
Pet maker cards for the same bodies were repainted by `tools/mypet/cards.py`,
four per call, from each look's ready pose. White Bully now uses the refined
layers instead of its old repaint (dark ears and paws from behind).
Cost: about $3.70 for the layers and $1.39 for 121 cards.

## Faces and new bodies (3 Dec 2026, later)

Don's review of the likeness test: doubled eyes, cat faces turned toward the
viewer, and no body for flat-faced pets.

- **Doubled eyes, two causes.** (1) The Husky (`spitz`) and Shepherd (`gsd`)
  coat layers had an old round eye socket painted on the cheek under the real
  eye. `tools/mypet/ghosteye.py` finds it in every side-view frame and paints
  it out (`coat` and `coat-black`). (2) My Pet sent the frames to the image
  model without the eyes and nose, so the model painted its own eye wherever
  it liked and the game's eye went on top. It now sends the eyes and nose too
  (`--face show`, the default) and the prompt asks for one eye, in that spot.
- **Cats painted face-on.** The paint prompt now asks for a strict side view
  with one eye showing. Persians, calico and Maine Coon re-ran clean.
- **New bodies, grown from the nearest one** with `tools/mypet/newbody.py`:
  the model redraws every frame of the base body as the new breed (same pose
  and legs, new head, ears and build) and the new outline is kept.
  - `pug` (from `frenchie`): coats fawn, apricot, silver (tints) and black
    (painted). The dark muzzle and the eyes are painted into the coat layer,
    so `detail` only holds the ball.
  - `cat-persian` (from `cat-longhair`), CAT_BODIES id `persian`: flat face,
    small low ears. Pattern layers are the long-hair's, cut to the new outline.
  Cards came from `cards.py`. In the pet maker: Pug after Frenchie, Persian
  after Long-hair (the search names moved with them).
- Re-run of the four pug and Persian photos: both pugs now match the Pug body
  instead of the Frenchie, both Persians the Persian body.

## Seven more bodies and matching rules (3 Dec 2026, evening)

Same `newbody.py` route, each grown from its nearest body:

| Body | From | Coats (tints, plus painted black) |
| --- | --- | --- |
| `bulldog` (English Bulldog) | `bully` | fawn, white, red |
| `dane` (Great Dane, fit 1.2) | `athletic` | fawn, blue |
| `jrt` (Jack Russell, fit 0.8) | `smallsmooth` | white, tan |
| `papillon` (fit 0.75) | `fluffy` | white, red, sable |
| `bullterrier` | `bully` | white, red, brindle |
| `sighthound` (Greyhound, fit 1.05) | `athletic` | fawn, gray, white |
| `cat-exotic` (CAT_BODIES `exotic`, fit 1.05) | `cat-chunky` | the chunky cat's patterns |

- `cards.py` now adds a breed rule to the card prompt ("every pet here is a
  Papillon, keep that head and ears") because the first Papillon and Bull
  Terrier cards drifted back to the base breed's head.
- The match prompt has shape rules: flat face goes to Pug, Bulldog, Persian
  or Exotic; a Husky look to Husky, not Shepherd; Siamese, Oriental and
  pointed cats to the slim cat; short coats to short-hair bodies; small dogs
  never to the Collie; very tall dogs to Great Dane; Greyhound and Whippet to
  Greyhound.
- Re-run of ten photos that scored 2 or 3: the bull terrier, Great Dane,
  Russian toy, sitting husky and silver tabby came out clearly better. Still
  missing: a leggy hound (Walker, Foxhound) and a setter body; a Yorkie mix
  still lands on the terrier, and a Jack Russell mix with upright fringed ears
  matched the Papillon.
- The first Greyhound kept the Athletic body's drop ears and looked like a
  Lab. It was repainted without the ear layer in the reference and with a
  leaner description (deep chest, high tuck, folded rose ears).
- Cost: about $1.64 for the seven bodies (Greyhound twice) and $0.37 for their cards.

## Walker hound and Setter (4 Dec 2026)

Two more bodies from `newbody.py`, about $0.48 with their cards:

| Body | From | Coats |
| --- | --- | --- |
| `walker` (Treeing Walker, Coonhounds, Foxhounds; fit 1.1) | `athletic` (drop ears, natural tail) | tan, red, lemon (tints) and black-and-tan (the painted dark coat came out black and tan, so it is named that) |
| `setter` (Irish, English, Gordon) | `golden` | Irish red, mahogany, white (tints) and black |

Wardrobe layers from `wardrobe_fit.py`. In the pet maker's search, "hound",
"coonhound" and "foxhound" now find the Walker hound, and "setter" the Setter.

## White markings (tool, 4 Dec 2026)

`tools/mypet/whitemarks.py <body>` sends a body's frames tinted brown and has
the image model add a white chest, socks, blaze and tail tip, then cuts that
white into `mark-chest`, `mark-socks`, `mark-blaze` and `mark-tailtip` layers
(by where it sits on the body). A body offers them in the pet maker's Extras
once its `features` in breeds.ts lists them. Tail tips are skipped on bodies
with tail options, since the tip would only fit the default tail.

## Mastiff and Tibetan Mastiff (10 Dec 2026)

Two giant bodies from `newbody.py`, asked for by Don with photos of an English
Mastiff, a brindle Cane Corso and a red Tibetan Mastiff. Before this they fell
to the Great Dane or the Bully body.

| Body | From | Coats |
| --- | --- | --- |
| `mastiff` (English Mastiff, Cane Corso, Bullmastiff, Dogue de Bordeaux, Boerboel; fit 1.2) | `dane` | fawn, apricot, gray (tints, the dark mask is painted into the coat), brindle (`coat-brindle`, painted in full color) and black |
| `tibetan` (Tibetan Mastiff, Leonberger, Caucasian Shepherd, fluffy giants; fit 1.2) | `spitz` (soft ears) | red, gold, cream, blue gray (tints), black and tan (`coat-blacktan`, painted in full color) and black |

- `newbody.py` can now paint extra coats in full color (`extra` in its NEW
  table): each is its own untinted layer, `coat-<name>`, cut to the light
  coat's outline. A coat like that gives its chip colors in breeds.ts
  (`swatch`, `swatch2`).
- `own_ball`: the base body's ball sits where the old mouth was, so on these
  two the ball the model painted in the new mouth is cut out of the light
  painting and kept in `detail` (it is taken out of every coat).
- White chest, socks, blaze and tail tip (`whitemarks.py`), cards (`cards.py`),
  Elon's wardrobe fitted (`wardrobe_fit.py`), bandana and cape repainted by
  OpenAI (`wardrobe_paint.py`), sloth size in `SLOTH_FIT`.
- Match prompt: heavy short-coated mastiffs go to Mastiff, maned giants to
  Tibetan Mastiff, when the game's list has them (older apps keep the Great Dane rule).
