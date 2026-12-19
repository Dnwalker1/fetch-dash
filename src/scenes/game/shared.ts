// Types, tuning numbers and helpers shared by GameScene and its play-style files
// (split out of GameScene.ts, Dec 14 2026).
import Phaser from 'phaser';
import { denFiles } from '../../art/props2';
import { ALWAYS_ART, ledgeArtKeys, queueArt } from '../../art/artFiles';
import { type PetChoice } from '../../art/pets';
import { BACK_POSES, queuePetArt, queuePoses, type Pose } from '../../art/petLook';
import { GROUND_Y } from '../../config';
import { type ChaserKind, type GawkKind, type LevelDef, type ObstacleKind, type SwimObstacle } from '../../levels';
import { queueSloth, slothRides } from '../../art/rider';
import { queueTopper, wornTopper } from '../../art/topper';
import { RIDES } from '../../rides';
import { SKY_ART } from '../SkyScene';
import { DizzyStars, type BossRide } from '../../bossMotion';
import { type BossDef, type BossThrow } from '../../bosses';

/** 'finish': the ball is caught and the pet trots to a stop before the end card. */
export type State = 'ready' | 'playing' | 'finish' | 'over';
export type Rect = Phaser.GameObjects.Rectangle;
export type Img = Phaser.GameObjects.Image;
export type Body = Phaser.Physics.Arcade.Body;


/**
 * chase: something dashes past on the trail. The pet turns around and runs
 *        after it, and the run ends if it gets too far back.
 * gawk:  a bird in the sky or a critter in a den hole, out of reach.
 *        The pet stops to stare and slows down, but the run goes on.
 */
export type DistractionKind = 'chase' | 'gawk';
export interface Distraction {
  kind: DistractionKind;
  active: boolean; // false during the short warning, true once the pet gives in
}

/** A stone shelf in a climbing section. Its picture's left edge is at img.x; `top` is where the pet stands. */
export interface Ledge {
  img: Img;
  pillars: (Img | Phaser.GameObjects.TileSprite)[];
  w: number;
  top: number;
}

/** A swimming stretch: the water from `from` to `to` (trail px), drawn by a strip with soft ends. */
export interface Water {
  from: number;
  to: number;
  strip: Phaser.GameObjects.TileSprite;
  ends: Img[];
  /** the lake reaching back behind the pet, to the far shore */
  back: Phaser.GameObjects.TileSprite;
  backEnds: Img[];
  /** how far (game px) the strip runs under each shore piece, where the piece fades out */
  fade: number;
  /** the water's whole width between the shore pieces (the strips only cover what's on screen) */
  span: number;
  spawned: boolean;
}

/** How far back (px above the trail line) the lake reaches behind the swimming pet. */
export const BACK_WATER_H = 40;
/** The shore pieces fade into the water strip over this many game px, so no seam shows where they meet. */
export const CAP_FADE = 18;
/** The painted blend cap (water-cap-blend) fades over its last 48 game px. */
export const CAP_BLEND_FADE = 48;
/**
 * A water strip is never wider than the screen plus this much at each side:
 * a tile sprite is drawn on a canvas its own size, and a long lake's would
 * pass the phone's largest texture (it then doesn't draw at all).
 */
export const STRIP_MARGIN = 64;
/** The painted far-water band: its height, and how far above the surface its top is. */
export const FAR_WATER_H = 56;
export const FAR_WATER_UP = 48;
/** In the swim and dive pictures the water line is this many picture px above the bottom edge. */
export const SWIM_ART_LINE = 38;

/** A neighbor on the sidewalk holding out a treat: stop next to them to get it. */
export interface Greet {
  person: Phaser.GameObjects.Sprite;
  treat: Img;
  label: Phaser.GameObjects.Text;
  /** A glowing patch on the trail beside the neighbor: stop the pet on it */
  zone: Phaser.GameObjects.Ellipse;
  done: boolean;
}

/**
 * The rocket pack (LevelDef.rocket): hold to fly up, let go to drift down.
 * `lift` is the push up (px/s/s) on top of cancelling the level's gravity.
 */
// topY: the highest the pet flies (the top of its body). Below the score, paws and letters (they reach
// down to about 90), so the pet and the rocks never hide behind them (10 Dec playtest: Coral Reef)
export const ROCKET = { lift: 1500, maxUp: -440, maxFall: 460, topY: 96, packScale: 0.85 };
/**
 * Steering the rocket pack (8 December, Don: "more stable, with more
 * directional control, not only rise and fall"). A finger held down holds
 * the pet where it is (a hover); sliding the finger moves the pet the same
 * way, up, down, forward and back, by `gain` times as far (anywhere on the
 * screen, so the thumb never covers the pet). Let go and it glides down
 * gently. On a keyboard: Up or Space flies up, Down dives, Left and Right
 * move back and forward, nothing held glides down.
 *   gain      how far the pet moves for each pixel the finger slides
 *   follow    how quickly the pet catches up with where the finger puts it (per second)
 *   maxVy/maxVx  its top speed up and down, and back and forth (px/s)
 *   ease      how quickly it gets up to a speed (px/s/s), so nothing is twitchy
 *   glide     how fast it sinks with nothing held (px/s); the old free fall reached 460
 *   back/ahead  how far behind and in front of its usual place it can fly (px)
 *   home      how fast it drifts back to its usual place with nothing held (px/s)
 */
export const STEER = { gain: 1.5, follow: 7, maxVy: 480, maxVx: 380, ease: 2600, glide: 150, back: 70, ahead: 300, home: 40 };
/**
 * Boost rings while flying the rocket pack (1 December, from the runner ads):
 * a glowing hoop at the end of some treat trails. Fly through it for more
 * fuel, a burst of speed that knocks rocks away, and a few treats.
 *   share   how many treat trails end in a ring (never the pack's first one)
 *   reach   how far from the ring's middle the pet's middle can be (px)
 *   fuelM   meters of fuel it adds (never past a full tank)
 *   maxFuelM  most fuel the rings can add to one pack, so a flight doesn't take over the level
 *   zoomMs  how long the burst lasts
 */
export const RING = { share: 0.45, reach: 52, fuelM: 20, maxFuelM: 60, zoomMs: 1500, bonus: 10 };
/**
 * Whole-level flights (LevelDef.rocket.whole: Asteroid Belt, Coral Reef):
 *   landPx   the flight ends this far before the ball, so the pet lands and runs to it
 *   cellEvery  every this many treat trails ends in a fuel cell (not underwater)
 *   cellM    meters of fuel a fuel cell adds (never past a full tank)
 *   drift    how far the rocks bob up and down (px), more than a rocket pack stretch's
 * Under the sea (LevelDef.underwater) the flying is swimming: a gentler push
 * up, a slow sink, and bubbles instead of flames.
 */
export const FLIGHT = { landPx: 2400, cellEvery: 3, cellM: 45, drift: 46 };
export const SWIM_FLIGHT = { lift: 900, maxUp: -300, maxFall: 210, bubbleMs: 140 };
/**
 * The space helmet (low-gravity levels): a padded pet helmet with ear
 * pockets, seen from the side (art/props/helmet.webp). Like the sloth, it sits
 * on the top of the pet's head, found from each frame's outline.
 * seat: the spot in the picture that goes on the top of the head (share of width, height).
 * size: its height as a share of the standing pet's height.
 * chewyDrop: Chewy is painted with the sloth on his head, so his own head top is this much lower (share of his height).
 * slothLift: with a helmet on, the sloth sits up on top of it (share of the helmet's height above the head top).
 */
export const HELMET = { seat: { x: 0.59, y: 0.2 }, size: { dog: 0.78, cat: 0.82 }, chewyDrop: 0.2, slothLift: 0.17 };

/** A boss chase (bosses.ts): the boss on the trail ahead, and how the chase is going. */
export interface BossFight {
  def: BossDef;
  img: Img;
  shadow: Img;
  /** where it rides (screen x) while throwing */
  homeX: number;
  /** waiting (before the start, or between rounds), throwing, dizzy (tag it now), or gone with the ball dropped */
  mode: 'wait' | 'throwing' | 'dizzy' | 'away';
  tags: number;
  /** the throws still to come this round */
  plan: BossThrow[];
  /** the chase's own clock (ms, only runs while playing), when the next throw goes, and when the last one reaches the pet */
  t: number;
  nextAt: number;
  lastArrive: number;
  /** dizzy until then: a jump into it before then is a tag */
  until: number;
  /** a hop over the pothole, in px above the ground */
  hop: number;
  /** how high it flies (px above the ground): the owl and the saucer (see bossLiftGoal) */
  lift: number;
  /** the owl's glowing eyes, drawn over the dark */
  eyes?: Img;
  move?: Phaser.Tweens.Tween;
  label: Phaser.GameObjects.Text;
  /** the trail px where the dropped ball waits (Infinity until it's dropped) */
  goalPx: number;
  /** where the chase puts it (screen x, and y of its bottom; its motion goes on top) and its size before the motion */
  x: number;
  y: number;
  sx: number;
  sy: number;
  /** the chase clock when it last threw, was tagged, taunted, and went off with the ball dropped; and the next taunt line */
  threwAt: number;
  hitAt: number;
  tauntAt: number;
  awayAt: number;
  taunt: number;
  /** when it last kicked up dust (or a ripple, a feather, a spark) */
  puffAt: number;
  stars: DizzyStars;
  bubble?: Phaser.GameObjects.Container;
}
/** The boss is drawn at this share of its painted size. */
export const BOSS_SCALE = 0.85;
/** How much faster than the trail a rolling or flying thing comes at the pet (px per second). */
export const BOSS_VX: Record<BossThrow, number> = { roll: 170, drop: 0, fly: 230 };
/** The bottom of a flying thing, this many px above the ground (a sliding pet fits under, a standing one doesn't). */
export const BOSS_FLY_BOTTOM = 42;
/** The saucer's pairs of zaps: at least this far apart (px, middle to middle), so the biggest pet can fly between them. */
export const BOSS_PAIR_GAP = 200;
/**
 * The ball thief: at the end of the level before an unbeaten boss, the boss
 * runs in on foot, grabs the ball off the trail and runs off with it.
 * startAhead: how far ahead of the pet the ball is when the boss shows up (px).
 * inVx / outVx: how fast it runs in and away, on top of the trail's own speed (px per second).
 */
export const THIEF = { startAhead: 620, inVx: 700, outVx: 520, scale: 0.85, grabMs: 650 };
/** A dizzy boss drifts back to this far ahead of the pet (screen px, its middle). */
export const BOSS_REACH = 70;
/** And stays dizzy there this long before shaking it off (ms). */
export const BOSS_DIZZY_MS = 1700;
/** Points for each tag. */
export const BOSS_TAG_BONUS = 100;
/** How long the throw pose shows as it lets go, and the ouch pose after a tag (ms). */
export const BOSS_THROW_MS = 360;
export const BOSS_OUCH_MS = 650;
/** How long each of the two ride frames shows, by ride (the owl: one whole wingbeat is two of these). */
export const BOSS_RIDE_FRAME_MS: Record<BossRide, number> = { cart: 220, board: 320, kart: 190, robot: 170, swim: 420, fly: 210, ufo: 380 };
/**
 * The chases with their own moves (BossDef.view):
 * swimSink: how far below the water's surface the otter's picture goes (its bottom, px)
 * owlLift: how high the owl flies while it throws (its feet, px above the ground); it lands when dizzy
 * owlEyes: where its eyes are in each of its flying pictures (share of width, height), for the glow over the dark (none: eyes shut or on the ground)
 * ufoLow / ufoHigh: the saucer bobs between these heights (its bottom, px above the ground) while it throws
 * ufoDizzy: and sinks to this height when it's dizzy, for the pet to fly into
 * ufoBobMs: how long one bob up and down takes
 */
export const BOSS_MOVES = { swimSink: 26, owlLift: 150, owlEyes: { ride: { x: 0.48, y: 0.3 }, throw: { x: 0.46, y: 0.29 }, ride2: { x: 0.52, y: 0.27 }, windup: { x: 0.525, y: 0.5 } } as Record<string, { x: number; y: number }>, ufoLow: 0, ufoHigh: 230, ufoDizzy: 70, ufoBobMs: 4200 };

/** The first-run tutorial on Level 1: what the player has to do at each stop. */
export type TutorialMove = 'tap' | 'down' | 'up';
export interface Tutorial {
  step: number; // 0 = jump the fence, 1 = slide under the branch, 2 = call the pet back
  want?: TutorialMove; // set while the game is held still, waiting for this move
  ui?: Phaser.GameObjects.Container;
  hand?: Phaser.GameObjects.Text;
  since: number;
}
/** The obstacles the tutorial uses, in order, and how far ahead (px) each one stops the game. */
export const TUTORIAL_OBSTACLES: ObstacleKind[] = ['fence', 'branch'];
export const TUTORIAL_STOP_PX = 95;

export const SWIPE_PX = 30; // screen pixels

/**
 * Makes a small emoji button easy to hit: a 46 x 46 px touch area around its
 * middle (the buttons sit 48 px apart, so neighbors don't overlap).
 */
export function bigTapArea(t: Phaser.GameObjects.Text): void {
  const S = 46;
  t.setInteractive({
    hitArea: new Phaser.Geom.Rectangle(t.width / 2 - S / 2, t.height / 2 - S / 2, S, S),
    hitAreaCallback: Phaser.Geom.Rectangle.Contains,
    useHandCursor: true,
  });
}
/** Obstacle hit areas as a share of the picture (see addObstacle). */
export const HITBOX = { width: 0.72, height: 0.8 };
/** Dens sit on the hillside just behind the trail, a little smaller (farther away). */
/** A den's picture height in game px at a scale (its texture's height over its resolution). */
export const DEN_H_OF = (img: Phaser.GameObjects.Image, scale: number): number => (img.displayHeight / scale);
/** The visible bottom of a den (its hole's front edge) sits this far behind (above) the trail line. */
export const DEN_SINK = 3;
export const DEN_SCALE = 1.1;
/** How much the painted scenery fades toward the trail, so things on the trail stand out. */
export const TRAIL_HAZE = 0.28;
/** A jump pressed this soon before landing happens on landing. */
export const JUMP_BUFFER_MS = 200;
/** A jump rises at least this long before letting go of Space cuts it short, */
export const JUMP_MIN_MS = 120;
/** and letting go keeps this share of its rising speed. */
export const JUMP_CUT = 0.8;
/** Held, the first part of the rise floats: this share of gravity is taken off for this long. */
export const JUMP_FLOAT = 0.2;
export const JUMP_FLOAT_MS = 200;
/** A treat is caught anywhere in a square this big (game px) around it. */
export const TREAT_HIT = 36;
/** After a jump comes down, this long (s) to react before the next thing on the trail. */
export const LAND_REACT_S = 0.45;
/** A run into the screen near the finish is cut to fit, down to this share of its length (8 December). */
export const HORIZON_MIN = 0.6;
/**
 * Where a jump over an obstacle comes down: this share of the way along the
 * jump past the obstacle (a jump that went up a little late) plus `px`.
 */
export const LAND_AFTER = { share: 0.75, px: 60 };
/**
 * What comes after a rock or a crater on a low-gravity level (8 December):
 * the share of treat rows that arc over it, sit on the ground past the
 * landing, or hang high past the landing (the rest); and the share of power
 * bones up along the jump (the rest go on the ground past the landing).
 */
export const AFTER_ROCK = { over: 0.45, ground: 0.3, powerUp: 0.5 };
/** At the finish the pet slows from a run to a stop over this long (s). */
export const FINISH_STOP_S = 0.8;
/** No distraction for this long (ms) after a run into the screen or a tunnel ends. */
export const CALM_AFTER_MS = 2500;
/** A jump still works this soon after running off the top of a hill. */
export const COYOTE_MS = 110;

/** Power bones on the trail: the first after this many meters, then one every so often (meters). */
export const POWER_FIRST_M = 130;
export const POWER_EVERY_M: [number, number] = [230, 330];
/** Zoomies: this much faster, for its whole time. */
export const ZOOMIES_SPEED = 1.35;
/** The Magnet Bone pulls in treats this far ahead of the pet (px). It leaves the F-E-T-C-H letters alone. */
export const MAGNET_REACH = 300;
/** A short grace after Zoomies ends, so you don't run straight into the next thing. */
export const POWER_GRACE_MS = 900;
/** Where on the level (share of its length) each of the F-E-T-C-H letters is hidden. */
export const LETTER_AT = [0.13, 0.3, 0.47, 0.63, 0.79];
/** A sniff spot: how close the stopped pet has to be (short of the spot; it walks up the rest). */
export const SNIFF_REACH = 70;
/**
 * ...and how far past the spot a stop still counts. Wider than the near side:
 * on a phone the stop comes later than you'd think (a finger has to be held
 * a moment before it counts as a hold), so players kept stopping just past it.
 */
export const SNIFF_PAST = 160;
/** A finger put down this close before a sniff spot (in seconds of running) brakes at once, without waiting for the hold. */
export const SNIFF_QUICK_S = 1.1;
/** Braking over a sniff spot stops this much quicker (a little snap onto it). */
export const SNIFF_SNAP = 1.8;
/** The second sniff spot (a prize, not a letter) comes about here (share of the level). */
export const SNIFF_PRIZE_AT = 0.56;
/** Burrow Run: a deeper hole takes you down into a dark cave for this long (px at 300 px/s). */
export const DEEP_PX = 2300;
/** ...and the crystal cave starts this far from the ball. */
export const CRYSTAL_PX = 3600;

/** What's under a sniff spot. */
export type SniffPrize = { kind: 'letter'; ch: string } | { kind: 'gold' } | { kind: 'power' };

/** The title screen shows once per launch, not each time the scene restarts. */
export const runMemo: { titleShown: boolean; lostOn?: number } = { titleShown: false };
/** The level whose last run was lost (a retry there can start with a free bonus for a video) */

/** Bumps a run can take: the first ones make the pet stumble, the last one ends the run. */
export const PAWS = 3;
/** After a stumble, the pet can't be bumped again for this long. */
export const STUMBLE_SAFE_MS = 1500;
export const PET_COLOR = 0xa86b3c;

/** What dashes past on the trail, and the line on the end card if the pet runs off. */
export const CHASERS: Record<ChaserKind, { label: string; texture: string; anim?: string; lift: number; hop: number; ranOff: string }> = {
  squirrel: { label: 'Squirrel', texture: 'squirrel', lift: 16, hop: 18, ranOff: 'Ran off after the squirrel!' },
  rabbit: { label: 'Bunny', texture: 'rabbit', lift: 18, hop: 26, ranOff: 'Ran off after the bunny!' },
  crab: { label: 'Crab', texture: 'crab', lift: 14, hop: 4, ranOff: 'Ran off after the crab!' },
  bird: { label: 'Bird', texture: 'bird-1', anim: 'bird-flap', lift: 14, hop: 20, ranOff: 'Ran off after the bird!' },
  cat: { label: 'Cat', texture: 'streetcat', lift: 16, hop: 14, ranOff: 'Ran off after the cat!' },
  dog: { label: 'Dog', texture: 'streetdog', lift: 19, hop: 10, ranOff: 'Ran away from the dog!' },
  frog: { label: 'Frog', texture: 'frog', lift: 13, hop: 30, ranOff: 'Ran off after the frog!' },
  fox: { label: 'Fox', texture: 'fox', lift: 17, hop: 16, ranOff: 'Ran off after the fox!' },
  cardinal: { label: 'Cardinal', texture: 'cardinal-1', anim: 'cardinal-flap', lift: 14, hop: 20, ranOff: 'Ran off after the cardinal!' },
  chipmunk: { label: 'Chipmunk', texture: 'chipmunk', lift: 13, hop: 14, ranOff: 'Ran off after the chipmunk!' },
  mouse: { label: 'Mouse', texture: 'mouse', lift: 9, hop: 6, ranOff: 'Ran off after the mouse!' },
  lizard: { label: 'Lizard', texture: 'lizard', lift: 9, hop: 3, ranOff: 'Ran off after the lizard!' },
  chicken: { label: 'Chicken', texture: 'chicken', lift: 18, hop: 20, ranOff: 'Ran off after the chicken!' },
  monkey: { label: 'Monkey', texture: 'monkey', lift: 19, hop: 32, ranOff: 'Ran off after the monkey!' },
  parrot: { label: 'Parrot', texture: 'parrot-1', anim: 'parrot-flap', lift: 20, hop: 22, ranOff: 'Ran off after the parrot!' },
  seagull: { label: 'Seagull', texture: 'gull-1', anim: 'gull-flap', lift: 16, hop: 22, ranOff: 'Ran off after the seagull!' },
  moonbug: { label: 'Moon bug', texture: 'moonbug', lift: 13, hop: 30, ranOff: 'Floated off after the moon bug!' },
};

/** Things that fly by out of reach. */
export const FLYERS: Partial<Record<GawkKind, { texture: string; y: number; ms: number; msg: string }>> = {
  bird: { texture: 'bird', y: 230, ms: 4200, msg: 'Bird! Swipe up!' },
  gull: { texture: 'gull', y: 230, ms: 4200, msg: 'Seagull! Swipe up!' },
  pigeon: { texture: 'pigeon', y: 250, ms: 4600, msg: 'Pigeons! Swipe up!' },
  duck: { texture: 'duck', y: 220, ms: 4000, msg: 'Ducks! Swipe up!' },
  owl: { texture: 'owl', y: 200, ms: 5000, msg: 'An owl! Swipe up!' },
  crow: { texture: 'crow', y: 220, ms: 4200, msg: 'Crows! Swipe up!' },
  hawk: { texture: 'hawk', y: 170, ms: 4800, msg: 'A hawk! Swipe up!' },
  parrot: { texture: 'parrot', y: 210, ms: 4200, msg: 'A parrot! Swipe up!' },
  balloon: { texture: 'balloon', y: 230, ms: 6000, msg: 'A balloon! Swipe up!' },
  ufo: { texture: 'ufo', y: 170, ms: 5200, msg: 'A flying saucer! Swipe up!' },
};

/**
 * How each obstacle sits on the ground: its center's height above the
 * ground, and how to beat it. Things to slide under can come with a tree
 * (a trunk and a treetop) or with poles holding them up.
 */
export type Decor = { tree: string } | { poles: number[]; tint: number; width: number; height: number; pole?: string };
/** Water lies flat on the trail: drawn a little below the ground line, with a thin hit band at the line. */
export const FLAT_HIT_H = 10;
/**
 * `hit` overrides the share of the painted part that bumps the pet (HITBOX),
 * and `ground` marks a picture that brings its own patch of ground, so it
 * gets no shadow.
 */
export type ObstacleDef = { lift: number; slide: boolean; decor?: Decor; flat?: boolean; hit?: { width: number; height: number }; ground?: boolean };
/**
 * The rooted trees that hold up the low branches (from trees.json). The tree
 * shares the obstacle's anchor (x, ground - lift); the obstacle picture is an
 * exact copy of the tree's limb there, so they line up with no seam. The trunk
 * stands about 100 px right of the anchor.
 */
export const TREE_ORIGIN: Record<string, [number, number]> = {
  'tree-park': [0.2865, 0.6445],
  'tree-snow': [0.2933, 0.6667],
  'tree-autumn': [0.2681, 0.6893],
  'tree-blossom': [0.3025, 0.5848],
  'tree-jungle': [0.2821, 0.5955],
};
/** Trees spawn this much farther right, so the ground can level off under them off screen. */
export const TREE_LEAD = 320;
/** Clear trail between the last treats and the ball at the end of a level. */
export const FINISH_CLEAR_PX = 320;
/** The stretch of ground under a tree that's made level, from its anchor. */
export const TREE_FLAT: [number, number] = [-70, 170];

/** The fences: a hit area a little narrower than the picture (it fills only the lower part of its frame, hence the height). */
export const FENCE: ObstacleDef = { lift: 34, slide: false, hit: { width: 0.8, height: 0.6 }, ground: true };
export const OBSTACLES: Record<ObstacleKind, ObstacleDef> = {
  fence: FENCE,
  'fence-rail': FENCE,
  puddle: { lift: -7, slide: false, flat: true },
  log: { lift: 17, slide: false },
  rock: { lift: 19, slide: false },
  sandcastle: { lift: 26, slide: false },
  driftwood: { lift: 13, slide: false },
  branch: { lift: 65, slide: true, decor: { tree: 'tree-park' } },
  umbrella: { lift: 66, slide: true, decor: { poles: [0], tint: 0xffffff, width: 6, height: 90 } },
  trashcan: { lift: 23, slide: false },
  hydrant: { lift: 19, slide: false },
  sign: { lift: 22, slide: false },
  awning: { lift: 64, slide: true, decor: { poles: [-56, 56], tint: 0x2b2b3a, width: 4, height: 86 } },
  stump: { lift: 18, slide: false },
  creek: { lift: -8, slide: false, flat: true },
  snowman: { lift: 29, slide: false },
  sled: { lift: 13, slide: false },
  snowbranch: { lift: 65, slide: true, decor: { tree: 'tree-snow' } },
  haybale: { lift: 20, slide: false },
  pumpkin: { lift: 17, slide: false },
  autumnbranch: { lift: 65, slide: true, decor: { tree: 'tree-autumn' } },
  cactus: { lift: 26, slide: false },
  tumbleweed: { lift: 19, slide: false },
  arch: { lift: 64, slide: true, decor: { poles: [-55, 55], tint: 0xffffff, width: 20, height: 84, pole: 'arch-leg' } },
  trough: { lift: 13, slide: false },
  clothesline: { lift: 64, slide: true, decor: { poles: [-62, 62], tint: 0xffffff, width: 6, height: 90, pole: 'wood-post' } },
  lantern: { lift: 23, slide: false },
  pond: { lift: -8, slide: false, flat: true },
  blossombranch: { lift: 65, slide: true, decor: { tree: 'tree-blossom' } },
  vines: { lift: 68, slide: true, decor: { tree: 'tree-jungle' } },
  crate: { lift: 20, slide: false },
  barrel: { lift: 22, slide: false },
  cone: { lift: 22, slide: false },
  mailbox: { lift: 26, slide: false },
  banner: { lift: 63, slide: true, decor: { poles: [-62, 62], tint: 0xffffff, width: 5, height: 90, pole: 'pier-pole' } },
  'moon-rock': { lift: 18, slide: false },
  crater: { lift: -8, slide: false, flat: true },
  'moon-flag': { lift: 30, slide: false, hit: { width: 0.4, height: 0.85 } },
  'space-arch': { lift: 64, slide: true, decor: { poles: [-60, 60], tint: 0xffffff, width: 6, height: 88, pole: 'space-pole' } },
  'mars-rock': { lift: 18, slide: false },
  'mars-crater': { lift: -8, slide: false, flat: true },
  'ice-rock': { lift: 18, slide: false },
  'ice-crater': { lift: -8, slide: false, flat: true },
  // the worlds' new levels (3 December)
  'agility-bar': { lift: 23, slide: false, hit: { width: 0.8, height: 0.5 } },
  tyre: { lift: 38, slide: false, hit: { width: 0.5, height: 0.62 } },
  weave: { lift: 21, slide: false, hit: { width: 0.85, height: 0.75 } },
  'agility-tunnel': { lift: 64, slide: true, decor: { poles: [-58, 58], tint: 0xffffff, width: 8, height: 88, pole: 'tunnel-hoop' } },
  'ice-hole': { lift: -8, slide: false, flat: true },
  chimney: { lift: 36, slide: false, hit: { width: 0.7, height: 0.6 } },
  'ac-unit': { lift: 21, slide: false },
  'roof-gap': { lift: -10, slide: false, flat: true },
  'jack-o': { lift: 20, slide: false },
  scarecrow: { lift: 41, slide: false, hit: { width: 0.45, height: 0.62 } },
  press: { lift: 72, slide: true, decor: { poles: [-56, 56], tint: 0xffffff, width: 12, height: 110, pole: 'press-leg' } },
  'paper-roll': { lift: 23, slide: false },
  'shirt-cart': { lift: 26, slide: false },
  popcorn: { lift: 33, slide: false, hit: { width: 0.65, height: 0.62 } },
  // floating in the reef and the asteroid belt (flown round, never jumped from the ground)
  jelly: { lift: 0, slide: false, hit: { width: 0.7, height: 0.6 } },
  puffer: { lift: 0, slide: false, hit: { width: 0.7, height: 0.7 } },
  asteroid: { lift: 0, slide: false, hit: { width: 0.75, height: 0.75 } },
};
/** Course pieces the judges score at a dog show (LevelDef.judges). */
export const AGILITY = new Set(['agility-bar', 'tyre', 'weave', 'agility-tunnel']);
/**
 * Ice (LevelDef.ice): after a landing the pet skids on, `skid` times faster
 * for a moment, easing back over `ms`. fishMs: now and then a fish swims by under the ice.
 */
export const ICE = { skid: 1.4, ms: 900, fishMs: [2500, 5000] as [number, number] };
/** The Print Shop's press: points for each fresh shirt printed with the pet on it. */
export const PRESS_BONUS = 15;
/** The ski slope: how much faster the run is by the bottom (share of the usual speed). */
export const SLOPE_SPEEDUP = 0.35;

/**
 * Things in the water on swimming stretches: `lift` is the center's height
 * above the water's surface. Floating logs and crates reuse the trail's
 * pictures. Hop over the floating things; dive under the footbridge.
 */
export const SWIMMERS: Record<SwimObstacle, { key: string; lift: number; dive: boolean; fallback?: { key: string; lift: number } }> = {
  // painted half under the water (with a ripple ring), so they're drawn over the water strip;
  // if that picture didn't load, the trail's log and crate sit behind the strip instead
  'float-log': { key: 'log-float', lift: 6, dive: false, fallback: { key: 'log', lift: 6 } },
  'float-crate': { key: 'crate-float', lift: 6, dive: false, fallback: { key: 'crate', lift: 10 } },
  lily: { key: 'lily', lift: 2, dive: false },
  footbridge: { key: 'footbridge', lift: 30, dive: true },
};
/** The water's surface: a little below the trail, so a swimming pet sits low in it. */
export const SURFACE_Y = GROUND_Y + 8;

/**
 * The pet runs on its own. Tap to jump, swipe down to slide, swipe up to
 * call the pet back when something distracts it. Reach the ball at the end
 * of the trail to finish the level.
 */


/** The pet's extra poses a level uses: from behind on the runs into the screen, swimming and diving in the water. */
export function posesFor(l: LevelDef, swim = !!l.swim): Pose[] {
  return [...(l.horizon ? BACK_POSES : []), 'ready', 'catch', ...(swim ? (['swim', 'dive'] as Pose[]) : [])];
}

/** The painted pictures a level needs (each fetched only once): sky, scenery, the pet, props and critters. */
/** swimChase: a boss chase in the water on this level (the otter), so the water and the swim poses come too. */
export function queueLevel(scene: Phaser.Scene, l: LevelDef, pet: PetChoice, swimChase = false): void {
  const t = l.theme;
  if (t.skyImage && !scene.textures.exists(`sky-${l.art}`)) scene.load.image(`sky-${l.art}`, t.skyImage);
  for (const layer of t.layers) if (layer.src && !scene.textures.exists(layer.key)) scene.load.image(layer.key, layer.src);
  // the pet's painted sprites, if it has them (and from behind, for the runs into the screen)
  queuePetArt(scene, pet);
  if (slothRides(pet)) queueSloth(scene);
  const worn = wornTopper();
  if (worn) queueTopper(scene, worn.id);
  queuePoses(scene, pet, posesFor(l, !!l.swim || swimChase));
  // the painted props and critters this level uses (anything without a file is painted in code)
  // (the tunnels have stones in them; the runs into the screen and the water have their own things)
  const kinds = [...(Object.keys(l.obstacles) as ObstacleKind[]), ...(l.dig ? (['rock'] as ObstacleKind[]) : []), ...(l.horizon?.obstacles ?? [])];
  const swimKeys = (l.swim?.obstacles ?? []).flatMap((k) => [SWIMMERS[k].key, SWIMMERS[k].fallback?.key ?? SWIMMERS[k].key]).concat(
    l.swim || swimChase ? ['water', 'water-cap', 'water-cap-blend', 'water-far', 'water-far-cap', 'splash-burst', 'bubbles'] : [],
    l.swim?.obstacles.includes('footbridge') ? ['wood-post', 'footbridge-post', 'footbridge-gap', 'post-ripple'] : [],
  );
  const extras = [
    ...(l.horizon ? ['hz-bush', 'hz-flowers', 'hz-tree', 'hz-sunflower', 'hz-post', 'hz-ramp', 'hz-lamp', 'hz-shop', `hz-near-${l.horizon.scenery}`, `hz-ground-${l.horizon.scenery}`, `hz-road-${l.horizon.scenery}`] : []),
    // (the worlds' runs into the screen line the trail with the level's own props)
    ...(l.horizon?.scenery === 'snow' ? ['tree-snow'] : l.horizon?.scenery === 'mine' ? ['rock'] : l.horizon?.scenery === 'comet' ? ['ice-rock'] : []),
    // (Elon's painted ground strip, verge piece and ledges, where listed in artFiles.ts)
    `ground-${l.art}`, ...(l.dark ? [] : [`near-${l.art}`]), ...(l.climb ? ledgeArtKeys(l.climb.style) : []),
    ...(l.theme.weather === 'fireflies' ? ['firefly'] : []),
    ...(l.gravity ? ['helmet'] : []),
    ...(l.rocket ? ['rocket-pack', l.rocket.rock, ...(l.rocket.rocks ?? []), 'boost-ring-back', 'boost-ring-front'] : []),
    // a ride (and a boat's water), springboards and speed strips
    ...(l.ride ? [RIDES[l.ride.kind].key] : []),
    ...(l.ride?.kind === 'boat' ? ['water', 'water-cap', 'water-cap-blend'] : []),
    ...(l.boost ? ['springboard', 'speed-strip'] : []),
    // (the gold springboard and the secret sky run it goes up to)
    ...(l.boost?.gold ? ['springboard-gold', ...SKY_ART] : []),
    ...(l.ball ? [l.ball] : []),
    // (Elon's worlds art: power-ups and signs on every level, and each new level's own extras)
    ...ALWAYS_ART,
    ...(l.judges ? ['judge-card'] : []),
    ...('jack-o' in l.obstacles ? ['lantern-glow'] : []),
    ...(l.ice ? ['ice-fish'] : []),
    ...('press' in l.obstacles || 'shirt-cart' in l.obstacles ? ['print-shirt'] : []),
    ...(l.rocket ? ['fuel-cell'] : []),
    ...(l.swim?.extras?.includes('ducks') ? ['hz-duck', 'hz-duckling'] : []),
    ...(l.horizon ? horizonExtras(l.horizon) : []),
    // (a cat chases a ball of yarn)
    ...(pet.species === 'cat' ? ['toss-yarn'] : []),
  ];
  queueArt(scene, [...propKeys(kinds), ...swimKeys, ...extras, ...critterKeys(l)]);
}

/** A run into the screen's own painted things: its look's props, its extras and its zones' tiles. */
export function horizonExtras(h: NonNullable<LevelDef['horizon']>): string[] {
  const keys = ['hz-arch', 'hz-gap'];
  if (h.extras?.includes('ducks')) keys.push('hz-pond', 'hz-duck', 'hz-duckling');
  if (h.extras?.includes('weave')) keys.push('weave');
  if (h.scenery === 'snow') keys.push('hz-flag');
  if (h.scenery === 'mine') keys.push('mine-beam', 'mine-post', 'crystal', 'hz-cart');
  if (h.scenery === 'comet') keys.push('crystal');
  if (h.scenery === 'woods' || h.zones?.some((z) => z.kind === 'forest')) keys.push('hz-ground-forest', 'hz-ground-marsh', 'hz-road-boards', 'hz-near-woods');
  if (h.zones?.some((z) => z.kind === 'boardwalk')) keys.push('hz-ground-marsh', 'hz-road-boards');
  return keys;
}

/** How light a color is (0 to 255). */
export function luma(color: number): number {
  return ((color >> 16) & 255) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11;
}

/** A pet color dimmed for the game-over moment. */
export function dim(color: number): number {
  const f = 0.6;
  return (Math.round(((color >> 16) & 255) * f) << 16) | (Math.round(((color >> 8) & 255) * f) << 8) | Math.round((color & 255) * f);
}

/** The textures a level's obstacles need (with their trees and poles), and the treats and ball. */
export function propKeys(kinds: ObstacleKind[]): string[] {
  const keys = ['bone', 'fish', 'ball'];
  for (const kind of kinds) {
    keys.push(kind);
    const d = (OBSTACLES as Record<string, ObstacleDef | undefined>)[kind]?.decor;
    if (d && 'tree' in d) keys.push(d.tree);
    else if (d) keys.push(d.pole ?? 'umbrella-pole');
  }
  return keys;
}

/** The critters a level can show (both pets' chasers, its gawks and its den), so their pictures load. */
export function critterKeys(l: LevelDef): string[] {
  const keys: string[] = [];
  // a two-frame critter needs both frames
  const add = (t: string) => {
    const pair = /^(.*)-[01]$/.exec(t);
    if (pair) keys.push(`${pair[1]}-0`, `${pair[1]}-1`);
    else keys.push(t);
  };
  for (const c of [l.dogChaser, l.catChaser]) add(CHASERS[c].texture);
  for (const g of l.gawk) {
    const f = FLYERS[g];
    if (f) add(`${f.texture}-0`);
    else if (g === 'den') keys.push('gopher', ...denFiles(l.theme));
    else add(`${g}-0`);
  }
  return keys;
}
