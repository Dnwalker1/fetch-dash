import { artFromFile } from './art/artFiles';
import type { Progress } from './levels';

/**
 * Boss chases (Round 3b): a world of levels ends with a boss who has run off
 * with the ball. The pet dodges what the boss throws back; after enough
 * dodges the boss gets dizzy and drifts back, and a jump tags it. Three tags
 * and the boss drops the ball, and catching it wins.
 *
 * A boss sits on the trail map at the end of its world (WORLDS in
 * levels.ts), after the world's last level. A new player has to beat it to
 * open the next world; players who were already past it keep their levels,
 * and the boss is there for them to try. Beating it opens the world's bonus game.
 */

/**
 * What a boss throws:
 * roll: lands on the trail and rolls at the pet, faster than the trail (jump it)
 * drop: lands on the trail and stays put (jump it)
 * fly:  flies at the pet at head height (slide under it, or jump right over)
 */
export type BossThrow = 'roll' | 'drop' | 'fly';

export interface BossDef {
  id: string;
  name: string;
  /** what the game calls it in short ("Tag Bandit 3 times") */
  short: string;
  icon: string;
  /** the level it follows on the trail map: its world's last level, filled in by levels.ts from WORLDS (0 while its world isn't on the trail) */
  after: number;
  /** the name of the world it ends, filled in by levels.ts */
  world: string;
  /** what the map and the start screen say about the chase */
  blurb: string;
  /** pictures (files in public/art/boss/): riding with the ball, throwing, dizzy, and running off */
  art: { ride: string; throw: string; dizzy: string; run: string };
  /** the picture for each kind of throw */
  things: Record<BossThrow, string>;
  /** said as the chase starts */
  intro: string;
  /** said when it gets dizzy */
  dizzy: string;
  /** what the flying throw is called in the hint ("Press ↓ to slide under the lid!") */
  flyName: string;
  /** how the game talks about it: 'he' or 'it' */
  he: 'he' | 'it';
  /** where it holds the stolen ball in its running picture (share of width, height, facing right) */
  carry: { x: number; y: number };
  /** one row per tag so far: what it throws (in order) before getting dizzy, and the time between throws */
  phases: { throws: BossThrow[]; gapMs: [number, number] }[];
  /**
   * 'horizon': the chase runs into the screen, down the 3D trail of the level
   * before (Vroom-9000 on Canyon Highway): the boss rides ahead and throws into
   * the lanes. Left out: the usual side-on chase.
   */
  view?: 'horizon';
  /** the trail's speed in the chase (px per second); it doesn't speed up */
  speed: number;
  /** treats put in the jar the first time it's beaten */
  chest: number;
}

/** Tags it takes to beat a boss. */
export const BOSS_TAGS = 3;

export const BOSSES: BossDef[] = [
  {
    id: 'bandit',
    name: 'Bandit the Raccoon',
    short: 'Bandit',
    icon: '\u{1F99D}',
    after: 0,
    world: '',
    blurb: 'Bandit stole the ball! Dodge his junk, then jump to tag him 3 times',
    art: { ride: 'bandit-ride', throw: 'bandit-throw', dizzy: 'bandit-dizzy', run: 'bandit-run' },
    things: { roll: 'boss-lid', drop: 'boss-peel', fly: 'boss-lid-fly' },
    intro: 'Bandit stole the ball! Dodge his junk',
    dizzy: 'Bandit hit a pothole! Jump to tag him!',
    flyName: 'the lid',
    he: 'he',
    carry: { x: 0.93, y: 0.45 },
    phases: [
      { throws: ['roll', 'drop', 'roll', 'fly'], gapMs: [1700, 2100] },
      { throws: ['fly', 'roll', 'drop', 'fly', 'roll'], gapMs: [1450, 1800] },
      { throws: ['roll', 'fly', 'drop', 'roll', 'fly', 'drop'], gapMs: [1250, 1550] },
    ],
    speed: 340,
    chest: 250,
  },
  {
    id: 'honk',
    name: 'Big Honk the Goose',
    short: 'Big Honk',
    icon: '\u{1F9A2}',
    after: 0,
    world: '',
    blurb: 'Big Honk grabbed the ball! Dodge what he throws, then jump to tag him 3 times',
    art: { ride: 'honk-ride', throw: 'honk-throw', dizzy: 'honk-dizzy', run: 'honk-run' },
    things: { roll: 'boss-melon', drop: 'boss-duckie', fly: 'boss-bread' },
    intro: 'Big Honk grabbed the ball! Dodge his snacks',
    dizzy: 'Big Honk wobbled off balance! Jump to tag him!',
    flyName: 'the bread',
    he: 'he',
    carry: { x: 0.86, y: 0.17 },
    phases: [
      { throws: ['roll', 'fly', 'drop', 'roll', 'fly'], gapMs: [1600, 2000] },
      { throws: ['fly', 'drop', 'roll', 'fly', 'roll'], gapMs: [1400, 1700] },
      { throws: ['roll', 'fly', 'drop', 'fly', 'roll', 'drop'], gapMs: [1200, 1500] },
    ],
    speed: 360,
    chest: 300,
  },
  {
    id: 'billy',
    name: 'Billy the Mountain Goat',
    short: 'Billy',
    icon: '\u{1F410}',
    after: 0,
    world: '',
    blurb: 'Billy took the ball for a ride! Dodge his junk, then jump to tag him 3 times',
    art: { ride: 'billy-ride', throw: 'billy-throw', dizzy: 'billy-dizzy', run: 'billy-run' },
    things: { roll: 'boss-can', drop: 'boss-hay', fly: 'boss-boot' },
    intro: 'Billy took the ball for a ride! Dodge his junk',
    dizzy: 'Billy\u2019s kart hit a bump! Jump to tag him!',
    flyName: 'the boot',
    he: 'he',
    carry: { x: 0.74, y: 0.34 },
    phases: [
      { throws: ['roll', 'drop', 'fly', 'roll', 'fly'], gapMs: [1500, 1900] },
      { throws: ['fly', 'roll', 'drop', 'fly', 'roll', 'drop'], gapMs: [1300, 1600] },
      { throws: ['roll', 'fly', 'roll', 'drop', 'fly', 'roll'], gapMs: [1150, 1400] },
    ],
    speed: 380,
    chest: 350,
  },
  {
    id: 'vroom',
    name: 'Vroom-9000',
    short: 'Vroom-9000',
    icon: '\u{1F916}',
    after: 0,
    world: '',
    blurb: 'A runaway robot vacuum gobbled up the ball! Dodge what it spits out, then jump to tag it 3 times',
    art: { ride: 'vroom-ride', throw: 'vroom-throw', dizzy: 'vroom-dizzy', run: 'vroom-run' },
    things: { roll: 'boss-fluff', drop: 'boss-sock', fly: 'boss-slipper' },
    intro: 'Vroom-9000 gobbled up the ball! Dodge what it spits out',
    dizzy: 'Vroom-9000\u2019s battery is low! Jump to tag it!',
    flyName: 'the slipper',
    he: 'it',
    view: 'horizon',
    carry: { x: 0.55, y: 0.24 },
    phases: [
      { throws: ['roll', 'fly', 'drop', 'roll', 'fly'], gapMs: [1450, 1800] },
      { throws: ['fly', 'roll', 'drop', 'fly', 'roll', 'fly'], gapMs: [1250, 1550] },
      { throws: ['roll', 'fly', 'drop', 'roll', 'fly', 'drop', 'roll'], gapMs: [1100, 1350] },
    ],
    speed: 400,
    chest: 500,
  },
];

export function bossById(id: string | undefined): BossDef | undefined {
  return BOSSES.find((b) => b.id === id);
}

/** The boss right after a level, if there is one. */
export function bossAfter(level: number): BossDef | undefined {
  return level > 0 ? BOSSES.find((b) => b.after === level) : undefined;
}

export function bossBeaten(p: Progress, b: BossDef): boolean {
  return p.bosses.includes(b.id);
}

/**
 * A boss can be chased once the level before it has been won since the last
 * lost chase (Don, 1 Dec: lose the chase and you win that level again, with
 * the boss running off with the ball at its end, before the next try). A
 * beaten boss can always be chased again for fun.
 */
export function bossReady(p: Progress, b: BossDef): boolean {
  return !bossBeaten(p, b) && (p.bossTry ?? []).includes(b.id);
}

export function bossOpen(p: Progress, b: BossDef): boolean {
  return bossBeaten(p, b) || bossReady(p, b);
}

/** The level before the boss was won: the boss can be chased. */
export function armBoss(p: Progress, b: BossDef): void {
  p.bossTry = [...new Set([...(p.bossTry ?? []), b.id])];
}

/** The chase was lost: the level before has to be won again first. */
export function disarmBoss(p: Progress, b: BossDef): void {
  p.bossTry = (p.bossTry ?? []).filter((id) => id !== b.id);
}

/**
 * The boss a player has to beat next: it's ready to chase, and the level
 * after it isn't open yet (so it stands in the way).
 */
export function bossDue(p: Progress): BossDef | undefined {
  return BOSSES.find((b) => b.after > 0 && bossReady(p, b) && p.unlocked <= b.after);
}

/** The painted pictures a boss chase needs. */
export function bossArt(b: BossDef): string[] {
  // a chase into the screen also uses the boss seen from behind (<picture>-back), once those are painted and listed in artFiles.ts
  const back = b.view === 'horizon' ? Object.values(b.art).map((k) => `${k}-back`).filter((k) => artFromFile(k)) : [];
  return [...Object.values(b.art), ...Object.values(b.things), ...back];
}
