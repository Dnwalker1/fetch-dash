# Wardrobe toppers

Toppers are wardrobe items that sit on the pet's head: the ball cap, flower crown, party hat, gold crown, Santa hat and witch hat (Elon), plus 16 more painted by OpenAI on Dec 13 2026 with `tools/wardrobe/paint_toppers.py` (6 for treats and one seasonal hat for every other month). Like the sloth (`docs/sloth-rider.md`), each one is painted once and laid over whichever pet picture is showing. So one picture fits every breed and the cat, in every pose, and future bodies too.

## How the game places them

- For every frame, `crownTop` (`src/art/topper.ts`) finds the top of the head: the highest spot where a disk 0.085 of the pet's height fits inside the outline. On side-on pets it looks in the front 40% of the body, and from behind in the middle half. Thin upright ears and a raised tail drop out, so the hat lands on the skull. (The sloth's `headTop` takes the ear tip.)
- Side-on (Dec 13), the search runs only from 0.42 to 0.1 of the pet's height behind the nose (the frontmost point in the top part of the picture), so a head-low runner (the Dane, the cat) doesn't get the hat on its neck. The seat moves 0.03 forward toward the brow, and the hat tilts along the slope of the skull there (80% of it, at most 0.45 rad).
- The topper's seat (the middle of its bottom edge) goes on that point, sunk into the head: 0.11 of the pet's height side-on, 0.08 from behind. It tilts and flips with the pet.
- A soft black copy of the topper, dropped 0.05 of the pet's height and cut to the pet's outline (a WebGL bitmap mask), is its shadow on the head (`topperShadeKey`). Not on the sloth.
- Headbands' legs are faded out in the side and back pictures (`fade_legs` in the paint tool), so the band seems to go round the head.
- Its size comes from the standing pet's height: the 256 canvas is 0.5 of it.
- With the sloth riding, the topper goes on the sloth's head at 0.8 size (`TOPPER.slothCrown`). Chewy's painted sloth is found by `crownTop` like a head.
- Poses: the side picture for run, jump, ready, catch and swim; the back picture for the runs into the screen; the flat picture for the slide. Toppers are hidden in the dive.
- Tinted toppers (ball cap, party hat) take one of the bandana colors. Their `-detail` pictures are never tinted.

All numbers are in `TOPPER` in `src/art/topper.ts`.

## What to paint for a new topper

| File | Canvas | Seat | Used for |
| --- | --- | --- | --- |
| `public/art/wardrobe/<id>-side.webp` | 256 x 256 | x 128, y 238 | side-on poses |
| `public/art/wardrobe/<id>-back.webp` | 256 x 256 | x 128, y 238 | the runs into the screen |
| `public/art/wardrobe/<id>-flat.webp` | 256 x 256 | x 128, y 222 | the slide (optional: without it the topper hides in the slide) |
| `public/art/wardrobe/<id>-detail-<view>.webp` | 256 x 256 | same | parts of a tinted topper that keep their color |
| `public/art/wardrobe/<id>-icon.webp` | 256 x 256 | - | the Wardrobe menu |

Paint it facing right, lit from the upper left, with outlines a darker shade of its own color (never black). Fully opaque where it's solid. A tinted part is painted light neutral gray.

The bottom edge is a gentle arch that hugs the skull. Paint it about the width of the head (about 170 of the 256 px side-on) and narrower from behind (about 130), so it sits between upright ears.

Add the topper to `TOPPERS` with `tint: true` if it takes a color.

## Painting one with OpenAI

`tools/wardrobe/paint_toppers.py` paints the side view with existing hats as a style reference, then the back view with the side painting as a reference, and fits both to the canvas. The flat picture and the icon are made from the side painting. Add the new id with its description and widths to `HATS` in the tool, run `paint <id>` then `fit <id>`. About 7 cents a hat.
