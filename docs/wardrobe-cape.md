# Wardrobe back items (hero cape)

Optional doc (not in Don's spec). It covers how the cape works in code and what to paint for a new body.

## How it works

- `src/art/cape.ts` lists the back items (`BACK_ITEMS`). For now that is just the hero cape: layers `acc-cape` (tinted) and `acc-cape-detail` (never tinted).
- The pick is saved on the pet as `back: { id: 'cape', color }`. `color` is a `CAPE_COLORS` name: `blue` (the bandana's blue, `#2F6FB5`, the default), one of the other bandana colors, or `rust` (the Arcade Hero cape, `#A85433`, a selectable option). `validBack` cleans saved data.
- It is its own slot, so it can be worn with a neck item and a face item.
- **Draw order:**
  - Dogs: body (coat and markings), cape, neck item, ear and tail options, tail tip and muzzle marks, bandana slot, `detail`, face item.
  - Cats: coat and markings, cape, neck item, `detail`, face item.
  - Painted sheets (Chewy): markings, cape, neck item, face item.
  - So tails, tail options and drop ears always show over the cape.
- `BACK_HIDDEN` is a per-pet hide list like `NECK_HIDDEN`. It is empty: Don confirmed Chewy keeps the cape showing.
- `backIconUrl(id)` is the menu icon, `art/wardrobe/<id>-icon.webp`, 256 x 256, painted in the default bandana blue.

## What to paint for a new body

- `acc-cape-<pose>.webp` and `acc-cape-detail-<pose>.webp` for all 11 poses, the same size and frame count as the body sheet, lined up with it.
- **Shape (side views):**
  - It starts just behind the nape and follows the topline back.
  - It ends before the tail root.
  - It drapes over the near side, deeper toward the back end.
  - It never goes in front of the nape or above the head, so a head topper (like Chewy's sloth) stays clear.
- **Motion:**
  - run: the free end lifts and flutters back, with less lift on the bunched frames.
  - jump and slide: it trails back.
  - ready and catch: it hangs down, with gentle folds.
  - swim: it trails flat behind on top of the water.
  - dive: empty.
- **From behind:** it covers the upper back, from the neck row down, a little wider at the hem, and swings with the lean. Leave a cat's tail clear (the tail rises over the back).
- **Colors:**
  - Paint the tinted layer light neutral (like `coat`), with folds as light and dark shading only.
  - Outlines are a darker shade, never black. No baked shadow.
  - The detail layer is a small gold clasp at the end of a short neck tie, in side views only.
- **No logos or emblems.**

## Repainted with OpenAI (Dec 4 2026)

`tools/mypet/wardrobe_paint.py` paints the cape on each body the same way as the bandana (see wardrobe-neck.md): fastened at the base of the neck, over the shoulders and back, ending before the tail. It streams back and ripples in the run, billows in the jump, trails flat in the slide and floats on the water in the swim. On top of the painting, the loose end flutters a little from frame to frame in the run, swim, ready, catch and the views from behind (`flutter` in the tool). The clasp layer (`acc-cape-detail`) is left empty on repainted bodies. Pilot bodies: chewy, lab, smallsmooth, dane, cat.
