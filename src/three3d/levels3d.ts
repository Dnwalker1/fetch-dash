// The 3D levels: how each World 1 level looks and plays in 3D (src/three3d/runner.ts draws them).
// A level is found by its art number (LevelDef.art), the number that names its painted pictures
// (public/art/l<art>/), so it stays put when the trail map's order changes.
//
// Every obstacle, critter and piece of scenery is a Meshy model when one exists on the models site
// (props/fdp_<name>.glb) and otherwise Elon's 2D painting stood up on a card, so a level plays now and
// looks better as each model arrives. docs/3d-world-1.md lists the models still to make.

/** 'behind': the camera follows the pet into the screen, three lanes. 'side': 2.5D, seen from the side on one line, like the 2D levels. */
export type View3d = 'behind' | 'side';

/** The things on the trail. How each is drawn and how it is cleared: KINDS in runner.ts. */
export type Kind3d =
  | 'fence' | 'puddle' | 'branch' | 'rock' | 'log' | 'stump'
  | 'agility-bar' | 'tyre' | 'weave' | 'agility-tunnel' | 'cone'
  | 'trashcan' | 'hydrant' | 'sign' | 'mailbox' | 'awning' | 'ducks';

/** Scenery by the trail: a made thing (runner.ts), or a painting on a card `h` m tall. */
export type Deco3d =
  | { make: 'tree' | 'bush' | 'rock' | 'lamp' | 'streetlamp' | 'bench' | 'butterfly' | 'gopher' | 'roundtree'; n: number; near?: boolean }
  | { card: string; h: number; aspect: number; n: number; near?: boolean; float?: number };

/** A painted strip stood up along the trail, tile after tile (grandstands, shop fronts), `x` m from its middle. */
export interface Row3d {
  src: string;
  /** height and the width of one tile (m) */
  h: number;
  w: number;
  x: number;
  /** a mirrored copy on the near side too (behind view only) */
  both?: boolean;
}

/**
 * A level's big features, as in its 2D level: 'climb' steps of ledges up to a high road (side view), 'bus' a ride on
 * the roof of a bus and 'strip' a speed strip (behind view). first: where the first one is (m), every: from the end
 * of one to the next.
 */
export interface Feature3d { kind: 'climb' | 'bus' | 'strip'; first: number; every: [number, number] }

export interface Level3d {
  art: number;
  view: View3d;
  sky: string;
  /** show only this share of the sky picture, from its bottom (the sunset band of a dusk sky) */
  skyCrop?: number;
  /** the land either side of the trail and the trail itself: painted tiles, or 'mown' (striped show-ring grass drawn in code) */
  ground: string;
  road: string | 'mown';
  /** the painted hills (or town) far away */
  far: string;
  mid?: string;
  haze: number;
  fog: [number, number];
  light: { sky: number; ground: number; hemi: number; sun: number; sunI: number; exposure: number; sunPos?: [number, number, number] };
  /** how often each obstacle turns up (shares) */
  obstacles: Partial<Record<Kind3d, number>>;
  decos: Deco3d[];
  rows?: Row3d[];
  /** what dashes across the trail (the Call button calls the pet back) */
  critter: 'squirrel' | 'rabbit' | 'cat';
  /** real slopes: up to `height` m above and below, one hill every `length` m */
  hills?: { height: number; length: number };
  /** the trail bends left and right ahead (a look only, behind view) */
  bends?: boolean;
  /** share of gaps with a springboard instead of an obstacle */
  springs?: number;
  /** the second springboard of a run is gold: a jump that lands on it goes up to the secret sky run */
  gold?: boolean;
  features?: Feature3d[];
  /** share of gaps with treats (0.6 left out), set so a run offers about as many as the 2D level (docs/3d-world-1.md) */
  treats?: number;
  /** how many treats in a line (4 left out) */
  treatRow?: number;
  /** neighbors by the trail with a treat: hold to stop beside one (behind view) */
  neighbors?: boolean;
  /** a dog show: the judges score every course piece cleared without a bump */
  judges?: boolean;
  /** the start card's line */
  intro: string;
}

const PARK_LIGHT = { sky: 0xeaf6ff, ground: 0x6f8f36, hemi: 1.5, sun: 0xfff1d6, sunI: 2.6, exposure: 1.05 };

export const LEVELS3D: Level3d[] = [
  {
    art: 1, // Park Trail
    view: 'side',
    sky: 'art/l1/sky.webp',
    ground: 'art/horizon/hz-ground-meadow.webp',
    road: 'art/horizon/hz-road-meadow.webp',
    far: 'art/l1/far.webp',
    mid: 'art/l1/mid.webp',
    haze: 0xc9dca6,
    fog: [50, 170],
    light: PARK_LIGHT,
    obstacles: { fence: 45, puddle: 27, branch: 28 },
    decos: [
      { make: 'tree', n: 34 }, { make: 'bush', n: 14 }, { make: 'lamp', n: 5, near: true }, { make: 'bench', n: 4, near: true },
      { make: 'butterfly', n: 4, near: true }, { make: 'gopher', n: 1, near: true },
    ],
    critter: 'squirrel',
    treats: 0.72,
    intro: 'A sunny run through the park',
  },
  {
    art: 24, // Dog Show Agility
    view: 'behind',
    sky: 'art/l1/sky.webp',
    ground: 'art/horizon/hz-ground-meadow.webp',
    road: 'mown',
    far: 'art/l1/far.webp',
    haze: 0xd6e8c0,
    fog: [55, 175],
    light: PARK_LIGHT,
    obstacles: { 'agility-bar': 30, tyre: 20, weave: 20, 'agility-tunnel': 20, cone: 10 },
    decos: [
      { make: 'roundtree', n: 8 }, { make: 'bush', n: 6 },
      { card: 'art/props/judge-card.webp', h: 1.1, aspect: 116 / 88, n: 4, near: true },
      { card: 'art/critters/balloon-0.webp', h: 0.9, aspect: 0.5, n: 3, near: true, float: 2.6 },
      { card: 'art/critters/balloon-1.webp', h: 0.9, aspect: 0.5, n: 3, near: true, float: 2.9 },
      { make: 'butterfly', n: 2, near: true },
    ],
    rows: [
      // the white show fence with its rosettes, then the grandstands of cheering fans
      { src: 'art/l24/mid.webp', h: 1.25, w: 10.6, x: 3.9, both: true },
      { src: 'art/l24/far.webp', h: 4.6, w: 24.8, x: 13, both: true },
    ],
    critter: 'squirrel',
    judges: true,
    treats: 0.85,
    treatRow: 5,
    intro: 'Clear the course, the judges are watching',
  },
  {
    art: 13, // Open Meadow
    view: 'behind',
    sky: 'art/l13/sky.webp',
    ground: 'art/horizon/hz-ground-meadow.webp',
    road: 'art/horizon/hz-road-meadow.webp',
    far: 'art/l13/far.webp',
    mid: 'art/l13/mid.webp',
    haze: 0xd9ecd0,
    fog: [55, 180],
    light: PARK_LIGHT,
    obstacles: { fence: 25, rock: 25, branch: 25, log: 15, stump: 10, ducks: 10 },
    decos: [
      { make: 'tree', n: 30 }, { make: 'bush', n: 16 }, { make: 'butterfly', n: 5, near: true }, { make: 'gopher', n: 1, near: true },
      { card: 'art/props/hz-flowers.webp', h: 0.55, aspect: 2.286, n: 10, near: true },
    ],
    critter: 'rabbit',
    hills: { height: 0.9, length: 70 },
    bends: true,
    springs: 0.16,
    gold: true,
    treats: 0.72,
    intro: 'The trail turns toward the faraway hills',
  },
  {
    art: 2, // Hilltop Trail
    view: 'side',
    sky: 'art/l2/sky.webp',
    ground: 'art/horizon/hz-ground-meadow.webp',
    road: 'art/horizon/hz-road-meadow.webp',
    far: 'art/l2/far.webp',
    mid: 'art/l2/mid.webp',
    haze: 0xf0dcb8,
    fog: [50, 170],
    light: { ...PARK_LIGHT, sun: 0xffe2b0 },
    obstacles: { log: 30, rock: 30, branch: 30, fence: 10 },
    decos: [{ make: 'tree', n: 26 }, { make: 'bush', n: 12 }, { make: 'rock', n: 8 }, { make: 'butterfly', n: 3, near: true }, { make: 'gopher', n: 1, near: true }],
    critter: 'rabbit',
    // (height 4 until Dec 25: Don found the hills too steep)
    hills: { height: 2, length: 64 },
    features: [{ kind: 'climb', first: 140, every: [230, 300] }],
    treats: 0.77,
    treatRow: 5,
    intro: 'Up and down the rolling hills',
  },
  {
    art: 4, // Main Street
    view: 'behind',
    sky: 'art/l4/sky.webp',
    skyCrop: 0.62,
    ground: 'art/horizon/hz-ground-street.webp',
    road: 'art/horizon/hz-road-street.webp',
    far: 'art/l4/far.webp',
    haze: 0xd9a08a,
    fog: [45, 160],
    // dusk: a low orange sun and a purple sky light
    light: { sky: 0xffc8b0, ground: 0x6a5a70, hemi: 1.25, sun: 0xffa66a, sunI: 2.1, exposure: 1.0, sunPos: [-10, 6, -4] },
    obstacles: { trashcan: 22, hydrant: 22, sign: 14, awning: 22, cone: 10, mailbox: 10 },
    decos: [
      { make: 'streetlamp', n: 8, near: true },
      { make: 'bench', n: 4, near: true },
      { make: 'roundtree', n: 5, near: true },
    ],
    rows: [{ src: 'art/l4/far.webp', h: 9, w: 31.4, x: 10.5, both: true }],
    critter: 'cat',
    neighbors: true,
    features: [{ kind: 'bus', first: 110, every: [230, 300] }, { kind: 'strip', first: 60, every: [150, 210] }],
    treats: 0.88,
    treatRow: 5,
    intro: 'Downtown at dusk, lights coming on',
  },
];

export function level3d(art: number): Level3d | undefined {
  return LEVELS3D.find((l) => l.art === art);
}
