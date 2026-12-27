import { remoteNum } from './remote';
import { STREAK_STEPS } from './powerBonuses';

// All the numbers that shape how the game feels live here,
// so they are easy to tune while play-testing.

export const GAME_HEIGHT = 540;
/** The width the scenery and the bonus round were drawn for (16:9). */
export const DESIGN_WIDTH = 960;

/**
 * How wide the game world is. The height is always 540; the width follows the
 * screen's shape, so a tall phone (a Pixel 8 is 20:9) is filled edge to edge
 * instead of showing bars down the sides. A wider screen just shows more of
 * the trail ahead. Never narrower than 16:9 (a tablet gets bars top and
 * bottom, as before) and never wider than 1280 (21:9 and up get thin bars).
 * Worked out once, when the game loads: the app only turns between the two
 * landscape sides, which doesn't change the shape. ?w=960 forces a width while testing.
 */
export const GAME_WIDTH = ((): number => {
  if (typeof window === 'undefined') return DESIGN_WIDTH;
  const forced = Number(new URLSearchParams(window.location.search).get('w'));
  if (forced >= DESIGN_WIDTH && forced <= 1280) return Math.round(forced);
  const w = Math.max(window.innerWidth, window.innerHeight);
  const h = Math.min(window.innerWidth, window.innerHeight);
  if (!w || !h) return DESIGN_WIDTH;
  // (even, so the middle of the screen falls on a whole pixel)
  return Math.min(1280, Math.max(DESIGN_WIDTH, Math.round((GAME_HEIGHT * w) / h / 2) * 2));
})();

/**
 * How far in from each side (game px) buttons and the score keep, so the
 * phone's camera hole can't cover them. The app tells the page the screen's
 * safe area (window.__fdSafeArea, in page px); the bigger side is used on both
 * sides, since the phone can be turned either way round. SAFE_SIDE_PX is the
 * same in page px, for the cards (the CSS variable --fd-safe-x).
 */
export const SAFE_SIDE_PX = ((): number => {
  if (typeof window === 'undefined') return 0;
  const s = (window as unknown as { __fdSafeArea?: { left?: number; right?: number } }).__fdSafeArea;
  return Math.min(60, Math.max(Number(s?.left) || 0, Number(s?.right) || 0));
})();
export const SAFE_X = ((): number => {
  const side = SAFE_SIDE_PX;
  const h = typeof window === 'undefined' ? 0 : Math.min(window.innerWidth, window.innerHeight);
  if (!side || !h) return 0;
  // page px to game px, as the canvas is scaled to fit the screen's height
  return Math.min(80, Math.round((side * GAME_HEIGHT) / h));
})();
export const GROUND_Y = 440; // top of the ground

/**
 * Canvas pixels per game pixel. The world stays 960x540 and the camera zooms
 * in, so phones and big windows get a sharp picture instead of a stretched
 * one. Capped at 2, since more costs a lot of fill-rate on mid-range phones.
 * Add ?rs=1 or ?rs=2 to the page address to force one while testing.
 */
export const RENDER_SCALE = ((): number => {
  if (typeof window === 'undefined') return 1;
  const forced = Number(new URLSearchParams(window.location.search).get('rs'));
  if (forced === 1 || forced === 2) return forced;
  const fit = Math.min(window.innerWidth / GAME_WIDTH, window.innerHeight / GAME_HEIGHT);
  return fit * (window.devicePixelRatio || 1) > 1.1 ? 2 : 1;
})();

export const PET = {
  homeX: 220,
  width: 56,
  height: 56,
  slideHeight: 26,
  jumpVelocity: -850,
  // A slide covers a set stretch of trail, so it still clears a branch
  // when a distraction has slowed the run down.
  slideDistance: 320,
};

export const SPEED = {
  start: 300, // pixels per second
  max: 750,
  gainPerSecond: 6,
};

export const LEVEL = {
  goalMeters: 600, // catch the ball here to finish Level 1 (about a minute)
};

export const SPAWN = {
  minGap: 420, // pixels of ground between obstacles at start speed
  maxGap: 860,
  treatChance: 0.6,
};

export const DISTRACTION = {
  firstAfterMs: 6000,
  minEveryMs: 8000,
  maxEveryMs: 13000,
  chaseChance: 0.5, // the rest are out-of-reach distractions (bird, den hole)
  focusBonus: 50, // for calling your pet back before it gives in
  // Squirrel on the trail: the pet turns around and chases it
  chaseWarnMs: 1100,
  chaseSpeedFactor: 0.5, // the run slows to this share of full speed
  chaseDriftSpeed: 90, // how fast the pet runs back toward the squirrel
  loseX: 50, // if the pet gets this far back, the run ends
  // Bird or den hole out of reach: the pet stops to stare and slows down
  gawkWarnMs: 1100,
  gawkSpeedFactor: 0.6,
  comboWindowMs: 600, // a slide/jump pressed this soon before the call-back still happens
  clearAheadMs: 1200, // no new distraction if an obstacle arrives within this time
  retryMs: 400,
  gawkMaxMs: 5000, // after this the pet loses interest on its own (no bonus)
};

/**
 * The first levels ease the player in (a tester found the start hectic: hard
 * to keep up with). Entry 0 is Level 1; levels past the list play as usual.
 */
export const EASY_START = {
  // share of the usual speed-up: Level 1 now ends at about 530 px/s, not 610
  speedGain: [0.6, 0.7, 0.8, 0.9],
  // more time between squirrels, birds and the like (and before the first)
  distractionGap: [1.5, 1.3, 1.15],
};

/** Hold to stop: a finger held down (or the left arrow) brings the pet to a stop. */
export const BRAKE = {
  // a press held this long without swiping is a hold, not a tap (a tap jumps).
  // Was 220 ms: a slightly slow tap braked instead of jumping.
  holdMs: 320,
  stopS: 0.3, // seconds from full speed to a stop
  goS: 0.45, // seconds back up to full speed after letting go
  standSpeed: 25, // below this (px/s) the pet stands still instead of running in place
  maxHoldS: 2, // the longest one hold keeps the pet stopped; then it runs on until the finger lifts
};

/** A neighbor by the trail holding out a treat (levels with 'person' in gawk). */
export const GREET = {
  reach: 110, // how close (px) the pet has to stop to the neighbor
  stopSpeed: 75, // and how slow it has to be going
  creepSpeed: 70, // stopped short of them, the pet walks up at this speed (px/s)
  bonus: 75,
};

/**
 * Climbing sections (levels with `climb`): ledges in steps up to a ridge.
 * Positions and widths are in px at 300 px/s and stretch with the run's speed.
 * h is the ledge top's height above the ground (the hills flatten out under a section);
 * a jump rises about 180 px.
 */
export const CLIMB = {
  steps: [
    { dx: 0, w: 220, h: 90 },
    { dx: 330, w: 220, h: 150 },
    { dx: 660, w: 440, h: 205 },
    { dx: 1240, w: 380, h: 205 },
  ],
  treatsAbove: 190, // steps at least this high carry treats
  lowRoad: [0.45, 0.82], // obstacles on the trail under the ridge, as a share of the section
  goldenBonus: 100,
  clearEndPx: 3200, // no climb this close to the finish
  flatRamp: 260, // px over which the hills ease flat before a section and back after it
};

/**
 * Dig-and-tunnel sections (levels with `dig`): a dig spot on the trail; swipe
 * down on it to dig into a tunnel with stones to jump, roots to slide under and
 * buried bones, then pop back out. Lengths are in px at 300 px/s and stretch
 * with the run's speed.
 */
export const TUNNEL = {
  digReach: 60, // how close (px) before the spot the slide has to start
  digPast: 130, // ...and how far past it a slide still digs in (a phone swipe lands a bit late)
  lengthPx: 2600, // how long the tunnel runs
  clearEndPx: 700, // nothing new in the tunnel's last stretch, so you pop out onto a clear trail
  gap: [380, 620] as [number, number], // between things in the tunnel
  goldenBonus: 100,
  // The ceiling sits as high as each pet needs for the same leeway over a
  // stone: a big pet is taller (its head hits sooner) and longer (it needs
  // more time in the air), so it gets a roomier tunnel than a small one.
  jumpWindow: 0.22, // s: how early or late a jump can start and still clear a stone
  windowSpeed: 450, // px/s the leeway is worked out at (about the speed when the tunnels come)
  // ...and then extra headroom on top of that for bigger pets, so a big dog's
  // tunnel looks and feels roomy, not just fair (Don, after playing it)
  roomPerPx: 2.2, // px of extra ceiling per px a pet stands taller than a small one
  highestCeiling: 200, // never higher than this (the score and buttons sit above)
};

export const SCORE = {
  treat: 10,
  pixelsPerMeter: 40,
};

/**
 * The Backyard Toss bonus round (src/scenes/BonusScene.ts): a lawn seen from
 * above at an angle. Things farther up the screen are farther away, so they
 * are drawn smaller and move more slowly (see depthScale there).
 */
export const BONUS = {
  horizonY: 120, // where the lawn meets the sky
  farScale: 0.45, // size of things at the horizon...
  nearScale: 1.15, // ...and at the bottom of the screen
  // The lawn is a trapezoid: half its width where it meets the back fence,
  // and half its width at the bottom of the screen
  fenceY: 132,
  halfWidthFar: 235,
  halfWidthNear: 560,
  // Where the pet and the balls can go (the back fence and the near edge)
  fieldTop: 150,
  fieldBottom: 522,
  ySquash: 0.8, // up-and-down moves cover less screen than sideways ones, which reads as depth
  roundSeconds: 60,
  ring: { x: 480, y: 488, rx: 66, ry: 24 }, // the glowing spot to bring the ball back to
  // The pet (speeds in game px per second at full size, shrunk with depth)
  petSpeed: 460,
  petAccel: 1500,
  autoChaseMs: 650, // after a throw the pet runs after the ball on its own this long
  grabReach: 36, // how close the pet has to be to pick up a ball
  grabHeight: 70, // a ball higher than this sails over the pet's head (it leaps for one lower)
  // The ball: its height is worked out by hand (z, with this gravity)
  gravity: 1400,
  throwSpeed: [120, 420] as [number, number], // along the ground, weakest to strongest throw
  throwLift: [500, 810] as [number, number], // straight up
  // bounce: share of its fall speed it bounces back up with; grip: share of its speed
  // along the ground it keeps at each bounce; friction: how fast it stops rolling
  dog: { bounce: 0.45, grip: 0.65, friction: 520, bounces: 3 },
  cat: { bounce: 0.25, grip: 0.85, friction: 200, bounces: 2 }, // yarn rolls farther and bounces less
  // Treats
  perReturn: 3,
  airCatch: 3,
  streak: { length: 3, bonus: 5 },
  piles: 6, // treat piles on the lawn at a time
  farShare: 0.7, // share of piles in the far half
  multiAfter: [3, 6], // returns before throws launch 2 balls, then 3
  // A sprinkler that turns on now and then and pushes the ball along
  sprinkler: { x: 655, y: 285, reach: 120, push: 520, onMs: 3200, offMs: [5000, 8000] as [number, number] },
};

/**
 * Taller climbing sections (levels with `climb.tall`, like Mountain
 * Switchbacks): two more steps, up to a ridge a full jump above the usual one.
 */
export const CLIMB_TALL = [
  { dx: 0, w: 200, h: 90 },
  { dx: 300, w: 200, h: 150 },
  { dx: 600, w: 220, h: 205 },
  { dx: 920, w: 220, h: 255 },
  { dx: 1250, w: 420, h: 290 },
];

/**
 * Swimming stretches (levels with `swim`): the trail turns into water. The pet
 * paddles along with the water line across its body; a tap hops it up out of
 * the water (over floating logs), a swipe down dives it under (a footbridge).
 * Lengths in px are at 300 px/s and stretch with the run's speed.
 */
export const SWIM = {
  sink: 30, // how far below the bank the pet's feet are while it swims (px)
  bankPx: 90, // the sloping bank at each end of the water
  diveSink: 24, // how much deeper a diving pet goes (under the surface, with bubbles)
  diveMs: 650, // how long a dive lasts
  clearEndPx: 1400, // no water this close to the finish
  gap: [380, 640] as [number, number], // between things in the water
};

/**
 * The runs into the screen (levels with `horizon`). The trail turns and heads
 * for a vanishing point on the horizon; the pet runs in one of three lanes.
 * Distances are along the trail in px, like the rest of the run.
 */
export const HORIZON = {
  horizonY: 232, // where the land meets the sky
  // (on a screen wider than 960 the whole view moves right, to stay in the middle)
  vanishX: 560 + (GAME_WIDTH - DESIGN_WIDTH) / 2, // the vanishing point, a little right of center, so the side-view pet reads as running away
  nearY: 508, // the pet's feet
  laneGap: 170, // between lanes at the pet's distance
  petX: 430 + (GAME_WIDTH - DESIGN_WIDTH) / 2, // the middle lane at the pet's distance
  focal: 420, // bigger = flatter (things shrink more slowly with distance)
  spawnZ: 2300, // how far ahead things appear
  gap: [520, 820] as [number, number], // between rows of obstacles
  hitZ: 40, // how close in depth counts as touching
  jumpHeight: 150, // px at full size
  jumpMs: 620,
  treatHeight: 30,
  // ---- depth (1 December): the trail bends and dips, the land is tiled in perspective, a haze hides the far end ----
  bendPx: 230, // how far the far end of the trail swings left or right on a bend (px at the horizon)
  bendEveryMs: [1800, 4200] as [number, number], // how often the trail picks a new bend
  bendRate: 0.45, // how fast it eases into a bend (share of a full bend per second)
  hillPx: 26, // how far the far end of the trail rises or dips over a gentle hill
  bands: 100, // strips the land and the trail are drawn in (more = smoother, costs more)
  fogZ: 1150, // the haze reaches this far toward the pet (trail px ahead)
  fogAlpha: 0.6, // how thick the haze is at the horizon
  nearScale: 1.5, // the pet (and everything at its distance) is drawn this much bigger than on the side-on trail
  rampChance: 0.22, // a row now and then has a springboard in the open lane
  bigJump: { height: 1.8, ms: 1.75 }, // a springboard's jump, as many times as high and as long as a tap jump
  nearEvery: [900, 1700] as [number, number], // trail px between big things whipping past right beside the trail
};

/**
 * Warning signs over hard obstacles (1 December). A sign pops up over a thing
 * to slide (or dive) under, over a tall or rolling thing, and over the first
 * of each kind in a run; on the first levels, over everything.
 */
export const WARN = {
  allUntilLevel: 3, // levels up to this one warn about every obstacle
  tall: 46, // things at least this tall (px) get a sign
  wide: 110, // and things at least this wide (a creek, a pond)
  goneAtPx: 150, // the sign fades away once the thing is this close to the pet
  above: 14, // how far above the thing's top the sign floats
  hzFrom: 1050, // into the screen: a sign over a thing in the pet's lane from this far away
  hzGone: 160, // ... until this close
};

/** Mini-challenges: the counter at the top of the screen (see challenges.ts). */
export const CHALLENGE_HUD = { y: 60, gap: 26, width: 250 };

/**
 * Treat streak: treats caught in a row (no bump, no treat let past) build a
 * multiplier on the points each treat scores (the treat jar still gets one
 * treat each). x2 from the first number, x3 from the second, x4 from the third.
 */
export const STREAK = { steps: STREAK_STEPS };

/** Save me: keep going once a run after the last paw (treats from the jar, or a video in the app). */
export const SAVE_ME = {
  /** what keeping going costs from the treat jar (Don, 7 Dec: a 200-treat
   * second chance; Remote Config save_me_treats can change it, src/remote.ts) */
  get treats(): number {
    return remoteNum('save_me_treats');
  },
  seconds: 6, // the card closes by itself ("no thanks") after this long
  safeMs: 2500, // then the pet blinks and can't be bumped for this long
  clearPx: 520, // obstacles this close ahead are cleared away
};

/**
 * Springboards and speed strips on side-on trails (1 December, from the runner
 * ads). Run onto a springboard (don't jump) for a big, floaty jump with treats
 * along its arc; run over a speed strip for a short burst of the Zoomies.
 * Which levels have them: `boost` in levels.ts.
 */
/** Near things passing in front of the camera on side-on trails (see art/nearArt.ts). */
export const NEAR = {
  speed: 2.3, // how much faster than the trail they pass
  everyS: [6, 11] as [number, number], // one every this many seconds
  alpha: 0.94,
};

export const BOOST = {
  firstM: 60, // the first one comes after this far
  springHeight: 290, // how high a springboard throws the pet (px)
  springAirS: 1.9, // and how long it floats (a usual jump is about 1.2 s)
  springW: 76, // the board's width on the trail
  // (Don, 3 Dec: back to running onto it for the bounce, as at first. Jumping over
  // it does nothing, but coming down right onto the board from a jump is a super
  // bounce, off the top of the screen: hard to time, and the way up to a secret
  // place if one is added)
  superLandH: 24, // a jump coming down counts as landing on the board within this far above it (px)
  superHeight: 640, // how high a super bounce throws the pet (px): well off the top of the screen
  superAirS: 3, // and how long it's up there
  superTreats: 20, // treats it's worth (not on the gold board: that one goes to the secret sky run instead)
  // (Don, 9 Dec: players find the super bounce by diving onto a plain board mid-jump.
  // He likes it, so finding it is a secret: a one-time prize in the treat jar, the
  // first time ever. After that each one is the usual superTreats.)
  secretTreats: 200,
  goldAfter: 2, // the gold board (Don, 3 Dec: one per world) is the run's second springboard in a level with one
  stripW: 150, // the strip's width
  stripMs: 2600, // how long its Zoomies burst lasts
  stripTreats: 10, // treats in a line after the strip
};

/**
 * How cats differ on the new kinds of trail. A level is written once, and
 * these numbers bend it for each species (more of this comes with the cat
 * round: see the closed-testing plan).
 */
export const SPECIES = {
  dog: { swimSpeed: 0.85, swimHop: 0.7, laneMs: 170, horizonJump: 1 },
  // Cats swim grudgingly (slower) but spring higher out of the water, and
  // they're quicker side to side
  cat: { swimSpeed: 0.72, swimHop: 0.82, laneMs: 120, horizonJump: 1.2 },
};

/** The dark levels: how far the pet's light reaches. */
export const NIGHT = {
  dark: 0.78, // how dark it is outside the light
  ahead: 440, // the light reaches this far in front of the pet
  radius: 120, // the glow around the pet itself
};

/**
 * Where a painted sky goes. Skies were placed for the 960 px wide screen
 * (filling it, or by a level's skyFit, which is in 1280 px picture units);
 * on a wider screen the sky is scaled up by the same share and kept in step
 * at anchorY (the ground line), so it still covers the screen and its
 * horizon stays put. Only the very top of the sky is trimmed.
 */
export function skyPlacement(
  w: number,
  h: number,
  fit: { scale: number; x: number; y: number } | undefined,
  anchorY: number,
): { x: number; y: number; scaleX: number; scaleY: number } {
  const sx = fit ? fit.scale * (1280 / w) : DESIGN_WIDTH / w;
  const sy = fit ? sx : GAME_HEIGHT / h;
  const x = fit ? fit.x : 0;
  const y = fit ? fit.y : 0;
  const f = GAME_WIDTH / DESIGN_WIDTH;
  return { x: x * f, y: anchorY - (anchorY - y) * f, scaleX: sx * f, scaleY: sy * f };
}
