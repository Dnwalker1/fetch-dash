import { artFromFile } from './art/artFiles';
import type { Progress } from './levels';
import type { BossMoves } from './bossMotion';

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
  /**
   * pictures (files in public/art/boss/): riding with the ball, throwing, dizzy, and running off;
   * and the extra frames painted Dec 5 (each falls back to ride, or dizzy for beaten, if it doesn't load):
   * a second ride frame (swapped with ride as it goes), the wind-up before a throw, ouch (just tagged)
   * and beaten (sad, without the ball: spinning off, and on the end card when it's beaten)
   */
  art: { ride: string; throw: string; dizzy: string; run: string; ride2?: string; windup?: string; ouch?: string; beaten?: string };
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
  /**
   * one row per tag so far: what it throws (in order) before getting dizzy, and the time between throws.
   * pairs (the rocket chase only): the share of throws that come two at once, at two heights far
   * enough apart to fly between, over or under them.
   */
  phases: { throws: BossThrow[]; gapMs: [number, number]; pairs?: number }[];
  /**
   * How the chase goes (left out: the usual side-on chase on the trail).
   * 'horizon': it runs into the screen, down the 3D trail of the level before
   *   (Vroom-9000 on Canyon Highway): the boss rides ahead and throws into the lanes.
   * 'swim': the whole chase is in the river (the River Otter): the pet swims,
   *   hops over what floats at it and dives under what leaps at its head.
   * 'dark': a chase at night (the Night Owl): the boss flies high, only its
   *   eyes show in the dark, and it lands when it's dizzy (jump to tag it).
   * 'rocket': the pet wears a rocket pack that never runs out (the Space
   *   Saucer): the boss bobs up and down and throws at its own height, so the
   *   pet flies over or under; fly into it while it's dizzy to tag it.
   */
  view?: 'horizon' | 'swim' | 'dark' | 'rocket';
  /** the trail's speed in the chase (px per second); it doesn't speed up */
  speed: number;
  /** treats put in the jar the first time it's beaten */
  chest: number;
  /** how it moves and what it says (bossMotion.ts) */
  moves: BossMoves;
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
    art: { ride: 'bandit-ride', throw: 'bandit-throw', dizzy: 'bandit-dizzy', run: 'bandit-run', ride2: 'bandit-ride2', windup: 'bandit-windup', ouch: 'bandit-ouch', beaten: 'bandit-beaten' },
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
    moves: { ride: 'cart', run: 'gallop', trail: 'dust', taunts: ['Finders keepers!', 'Too slow!', 'Nyah nyah!'], ouch: 'Hey!', missed: 'Ha! Missed me!', grab: 'Mine now!', bye: 'Aww, my shiny ball!' },
  },
  {
    id: 'honk',
    name: 'Big Honk the Goose',
    short: 'Big Honk',
    icon: '\u{1F9A2}',
    after: 0,
    world: '',
    blurb: 'Big Honk grabbed the ball! Dodge what he throws, then jump to tag him 3 times',
    art: { ride: 'honk-ride', throw: 'honk-throw', dizzy: 'honk-dizzy', run: 'honk-run', ride2: 'honk-ride2', windup: 'honk-windup', ouch: 'honk-ouch', beaten: 'honk-beaten' },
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
    moves: { ride: 'board', run: 'waddle', trail: 'dust', taunts: ['HONK!', 'HONK HONK!', 'Honk-a-doodle!'], ouch: 'HONK?!', missed: 'Honk honk ha!', grab: 'HONK! Mine!', bye: 'Hooonk\u2026' },
  },
  {
    id: 'billy',
    name: 'Billy the Mountain Goat',
    short: 'Billy',
    icon: '\u{1F410}',
    after: 0,
    world: '',
    blurb: 'Billy took the ball for a ride! Dodge his junk, then jump to tag him 3 times',
    art: { ride: 'billy-ride', throw: 'billy-throw', dizzy: 'billy-dizzy', run: 'billy-run', ride2: 'billy-ride2', windup: 'billy-windup', ouch: 'billy-ouch', beaten: 'billy-beaten' },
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
    moves: { ride: 'kart', run: 'gallop', trail: 'dust', taunts: ['Baa-ha-ha!', 'Can\u2019t catch a goat!', 'Baa-zoom!'], ouch: 'Baa!', missed: 'Baa-ha! Too slow!', grab: 'Baa! Thanks!', bye: 'Baa-ad luck\u2026' },
  },
  {
    id: 'vroom',
    name: 'Vroom-9000',
    short: 'Vroom-9000',
    icon: '\u{1F916}',
    after: 0,
    world: '',
    blurb: 'A runaway robot vacuum gobbled up the ball! Dodge what it spits out, then jump to tag it 3 times',
    art: { ride: 'vroom-ride', throw: 'vroom-throw', dizzy: 'vroom-dizzy', run: 'vroom-run', ride2: 'vroom-ride2', windup: 'vroom-windup', ouch: 'vroom-ouch', beaten: 'vroom-beaten' },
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
    moves: { ride: 'robot', run: 'roll', trail: 'dust', taunts: ['BEEP BOOP!', 'CLEANING MODE: ON', 'VROOM VROOM!'], ouch: 'ERROR!', missed: 'REBOOTED!', grab: 'BALL DETECTED!', bye: 'Battery\u2026 low\u2026' },
  },
  {
    id: 'otter',
    name: 'Ollie the River Otter',
    short: 'Ollie',
    icon: '\u{1F9A6}',
    after: 0,
    world: '',
    blurb: 'Ollie the otter swam off with the ball! Hop over what he floats your way, dive under his fish, then hop into him 3 times',
    art: { ride: 'otter-ride', throw: 'otter-throw', dizzy: 'otter-dizzy', run: 'otter-run', ride2: 'otter-ride2', windup: 'otter-windup', ouch: 'otter-ouch', beaten: 'otter-beaten' },
    things: { roll: 'boss-driftwood', drop: 'boss-pail', fly: 'boss-fish' },
    intro: 'Ollie swam off with the ball! Into the river after him',
    dizzy: 'Ollie got water up his nose! Hop to tag him!',
    flyName: 'the fish',
    he: 'he',
    view: 'swim',
    carry: { x: 0.86, y: 0.5 },
    phases: [
      { throws: ['roll', 'drop', 'fly', 'roll'], gapMs: [1800, 2200] },
      { throws: ['fly', 'roll', 'drop', 'fly', 'roll'], gapMs: [1550, 1900] },
      { throws: ['roll', 'fly', 'drop', 'roll', 'fly', 'roll'], gapMs: [1350, 1650] },
    ],
    speed: 340,
    chest: 300,
    moves: { ride: 'swim', run: 'slink', trail: 'splash', taunts: ['Hee hee!', 'Splish splash!', 'Swim faster!'], ouch: 'Blub!', missed: 'Hee hee! Missed!', grab: 'Ooh, a ball!', bye: 'Aw, shucks!' },
  },
  {
    id: 'owl',
    name: 'Hoot the Night Owl',
    short: 'Hoot',
    icon: '\u{1F989}',
    after: 0,
    world: '',
    blurb: 'Hoot the owl flew off with the ball into the dark! Watch for his glowing eyes, dodge what he drops, then jump to tag him 3 times when he lands',
    art: { ride: 'owl-ride', throw: 'owl-throw', dizzy: 'owl-dizzy', run: 'owl-run', ride2: 'owl-ride2', windup: 'owl-windup', ouch: 'owl-ouch', beaten: 'owl-beaten' },
    things: { roll: 'boss-pinecone', drop: 'boss-acorns', fly: 'boss-twig' },
    intro: 'Hoot flew off with the ball! Watch for his glowing eyes',
    dizzy: 'Hoot flew into a branch and landed! Jump to tag him!',
    flyName: 'the twig',
    he: 'he',
    view: 'dark',
    carry: { x: 0.46, y: 0.9 },
    phases: [
      { throws: ['roll', 'drop', 'fly', 'roll', 'fly'], gapMs: [1600, 2000] },
      { throws: ['fly', 'roll', 'drop', 'fly', 'roll', 'drop'], gapMs: [1400, 1700] },
      { throws: ['roll', 'fly', 'roll', 'drop', 'fly', 'roll', 'fly'], gapMs: [1200, 1450] },
    ],
    speed: 380,
    chest: 450,
    moves: { ride: 'fly', run: 'flap', trail: 'feather', taunts: ['Hoo hoo!', 'Whoo\u2019s faster?', 'Hoot hoot!'], ouch: 'Hoo?!', missed: 'Hoo hoo! Missed!', grab: 'Whoo, mine!', bye: 'Hoo-hum\u2026' },
  },
  {
    id: 'saucer',
    name: 'Zorp\u2019s Space Saucer',
    short: 'Zorp',
    icon: '\u{1F6F8}',
    after: 0,
    world: '',
    blurb: 'Zorp beamed the ball up into his saucer! Fly your rocket pack over and under what he zaps out, then fly into him 3 times',
    art: { ride: 'saucer-ride', throw: 'saucer-throw', dizzy: 'saucer-dizzy', run: 'saucer-run', ride2: 'saucer-ride2', windup: 'saucer-windup', ouch: 'saucer-ouch', beaten: 'saucer-beaten' },
    things: { roll: 'boss-meteor', drop: 'boss-junk', fly: 'boss-zap' },
    intro: 'Zorp beamed up the ball! Rocket pack on: hold to fly',
    dizzy: 'Zorp\u2019s saucer is sputtering! Fly into it to tag it!',
    flyName: 'the zap',
    he: 'he',
    view: 'rocket',
    carry: { x: 0.5, y: 0.92 },
    // (Don, 10 Dec: too easy with the rocket pack. More throws, coming faster, and some zapped
    // out two at a time; it was 5/6/7 throws, 1500-1900, 1300-1600 and 1100-1400 ms apart, all single)
    phases: [
      { throws: ['roll', 'drop', 'fly', 'roll', 'fly', 'drop', 'roll'], gapMs: [1050, 1300], pairs: 0.25 },
      { throws: ['fly', 'roll', 'drop', 'fly', 'roll', 'drop', 'fly', 'roll'], gapMs: [900, 1100], pairs: 0.4 },
      { throws: ['roll', 'fly', 'drop', 'roll', 'fly', 'drop', 'fly', 'roll', 'drop'], gapMs: [750, 950], pairs: 0.55 },
    ],
    speed: 400,
    chest: 600,
    moves: { ride: 'ufo', run: 'hover', trail: 'spark', taunts: ['Zorp zorp!', 'Earth ball: mine!', 'Bleep blorp!'], ouch: 'Zorp?!', missed: 'Zorp-ha-ha!', grab: 'Beam it up!', bye: 'Zorp-oops!' },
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

/** The extra frames (BossDef.art), which fall back to a main pose when missing: never painted as stand-ins. */
export function bossExtras(b: BossDef): Set<string> {
  return new Set([b.art.ride2, b.art.windup, b.art.ouch, b.art.beaten].filter((k): k is string => !!k));
}

/** The painted pictures a boss chase needs. */
export function bossArt(b: BossDef): string[] {
  // a chase into the screen also uses the boss seen from behind (<picture>-back), once those are painted and listed in artFiles.ts
  const back = b.view === 'horizon' ? Object.values(b.art).map((k) => `${k}-back`).filter((k) => artFromFile(k)) : [];
  // (Hoot's glowing eyes, shown over the dark before he swoops)
  const extra = b.id === 'owl' ? ['owl-eyes'] : [];
  return [...Object.values(b.art), ...Object.values(b.things), ...back, ...extra];
}
