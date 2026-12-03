import type { Progress } from './levels';

/**
 * Mini-challenges (1 December, from the runner ads Don sent): two small goals
 * on every level, counted during one run, with a counter at the top of the
 * screen. The first time each one is done it pays CHALLENGE_TREATS into the
 * treat jar; after that it shows as done.
 *
 * The game reports what happens as events (see GameScene `challengeEvent`):
 *   jump:<picture>   jumped clean over an obstacle (side-on, in the water, or into the screen)
 *   duck:<picture>   slid (or dove) clean under one, or ducked under an arch into the screen
 *   air-treat        caught a treat in mid-air
 *   treat            caught a treat
 *   fly-treat        caught a treat while flying the rocket pack
 *   ring             flew through a boost ring with the rocket pack
 *   spring           ran up a springboard (runs into the screen)
 *   dig              dug down into a tunnel
 *   deep             dug down into a glow-worm cave (Burrow Run)
 *   focus            called the pet back quickly when something caught its eye
 *   ride             got on a ride (bus, wagon, sled, boat, lift, roller coaster, zip-line)
 *   print            printed a shirt under the Print Shop's press
 *   fuel             flew into a fuel cell (Asteroid Belt)
 *
 * A challenge counts the events it lists. `jump:*` counts any jump.
 * The table is by level name, so it stays put if the levels are reordered.
 * Targets are about half of what a run of that level has (measured).
 */
export interface Challenge {
  text: string;
  count: number;
  on: string[];
}

/** Treats into the jar the first time a challenge is done. */
export const CHALLENGE_TREATS = 50;

const air = (n: number): Challenge => ({ text: `Catch ${n} treats in mid-air`, count: n, on: ['air-treat'] });
const jump = (n: number, what: string, ...keys: string[]): Challenge => ({ text: `Jump ${n} ${what}`, count: n, on: keys.map((k) => `jump:${k}`) });
const duck = (n: number, what: string, ...keys: string[]): Challenge => ({ text: `Slide under ${n} ${what}`, count: n, on: keys.map((k) => `duck:${k}`) });

export const CHALLENGES: Record<string, Challenge[]> = {
  'Park Trail': [jump(3, 'fences', 'fence', 'fence-rail'), air(4)],
  'Hilltop Trail': [duck(4, 'branches', 'branch'), jump(3, 'rocks', 'rock')],
  'Sunset Beach': [jump(5, 'pieces of driftwood', 'driftwood'), duck(4, 'beach umbrellas', 'umbrella')],
  'Open Meadow': [jump(4, 'logs and stumps', 'log', 'stump'), { text: 'Catch 30 treats', count: 30, on: ['treat'] }],
  'Main Street': [duck(4, 'awnings', 'awning'), jump(5, 'fire hydrants', 'hydrant')],
  'Lake Crossing': [{ text: 'Dive under 3 footbridges', count: 3, on: ['duck:footbridge'] }, jump(4, 'floating logs', 'log-float')],
  'Rainy Riverside': [jump(4, 'logs', 'log'), { text: 'Dig down into the tunnel', count: 1, on: ['dig'] }],
  'Desert Canyon': [jump(4, 'tumbleweeds', 'tumbleweed'), duck(2, 'stone arches', 'arch')],
  'Snowy Night': [jump(6, 'snowmen', 'snowman'), duck(3, 'snowy branches', 'snowbranch')],
  'Jungle Falls': [duck(5, 'vines', 'vines'), air(5)],
  'Sunflower Road': [jump(3, 'hay bales', 'haybale'), { text: 'Catch 35 treats', count: 35, on: ['treat'] }],
  'Sunny Farm': [duck(5, 'clotheslines', 'clothesline'), jump(4, 'water troughs', 'trough')],
  'Autumn Orchard': [jump(7, 'hay bales', 'haybale'), duck(4, 'branches', 'autumnbranch')],
  'Mountain Switchbacks': [jump(6, 'rocks', 'rock'), air(8)],
  'Thunderstorm Trail': [{ text: 'Dive under 2 footbridges', count: 2, on: ['duck:footbridge'] }, duck(4, 'branches', 'branch')],
  'Blossom Garden': [jump(5, 'ponds', 'pond'), duck(5, 'blossom branches', 'blossombranch')],
  'Night Woods': [jump(5, 'logs', 'log'), duck(4, 'branches', 'branch')],
  'Fireworks Pier': [duck(5, 'banners', 'banner'), jump(5, 'barrels', 'barrel')],
  'Moon Run': [{ text: 'Float over 5 craters', count: 5, on: ['jump:crater'] }, duck(4, 'space arches', 'space-arch')],
  'Burrow Run': [{ text: 'Dig down into 2 glow-worm caves', count: 2, on: ['deep'] }, jump(4, 'stones', 'rock', 'log')],
  'Canyon Highway': [{ text: 'Ride 2 springboards', count: 2, on: ['spring'] }, jump(5, 'tumbleweeds', 'tumbleweed')],
  // the worlds' new levels (3 December)
  'Dog Show Agility': [jump(4, 'bar jumps and tyres', 'agility-bar', 'tyre'), duck(2, 'agility tunnels', 'agility-tunnel')],
  'Frozen Pond': [jump(4, 'holes in the ice', 'ice-hole'), jump(4, 'snowmen and sleds', 'snowman', 'sled')],
  'City Rooftops': [jump(4, 'gaps between roofs', 'roof-gap'), jump(5, 'chimneys and air conditioners', 'chimney', 'ac-unit')],
  'Carnival Midway': [{ text: 'Ride the roller coaster', count: 1, on: ['ride'] }, jump(5, 'popcorn carts', 'popcorn')],
  'Rainforest Zip-line': [{ text: 'Ride 2 zip-lines', count: 2, on: ['ride'] }, duck(4, 'vines', 'vines')],
  'Pumpkin Patch Night': [jump(5, 'jack-o\u2019-lanterns', 'jack-o'), jump(3, 'scarecrows', 'scarecrow')],
  'Print Shop': [{ text: 'Print 3 shirts under the press', count: 3, on: ['print'] }, jump(5, 'paper rolls', 'paper-roll')],
  'Ski Slope': [jump(5, 'snowmen and sleds', 'snowman', 'sled'), { text: 'Catch 30 treats', count: 30, on: ['treat'] }],
  'Coral Reef': [{ text: 'Swim through 3 bubble rings', count: 3, on: ['ring'] }, { text: 'Grab 25 treats while swimming', count: 25, on: ['fly-treat'] }],
  'Mine Cart Caverns': [duck(3, 'low beams', 'mine-beam'), jump(5, 'crates and barrels', 'crate', 'barrel')],
  'Asteroid Belt': [{ text: 'Fly into 3 fuel cells', count: 3, on: ['fuel'] }, { text: 'Grab 30 treats while flying', count: 30, on: ['fly-treat'] }],
  'Comet Run': [jump(6, 'ice rocks', 'ice-rock'), { text: 'Catch 30 treats', count: 30, on: ['treat'] }],
  'Mars Dash': [jump(10, 'red rocks', 'mars-rock'), { text: 'Grab 15 treats while flying', count: 15, on: ['fly-treat'] }],
  'Ring Planet': [jump(12, 'ice rocks', 'ice-rock'), { text: 'Fly through 4 boost rings', count: 4, on: ['ring'] }],
};

export function challengesFor(levelName: string): Challenge[] {
  return CHALLENGES[levelName] ?? [];
}

/** Whether an event counts toward a challenge. */
export function counts(c: Challenge, event: string): boolean {
  return c.on.some((k) => k === event || (k.endsWith(':*') && event.startsWith(k.slice(0, -1))));
}

/** Which of a level's challenges were done on some run (a bit for each). */
export function challengeDone(p: Progress, id: number, i: number): boolean {
  return ((p.challenges?.[id] ?? 0) & (1 << i)) !== 0;
}

export function markChallenge(p: Progress, id: number, i: number): void {
  p.challenges ??= {};
  p.challenges[id] = (p.challenges[id] ?? 0) | (1 << i);
}

/** "Challenges 1 of 2" for the trail map. */
export function challengeLine(p: Progress, id: number, levelName: string): string {
  const list = challengesFor(levelName);
  if (!list.length) return '';
  const done = list.filter((_, i) => challengeDone(p, id, i)).length;
  return done === list.length ? 'Challenges done!' : `Challenges ${done} of ${list.length}`;
}
