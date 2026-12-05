# Round 3b: boss chases (and what comes next)

## Boss chases

A world of levels ends with a boss who has run off with the ball. Bosses live in
`src/bosses.ts` (one entry each); the chase itself is the "Boss chases" section of
`src/scenes/GameScene.ts`, run as a mode of the normal trail on the boss's level art.

How a chase plays:

1. The boss rides ahead (right side of the screen) and throws things back at the pet.
   - `roll`: lands on the trail and rolls at the pet faster than the trail. Jump it.
   - `drop`: lands on the trail and stays put. Jump it.
   - `fly`: comes at head height. Slide under it (or jump right over).
   Throws are spaced by when they reach the pet (`phases[].gapMs`), so two never arrive too close together.
2. After the round's throws the boss hits a pothole, gets dizzy and drifts back next to the pet.
   A jump into it is a tag (+100 points, 5 treats). Miss it and it shakes it off, throws two more, and gets dizzy again.
3. Rounds get faster with each tag. Three tags and the boss drops the ball; catching it wins.
4. Bumps use the usual 3 paws. No distractions, power bonuses, letters or sniff spots in a chase, and the speed stays the same.

Progress: `progress.bosses` lists the bosses beaten. Winning the level before a boss opens the
next level only once the boss is beaten. Players who were already past it keep their levels;
for them the boss is optional (the end card offers it with a "Skip to Level N" button).
The first win puts the boss's treat chest in the jar (Bandit: 250). A chase never touches the
level's own best score or stars.

On the map the boss stop sits on the trail after its level (red ring, a tick once beaten).
The home screen's Play starts the boss while it stands in the way.

### Bandit the Raccoon (after Level 5, Main Street)

Rides a red shopping cart, throws trash can lids (rolling and flying) and banana peels.
Art in `public/art/boss/` (painted with OpenAI gpt-image-2 from a sheet of our painted art, 29 Nov):
`bandit-ride`, `bandit-throw`, `bandit-dizzy` (same size, so they swap in place), `bandit-run`
(end card), `boss-lid`, `boss-lid-fly`, `boss-peel`. If a file doesn't load, a plain stand-in is drawn.

## Rocket pack: Mars Dash (Level 22) and Ring Planet (Level 23)

Two low-gravity levels added after Canyon Highway (appended, so no level ids move). Their
`LevelDef.rocket` sets when a rocket pack waits on the trail and how long a flight lasts.

- Run into the glowing pack to put it on. Then hold (finger down, Space or Up) to fly up and let go to drift down.
  Taps, swipes and hold-to-stop are off while it's on. A fuel gauge sits under the paws.
- In the air: floating rocks at random heights (bobbing) with a trail of treats in another part of the sky.
  A second rock now and then on later packs. The last stretch of a flight is clear sky to land in.
- Out of fuel: the pet drifts down, the pack drops off on landing, and the next one comes `everyM` later.
- No distractions during a flight. Bumps use the usual paws.
- Code: the "Rocket pack" section of GameScene (`ROCKET` sets the push, top speed and ceiling).

Art: the skies (`art/l22/sky.webp`, `art/l23/sky.webp`) and `props/rocket-pack.webp` were painted with OpenAI
gpt-image-2. The hills, rocks and craters are the Moon's, recolored (Mars red, Ring Planet ice blue).

## Daily Trail

`src/daily.ts`. One short run a day (450 to 600 m), the same for everyone on the same date: the date picks
a trail from the ones the player has opened, and a free bonus to start with (Zoomies, Magnet, Bubble or Double).
- Opens once 3 levels are done; a button under Play on the home screen shows the streak (🔥 days in a row).
- The first finish each day pays 40 + 20 per streak day (up to 5 days, so 140 at most) into the treat jar.
  Missing a day starts the streak again. It can be replayed the same day for fun (no second payout).
- A Daily Trail never changes the trail's own best score, stars, letters or the player's place on the map.
- Saved in `progress.daily` (last day finished, streak, best streak).

### Still to come

- Built Nov 30 (art painted with OpenAI, about $1.05):
  - Big Honk the Goose (after 10, on his skateboard): rolls watermelons, drops rubber ducks, flings bread. Chest 300.
  - Billy the Mountain Goat (after 15, in his soapbox kart): rolls tin cans, drops hay bales, flings an old boot. Chest 350.
  - Vroom-9000 the robot vacuum (after 21, the finale before space): rolls dust bunnies, drops socks, flings a slipper. Chest 500.
  Each is a bit faster with shorter gaps than the one before. `flyName` and `he` in BossDef give the hint and card wording.
- Built Dec 3 with the worlds (stand-in art painted in code, `src/art/bossArt2.ts`, until OpenAI paints them; see docs/painting-list.md).
  Each has its own way to chase (`view` in BossDef):
  - Ollie the River Otter (Seaside, after Rainy Riverside), `view: 'swim'`: the whole chase is one long stretch of river.
    He floats driftwood at the pet (faster than the river) and leaves a sand pail bobbing (hop over both), and throws
    a leaping fish at head height (dive under it). Dizzy, he floats on his back next to the pet: hop into him. Chest 300.
  - Hoot the Night Owl (Winter Nights, after Night Woods), `view: 'dark'`: a chase in the dark (it brings the dark if
    its level isn't). He flies high with only his eyes glowing over the dark, and drops pinecones (rolling), acorns
    (staying put) and a twig at head height. Dizzy, he lands on the trail in the pet's light: jump into him. Chest 450.
  - Zorp's Space Saucer (Outer Space, its last level), `view: 'rocket'`: the rocket pack goes on at the start and never
    runs out (no fuel gauge). The saucer bobs up and down and zaps things out at its own height (a meteor coming fast,
    space junk floating in place, a zap ring coming faster), so the pet flies over or drops under. Dizzy, it sinks
    low next to the pet: fly into it. Chest 600.
  The heights and the otter's depth in the water are BOSS_MOVES in GameScene.ts. When their pictures are painted,
  list them in artFiles.ts (folder `boss`) and the code-painted ones step aside.

## Space helmet and rocket pack pickup (Don's notes, Nov 30)

- The space helmet is now a padded pet helmet with ear pockets
  (art/props/helmet.webp, painted with OpenAI). It sits on the top of the
  pet's head, found from each frame's outline the way the sloth is (HELMET in
  GameScene.ts). A sloth rides on top of the helmet in its own little glass
  bubble. Chewy's painted sloth is drawn again over his helmet.
- The rocket pack floats in a glowing ring with sparkles and a "Grab it!"
  tag, so it doesn't read as an obstacle.
- Runs into the screen (Level 21) crouch with a squashed run from behind
  until a rear-view slide is painted.

## The boss steals the ball, and a lost chase sends you back (Don, Dec 1)

- At the end of the level before a boss that isn't beaten yet, the boss runs
  in on foot as the ball comes into view, grabs it and runs off with it
  (`updateThief` in GameScene.ts, THIEF timings; `carry` in BossDef is where
  it holds the ball in its running picture). The level still counts as won,
  and the end card says the boss stole the ball and leads to the chase.
- Winning that level makes the boss ready to chase (`progress.bossTry`,
  `armBoss`). Losing the chase takes it away again (`disarmBoss`), so the
  level has to be won again (and the ball stolen again) before the next try.
  The map's boss stop then offers that level. A beaten boss can always be
  chased again for fun.
- Saves from before this get every boss whose level is done marked ready.

## Boss animation in code (Dec 5)

The painted poses (ride, throw, dizzy, run) are moved in code so the bosses feel
alive, with no new pictures: `src/bossMotion.ts`, and each boss's `moves` in
`src/bosses.ts` (its ride, run, trail and speech-bubble lines).

- Idle motion per ride: Bandit's cart rattles over bumps, Big Honk sways on the
  skateboard, Billy's kart bounces and squashes, Vroom-9000 hums and wiggles,
  Ollie rolls in the river, Hoot flaps, Zorp's saucer wobbles.
- A wind-up (lean back, squash) just before each throw and a lunge as it lets go.
- Tagged: white flash, burst of stars, squash and jelly wobble, an "ouch" bubble,
  then a taunt (two hops and a line) once it's back in place.
- Dizzy: a woozy wobble with three stars circling its head.
- Beaten: spins out twice with stars, says goodbye, and leaves still wobbling.
- Trail: dust from wheels and feet, ripples behind the otter, a feather now and
  then from the owl, green sparks from the saucer.
- The ball thief: a run cycle per boss (gallop, waddle, roll, slink, flap,
  hover), dust as it runs, a skid and a squash-and-turn when it grabs the ball,
  and a "Mine now!" style bubble.
- The chase into the screen (Vroom-9000 on Canyon Highway) uses the same moves,
  bubbles and dizzy stars (horizon.ts).

Timings and sizes are in `MOTION` (bossMotion.ts); the lines are in each boss's
`moves`. Nothing here changes when throws happen or how tags work.
