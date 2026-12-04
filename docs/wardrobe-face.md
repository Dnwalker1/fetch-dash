# Wardrobe face items (sunglasses)

Optional doc (not in Don's spec). It covers how face items work in code and what to paint for a new body.

## How they work

- `src/art/face.ts` lists the face items (`FACE_ITEMS`). For now that is just the sunglasses, layer `acc-sunglasses`.
- The pick is saved on the pet as `face: { id: 'sunglasses' }`. `validFace` cleans saved data, and an unknown id becomes no item.
- A face item is worn **together with** a neck item. It is a separate slot.
- **Draw order:**
  - Dogs: body, neck item, ear and tail options, `detail` (eyes and nose), then the face item.
  - Cats: coat, markings, neck item, `detail`, then the face item.
  - Painted sheets (Chewy): markings, neck item, then the face item.
  - It goes last so a drop ear never covers the lens.
- **Never tinted.** The dark lenses, the frame and the white shine are baked.
- `FACE_HIDDEN` is a per-pet hide list like `NECK_HIDDEN`. It is empty for now.
- `faceIconUrl(id)` is the menu icon, `art/wardrobe/<id>-icon.webp`, 256 x 256.

## What to paint for a new body

- `acc-sunglasses-<pose>.webp` for all 11 poses, the same size and frame count as the body sheet, lined up with it.
- **Side poses** (run, jump, slide, ready, catch, swim, dive):
  - The lens sits over the near eye.
  - The bridge points toward the nose.
  - A short temple arm goes back toward the ear and stays on the head.
  - The white shine is at the upper left.
- **Back views** (back-run, back-jump, back-lean-left, back-lean-right): fully transparent files, the same size as the body sheet. The glasses are hidden from behind.
- **Colors:**
  - Outlines are a darker shade of the frame color, never black.
  - No baked shadow.
- Keep the lens off anything sitting on the head, like Chewy's sloth.
