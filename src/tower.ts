import { BOSSES, bossById, type BossDef, type BossThrow } from './bosses';
import { LEVELS, WORLDS, saveProgress, type Progress } from './levels';

/**
 * The Boss Tower (Don, 11 December 2026): the level that ends the game.
 * After Zorp, the seven bosses stack junk from every world into a wobbly tower
 * and carry the Golden Ball to the top. The pet climbs it, one floor per world
 * (Hometown at the bottom, Outer Space at the top), and beats each boss on its
 * own floor with one tag, then catches the Golden Ball at the summit.
 *
 * It opens once all seven bosses are beaten. A checkpoint flag at the top of
 * each floor refills the paws, and a try that runs out of paws (after Save me)
 * starts again from the last flag, even after the app was closed. The win
 * screen offers Start over (Lap 2: the trail locks again, a little faster;
 * everything owned stays) or Keep playing.
 *
 * Its own climb-and-dodge game in Fetch Dash's style: zig-zag ramps with a
 * spring pad at each end, the bosses throwing their own things down at the
 * pet from balconies on the tower's sides. No girders, barrels or apes.
 * The proposal: https://claude.ai/artifact/V4cLGWzezVwN9BLKnS22jb
 */

export interface FloorDef {
  /** the world it's built from (WORLDS id) and its boss (BossDef.id) */
  world: string;
  boss: string;
  /** dodges before the boss gets dizzy */
  dodges: number;
  /** ms between throws */
  gapMs: [number, number];
  /** what it throws, in turn (charge: the boss itself comes down the ramp; jump it) */
  throws: (BossThrow | 'charge')[];
  /**
   * The floor's twist:
   * splash: puddles on the ramps; a jump from one goes higher (Ollie)
   * dark:   only the boss's eyes and a glow around the pet show (Hoot)
   * low:    low gravity: jumps float (Zorp)
   */
  twist?: 'splash' | 'dark' | 'low';
  /** how fast this floor runs: the pet, the thrown things and the boss's throws (1 = Floor 1), so each floor up is harder */
  pace: number;
  /** the chance a throw is followed at once by a second one (a quick pair), 0 to 1 */
  pair: number;
  /** the stand-in art's colors: the sky at the top and bottom, the tower wall, and the ramp's main and edge colors */
  sky: [number, number];
  wall: number;
  ramp: [number, number];
  /** what the floor is built from (for the banner and Elon's list) */
  made: string;
}

/** The seven floors, bottom to top. */
export const FLOORS: FloorDef[] = [
  { world: 'hometown', boss: 'bandit', dodges: 4, gapMs: [1700, 2100], pace: 1.0, pair: 0, throws: ['roll', 'drop', 'roll', 'fly'], sky: [0x8fd3ff, 0xdff3ff], wall: 0xc9a77a, ramp: [0xb98a52, 0x7a5530], made: 'backyard fence and porch roof' },
  { world: 'seaside', boss: 'otter', dodges: 5, gapMs: [1550, 1950], pace: 1.05, pair: 0, throws: ['roll', 'fly', 'drop', 'roll', 'fly'], twist: 'splash', sky: [0x5aa9e6, 0xffd9a8], wall: 0x9fb4bf, ramp: [0x9c8a72, 0x5e5140], made: 'pier planks and a lifeguard stand' },
  { world: 'wild', boss: 'honk', dodges: 5, gapMs: [1450, 1800], pace: 1.1, pair: 0.15, throws: ['roll', 'fly', 'charge', 'drop', 'fly'], sky: [0x6fc3a0, 0xe8f6c8], wall: 0x6f8f4e, ramp: [0x7b5a36, 0x4c3620], made: 'jungle branches and vines' },
  { world: 'farm', boss: 'billy', dodges: 6, gapMs: [1350, 1700], pace: 1.15, pair: 0.2, throws: ['drop', 'roll', 'fly', 'charge', 'roll', 'fly'], sky: [0x7fc6f0, 0xfbe9c8], wall: 0xb5573e, ramp: [0xd8b25a, 0x8f6a2a], made: 'hay loft beams and hay bales' },
  { world: 'winter', boss: 'owl', dodges: 6, gapMs: [1300, 1600], pace: 1.2, pair: 0.25, throws: ['fly', 'roll', 'drop', 'fly', 'roll', 'drop'], twist: 'dark', sky: [0x1c2550, 0x4a5a8c], wall: 0x50607e, ramp: [0x4a3a30, 0xe8f2ff], made: 'icy branches at night, with lanterns' },
  { world: 'city', boss: 'vroom', dodges: 7, gapMs: [1200, 1500], pace: 1.26, pair: 0.3, throws: ['roll', 'charge', 'fly', 'drop', 'roll', 'fly', 'drop'], sky: [0x89a7c9, 0xf2d0b0], wall: 0x8a8f98, ramp: [0x9aa1aa, 0xf2c230], made: 'scaffolding and fire escapes' },
  { world: 'space', boss: 'saucer', dodges: 8, gapMs: [1100, 1400], pace: 1.32, pair: 0.35, throws: ['fly', 'roll', 'drop', 'fly', 'roll', 'fly', 'drop'], twist: 'low', sky: [0x0b1030, 0x2b2f6a], wall: 0x6b6e80, ramp: [0xa7a9b4, 0x5f6170], made: 'moon rocks and a satellite dish' },
];

/** The numbers that shape the climb (game px, px/s, ms). */
export const TOWER = {
  /** the ramps: how far the next ramp is above the high end of this one, and how much each one rises end to end */
  gapY: 280,
  riseY: 40,
  /** the widest the ramps get (narrower screens: less, keeping room for the balconies) */
  maxWidth: 760,
  /** room each side of the ramps for the boss's balcony */
  side: 150,
  /** the pet's running speed along a ramp (a little faster on later laps) */
  runSpeed: 230,
  gravity: 2000,
  jump: -850,
  /** a second jump in the air */
  hop: -620,
  /** gravity on the low-gravity floor (Zorp) */
  lowGravity: 0.6,
  /** a jump from a puddle (Ollie's floor) goes this much higher */
  splashJump: 1.18,
  slideMs: 620,
  /** the spring pad's throw up to the next ramp */
  springMs: 700,
  paws: 3,
  /** after a bump: can't be bumped again for this long */
  safeMs: 1400,
  /** the gap before the second throw of a quick pair (FLOORS[].pair), before the floor's pace */
  pairMs: 750,
  /** the fastest the climb ever runs (a top floor on a later lap) */
  maxPace: 1.6,
  /** how fast things roll down a ramp, and fly at the pet */
  rollSpeed: 250,
  flySpeed: 420,
  chargeSpeed: 300,
  /** a dizzy boss waits this far ahead of the pet on its ramp */
  dizzyAhead: 300,
  /** treats along the ramps, and the gold bone (worth 5) now and then */
  treatGap: 64,
  goldEvery: 4,
  gold: 5,
  /** the treat chest for the first win, and for all five F-E-T-C-H letters in the tower */
  chest: 1000,
  letterChest: 100,
  /** the boss pictures' size on the balconies, as a dizzy target on a ramp, and sitting out the rest of the climb */
  bossScale: 0.62,
  sitScale: 0.48,
};

/** Each floor's F-E-T-C-H letter (floors 2 to 6). */
export const TOWER_LETTERS: Record<number, string> = { 1: 'F', 2: 'E', 3: 'T', 4: 'C', 5: 'H' };

/**
 * Pictures Elon paints for the tower (game px; files twice that, in public/art/tower/).
 * Until then they're painted in code (src/art/towerArt.ts). See docs/painting-list.md.
 */
export const TOWER_ART = [
  ...FLOORS.map((_, i) => `tower-ramp-${i + 1}`),
  ...FLOORS.map((_, i) => `tower-balcony-${i + 1}`),
  'tower-spring', 'tower-flag-0', 'tower-flag-1', 'tower-pedestal', 'tower-ball', 'tower-top', 'tower-wall',
];

export function floorBoss(i: number): BossDef {
  return bossById(FLOORS[i].boss)!;
}

/** What the saved progress remembers about the tower. */
export interface TowerSave {
  /** floors beaten in the climb under way (its checkpoint): 0 = start at the bottom */
  floor: number;
  /** times it was won */
  wins: number;
  /** the fastest climb from the bottom in one go (ms) */
  bestMs?: number;
  /** stars (0-3), the most earned */
  stars?: number;
  /** the F-E-T-C-H letters found in the tower, and whether their chest was paid */
  letters?: string;
  lettersPaid?: boolean;
}

export function towerSave(p: Progress): TowerSave {
  if (!p.tower || typeof p.tower.floor !== 'number') p.tower = { floor: 0, wins: 0 };
  return p.tower;
}

/** The bosses that still stand in the way of the tower (it opens once all seven are beaten). */
export function towerGates(p: Progress): BossDef[] {
  return FLOORS.map((f) => bossById(f.boss)!).filter((b) => !p.bosses.includes(b.id));
}

export function towerOpen(p: Progress): boolean {
  return towerGates(p).length === 0;
}

/** Won at least once: the Champion trophy and badge. */
export function champion(p: Progress): boolean {
  return (p.tower?.wins ?? 0) > 0;
}

/** Which lap of the game this is (Start over begins the next one). */
export function lapOf(p: Progress): number {
  return Math.max(1, Math.floor(Number(p.lap) || 1));
}

/** How much faster levels, chases and the tower run on this lap: 10% a lap, up to 30%. */
export function lapSpeed(p: Progress): number {
  return Math.min(1.3, 1 + 0.1 * (lapOf(p) - 1));
}

/**
 * First-time treat chests (a boss beaten, a level's five letters, a mini-challenge)
 * pay on the first lap only: Start over must not let them be won again for the coupon.
 */
export function firstLap(p: Progress): boolean {
  return lapOf(p) === 1;
}

const BEFORE_KEY = 'fetch-dash-progress-before-lap';

/**
 * Start over (Lap 2 and on): the trail locks again from Level 1, the bosses
 * steal the ball again and the bonus games close; the map's stars start
 * fresh (the best from earlier laps are kept for the achievements and the
 * leaderboards). Everything the player owns or earned stays: the treat jar,
 * the wardrobe, the pet and portraits, achievements, purchases, best scores,
 * the letters and mini-challenges (their chests pay once), the Daily Trail
 * streak and the Champion trophy. A copy of the save from before is kept.
 */
export function startOver(p: Progress): void {
  try {
    localStorage.setItem(BEFORE_KEY, JSON.stringify(p));
  } catch {
    /* not kept; fine */
  }
  const past = { ...(p.pastStars ?? {}) };
  for (const [k, v] of Object.entries(p.stars)) past[Number(k)] = Math.max(past[Number(k)] ?? 0, Number(v) || 0);
  p.pastStars = past;
  p.stars = {};
  p.done = [];
  p.unlocked = 1;
  p.current = 1;
  p.bosses = [];
  p.bossTry = [];
  const t = towerSave(p);
  t.floor = 0;
  p.lap = lapOf(p) + 1;
  saveProgress(p);
}

/** The best stars on each level over every lap (for the achievements and leaderboards). */
export function starsEver(p: Progress): Record<number, number> {
  const out: Record<number, number> = { ...(p.pastStars ?? {}) };
  for (const [k, v] of Object.entries(p.stars)) out[Number(k)] = Math.max(out[Number(k)] ?? 0, Number(v) || 0);
  return out;
}

/** Bosses in tower order, for the map card. */
export const TOWER_BOSSES = FLOORS.map((f) => f.boss);

// (every floor's boss and world must exist)
for (const f of FLOORS) {
  if (!BOSSES.some((b) => b.id === f.boss) || !WORLDS.some((w) => w.id === f.world)) throw new Error(`Tower floor ${f.world}/${f.boss} is missing`);
}

/** The world's name for a floor (its banner). */
export function floorWorld(i: number): string {
  return WORLDS.find((w) => w.id === FLOORS[i].world)?.name ?? '';
}

/** How many levels there are (the win screen counts the ones finished). */
export const LEVEL_COUNT = LEVELS.length;
