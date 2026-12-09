# Worlds (3 December 2026)

Don asked for the whole trail to be grouped into worlds of 5 levels. Each world ends
with its boss, who steals the ball at the end of the world's last level, and beating the
boss opens the world's bonus game as the reward. Losing a chase still means winning the
world's last level again first. The plan (7 worlds, 35 levels) is from the level guide;
Don picked 7 worlds on 3 December, so the rooftop Crow boss waits for a later world.

| World | Levels (art number) | Boss | Bonus game |
|---|---|---|---|
| Hometown | Park Trail (1), Dog Show Agility (24), Open Meadow (13), Hilltop Trail (2), Main Street (4) | Bandit | Backyard Toss |
| Seaside | Sunset Beach (3), Lake Crossing (15), Fireworks Pier (12), Coral Reef (27), Rainy Riverside (5) | River Otter | Beach Disc Toss |
| Wild Trails | Desert Canyon (8), Jungle Falls (11), Rainforest Zip-line (31), Thunderstorm Trail (16), Blossom Garden (10) | Big Honk | Treat Rain |
| Farm and Mountains | Sunflower Road (14), Sunny Farm (9), Autumn Orchard (7), Pumpkin Patch Night (32), Mountain Switchbacks (17) | Billy | Firefly Catch |
| Winter Nights | Burrow Run (20), Snowy Night (6), Ski Slope (25), Frozen Pond (26), Night Woods (18) | Night Owl | Snow Dig |
| Big City | Print Shop (35), Mine Cart Caverns (30), City Rooftops (28), Carnival Midway (29), Canyon Highway (21) | Vroom-9000 | Flirt Pole / Feather Wand |
| Outer Space | Mars Dash (22), Moon Run (19), Ring Planet (23), Comet Run (34), Asteroid Belt (33) | Space Saucer | Space Fetch |

Until a level is built it is left out of the trail, so a world can be short for a while.
Until a bonus game is built (`BONUS_BUILT`) Backyard Toss stands in for it. All seven
bosses are built (the River Otter, Night Owl and Space Saucer on 3 December, with code-painted
stand-ins at first; Elon painted all three, and Vroom-9000 from behind, on 3 December).
The seven new side-on levels (Agility, Zip-line, Pumpkin Patch, Frozen Pond, Print Shop,
Rooftops, Carnival) were built the same day, also with code-painted scenery and props
(`src/art/worldArt.ts`) until their paintings come back.
The last five followed: Ski Slope, Mine Cart Caverns (in a mine cart on three tracks) and Comet
Run are long runs into the screen; Coral Reef is one long swim (hold to swim up, let go to sink)
and Asteroid Belt one long rocket flight with fuel cells (`src/art/worldArt2.ts`). All 35 levels
are now built. The six new bonus games came last (PR 5), so every world now has its own:
Beach Disc Toss and Space Fetch are Backyard Toss on a beach and on the Moon (`BonusScene`), and
Treat Rain, Firefly Catch, Snow Dig and Flirt Pole / Feather Wand are short side-on games
(`src/scenes/MiniScene.ts`), all with code-painted stand-in art (`src/art/bonusArt2.ts`).

## How it works in code

- `WORLDS` in `src/levels.ts` is the source of the play order (art numbers per world, then
  the boss id and bonus kind). `ORDER` is every built level in it; `LevelDef.world` names a
  level's world.
- Bosses no longer hard-code the level they follow: `levels.ts` fills `BossDef.after` (the
  world's last level) and `BossDef.world` from `WORLDS`. A boss whose world isn't on the
  trail gets `after: 0` and stays off the map.
- `BONUS_AFTER` (the worlds' last levels) places the bonus stops; `bonusOpen` opens one once
  its boss is beaten (or the level is won, for a world without a boss); `bonusGame` picks the
  game. The boss end card offers the bonus round after a win, with "Skip to Level N".
- Saved progress (version 3) remembers the order it was counted in (`progress.order`). When
  the order changes, results are moved by art number, every level up to the farthest one
  finished or opened is open, and bosses whose world's last level is done are ready to chase.
  Saves from 1.1.0 and earlier (version 2) are read in the old order.

## Moving from 1.1.0

The old order had the bonus round after levels 3, 6, 9, 12 and 15 and the bosses after
5, 10, 15 and 21. Levels keep their art number, music, challenges and art; only their place,
and so their length and speed, change. Testers keep every level they had open.
