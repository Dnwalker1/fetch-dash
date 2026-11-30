import type { Progress } from './levels';

/**
 * Boss chases (Round 3b): a world of levels ends with a boss who has run off
 * with the ball. The pet dodges what the boss throws back; after enough
 * dodges the boss gets dizzy and drifts back, and a jump tags it. Three tags
 * and the boss drops the ball, and catching it wins.
 *
 * A boss sits on the trail map between two levels, after `after`. A new
 * player has to beat it to open the next level; players who were already
 * past it keep their levels, and the boss is there for them to try.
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
  /** the level it follows on the trail map */
  after: number;
  /** the world it ends (the levels from the boss before it up to `after`) */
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
  /** one row per tag so far: what it throws (in order) before getting dizzy, and the time between throws */
  phases: { throws: BossThrow[]; gapMs: [number, number] }[];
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
    after: 5,
    world: 'Town',
    blurb: 'Bandit stole the ball! Dodge his junk, then jump to tag him 3 times',
    art: { ride: 'bandit-ride', throw: 'bandit-throw', dizzy: 'bandit-dizzy', run: 'bandit-run' },
    things: { roll: 'boss-lid', drop: 'boss-peel', fly: 'boss-lid-fly' },
    intro: 'Bandit stole the ball! Dodge his junk',
    dizzy: 'Bandit hit a pothole! Jump to tag him!',
    phases: [
      { throws: ['roll', 'drop', 'roll', 'fly'], gapMs: [1700, 2100] },
      { throws: ['fly', 'roll', 'drop', 'fly', 'roll'], gapMs: [1450, 1800] },
      { throws: ['roll', 'fly', 'drop', 'roll', 'fly', 'drop'], gapMs: [1250, 1550] },
    ],
    speed: 340,
    chest: 250,
  },
];

export function bossById(id: string | undefined): BossDef | undefined {
  return BOSSES.find((b) => b.id === id);
}

/** The boss right after a level, if there is one. */
export function bossAfter(level: number): BossDef | undefined {
  return BOSSES.find((b) => b.after === level);
}

export function bossBeaten(p: Progress, b: BossDef): boolean {
  return p.bosses.includes(b.id);
}

/**
 * The boss a player has to beat next: its level is done, it isn't beaten,
 * and the level after it isn't open yet (so it stands in the way).
 */
export function bossDue(p: Progress): BossDef | undefined {
  return BOSSES.find((b) => p.done.includes(b.after) && !bossBeaten(p, b) && p.unlocked <= b.after);
}

/** The painted pictures a boss chase needs. */
export function bossArt(b: BossDef): string[] {
  return [...Object.values(b.art), ...Object.values(b.things)];
}
