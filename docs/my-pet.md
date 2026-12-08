# My Pet in the game (phase 2, internal testers, 18+)

The player's own pet, painted onto the game's frames, so every pose lines up
with the hit box, the wardrobe and the sloth seat. Phase 1 (the test tool) is
`tools/mypet`; this is the same pipeline inside the game, with the Wix site
making only the two OpenAI calls (Don, 4 Dec 2026).

## What the player sees (pet maker, Photo step)

1. **Photo match.** An 18+ player adds a photo. The game uploads it and
   goodwookie.com asks OpenAI which of the game's 364 looks (every body,
   coat, ear and tail option, every cat body, palette and pattern; the same
   ids as `tools/mypet/rig.json`) is closest. The maker switches to that
   body and coat and says "Matched to your photo. Tap to change." This is
   also the Arcade Hero item: the portrait photo picks the pet.
2. **Paint my pet into the game** (the "Your own pet in the game" box, marked
   Test). About two to four minutes. Then "Meet <name>!" with the pet
   running, and "Play as <name>".
3. The painted pets on this phone show as chips in the same box: tap one to
   play as it, ✕ twice to delete it.

The box only shows once `GET /fetchDashMyPetAllowance` answers (the Wix paste
of 8 Dec 2026), and only for players 18 and over. Under 18 the maker keeps the
old on-device color guess and nothing is sent.

## How it works

| Step | Where | Code |
| --- | --- | --- |
| Look list, layers tinted and stacked | phone | `src/mypet/rig.ts` (port of `rig.py`, `export-rig.mjs`) |
| The two sheets (side + extra poses, views from behind; 25 cells each at 2x, 2240 x 1760, transparent) | phone | `src/mypet/grid.ts` |
| Match (`/v1/responses`, gpt-6-luna, store false) | Wix | `wix-backend/backend/fetchDashMyPet.js` |
| Paint (`/v1/images/edits`, gpt-image-2.5-sunburst pinned, transparent, medium; one more try after a safety refusal) | Wix | same |
| Clean-up: line-up, trim to the rig outline, fill, despill, steady colors, eyes and nose back on, checks | phone | `src/mypet/clean.ts` (port of `clean.py`) |
| Empty sheet: one free retry. Views from behind refused, empty or more than a third failing checks: the matched look's own back view | phone | `src/mypet/make.ts` |
| Kept on the phone: one strip per pose + a card, about 0.5 MB a pet, IndexedDB (localStorage fallback) | phone | `src/mypet/frames.ts` |
| Drawn as one layer `mypet-<id>` on the matched body, wardrobe on top | game | `layersFor` (breeds.ts), `catLayersFor` (cats.ts) |

A painted pet is drawn only while the choice is still the body, coat, ears
and tail (or cat body, palette, pattern) it was painted on. Picking another
coat in the maker shows the stock look; tapping the pet's chip brings it back.
If its pictures are gone (reinstall, cleared storage) it is drawn as the
matched stock look.

The clean-up port was checked against the Python tool on the free dry-run
(`tools/mypet/webtest`): every measure within 0.01 and the pictures within
about 1.5 color steps out of 255. About 4 s per sheet on a desktop, about
10 s with the CPU slowed 4x.

## Limits while testing (server)

2 painted pets per phone, each painted at most twice (once plus a repaint);
15 matches and 4 paints a day per phone; 30 paints an hour site-wide. A
refused or failed paint isn't counted. Cost per pet about 12 to 15 cents,
a match 1 to 3 cents. `myPetSpendReport()` in the Wix Code panel adds it up.

## Privacy

18+ only (same stored band as portraits). Nothing that identifies the player
goes to OpenAI. The photo, sheets and paintings are Wix Media files only until
the phone has the pet (`POST /fetchDashMyPetDone` deletes them permanently);
the nightly job deletes anything left after a day. Rows (counts and cost, no
pictures) are kept a year. Deletion requests remove them
(`removePlayerMyPets`).

## Trying it for free

`npm run dev`, open `http://localhost:5173/?mypet=stand` (no live settings).
The stand-in painter nudges, resizes and recolors the sheet the way the model
does, so the whole maker flow and the clean-up run without any spend.
