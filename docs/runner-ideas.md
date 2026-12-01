# Ideas from the runner ads (1 December)

Don sent five runner-game ads and approved every suggestion that came out of them
(warning signs and mini-challenges first). This page lists what is built, where the
code lives, and what can be painted. Leaderboards and achievements are a separate job.

## Warning signs

A little road sign pops up over a hard obstacle as it comes on screen and fades once it
is close. Yellow with an up arrow: jump it. Blue with a down arrow: slide (or dive) under it.

- Side-on: over things to slide or dive under (also tunnel roots), tall things (`WARN.tall`),
  wide things like creeks and ponds (`WARN.wide`), tumbleweeds, and the first of each kind
  in a run. Levels 1 to 3 (`WARN.allUntilLevel`) warn about everything.
- Into the screen: over every obstacle coming in the pet's lane, from when it comes out
  of the haze (`WARN.hzFrom`) until it's close (`WARN.hzGone`). It fades if the pet changes lanes.
- Not shown in the tutorial or in boss chases.

Code: `updateWarnings` in GameScene, `placeWarnings` in horizon.ts, art in `src/art/warnArt.ts`,
tuning in `WARN` (config.ts).

## Mini-challenges

Every level has two small goals counted during one run, like "Slide under 4 awnings" or
"Catch 4 treats in mid-air". They show under "Tap to run", as a counter at the top right
during the run, on the end card, and as "Challenges 1 of 2" on the trail map. The first time
each one is done it puts 50 treats in the jar (`CHALLENGE_TREATS`); after that it shows a tick.
Not on the Daily Trail or boss chases.

The list is in `src/challenges.ts`, by level name, so it is easy to change. Targets are about
half of what a run of that level has (counted by playing every level headless).

Counted: clean jumps over each kind of obstacle, slides and dives under, treats in mid-air,
treats, treats while flying, springboards, digging into a tunnel, Burrow Run's glow-worm caves,
and quick call-backs.

## Painting list

| Key | Size | What |
|---|---|---|
| `warn-jump` | 88x104 | Yellow diamond road sign with "!", a small up arrow underneath. Transparent background. In `public/art/props/`, add to `PROPS` in artFiles.ts. |
| `warn-duck` | 88x104 | The same in sky blue with a down arrow. |
