// The power bonuses' numbers, shared by the 2D game and the 3D runner (src/three3d/runner.ts). Nothing is
// imported here: on phones the 3D runner is a script of its own and must not pull in the game.

/** The four power bonuses. */
export type PowerKind = 'zoomies' | 'magnet' | 'shield' | 'double';

/** What each one is called, its color, how long it lasts (ms, 0 = until used), and its shop price in treats. */
export const POWERS: Record<PowerKind, { name: string; color: number; ms: number; price: number; tip: string }> = {
  zoomies: { name: 'Zoomies', color: 0xf28a1e, ms: 6000, price: 250, tip: 'Zoomies! Run right through everything!' },
  magnet: { name: 'Magnet Bone', color: 0xd6402b, ms: 10000, price: 150, tip: 'Magnet Bone! Treats fly to you' },
  shield: { name: 'Bubble Shield', color: 0x4aa8e8, ms: 0, price: 200, tip: 'Bubble Shield! The next bump is free' },
  double: { name: 'Double Treats', color: 0x3f9a3a, ms: 12000, price: 200, tip: 'Double Treats! Every treat counts twice' },
};
export const POWER_KINDS = Object.keys(POWERS) as PowerKind[];

/** Power bones on the trail: the first after this many meters, then one every so often (meters). */
export const POWER_FIRST_M = 130;
export const POWER_EVERY_M: [number, number] = [230, 330];
/** Zoomies: this much faster, for its whole time. */
export const ZOOMIES_SPEED = 1.35;
/** A short grace after Zoomies ends, so you don't run straight into the next thing. */
export const POWER_GRACE_MS = 900;
/** Where on the level (share of its length) each of the F-E-T-C-H letters is hidden. */
export const LETTER_AT = [0.13, 0.3, 0.47, 0.63, 0.79];
/** Treats in a row (no bump, none let past) for x2, x3 and x4 points. */
export const STREAK_STEPS = [10, 25, 50];
