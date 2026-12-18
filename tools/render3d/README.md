# render3d: 3D model to Fetch Dash sprites

Turns a rigged, textured GLB (for example a Meshy model with a quadruped rig) into
sprite sheets laid out like the painted pets in `public/art/pets/<id>/`.

```
node tools/render3d/render.mjs --glb chewy.glb --list
node tools/render3d/render.mjs --glb chewy.glb --out public/art/pets/chewy3d \
  --run Run:8 --pose jump:Jump@0.45 --pose slide:Crouch@0.5 --back-run Run:8
```

- Renders with three.js in headless Chromium (Playwright), so no Blender or Godot is needed.
- The run is one row of 189x112 cells (2x game size), nose on the right edge and paws on
  the bottom edge, like Chewy's sheet. Every other pose uses the same scale.
- `--style toon` (default) shades in 3 painted-style bands; `--style lit` keeps the model's
  own materials. `--outline` adds the dark rim the painted pets have.
- The model should face +Z (Meshy's default); `--yaw` turns it if not. `--in-place` removes
  forward travel if a clip has root motion.
- Writes `render3d.json` with the cell sizes and scale.

To try a result in the game, add a `SHEETS` entry in `src/art/sheets.ts` pointing at the
folder (coat `fixed`, run 189x112 x frames) and pick that look for the pet.

Tested Dec 15 2026 with the Khronos glTF sample Fox (Run, Survey clips).
