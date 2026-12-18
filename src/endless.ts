// Zoomies Run, the endless run (review action 4, Dec 14 2026).
//
// One run that never ends at a ball: it goes from trail to trail, built from
// the levels the player has opened, a little faster each time, until the
// paws run out (or the pet runs off). How far it got, in meters, is the
// score, with its own leaderboard (Zoomies Run, today's longest; Play Games
// and Game Center keep the all-time best by themselves).
//
// Each trail is a "leg" of LEG_M meters. The order of the trails is the
// day's route: the same date always gives the same order, so a player can
// learn today's route; tomorrow brings a new one. Obstacles are still placed
// fresh on every run, as on every level.
//
// Between legs the scene restarts on the next trail, carrying the run
// along (meters, treats, paws, speed): see GameScene (endless) and
// scenes/game/endless.ts.

import { dayKey } from './daily';
import { LEVELS, levelById, type LevelDef, type Progress } from './levels';

/** Zoomies Run opens once this many levels are done (the first world). */
export const ENDLESS_AFTER = 5;
/** How long each trail lasts, in meters. */
export const LEG_M = 350;
/** Each leg runs this much faster than the one before... */
const LEG_SPEEDUP = 0.06;
/** ...up to this many times the trail's own top speed. */
const MAX_SPEEDUP = 1.45;
/** Trails in a day's route before it starts over (in a new order). */
const ROUTE_LEN = 12;

/** A Zoomies Run in progress, carried from leg to leg. */
export interface EndlessRun {
  /** the day of the route, YYYY-MM-DD */
  date: string;
  /** the trails in order (level ids) */
  route: number[];
  /** 0 = the first trail */
  leg: number;
  /** meters, treats (the jar's) and score from the legs before this one */
  metersBefore: number;
  treatsBefore: number;
  scoreBefore: number;
  /** paws left, and whether a paw was lost */
  paws: number;
  bumped: boolean;
  /** Save me was offered already (once a run) */
  saveUsed: boolean;
  /** the speed the last leg ended at (px/s); 0 at the start */
  speed: number;
  /** distractions called back and bonuses used, for the achievements */
  calls: number;
  powers: number;
}

export function endlessOpen(p: Progress): boolean {
  return p.done.length >= ENDLESS_AFTER;
}

/** A trail that works as a leg: runs on the ground, not a whole-level flight, burrow or run into the screen. */
export function legSuits(l: LevelDef): boolean {
  return !l.rocket && !l.horizon && !l.dig?.burrow;
}

/** A steady number from a string (the same date always gives the same route). */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A small seeded random number maker (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The trails the player can run in Zoomies: opened ones that work as a leg (Level 1 at least). */
export function legPool(p: Progress): number[] {
  const open = LEVELS.filter((l) => l.id <= p.unlocked && legSuits(l)).map((l) => l.id);
  return open.length ? open : [1];
}

/** The day's route: the player's trails in an order set by the date. */
export function endlessRoute(p: Progress, date = dayKey()): number[] {
  const pool = legPool(p);
  const rand = seeded(hash(`zoomies-${date}`));
  const route: number[] = [];
  while (route.length < ROUTE_LEN) {
    const round = [...pool];
    for (let i = round.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [round[i], round[j]] = [round[j], round[i]];
    }
    // never the same trail twice in a row where a round starts over
    if (route.length && round[0] === route[route.length - 1] && round.length > 1) round.push(round.shift()!);
    route.push(...round);
  }
  return route.slice(0, ROUTE_LEN);
}

export function newEndless(p: Progress, paws: number): EndlessRun {
  const date = dayKey();
  return { date, route: endlessRoute(p, date), leg: 0, metersBefore: 0, treatsBefore: 0, scoreBefore: 0, paws, bumped: false, saveUsed: false, speed: 0, calls: 0, powers: 0 };
}

/** The level id of a leg (the route goes round again after its last trail). */
export function legId(run: EndlessRun, leg = run.leg): number {
  return run.route[leg % run.route.length] ?? 1;
}

/** The trail for this leg: LEG_M long, starting at the speed the last leg ended at, with a higher top speed each leg. */
export function legLevel(run: EndlessRun): LevelDef {
  const l = levelById(legId(run));
  const top = Math.round(l.speed.max * Math.min(MAX_SPEEDUP, 1 + LEG_SPEEDUP * run.leg));
  const start = Math.min(top, Math.max(l.speed.start, Math.round(run.speed * 0.95)));
  return { ...l, goalMeters: LEG_M, speed: { ...l.speed, start, max: Math.max(top, start) } };
}

/** Records a finished Zoomies Run. Returns the best before it, so the card can say "New best!". */
export function finishEndless(p: Progress, meters: number): { best: number; newBest: boolean } {
  const before = p.endless?.best ?? 0;
  const newBest = meters > before;
  p.endless = { best: Math.max(before, meters), bestDate: newBest ? dayKey() : p.endless?.bestDate, runs: (p.endless?.runs ?? 0) + 1 };
  return { best: p.endless.best, newBest };
}
