# Wardrobe neck items

The collar with bone tag (3), the bow tie (4), the winter scarf (10) and the GoodWookie bandana (11). Code: `src/art/neck.ts`.

## Files

Each body folder in `public/art/pets/<body>/` (16 dog bodies, the 4 cat bodies, and `chewy`) has, for each of the 11 poses:

- `acc-<item>-<pose>.webp`: the tinted part, painted light neutral gray like `coat`. The game tints it.
- `acc-<item>-detail-<pose>.webp`: parts that keep their own color (never tinted).

Items: `collar`, `bowtie`, `scarf`. The GoodWookie bandana has no tinted layer of its own: it uses the plain `acc-bandana-<pose>.webp`, tinted `GOODWOOKIE_NAVY` (0x1f3a63), plus `acc-goodwookie-detail-<pose>.webp` with the official logo.

The frames and cells match the body sheets: run 8, jump 1, slide 1, ready 4, catch 4, swim 6, dive 1, back-run 8, back-lean-left 8, back-lean-right 8, back-jump 1. Cells are 189 x 112, but 189 x 150 for ready and catch, 176 x 150 for jump and 198 x 79 for slide.

Texture keys follow the existing pattern: `pet-<body>-<layer>-<pose>`, for example `pet-golden-acc-scarf-detail-run`. Chewy's painted sheet loads them as `<layer>-<state>.webp` (see `sheetUrl` in `sheets.ts`).

Menu icons: `public/art/wardrobe/<id>-icon.webp`, 256 x 256, from `neckIconUrl(id)`.

## Drawing order

- Every neck item, the colored bandana and the GoodWookie bandana included, is drawn over the coat and its white markings and under the ear and tail options (`layersFor` in `breeds.ts`), so a drop ear hangs over it the way it does in life. (Before Dec 4 2026 the bandana was drawn over the ears, which is why it seemed to sit on the Lab's ear.)
- A pet wears one neck item at a time. While one is on, the colored bandana is not drawn.

## The bandana, repainted with OpenAI (Dec 4 2026)

`tools/mypet/wardrobe_paint.py` paints the plain bandana (`acc-bandana`) and the hero cape (`acc-cape`) on each body: the pet is drawn big and the image model adds the item in chroma green, worn the way a real pet wears it (the band round the base of the neck, under the jaw and behind the ears, the knot at the nape, the point over the chest). Only the green is kept and turned into the light gray layer the game tints. Key frames are painted (run 0, 2, 4 and 6, ready, catch, swim 0 and 3, jump, slide, dive, back-run 0 and 4); the other frames get the nearest painting moved and turned to fit, lined up on the pet around each end of the item.

- Slide: the bandana is scrunched into a soft roll round the neck, with no hanging point and no logo.
- The GoodWookie paw (`acc-goodwookie-detail`) is stamped on the hanging point where it has room (standing, running, jumping, swimming, catching); never in the slide, the dive or from behind. The paw is cut from `art/wardrobe/goodwookie-icon.webp` (`tools/mypet/goodwookie-paw.png`).
- Painted on all 35 bodies (Dec 4 2026): chewy, lab, smallsmooth, dane and cat first as a pilot, then the other 30. About 26 paintings per body (13 keys for each item), roughly $0.62 a body. OpenAI allows 20 pictures a minute, so run at most 4 bodies at once.
- `tools/mypet/wardrobe_preview.py` draws a before/after sheet.

## Per-pet hide list

`NECK_HIDDEN` lists the items a pet never shows. For now it only has `chewy: ['collar', 'bowtie', 'scarf']`:

- The collar and bow tie are never allowed on Chewy (Chewy look guide).
- His scarf is painted and ready but stays hidden until Don decides. Delete `'scarf'` from the list to show it.
- The GoodWookie bandana is allowed on him.

`isNeckHidden(petId, id)` lets the Wardrobe gray out a hidden item.

## Where the neck is

- Dogs: from the bandana layer. The nape is the top point and the throat the front point. The line between them is snapped to the outline.
- Chewy: the Golden's line, moved per frame to fit his frames.
- Cats (they have no bandana layer): side poses are traced from the eye and ear position on the narrowest part of the neck. Slide, swim and dive use the run-frame head offset. Back views use the narrowest row below the head, with the tail kept in front of the item.

## Painting more bodies

Paint the neck items along with each new body. Keep the tinted part light neutral (chroma at most 0.012). Outlines are a darker shade of the item color, never black. Light comes from the upper left, with no baked shadow.

## The nine bodies grown with newbody.py (3 Dec 2026)

Pug, Bulldog, Great Dane, Jack Russell, Papillon, Bull Terrier, Greyhound,
Persian and Exotic weren't painted by Elon. `tools/mypet/wardrobe_fit.py`
moves his neck items, sunglasses, cape and plain bandana over from each one's
base body, frame by frame (lined up on the head, or the whole body for the
cape) and trims them to the new outline. Repaint them by hand if one looks off.
