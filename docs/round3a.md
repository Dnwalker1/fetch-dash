# Round 3a: power bonuses, secrets, Burrow Run and Canyon Highway

Built on 29 November 2026 from the Round 3 plan (Don picked "Power bonuses,
secrets, 2 levels"). Everything new is drawn in code for now; each picture
below can be replaced by a painted file with the same name, the same way as
the rest of the game's art.

## What's in it

**Power bonuses** (src/art/powers.ts, GameScene "Power bonuses")
- A glowing power bone turns up on the trail about every 230 to 330 m
  (the first after 130 m). Run through it to get one of four bonuses:
  - Zoomies (6 s): 35% faster, and the pet knocks obstacles flying instead
    of tripping. Nothing distracts it. A short safe moment when it ends.
  - Magnet Bone (10 s): treats ahead fly to the pet (on runs into the
    screen they drift over to its lane). The F-E-T-C-H letters stay put:
    the player has to reach them.
  - Bubble Shield (until used): the next bump only pops the bubble.
  - Double Treats (12 s): every treat counts twice in the score and the
    treat jar (not toward the treat star).
- A badge in the top-left corner shows the bonus that's on and how long it
  has left.
- "Start with a bonus?" on the "Tap to run" screen: pick one and it comes on
  as the run starts, paid from the treat jar (Zoomies 250, Magnet 150,
  Bubble 200, Double 200). Not on the first-run tutorial.

**Secrets** (GameScene "Secrets")
- F-E-T-C-H letters: five on every level, riding on the treats (at the top
  of a jump arc, at the end of a line, in tunnels, on runs into the screen).
  Found letters stay found between runs and light up next to the paws. All
  five on a level puts a 100-treat chest in the jar. The trail map shows
  which letters each level still hides.
- Sniff spots: a sparkly patch on the trail. Hold to stop on it (the same
  hold as for neighbors) and the pet digs up what's buried: one of the
  letters, a golden bone (+100) or a power bone. Two per level on levels
  with plain trail. A missed letter turns up on the trail later.

**Burrow Run** (level 20, art 20)
- A few steps on the hills, then a dig spot. The tunnel runs all the way to
  the ball.
- Deeper holes on the tunnel floor: swipe down on one to dig into a dark
  glow-worm cave (the pet's light from Night Woods), with longer lines of
  bones, more pebbles and a golden bone, then back up.
- Pebbles hang from the ceiling with a shadow under them and drop onto the
  floor as the pet comes; jump them once they land.
- Moles pop up out of the floor (the distraction down here: swipe up).
- A crystal cave over the last stretch before the ball.
- Uses Hilltop's painted sky and hills up top.

**Canyon Highway** (level 21, art 21)
- Two long runs into the screen (640 m each).
- Rock arches over a lane: swipe down to duck under (a blue ring shows when).
- Tumbleweeds roll across the lanes: jump them or change lanes.
- Treat lines that step from lane to lane.
- It gets busier as each run goes on.
- Uses Desert Canyon's painted sky and mesas; cacti line the road.

## For Elon: pictures to paint

Painted at twice the size the code draws them (so a 46 x 46 picture is
painted at 92 x 92), on a clear background, saved as .webp. Props go in
public/art/props/.

| File | Code size | What it is |
| --- | --- | --- |
| power-bone | 46 x 46 | A gold bone in a soft glowing ring. Floats on the trail. |
| pw-zoomies | 36 x 36 | Round badge: lightning bolt (orange). |
| pw-magnet | 36 x 36 | Round badge: horseshoe magnet (red). |
| pw-shield | 36 x 36 | Round badge: soap bubble (blue). |
| pw-double | 36 x 36 | Round badge: two bones (green). |
| shield-bubble | 96 x 96 | A see-through soap bubble that goes around the pet. Mostly clear in the middle. |
| letter-F, letter-E, letter-T, letter-C, letter-H | 36 x 40 | A gold collar tag with the letter on it, little ring at the top. |
| sniff-spot | 76 x 30 | A small patch of turned earth with a few sparkles over it. Sits on the trail. |
| deep-hole | 84 x 20 | A dark hole in the tunnel floor, seen from the side, with a hint of green glow inside. |
| mole-hole | 56 x 16 | A smaller hole in the tunnel floor (a mole pops out of it). |
| glowworm | 16 x 16 | A soft green-yellow glow dot. |
| crystal-0, crystal-1, crystal-2 | 40 x 56 | A cluster of three crystals (blue, purple, pink), growing up from the bottom edge. |
| hz-arch | 180 x 150 | A low sandstone rock bridge over one lane, seen from the front. The gap under it is only the bottom third. |

Nice to have later: a tunnel wall strip just for Burrow Run (the code draws
one for all tunnels), the mole itself (today it's the gopher), and the
back-view pets for the runs into the screen.

Each one adds a few KB to the download; the whole list is well under 0.5 MB.

## Hold-to-stop limit

Don asked (29 November) to limit how long a player can stop by holding a
finger down or the left arrow. One hold now stops the pet for at most 2
seconds (BRAKE.maxHoldS in src/config.ts). Then "Off we go!" shows and the pet
runs on, and it can't stop again until the finger lifts. Neighbors and sniff
spots only need a moment's stop, so they still work. The pause button is not
affected.
