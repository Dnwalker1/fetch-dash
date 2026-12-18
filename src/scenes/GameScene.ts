import Phaser from 'phaser';
import { connectStore, freeBonusLeft, watchForBonus } from '../store';
import { GHOST_STEP_MS, ghostAt, loadGhost, offerGhost, runTime, type Ghost } from '../ghost';
import { track } from '../analytics';
import { makeTextures } from '../art/textures';
import { paintProps } from '../art/props';
import { paintCritters } from '../art/critters';
import { paintCritters2 } from '../art/critters2';
import { denFiles, paintDen, paintProps2 } from '../art/props2';
import { artScale, outlined, resized, resOf } from '../art/paint';
import { ALWAYS_ART, artBox, artFromFile, ledgeArtKeys, markArt, queueArt } from '../art/artFiles';
import { GROUND_COL, GROUND_TILE, GROUND_TOP, paintGround } from '../art/ground';
import { FG_H, FG_SPEED, paintForeground } from '../art/foreground';
import { LEDGE_H, ledgeTexture, pillarIsArt, pillarTexture } from '../art/ledges';
import { TUNNEL_CEILING, paintDigSpot, paintRoots, paintTunnel } from '../art/tunnel';
import { makeLevelArt } from '../art/levelArt';
import { makeLevelArt2 } from '../art/levelArt2';
import { WATER_CAP_W, WATER_SURFACE, paintHorizonArt, paintMoonArt, paintNightLight, paintWater } from '../art/round2';
import { HorizonRun, type HorizonBossHost } from './horizon';
import { POWERS, POWER_KINDS, paintPowerArt, type PowerKind } from '../art/powers';
import * as sfx from '../audio/sfx';
import * as music from '../audio/music';
import { SIZE_SCALE, loadPet, makePetTextures, petKey, savePet, type PetChoice } from '../art/pets';
import { BACK_POSES, backLookFor, extraLookFor, petFrameUrls, petLookFor, queuePetArt, queuePoses, type BackLook, type ExtraLook, type PetLook, type Pose } from '../art/petLook';
import { BOOST, NEAR, BRAKE, CHALLENGE_HUD, SAVE_ME, STREAK, CLIMB, CLIMB_TALL, DISTRACTION, WARN, EASY_START, TUNNEL, GAME_HEIGHT, GAME_WIDTH, GREET, GROUND_Y, PET, RENDER_SCALE, SAFE_X, SCORE, SPAWN, SPECIES, SWIM, skyPlacement } from '../config';
import { allLetters, groundYAt, levelById, loadProgress, saveProgress, LETTER_CHEST, LETTER_REPLAY_CHEST, LETTERS, LEVELS, replayChestOpen, takeReplayChest, TREAT_STAR_SHARE, type ChaserKind, type GawkKind, type LevelDef, type ObstacleKind, type Progress, type SwimObstacle } from '../levels';
import type { Result3d } from '../three3d/runner';
import { cardsOpen, closeCards, isUiEvent, onHomeScreen, openEnd, openHome, openSaveMe, openSetup, openTitle, refreshPetFrames, type CardHost } from '../ui/cards';
import { loadHero } from '../hero/store';
import { ageAsked, loadAgeBand, markAgeAsked, saveAgeBand } from '../hero/age';
import { openAgeGate } from '../ui/ageGate';
import { checkBackup } from '../cloudSave';
import { openWelcomeBack } from '../ui/cloudUi';
import { SLOTH, headTop, paintedWithSloth, queueSloth, slothFit, slothRides, type SlothPose } from '../art/rider';
import { TOPPER, crownTop, queueTopper, topperKey, topperById, topperShadeKey, topperTint, wornTopper, type TopperView } from '../art/topper';
import { addDebugOverlay } from '../ui/debug';
import { setTutorialDone, tutorialDone } from '../tutorial';
import { dailyStreak, finishDaily, todaysRun, type DailyRun } from '../daily';
import { CHALLENGE_TREATS, challengeDone, challengesFor, counts, markChallenge, type Challenge } from '../challenges';
import { paintWarnArt } from '../art/warnArt';
import { paintBoostArt } from '../art/boostArt';
import { paintRideArt } from '../art/rideArt';
import { paintBossArt2 } from '../art/bossArt2';
import { firstLap, lapSpeed } from '../tower';
import { paintWorldProps, paintWorldScenery } from '../art/worldArt';
import { paintWorldProps2, paintWorldScenery2 } from '../art/worldArt2';
import { NEAR_W, paintNearArt } from '../art/nearArt';
import { paintStreetArt, paintZoneArt } from '../art/horizon3d';
import { RIDE, RIDES, type RideDef } from '../rides';
import { SKY_ART } from './SkyScene';
import { rewardedReady, showRewarded } from '../ads';
import { recordRun } from '../awards';
import { DizzyStars, MOTION, TRAIL_EVERY, applyPose, bossPose, ensureBossBits, speechBubble, starBurst, trailPuff, type BossRide, type BossTrail } from '../bossMotion';
import { BOSS_TAGS, armBoss, bossAfter, bossArt, bossExtras, bossBeaten, bossById, disarmBoss, type BossDef, type BossThrow } from '../bosses';

/** 'finish': the ball is caught and the pet trots to a stop before the end card. */
type State = 'ready' | 'playing' | 'finish' | 'over';
type Rect = Phaser.GameObjects.Rectangle;
type Img = Phaser.GameObjects.Image;
type Body = Phaser.Physics.Arcade.Body;


/**
 * chase: something dashes past on the trail. The pet turns around and runs
 *        after it, and the run ends if it gets too far back.
 * gawk:  a bird in the sky or a critter in a den hole, out of reach.
 *        The pet stops to stare and slows down, but the run goes on.
 */
type DistractionKind = 'chase' | 'gawk';
interface Distraction {
  kind: DistractionKind;
  active: boolean; // false during the short warning, true once the pet gives in
}

/** A stone shelf in a climbing section. Its picture's left edge is at img.x; `top` is where the pet stands. */
interface Ledge {
  img: Img;
  pillars: (Img | Phaser.GameObjects.TileSprite)[];
  w: number;
  top: number;
}

/** A swimming stretch: the water from `from` to `to` (trail px), drawn by a strip with soft ends. */
interface Water {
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
const BACK_WATER_H = 40;
/** The shore pieces fade into the water strip over this many game px, so no seam shows where they meet. */
const CAP_FADE = 18;
/** The painted blend cap (water-cap-blend) fades over its last 48 game px. */
const CAP_BLEND_FADE = 48;
/**
 * A water strip is never wider than the screen plus this much at each side:
 * a tile sprite is drawn on a canvas its own size, and a long lake's would
 * pass the phone's largest texture (it then doesn't draw at all).
 */
const STRIP_MARGIN = 64;
/** The painted far-water band: its height, and how far above the surface its top is. */
const FAR_WATER_H = 56;
const FAR_WATER_UP = 48;
/** In the swim and dive pictures the water line is this many picture px above the bottom edge. */
const SWIM_ART_LINE = 38;

/** A neighbor on the sidewalk holding out a treat: stop next to them to get it. */
interface Greet {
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
const ROCKET = { lift: 1500, maxUp: -440, maxFall: 460, topY: 96, packScale: 0.85 };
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
const STEER = { gain: 1.5, follow: 7, maxVy: 480, maxVx: 380, ease: 2600, glide: 150, back: 70, ahead: 300, home: 40 };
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
const RING = { share: 0.45, reach: 52, fuelM: 20, maxFuelM: 60, zoomMs: 1500, bonus: 10 };
/**
 * Whole-level flights (LevelDef.rocket.whole: Asteroid Belt, Coral Reef):
 *   landPx   the flight ends this far before the ball, so the pet lands and runs to it
 *   cellEvery  every this many treat trails ends in a fuel cell (not underwater)
 *   cellM    meters of fuel a fuel cell adds (never past a full tank)
 *   drift    how far the rocks bob up and down (px), more than a rocket pack stretch's
 * Under the sea (LevelDef.underwater) the flying is swimming: a gentler push
 * up, a slow sink, and bubbles instead of flames.
 */
const FLIGHT = { landPx: 2400, cellEvery: 3, cellM: 45, drift: 46 };
const SWIM_FLIGHT = { lift: 900, maxUp: -300, maxFall: 210, bubbleMs: 140 };
/**
 * The space helmet (low-gravity levels): a padded pet helmet with ear
 * pockets, seen from the side (art/props/helmet.webp). Like the sloth, it sits
 * on the top of the pet's head, found from each frame's outline.
 * seat: the spot in the picture that goes on the top of the head (share of width, height).
 * size: its height as a share of the standing pet's height.
 * chewyDrop: Chewy is painted with the sloth on his head, so his own head top is this much lower (share of his height).
 * slothLift: with a helmet on, the sloth sits up on top of it (share of the helmet's height above the head top).
 */
const HELMET = { seat: { x: 0.59, y: 0.2 }, size: { dog: 0.78, cat: 0.82 }, chewyDrop: 0.2, slothLift: 0.17 };

/** A boss chase (bosses.ts): the boss on the trail ahead, and how the chase is going. */
interface BossFight {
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
const BOSS_SCALE = 0.85;
/** How much faster than the trail a rolling or flying thing comes at the pet (px per second). */
const BOSS_VX: Record<BossThrow, number> = { roll: 170, drop: 0, fly: 230 };
/** The bottom of a flying thing, this many px above the ground (a sliding pet fits under, a standing one doesn't). */
const BOSS_FLY_BOTTOM = 42;
/** The saucer's pairs of zaps: at least this far apart (px, middle to middle), so the biggest pet can fly between them. */
const BOSS_PAIR_GAP = 200;
/**
 * The ball thief: at the end of the level before an unbeaten boss, the boss
 * runs in on foot, grabs the ball off the trail and runs off with it.
 * startAhead: how far ahead of the pet the ball is when the boss shows up (px).
 * inVx / outVx: how fast it runs in and away, on top of the trail's own speed (px per second).
 */
const THIEF = { startAhead: 620, inVx: 700, outVx: 520, scale: 0.85, grabMs: 650 };
/** A dizzy boss drifts back to this far ahead of the pet (screen px, its middle). */
const BOSS_REACH = 70;
/** And stays dizzy there this long before shaking it off (ms). */
const BOSS_DIZZY_MS = 1700;
/** Points for each tag. */
const BOSS_TAG_BONUS = 100;
/** How long the throw pose shows as it lets go, and the ouch pose after a tag (ms). */
const BOSS_THROW_MS = 360;
const BOSS_OUCH_MS = 650;
/** How long each of the two ride frames shows, by ride (the owl: one whole wingbeat is two of these). */
const BOSS_RIDE_FRAME_MS: Record<BossRide, number> = { cart: 220, board: 320, kart: 190, robot: 170, swim: 420, fly: 210, ufo: 380 };
/**
 * The chases with their own moves (BossDef.view):
 * swimSink: how far below the water's surface the otter's picture goes (its bottom, px)
 * owlLift: how high the owl flies while it throws (its feet, px above the ground); it lands when dizzy
 * owlEyes: where its eyes are in each of its flying pictures (share of width, height), for the glow over the dark (none: eyes shut or on the ground)
 * ufoLow / ufoHigh: the saucer bobs between these heights (its bottom, px above the ground) while it throws
 * ufoDizzy: and sinks to this height when it's dizzy, for the pet to fly into
 * ufoBobMs: how long one bob up and down takes
 */
const BOSS_MOVES = { swimSink: 26, owlLift: 150, owlEyes: { ride: { x: 0.48, y: 0.3 }, throw: { x: 0.46, y: 0.29 }, ride2: { x: 0.52, y: 0.27 }, windup: { x: 0.525, y: 0.5 } } as Record<string, { x: number; y: number }>, ufoLow: 0, ufoHigh: 230, ufoDizzy: 70, ufoBobMs: 4200 };

/** The first-run tutorial on Level 1: what the player has to do at each stop. */
type TutorialMove = 'tap' | 'down' | 'up';
interface Tutorial {
  step: number; // 0 = jump the fence, 1 = slide under the branch, 2 = call the pet back
  want?: TutorialMove; // set while the game is held still, waiting for this move
  ui?: Phaser.GameObjects.Container;
  hand?: Phaser.GameObjects.Text;
  since: number;
}
/** The obstacles the tutorial uses, in order, and how far ahead (px) each one stops the game. */
const TUTORIAL_OBSTACLES: ObstacleKind[] = ['fence', 'branch'];
const TUTORIAL_STOP_PX = 95;

const SWIPE_PX = 30; // screen pixels

/**
 * Makes a small emoji button easy to hit: a 46 x 46 px touch area around its
 * middle (the buttons sit 48 px apart, so neighbors don't overlap).
 */
function bigTapArea(t: Phaser.GameObjects.Text): void {
  const S = 46;
  t.setInteractive({
    hitArea: new Phaser.Geom.Rectangle(t.width / 2 - S / 2, t.height / 2 - S / 2, S, S),
    hitAreaCallback: Phaser.Geom.Rectangle.Contains,
    useHandCursor: true,
  });
}
/** Obstacle hit areas as a share of the picture (see addObstacle). */
const HITBOX = { width: 0.72, height: 0.8 };
/** Dens sit on the hillside just behind the trail, a little smaller (farther away). */
/** A den's picture height in game px at a scale (its texture's height over its resolution). */
const DEN_H_OF = (img: Phaser.GameObjects.Image, scale: number): number => (img.displayHeight / scale);
/** The visible bottom of a den (its hole's front edge) sits this far behind (above) the trail line. */
const DEN_SINK = 3;
const DEN_SCALE = 1.1;
/** How much the painted scenery fades toward the trail, so things on the trail stand out. */
const TRAIL_HAZE = 0.28;
/** A jump pressed this soon before landing happens on landing. */
const JUMP_BUFFER_MS = 200;
/** A jump rises at least this long before letting go of Space cuts it short, */
const JUMP_MIN_MS = 120;
/** and letting go keeps this share of its rising speed. */
const JUMP_CUT = 0.8;
/** Held, the first part of the rise floats: this share of gravity is taken off for this long. */
const JUMP_FLOAT = 0.2;
const JUMP_FLOAT_MS = 200;
/** A treat is caught anywhere in a square this big (game px) around it. */
const TREAT_HIT = 36;
/** After a jump comes down, this long (s) to react before the next thing on the trail. */
const LAND_REACT_S = 0.45;
/** A run into the screen near the finish is cut to fit, down to this share of its length (8 December). */
const HORIZON_MIN = 0.6;
/**
 * Where a jump over an obstacle comes down: this share of the way along the
 * jump past the obstacle (a jump that went up a little late) plus `px`.
 */
const LAND_AFTER = { share: 0.75, px: 60 };
/**
 * What comes after a rock or a crater on a low-gravity level (8 December):
 * the share of treat rows that arc over it, sit on the ground past the
 * landing, or hang high past the landing (the rest); and the share of power
 * bones up along the jump (the rest go on the ground past the landing).
 */
const AFTER_ROCK = { over: 0.45, ground: 0.3, powerUp: 0.5 };
/** At the finish the pet slows from a run to a stop over this long (s). */
const FINISH_STOP_S = 0.8;
/** No distraction for this long (ms) after a run into the screen or a tunnel ends. */
const CALM_AFTER_MS = 2500;
/** A jump still works this soon after running off the top of a hill. */
const COYOTE_MS = 110;

/** Power bones on the trail: the first after this many meters, then one every so often (meters). */
const POWER_FIRST_M = 130;
const POWER_EVERY_M: [number, number] = [230, 330];
/** Zoomies: this much faster, for its whole time. */
const ZOOMIES_SPEED = 1.35;
/** The Magnet Bone pulls in treats this far ahead of the pet (px). It leaves the F-E-T-C-H letters alone. */
const MAGNET_REACH = 300;
/** A short grace after Zoomies ends, so you don't run straight into the next thing. */
const POWER_GRACE_MS = 900;
/** Where on the level (share of its length) each of the F-E-T-C-H letters is hidden. */
const LETTER_AT = [0.13, 0.3, 0.47, 0.63, 0.79];
/** A sniff spot: how close the stopped pet has to be (short of the spot; it walks up the rest). */
const SNIFF_REACH = 70;
/**
 * ...and how far past the spot a stop still counts. Wider than the near side:
 * on a phone the stop comes later than you'd think (a finger has to be held
 * a moment before it counts as a hold), so players kept stopping just past it.
 */
const SNIFF_PAST = 160;
/** A finger put down this close before a sniff spot (in seconds of running) brakes at once, without waiting for the hold. */
const SNIFF_QUICK_S = 1.1;
/** Braking over a sniff spot stops this much quicker (a little snap onto it). */
const SNIFF_SNAP = 1.8;
/** The second sniff spot (a prize, not a letter) comes about here (share of the level). */
const SNIFF_PRIZE_AT = 0.56;
/** Burrow Run: a deeper hole takes you down into a dark cave for this long (px at 300 px/s). */
const DEEP_PX = 2300;
/** ...and the crystal cave starts this far from the ball. */
const CRYSTAL_PX = 3600;

/** What's under a sniff spot. */
type SniffPrize = { kind: 'letter'; ch: string } | { kind: 'gold' } | { kind: 'power' };

/** The title screen shows once per launch, not each time the scene restarts. */
let titleShown = false;
/** The level whose last run was lost (a retry there can start with a free bonus for a video) */
let lostOn: number | undefined;

/** Bumps a run can take: the first ones make the pet stumble, the last one ends the run. */
const PAWS = 3;
/** After a stumble, the pet can't be bumped again for this long. */
const STUMBLE_SAFE_MS = 1500;
const PET_COLOR = 0xa86b3c;

/** What dashes past on the trail, and the line on the end card if the pet runs off. */
const CHASERS: Record<ChaserKind, { label: string; texture: string; anim?: string; lift: number; hop: number; ranOff: string }> = {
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
const FLYERS: Partial<Record<GawkKind, { texture: string; y: number; ms: number; msg: string }>> = {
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
type Decor = { tree: string } | { poles: number[]; tint: number; width: number; height: number; pole?: string };
/** Water lies flat on the trail: drawn a little below the ground line, with a thin hit band at the line. */
const FLAT_HIT_H = 10;
/**
 * `hit` overrides the share of the painted part that bumps the pet (HITBOX),
 * and `ground` marks a picture that brings its own patch of ground, so it
 * gets no shadow.
 */
type ObstacleDef = { lift: number; slide: boolean; decor?: Decor; flat?: boolean; hit?: { width: number; height: number }; ground?: boolean };
/**
 * The rooted trees that hold up the low branches (from trees.json). The tree
 * shares the obstacle's anchor (x, ground - lift); the obstacle picture is an
 * exact copy of the tree's limb there, so they line up with no seam. The trunk
 * stands about 100 px right of the anchor.
 */
const TREE_ORIGIN: Record<string, [number, number]> = {
  'tree-park': [0.2865, 0.6445],
  'tree-snow': [0.2933, 0.6667],
  'tree-autumn': [0.2681, 0.6893],
  'tree-blossom': [0.3025, 0.5848],
  'tree-jungle': [0.2821, 0.5955],
};
/** Trees spawn this much farther right, so the ground can level off under them off screen. */
const TREE_LEAD = 320;
/** Clear trail between the last treats and the ball at the end of a level. */
const FINISH_CLEAR_PX = 320;
/** The stretch of ground under a tree that's made level, from its anchor. */
const TREE_FLAT: [number, number] = [-70, 170];

/** The fences: a hit area a little narrower than the picture (it fills only the lower part of its frame, hence the height). */
const FENCE: ObstacleDef = { lift: 34, slide: false, hit: { width: 0.8, height: 0.6 }, ground: true };
const OBSTACLES: Record<ObstacleKind, ObstacleDef> = {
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
const AGILITY = new Set(['agility-bar', 'tyre', 'weave', 'agility-tunnel']);
/**
 * Ice (LevelDef.ice): after a landing the pet skids on, `skid` times faster
 * for a moment, easing back over `ms`. fishMs: now and then a fish swims by under the ice.
 */
const ICE = { skid: 1.4, ms: 900, fishMs: [2500, 5000] as [number, number] };
/** The Print Shop's press: points for each fresh shirt printed with the pet on it. */
const PRESS_BONUS = 15;
/** The ski slope: how much faster the run is by the bottom (share of the usual speed). */
const SLOPE_SPEEDUP = 0.35;

/**
 * Things in the water on swimming stretches: `lift` is the center's height
 * above the water's surface. Floating logs and crates reuse the trail's
 * pictures. Hop over the floating things; dive under the footbridge.
 */
const SWIMMERS: Record<SwimObstacle, { key: string; lift: number; dive: boolean; fallback?: { key: string; lift: number } }> = {
  // painted half under the water (with a ripple ring), so they're drawn over the water strip;
  // if that picture didn't load, the trail's log and crate sit behind the strip instead
  'float-log': { key: 'log-float', lift: 6, dive: false, fallback: { key: 'log', lift: 6 } },
  'float-crate': { key: 'crate-float', lift: 6, dive: false, fallback: { key: 'crate', lift: 10 } },
  lily: { key: 'lily', lift: 2, dive: false },
  footbridge: { key: 'footbridge', lift: 30, dive: true },
};
/** The water's surface: a little below the trail, so a swimming pet sits low in it. */
const SURFACE_Y = GROUND_Y + 8;

/**
 * The pet runs on its own. Tap to jump, swipe down to slide, swipe up to
 * call the pet back when something distracts it. Reach the ball at the end
 * of the trail to finish the level.
 */
export class GameScene extends Phaser.Scene {
  private state: State = 'ready';
  private level!: LevelDef;
  private progress!: Progress;
  private pet!: Rect;
  private petBody!: Body;
  private petSprite!: Phaser.GameObjects.Sprite;
  private petMarks: Phaser.GameObjects.Sprite[] = [];
  /** the sloth riding on the pet's head, if the player brought it along (see syncSloth) */
  private sloth?: Phaser.GameObjects.Image;
  /** the standing pet's height in its picture's pixels, which sizes the sloth */
  private slothBaseH = 0;
  /** the wardrobe topper on the pet's head (or the sloth's), and its untinted parts (see syncTopper) */
  private topper?: Phaser.GameObjects.Image;
  private topperDetail?: Phaser.GameObjects.Image;
  /** the soft shadow the topper casts on the head, shown only over the pet (WebGL only) */
  private topperShade?: Phaser.GameObjects.Image;
  /** the standing pet's height in its picture's pixels, which sizes the topper */
  private topperBaseH = 0;
  private look!: PetLook;
  /** the pet from behind, while it runs into the screen (if it's painted that way) */
  private backLook?: BackLook;
  /** standing, the catch, swimming and the dive, where they're painted */
  private extra: ExtraLook = { marks: new Map() };
  /** the bubbles over a diving pet */
  private diveBubbles?: Phaser.GameObjects.Sprite;
  private petDim = false;
  private petShadow!: Img;
  private choice!: PetChoice;
  private petW = PET.width;
  private petH = PET.height;
  private grounded = true;
  private lastJumpAt = -1000;
  private lastGroundedAt = 0;
  private jumpQueuedAt = -1000;
  /** Space is held down; a jump started with it goes higher the longer it's held (see cutJump) */
  private spaceDown = false;
  private tapFromKey = false;
  private jumpFromKey = false;
  private jumpCut = false;
  private paws = PAWS;
  private safeUntil = 0;
  /**
   * A paw was lost this run (a bump or a lost chase). The "No bumps" star goes
   * by this, not by the paws left: Save me! gives all the paws back (Don, 10 Dec:
   * Comet Run gave the star after several bumps and two Save mes).
   */
  private bumped = false;
  private pawIcons: Phaser.GameObjects.Text[] = [];
  private paused = false;
  private treatsSpawned = 0;
  private swipeArrow!: Phaser.GameObjects.Container;
  private pauseBtn?: Phaser.GameObjects.Text;
  private startedAt = 0;
  private uiTap = false; // set when a tap lands on a game button, so it doesn't also jump or start
  private mapBtn?: Phaser.GameObjects.Container;
  private wasOnGround = true;
  private dustTimer = 0;
  private obstacles!: Phaser.Physics.Arcade.Group;
  private treats!: Phaser.Physics.Arcade.Group;
  private decor!: Phaser.Physics.Arcade.Group;
  private shownHints = new Set<string>();
  private groundBobs: Img[] = [];
  private popPool: Phaser.GameObjects.Text[] = [];
  private frameCache = new Map<string, string[]>();
  private darkSky = false;
  private weather: Phaser.GameObjects.Particles.ParticleEmitter[] = [];

  private baseSpeed = 300; // full running speed, rises over time
  private speedFactor = 1; // drops while the pet is distracted
  /** a skid on the ice after landing (LevelDef.ice) */
  private iceFactor = 1;
  private slopeFactor = 1;
  /** when the next bubble rises (under the sea): from the pet, and from the reef */
  private bubbleAt = 0;
  private reefBubbleAt = 0;
  private iceTween?: Phaser.Tweens.Tween;
  private iceFishAt = 0;
  /** the cable a hanging ride runs on (RideDef.hang) */
  private rideCable?: Phaser.GameObjects.Graphics;
  private distancePx = 0;
  private treatCount = 0;
  private bonus = 0;
  private best = 0;
  private nextSpawnIn = 0;
  private ballSpawned = false;
  /** the boss after this level, when it isn't beaten yet: it steals the ball at the end (see updateThief) */
  private thief?: { def: BossDef; img?: Img; phase: 'wait' | 'in' | 'grab' | 'out' | 'gone'; at: number; x: number; sx: number; sy: number; t0: number; puffAt: number; turned: boolean };
  /** the ball was stolen: the level still ends where the ball was, but nothing is caught */
  private stolen = false;
  private ball?: Img;
  private finishAt = 0;
  /** no distractions before this time (just back from a run into the screen or a tunnel) */
  private calmUntil = 0;
  /** where the last obstacle on the trail ends (trail px), so the next one isn't where a jump comes down */
  private lastObstacleEnd = -Infinity;
  private loading?: { ui: Phaser.GameObjects.Container; onProgress: (p: number) => void; slow: Phaser.Time.TimerEvent };
  private sliding = false;
  private slideLeftPx = 0;

  // Hold to stop: a finger held down (or the left arrow) puts the brakes on
  private braking = false;
  private brakeFactor = 1;
  /** when this hold started (scene time), and whether it ran out (no stopping again until the finger lifts) */
  private brakeAt = 0;
  private brakeSpent = false;
  private holdTimer?: Phaser.Time.TimerEvent;
  private greet?: Greet;
  private standing = false;
  private tut?: Tutorial;
  private obstacleQueue: ObstacleKind[] = [];

  // Climbing sections
  private ledges: Ledge[] = [];
  private onLedge?: Ledge;
  private prevBottom = 0;
  private nextClimbAt = Infinity;
  /** Stretches where the hills are eased to a level (GROUND_Y unless `y` is given) */
  private flats: { from: number; to: number; y?: number }[] = [];

  // Dig spots and tunnels
  private nextDigAt = Infinity;
  private digSpot?: { img: Img; label: Phaser.GameObjects.Text; done: boolean };
  private tunnel?: { endAt: number; strip: Phaser.GameObjects.TileSprite; golden: boolean; ceiling: number };
  private fgLayer?: Phaser.GameObjects.TileSprite;
  private dens: Phaser.GameObjects.Container[] = [];
  private skyIsDark = false;
  // Swimming stretches: where the water is, in trail px from the start
  private waters: Water[] = [];
  private nextSwimAt = Infinity;
  private swimming = false;
  private waterFactor = 1;
  // Runs into the screen
  private horizon?: HorizonRun;
  private nextHorizonAt = Infinity;
  private horizonAt = Infinity;
  /** How long the coming run into the screen is (px), when it was cut to fit before the finish. */
  private horizonLenPx?: number;
  // Night Woods: the dark, with the pet's light cut out of it
  private nightLight?: Img;
  // The Moon: the pet's space helmet
  private helmet?: Img;
  /** the standing pet's height in its picture's pixels, which sizes the helmet */
  private helmetBaseH = 0;
  /** a little glass bubble on the sloth's head, when the pet wears a helmet */
  private slothBubble?: Img;
  /** Chewy's painted sloth, drawn again over his helmet so it rides on top of it */
  private chewyTop?: Phaser.GameObjects.Image;

  // Power bonuses (see art/powers.ts): the one that's on, and the bubble shield
  private power?: { kind: PowerKind; leftMs: number; totalMs: number; badge: Phaser.GameObjects.Container; bar: Rect };
  private shield?: { bubble: Img; badge: Phaser.GameObjects.Container };
  /** Zoomies makes the run this much faster (eased in and out) */
  private powerFactor = 1;
  private nextPowerAt = Infinity;
  private zoomTrail = 0;
  /** treats counted a second time by Double Treats (in the score and the jar, not the treat star) */
  private extraTreats = 0;
  /** For the achievements (awards.ts): call-backs and bonuses on this run */
  private runCalls = 0;
  private runPowers = 0;
  /** a bonus picked on the "Tap to run" screen, paid for from the treat jar */
  private boost?: PowerKind;
  /** the start bonus was paid for with a video, not treats */
  private boostFree = false;
  /** Ghost run (ghost.ts): this run as it is recorded, and the best run racing alongside */
  private ghostRec?: { ms: number; d: number[]; h: number[] };
  private ghost?: { run: Ghost; sprite: Phaser.GameObjects.Sprite; label: Phaser.GameObjects.Text };
  private boostUi?: Phaser.GameObjects.Container;

  // Secrets: the F-E-T-C-H letters and the sniff spots
  /** letters found on this level so far (this run and earlier ones) */
  private lettersFound = '';
  /** the letters still to be hidden this run, and where (trail px) each one comes due */
  private letterPlan: { ch: string; at: number }[] = [];
  /** letters that are due: the next treats on the trail carry one */
  private lettersDue: string[] = [];
  private letterIcons: Phaser.GameObjects.Text[] = [];
  /** A replay of a level whose letters were all found already: the letters grabbed again this run, for the daily replay chest (undefined when that chest isn't on) */
  private lettersAgain?: string;
  /** This run's mini-challenges (challenges.ts): how far along each is, and whether it was done before */
  private chal: { c: Challenge; n: number; done: boolean; before: boolean }[] = [];
  private chalHud: Phaser.GameObjects.Container[] = [];
  private chalReady?: Phaser.GameObjects.Text;
  /** Warning signs over hard obstacles coming up, and the kinds already seen this run */
  private warnSigns: { o: Img; sign: Img }[] = [];
  /** Springboards and speed strips on the trail ahead (see BOOST). */
  private boosts: { img: Img; kind: 'spring' | 'strip'; used: boolean; tag?: Phaser.GameObjects.Text; gold?: boolean }[] = [];
  private nextBoostAt = Infinity;
  /**
   * The secret sky run (Don, 3 Dec): one gold springboard per run in each world's
   * springboard level (LevelDef.boost.gold). A super bounce on it throws the pet
   * off the top of the screen into SkyScene, then it drops back in.
   */
  private springsMade = 0;
  private goldMade = false;
  private skyDue = false;
  private inSky = false;
  /** In the air off a springboard: a lighter pull, until the pet lands. */
  private springFlight = false;
  private springAt = 0;
  /** A ride waiting on the trail, being ridden, or left behind (see src/rides.ts). */
  private ride?: {
    def: RideDef;
    img: Img;
    ledge: Ledge;
    /** the picture's scale from its painted size */
    k: number;
    state: 'waiting' | 'riding' | 'parked';
    leftPx: number;
    hopped: boolean;
    /** a boat's water: trail px from, to (to keeps ahead while riding) */
    water?: { from: number; to: number; strip: Phaser.GameObjects.TileSprite; ends: Img[]; fade: number };
  };
  private nextRideAt = Infinity;
  /** Near things passing in front of the camera, and how long until the next. */
  private nearKey: string | null = null;
  private nears: Img[] = [];
  private nearInMs = 0;
  /** A row of lily pads to hop along (see spawnLilyChain): its pads, and how many the pet landed on. */
  private chain?: { pads: Img[]; landed: Set<Img> };
  /** A duck family paddling ahead with a trail of treats (see spawnDuckFamily). */
  private duckFamily?: { imgs: Img[]; dropMs: number; done: boolean };
  private rideFactor = 1;
  private rideTween?: Phaser.Tweens.Tween;
  private warnSeen = new Set<string>();
  /** Save me was offered this run (it comes once a run) */
  private saveOffered = false;
  /** Treats caught in a row, and the points multiplier it has built (see STREAK) */
  private streak = 0;
  private streakBest = 0;
  private streakText!: Phaser.GameObjects.Text;
  /** sniff spots still to come this run */
  private sniffPlan: { at: number; prize: SniffPrize }[] = [];
  private sniff?: { img: Img; label: Phaser.GameObjects.Text; zone: Phaser.GameObjects.Ellipse; prize: SniffPrize; done: boolean; cue: boolean };

  // Burrow Run: the deeper caves and the crystal cave at the end
  private deep?: { endAt: number; golden: boolean };
  private deepSpot?: { img: Img; label: Phaser.GameObjects.Text };
  private lastDeepAt = -Infinity;
  /** moles popping up out of the tunnel floor */
  private moles: Phaser.GameObjects.Container[] = [];
  private powerTween?: Phaser.Tweens.Tween;
  // Boss chases (bosses.ts)
  private boss?: BossFight;
  // Daily Trail (daily.ts): today's run, when this is one
  private daily?: DailyRun;
  // Rocket pack stretches (Mars Dash, Ring Planet)
  private rocket?: { endAt: number; pack: Img; flames: Phaser.GameObjects.Ellipse[]; out: boolean; fuel: Phaser.GameObjects.Container; bar: Rect };
  private nextRocketAt = Infinity;
  private rocketPickup?: Img;
  private pausePanel?: Phaser.GameObjects.Container;
  /** boost rings in the sky this flight */
  private rings: { back: Img; front: Img; used: boolean }[] = [];
  private skyTrails = 0;
  private ringFuelM = 0;
  private upKey?: Phaser.Input.Keyboard.Key;

  private distraction?: Distraction;
  private returning = false;
  /** Sideways speed while steering the rocket pack (px/s): see steerRocket. */
  private rocketVx = 0;
  // A jump or slide pressed while the pet was turned around; done right after the call-back
  private pendingMove?: { kind: 'jump' | 'slide'; at: number };
  private downKey?: Phaser.Input.Keyboard.Key;
  private distractionTimer?: Phaser.Time.TimerEvent;
  private scheduleTimer?: Phaser.Time.TimerEvent;
  private alertText!: Phaser.GameObjects.Text;

  private scoreText!: Phaser.GameObjects.Text;
  private centerText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;
  private progressFill!: Rect;
  private layers: { tile: Phaser.GameObjects.TileSprite; factor: number }[] = [];

  private pointerStart?: { x: number; y: number; handled: boolean };
  /** Steering the rocket pack with a finger: where the finger last was (screen px), and where it puts the pet (game px). */
  private steer?: { x: number; y: number; tx: number; ty: number };
  private leftKey?: Phaser.Input.Keyboard.Key;
  private rightKey?: Phaser.Input.Keyboard.Key;

  constructor() {
    super('game');
  }

  private get speed(): number {
    return this.baseSpeed * this.speedFactor * this.brakeFactor * this.waterFactor * this.powerFactor * this.rideFactor * this.iceFactor * this.slopeFactor;
  }

  /** The painted pictures for the level about to start (each fetched only once). */
  preload(): void {
    const data = this.scene.settings.data as { level?: number; boss?: string } | undefined;
    const l = levelById(data?.level ?? loadProgress().current);
    const boss = bossById(data?.boss);
    queueLevel(this, l, loadPet(), boss?.view === 'swim');
    // (and the rocket pack for the saucer's chase)
    if (boss) queueArt(this, [...bossArt(boss), ...(boss.view === 'rocket' ? ['rocket-pack'] : [])]);
    // the boss who steals the ball at the end of this level (its whole chase, so the chase starts quickly)
    const thief = !boss && !(data as { daily?: boolean } | undefined)?.daily ? bossAfter(l.id) : undefined;
    if (thief && !bossBeaten(loadProgress(), thief)) queueArt(this, bossArt(thief));
    // A sign while the pictures come, so a slow connection doesn't look like
    // a blank screen. (A file that doesn't come gives up after a while, see
    // loader.timeout in main.ts, and the level is drawn without it.)
    if (this.load.list.size > 0) this.showLoading(l);
  }

  /** The level's name and a progress bar over its sky colors, while its pictures load. */
  private showLoading(l: LevelDef): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    const t = l.theme;
    const dark = luma(t.skyTop) < 120;
    const color = dark ? '#fff8e8' : '#1d2b1f';
    const font = { fontFamily: 'Arial, sans-serif', fontStyle: 'bold', color, resolution: RENDER_SCALE };
    const bg = this.add.graphics();
    bg.fillGradientStyle(t.skyTop, t.skyTop, t.skyBottom, t.skyBottom, 1);
    bg.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    bg.fillStyle(t.grass, 1).fillRect(0, GROUND_Y, GAME_WIDTH, GAME_HEIGHT - GROUND_Y);
    bg.fillStyle(t.dirt, 1).fillRect(0, GROUND_Y, GAME_WIDTH, 14);
    const title = this.add.text(GAME_WIDTH / 2, 190, `Level ${l.id}  \u00b7  ${l.name}`, { ...font, fontSize: '34px' }).setOrigin(0.5);
    const sub = this.add.text(GAME_WIDTH / 2, 240, 'Getting the trail ready\u2026', { ...font, fontSize: '20px', fontStyle: 'normal' }).setOrigin(0.5);
    const W = 320;
    const x0 = GAME_WIDTH / 2 - W / 2;
    const track = this.add.rectangle(x0, 290, W, 14, 0xffffff, 0.75).setOrigin(0, 0.5);
    const bar = this.add.rectangle(x0, 290, 0, 14, 0x3f7d3a).setOrigin(0, 0.5);
    const paw = this.add.text(x0, 290, '\u{1F43E}', { fontSize: '22px', resolution: RENDER_SCALE }).setOrigin(0.5);
    const onProgress = (p: number) => {
      bar.width = W * p;
      paw.x = x0 + W * p;
    };
    this.load.on(Phaser.Loader.Events.PROGRESS, onProgress);
    const slow = this.time.delayedCall(4000, () => sub.setText('Still loading\u2026 the connection is slow'));
    this.loading = { ui: this.add.container(0, 0, [bg, title, sub, track, bar, paw]).setDepth(100), onProgress, slow };
  }

  private hideLoading(): void {
    const l = this.loading;
    if (!l) return;
    this.loading = undefined;
    this.load.off(Phaser.Loader.Events.PROGRESS, l.onProgress);
    l.slow.remove();
    l.ui.destroy();
  }

  /** Fetches the next level's pictures in the background (on the end card), so it starts straight away. */
  private prefetch(id: number): void {
    const next = LEVELS.find((l) => l.id === id);
    if (!next || !this.sys.isActive()) return;
    queueLevel(this, next, this.choice);
    if (this.load.list.size > 0) this.load.start();
  }

  create(data?: { level?: number; auto?: boolean; boss?: string; daily?: boolean; three?: boolean }): void {
    this.hideLoading();
    // The canvas is RENDER_SCALE times the world's size; zoom in so the world fills it
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.popPool = [];
    this.progress = loadProgress();
    // treat packs bought in the app are added to this scene's progress (store.ts)
    connectStore(() => this.progress);
    this.level = levelById(data?.level ?? this.progress.current);
    // (a Daily Trail leaves the player's place on the trail map where it was)
    if (!data?.daily) this.progress.current = this.level.id;
    this.best = this.progress.best[this.level.id] ?? 0;
    // Daily Trail: today's trail, shorter (a copy of the level, so its own length is untouched)
    this.daily = data?.daily ? todaysRun(this.progress) : undefined;
    if (this.daily) this.level = { ...levelById(this.daily.level), goalMeters: this.daily.goalMeters };
    // Lap 2 and on (Start over, after the Boss Tower): every level runs a little faster
    const lapF = lapSpeed(this.progress);
    if (lapF > 1) {
      const sp = this.level.speed;
      this.level = { ...this.level, speed: { ...sp, start: Math.round(sp.start * lapF), max: Math.round(sp.max * lapF) } };
    }
    this.state = 'ready';
    this.baseSpeed = this.level.speed.start;
    this.speedFactor = 1;
    this.iceFactor = 1;
    this.slopeFactor = 1;
    this.iceFishAt = 0;
    this.rideCable = undefined;
    this.distancePx = 0;
    this.treatCount = 0;
    this.treatsSpawned = 0;
    this.bonus = 0;
    this.nextSpawnIn = 600;
    this.ballSpawned = false;
    this.ball = undefined;
    this.stolen = false;
    const gate = !data?.boss && !this.daily ? bossAfter(this.level.id) : undefined;
    // the newer bosses are painted in code until their pictures come (bossArt2.ts)
    for (const b of [gate, bossById(data?.boss)]) if (b) paintBossArt2(this, b.id);
    this.thief = gate && !bossBeaten(this.progress, gate) && this.textures.exists(gate.art.run) ? { def: gate, phase: 'wait', at: 0, x: 0, sx: 1, sy: 1, t0: 0, puffAt: 0, turned: false } : undefined;
    this.calmUntil = 0;
    this.lastObstacleEnd = -Infinity;
    this.backLook = undefined;
    this.diveBubbles = undefined;
    this.sliding = false;
    this.distraction = undefined;
    this.returning = false;
    this.grounded = true;
    this.layers = [];
    this.shownHints = new Set<string>();
    this.mapBtn = undefined;
    this.paws = PAWS;
    this.bumped = false;
    this.safeUntil = 0;
    this.paused = false;
    this.braking = false;
    this.brakeSpent = false;
    this.brakeFactor = 1;
    this.holdTimer = undefined;
    this.greet = undefined;
    this.standing = false;
    this.tut = undefined;
    this.obstacleQueue = [];
    this.ledges = [];
    this.flats = [];
    this.onLedge = undefined;
    this.nextDigAt = this.level.dig ? this.level.dig.firstM * SCORE.pixelsPerMeter : Infinity;
    this.digSpot = undefined;
    this.tunnel = undefined;
    this.fgLayer = undefined;
    this.dens = [];
    this.nextClimbAt = this.level.climb ? this.level.climb.firstM * SCORE.pixelsPerMeter : Infinity;
    this.waters = [];
    this.swimming = false;
    this.waterFactor = 1;
    this.nextSwimAt = this.level.swim ? this.level.swim.firstM * SCORE.pixelsPerMeter : Infinity;
    this.horizon = undefined;
    this.horizonAt = Infinity;
    this.horizonLenPx = undefined;
    this.nextHorizonAt = this.level.horizon ? this.level.horizon.firstM * SCORE.pixelsPerMeter : Infinity;
    this.nightLight = undefined;
    this.helmet = undefined;
    this.slothBubble = undefined;
    this.chewyTop = undefined;
    this.power = undefined;
    this.shield = undefined;
    this.powerFactor = 1;
    this.zoomTrail = 0;
    this.extraTreats = 0;
    this.boostUi = undefined;
    this.nextPowerAt = POWER_FIRST_M * SCORE.pixelsPerMeter;
    this.lettersFound = this.progress.letters[this.level.id] ?? '';
    this.lettersAgain = !this.daily && allLetters(this.progress, this.level.id) && replayChestOpen(this.level.id) ? '' : undefined;
    this.lettersDue = [];
    this.letterIcons = [];
    this.sniff = undefined;
    this.deep = undefined;
    this.deepSpot = undefined;
    this.lastDeepAt = -Infinity;
    this.moles = [];
    this.powerTween = undefined;
    this.boss = undefined;
    this.rocket = undefined;
    if (this.daily) this.letterPlan = [];
    this.rocketPickup = undefined;
    this.rings = [];
    this.pausePanel = undefined;
    this.skyTrails = 0;
    this.ringFuelM = 0;
    this.nextRocketAt = this.level.rocket ? this.level.rocket.firstM * SCORE.pixelsPerMeter : Infinity;
    this.planSecrets();
    // A fresh level always starts with the animations running (pausing stops them game-wide)
    this.anims.resumeAll();
    this.warnSigns = [];
    this.warnSeen = new Set<string>();
    this.ride = undefined;
    this.rideFactor = 1;
    this.rideTween = undefined;
    this.nextRideAt = this.level.ride ? RIDE.firstM * SCORE.pixelsPerMeter : Infinity;
    this.nears = [];
    this.nearInMs = 4000;
    this.chain = undefined;
    this.duckFamily = undefined;
    this.boosts = [];
    this.nextBoostAt = this.level.boost ? BOOST.firstM * SCORE.pixelsPerMeter : Infinity;
    this.springFlight = false;
    this.springsMade = 0;
    this.goldMade = false;
    this.skyDue = false;
    this.inSky = false;
    this.saveOffered = false;
    this.streak = 0;
    this.streakBest = 0;
    // Low gravity on the Moon (the world is shared by every run, so set it each time)
    this.physics.world.gravity.y = 2000 * (this.level.gravity ?? 1);

    // Painted props go first; the flat-shape art fills in whatever they don't cover.
    // Props and critters with a picture file use it, and the code paints the rest.
    markArt(this);
    paintProps(this);
    paintProps2(this);
    paintCritters(this);
    paintCritters2(this);
    makeTextures(this);
    makeLevelArt(this);
    makeLevelArt2(this);
    paintWater(this);
    paintHorizonArt(this);
    paintMoonArt(this);
    paintPowerArt(this);
    paintWarnArt(this);
    paintBoostArt(this);
    paintRideArt(this);
    // the worlds' new levels: their things on the trail, rides, and this level's scenery (stand-ins painted in code)
    paintWorldProps(this);
    paintWorldProps2(this);
    paintWorldScenery(this, this.level.art);
    paintWorldScenery2(this, this.level.art);
    // (the traffic cone is painted with the street's runs into the screen)
    if ('cone' in this.level.obstacles && !this.textures.exists('cone')) paintStreetArt(this);
    if (this.level.swim?.extras?.includes('ducks')) paintZoneArt(this);
    this.makeAnimations();
    this.choice = loadPet();
    makePetTextures(this, this.choice);
    this.drawBackground();
    this.weather = [];
    this.startWeather();

    // The ground is a painted strip laid down in narrow columns, each moved
    // every frame to sit on the hill under it. (Images rather than a Blitter:
    // the strip is painted at the render scale, and a Blitter can't scale.)
    const groundKey = paintGround(this, this.level.art, this.level.theme);
    const groundScale = artScale(this, groundKey);
    this.groundBobs = [];
    for (let i = 0; i <= Math.ceil(GAME_WIDTH / GROUND_COL); i++) {
      this.groundBobs.push(this.add.image(0, 0, groundKey, 0).setOrigin(0, 0).setScale(groundScale).setDepth(0.9));
    }
    // Close-up grass (or shells, snow, the pier rail) sliding by in front, below the trail
    this.nearKey = this.level.dark ? null : paintNearArt(this, this.level.art, this.level.theme);
    const fg = paintForeground(this, this.level.art, this.level.theme);
    if (fg) this.fgLayer = this.addLayer(fg, GAME_HEIGHT - FG_H, FG_H, FG_SPEED).setDepth(2.5).setTileScale(artScale(this, fg));

    // Pet: an invisible box does the physics, and the pet sprite is drawn on top of it
    const gy = this.groundAt(PET.homeX);
    this.pet = this.add.rectangle(PET.homeX, gy - PET.height / 2, PET.width, PET.height, PET_COLOR);
    this.pet.setVisible(false);
    this.physics.add.existing(this.pet);
    this.petBody = this.pet.body as Body;
    this.petBody.setCollideWorldBounds(false);
    this.petShadow = this.add.image(PET.homeX, gy, 'shadow').setDepth(1.9);
    this.petSprite = this.add.sprite(PET.homeX, gy, `${petKey(this.choice)}-run-0`).setOrigin(0.5, 1).setDepth(2);
    this.petMarks = [];
    this.sloth = undefined;
    this.topper = undefined;
    this.topperDetail = undefined;
    this.petDim = false;
    this.applyPet();

    this.obstacles = this.physics.add.group({ allowGravity: false, immovable: true });
    this.treats = this.physics.add.group({ allowGravity: false });
    this.decor = this.physics.add.group({ allowGravity: false });
    this.physics.add.overlap(
      this.pet,
      this.obstacles,
      (_p, o) => this.bump(o as Img),
      (_p, o) => this.hits(o as Img),
    );
    this.physics.add.overlap(this.pet, this.treats, (_p, t) => this.collectTreat(t as Img));

    // HUD
    // Text is drawn on its own little canvas: give it the render scale so it stays sharp
    const font = { fontFamily: 'Arial, sans-serif', color: '#1d2b1f', resolution: RENDER_SCALE };
    const top = this.level.theme.skyTop;
    const dark = ((top >> 16) & 255) * 0.3 + ((top >> 8) & 255) * 0.59 + (top & 255) * 0.11 < 120;
    this.darkSky = dark;
    this.skyIsDark = dark;
    this.scoreText = this.add
      .text(SAFE_X + 20, 16, '', { ...font, fontSize: '24px', fontStyle: 'bold', color: dark ? '#fff8e8' : '#1d2b1f' })
      .setDepth(10)
      .setShadow(0, 2, dark ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.5)', 0);
    this.add.rectangle(GAME_WIDTH - SAFE_X - 220, 30, 200, 14, 0xffffff, 0.7).setOrigin(0, 0.5).setDepth(10);
    this.progressFill = this.add.rectangle(GAME_WIDTH - SAFE_X - 220, 30, 0, 14, 0x3f7d3a).setOrigin(0, 0.5).setDepth(10);
    this.add.circle(GAME_WIDTH - SAFE_X - 14, 30, 10, 0xd8e65a).setStrokeStyle(2, 0x7a8a1a).setDepth(10);
    this.centerText = this.add
      .text(GAME_WIDTH / 2, 190, '', { ...font, fontSize: '30px', fontStyle: 'bold', align: 'center', color: dark ? '#fff8e8' : '#1d2b1f' })
      .setOrigin(0.5)
      .setDepth(10)
      .setShadow(0, 2, dark ? 'rgba(0,0,0,0.4)' : 'rgba(255,255,255,0.6)', 0);
    this.toastText = this.add
      .text(GAME_WIDTH / 2, 110, '', { ...font, fontSize: '28px', fontStyle: 'bold', color: '#1f6f2a' })
      .setOrigin(0.5)
      .setDepth(10)
      .setAlpha(0)
      .setShadow(0, 2, 'rgba(255,255,255,0.7)', 0);
    this.alertText = this.add
      .text(0, 0, '!', { ...font, fontSize: '40px', fontStyle: 'bold', color: '#d6402b' })
      .setOrigin(0.5)
      .setDepth(10)
      .setVisible(false);

    this.updateHud();
    this.drawGround();
    this.updatePetSprite();
    this.setupExtras();
    this.addMuteButton();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => music.stopMusic(0.2));
    this.addPauseAndPaws();
    this.addLetterHud();
    this.streakText = this.add
      .text(SAFE_X + 372, 70, '', { fontFamily: 'Arial, sans-serif', fontSize: '17px', fontStyle: 'bold', color: '#fffbe8', backgroundColor: 'rgba(214,64,43,0.92)', padding: { x: 6, y: 2 }, resolution: RENDER_SCALE })
      .setOrigin(0, 0.5)
      .setDepth(20)
      .setVisible(false);
    if (this.daily) this.letterIcons.forEach((l) => l.setVisible(false));
    const bossDef = bossById(data?.boss);
    if (bossDef) this.setupBoss(bossDef);
    this.setupChallenges();
    this.swipeArrow = this.makeSwipeArrow();
    this.setupInput();
    addDebugOverlay(this, () => `speed ${this.speed.toFixed(0)} px/s  x${(this.speedFactor * this.brakeFactor).toFixed(2)} (distraction ${this.speedFactor.toFixed(2)}, brake ${this.brakeFactor.toFixed(2)})${this.braking ? ' BRAKING' : ''}${this.onLedge ? ' on-ledge' : ''}`);

    // The title screen first, once per launch. Then on a first visit: make
    // your hero; after that: meet your hero and pick a level. Between runs:
    // straight to "Tap to run".
    if (data?.three) {
      // a 3D run picked on the trail map (it was asked for on another level, so the scene restarted here)
      this.time.delayedCall(0, () => this.run3d());
    } else if (data?.auto) {
      this.showReady();
    } else {
      this.showReady();
      const go = () => {
        if (!loadHero()) openSetup(this.cardHost(), { canGoBack: false });
        else openHome(this.cardHost());
      };
      // The first launch asks the age once (13 Dec 2026), before anything else
      // but the cloud save's "Welcome back" (cloudSave.ts), which may bring it back
      const next = () => checkBackup(openWelcomeBack, askAge);
      const askAge = () => {
        if (loadAgeBand() || ageAsked()) return go();
        markAgeAsked();
        openAgeGate(
          (b) => {
            saveAgeBand(b);
            go();
          },
          { title: 'Welcome to Fetch Dash!', onSkip: go },
        );
      };
      if (titleShown) next();
      else {
        titleShown = true;
        openTitle(next);
      }
    }

    // The home screen sits over the trail: the score, buttons and "Tap to run" step aside while it's up
    onHomeScreen((on) => this.hideHud(on));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      onHomeScreen(undefined);
      closeCards();
    });
  }

  // ---------- Cards (start, home, end) ----------

  private hudHidden: (Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Visible)[] = [];

  /** Hides (or brings back) the pet on the trail and everything drawn over it: the score, the progress bar, the buttons and the center text. */
  private hideHud(on: boolean): void {
    if (on) {
      for (const o of this.children.list) {
        const v = o as Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Visible & Phaser.GameObjects.Components.Depth;
        // the HUD, plus the pet standing on the trail (the home screen shows its own picture)
        // (and what rides along on it: the sloth, the helmet, a bubble)
        const pet = o === this.petSprite || o === this.petShadow || o === this.slothBubble || o === this.chewyTop || o === this.helmet || o === this.shield?.bubble;
        if (typeof v.depth === 'number' && (v.depth >= 10 || pet) && v.visible) {
          v.setVisible(false);
          this.hudHidden.push(v);
        }
      }
    } else {
      for (const o of this.hudHidden) if (o.active) o.setVisible(true);
      this.hudHidden = [];
    }
  }

  private cardHost(): CardHost {
    return {
      choice: () => this.choice,
      setChoice: (c) => {
        this.choice = c;
        savePet(c);
        this.applyPet();
        this.updatePetSprite();
        this.loadLook();
      },
      petFrames: (c) => petFrameUrls(this, c, this.frameCache),
      bossPic: (key) => {
        if (artFromFile(key) || !this.textures.exists(key)) return `./art/boss/${key}.webp`;
        const src = this.textures.get(key).getSourceImage();
        return src instanceof HTMLCanvasElement ? src.toDataURL('image/png') : `./art/boss/${key}.webp`;
      },
      progress: () => this.progress,
      play: (lvl) => {
        closeCards();
        this.progress.current = lvl;
        saveProgress(this.progress);
        savePet(this.choice);
        if (lvl === this.level.id && this.state === 'ready' && !this.boss && !this.daily) {
          this.startedAt = this.time.now;
          this.showReady();
        } else {
          this.scene.restart({ level: lvl, auto: true });
        }
      },
      has3d: (lvl) => has3d(lvl, this.choice),
      play3d: (lvl) => {
        closeCards();
        this.progress.current = lvl;
        saveProgress(this.progress);
        savePet(this.choice);
        if (lvl === this.level.id && this.state === 'ready' && !this.boss && !this.daily) this.run3d();
        else this.scene.restart({ level: lvl, auto: true, three: true });
      },
      playBonus: (after) => {
        closeCards();
        saveProgress(this.progress);
        savePet(this.choice);
        this.scene.start('bonus', { after });
      },
      playDaily: () => {
        closeCards();
        saveProgress(this.progress);
        savePet(this.choice);
        this.scene.restart({ level: todaysRun(this.progress).level, daily: true, auto: true });
      },
      playBoss: (id) => {
        const b = bossById(id);
        if (!b) return;
        closeCards();
        this.progress.current = b.after;
        saveProgress(this.progress);
        savePet(this.choice);
        this.scene.restart({ level: b.after, boss: id, auto: true });
      },
      playTower: () => {
        closeCards();
        saveProgress(this.progress);
        savePet(this.choice);
        this.scene.start('tower', { auto: true });
      },
    };
  }

  // ---------- Input ----------

  private setupInput(): void {
    const keys = this.input.keyboard;
    keys?.on('keydown-SPACE', (e: KeyboardEvent) => {
      this.spaceDown = true;
      // (holding the key fires it over and over: that's a longer jump, not more jumps)
      if (cardsOpen() || e.repeat) return;
      if (this.paused) this.resume();
      else if (this.state === 'ready') this.startRun();
      else {
        this.tapFromKey = true;
        this.withTime(e, () => this.onTap());
        this.tapFromKey = false;
      }
    });
    keys?.on('keyup-SPACE', () => (this.spaceDown = false));
    this.downKey = keys?.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN, false);
    this.upKey = keys?.addKey(Phaser.Input.Keyboard.KeyCodes.UP, false);
    this.leftKey = keys?.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT, false);
    this.rightKey = keys?.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT, false);
    keys?.on('keydown-DOWN', (e: KeyboardEvent) => {
      if (cardsOpen()) return;
      // Holding the key fires it over and over. Those repeats only keep a
      // slide going; they never start one or pull the pet out of a jump.
      if (e.repeat) this.holdSlide();
      else this.withTime(e, () => this.onSwipeDown());
    });
    keys?.on('keydown-UP', (e: KeyboardEvent) => !cardsOpen() && this.withTime(e, () => this.onSwipeUp()));
    // Hold the left arrow to stop (like a finger held down on a phone)
    // (on a run into the screen, left and right change lanes instead)
    keys?.on('keydown-LEFT', (e: KeyboardEvent) => {
      if (cardsOpen()) return;
      if (this.horizon) {
        if (!e.repeat) this.onSwipeSide(-1);
      } else this.setBrake(true);
    });
    keys?.on('keyup-LEFT', () => this.setBrake(false));
    keys?.on('keydown-RIGHT', (e: KeyboardEvent) => !cardsOpen() && !e.repeat && this.onSwipeSide(1));
    keys?.on('keydown', () => sfx.unlock());
    keys?.on('keydown-P', () => !cardsOpen() && this.togglePause());
    keys?.on('keydown-ESC', () => !cardsOpen() && this.togglePause());
    // Pause by itself when the phone rings, the tab is hidden or the window loses focus
    // (and says why, so a pause the player didn't ask for doesn't look like the game stuck)
    const autoPause = () => {
      if (document.hidden || !document.hasFocus()) this.pause(true);
    };
    document.addEventListener('visibilitychange', autoPause);
    window.addEventListener('blur', autoPause);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener('visibilitychange', autoPause);
      window.removeEventListener('blur', autoPause);
      // Pausing stops the game-wide animation clock; never carry that into the next scene
      this.anims.resumeAll();
    });

    // Touch and mouse are read straight from the page, in screen pixels.
    // Listening on the whole window means a swipe works anywhere on the
    // screen (not only on the game canvas), and preventDefault stops the
    // browser or the app around the game from scrolling instead. Touches
    // on the cards are left alone so their buttons and fields work.
    const opts: AddEventListenerOptions = { passive: false };
    const down = (x: number, y: number) => {
      sfx.unlock();
      const start = { x, y, handled: false };
      this.pointerStart = start;
      // Held in place instead of tapped or swiped: put the brakes on until it lifts
      this.holdTimer?.remove();
      // (with a rocket pack on, a finger down is the rocket: no tap or swipe when it lifts)
      if (this.rocket && this.state === 'playing') {
        start.handled = true;
        this.steer = { x, y, tx: this.pet.x, ty: this.petBody.center.y };
        return;
      }
      if (this.state === 'playing' && !this.paused) {
        // Coming up on a sniff spot: start slowing the moment the finger goes
        // down (a quick tap still jumps when it lifts). Waiting for the hold
        // to count carried the pet past the spot on phones.
        if (this.sniffBrakeNow()) this.setBrake(true);
        this.holdTimer = this.time.delayedCall(BRAKE.holdMs, () => {
          if (this.pointerStart !== start || start.handled) return;
          start.handled = true;
          this.setBrake(true);
        });
      }
    };
    const move = (x: number, y: number) => {
      const s = this.pointerStart;
      // (with the rocket pack on, sliding the finger steers: see updateRocket)
      if (s && this.steer) {
        // (a pack picked up with the finger already down starts steering from here)
        if (Number.isNaN(this.steer.x)) {
          this.steer.x = x;
          this.steer.y = y;
        }
        const k = STEER.gain * this.scale.displayScale.y;
        this.steer.tx += (x - this.steer.x) * k;
        this.steer.ty += (y - this.steer.y) * k;
        this.steer.x = x;
        this.steer.y = y;
        return;
      }
      if (!s || s.handled) return;
      const dy = y - s.y;
      const dx = x - s.x;
      // Sideways swipes change lanes on a run into the screen
      if (this.horizon && Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy)) {
        s.handled = true;
        this.onSwipeSide(Math.sign(dx));
        return;
      }
      if (Math.abs(dy) < SWIPE_PX || Math.abs(dy) < Math.abs(dx)) return;
      s.handled = true;
      if (dy > 0) this.onSwipeDown();
      else this.onSwipeUp();
    };
    const up = () => {
      const s = this.pointerStart;
      this.pointerStart = undefined;
      this.steer = undefined;
      this.holdTimer?.remove();
      this.setBrake(false);
      if (s && !s.handled) this.onTap();
    };

    const onTouchStart = (e: TouchEvent) => {
      if (isUiEvent(e)) return;
      e.preventDefault();
      const t = e.changedTouches[0];
      down(t.clientX, t.clientY);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (isUiEvent(e)) return;
      e.preventDefault();
      const t = e.changedTouches[0];
      move(t.clientX, t.clientY);
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (isUiEvent(e)) return;
      e.preventDefault();
      up();
    };
    const onMouseDown = (e: MouseEvent) => {
      if (!isUiEvent(e)) down(e.clientX, e.clientY);
    };
    const onMouseMove = (e: MouseEvent) => {
      if (e.buttons) move(e.clientX, e.clientY);
    };

    window.addEventListener('touchstart', onTouchStart, opts);
    window.addEventListener('touchmove', onTouchMove, opts);
    window.addEventListener('touchend', onTouchEnd, opts);
    window.addEventListener('touchcancel', onTouchEnd, opts);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', up);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', up);
    });
  }

  private get chasing(): boolean {
    return this.distraction?.kind === 'chase' && this.distraction.active;
  }

  private onTap(): void {
    if (this.uiTap) {
      this.uiTap = false;
      return;
    }
    if (cardsOpen()) return;
    if (this.paused) {
      this.resume();
      return;
    }
    if (this.state === 'ready') {
      this.startRun();
      return;
    }
    if (this.time.now - this.startedAt < 300) return; // the tap that pressed Start
    if (this.state === 'over' || this.state === 'finish') return;
    if (!this.tutorialMove('tap')) return;
    // (the rocket pack flies while Space or a finger is held: see updateRocket)
    if (this.rocket) return;
    if (this.horizon) {
      this.horizon.jump();
      return;
    }
    if (this.chasing) {
      // The pet has turned around and is running the wrong way: a tap (or
      // Space) calls it back too, like swiping up. (Only an early call-back,
      // before it gives in, earns the focus bonus.)
      this.callBack();
      return;
    }
    const now = this.clock();
    if (this.grounded) this.jump();
    // Just ran off the top of a hill: still counts as on the ground
    else if (now - this.lastGroundedAt < COYOTE_MS && now - this.lastJumpAt > 250) this.jump();
    // Still in the air: remember it and jump on landing
    else this.jumpQueuedAt = now;
  }

  private jump(): void {
    this.stopSlide();
    this.grounded = false;
    this.lastJumpAt = this.clock();
    this.jumpFromKey = this.tapFromKey;
    this.jumpCut = false;
    // Floaty, higher jumps on the Moon; a smaller hop up out of the water
    const g = this.level.gravity;
    const lift = (g ? 1.2 * Math.sqrt(g) : 1) * (this.swimming ? SPECIES[this.choice.species].swimHop : 1);
    this.petBody.setVelocityY(PET.jumpVelocity * lift);
    if (this.swimming) this.splash(8);
    sfx.jump();
  }

  /**
   * The longer Space is held, the higher the jump: a quick tap is a hop
   * (about three quarters of the height, still enough for every fence), and
   * holding floats it up to about 15% higher than before. Letting go early
   * stops it rising sooner. (A tap on the screen jumps when the finger
   * lifts, so it's always the usual full jump.)
   */
  private steerJump(dt: number): void {
    if (!this.jumpFromKey || this.jumpCut || this.grounded) return;
    const vy = this.petBody.velocity.y;
    if (vy >= 0) return;
    const held = this.clock() - this.lastJumpAt;
    if (this.spaceDown) {
      if (held < JUMP_FLOAT_MS) this.petBody.setVelocityY(vy - this.physics.world.gravity.y * JUMP_FLOAT * dt);
      return;
    }
    if (held < JUMP_MIN_MS) return;
    this.jumpCut = true;
    this.petBody.setVelocityY(vy * JUMP_CUT);
  }

  /** Left or right: a lane over, on a run into the screen. */
  private onSwipeSide(dir: number): void {
    if (this.state !== 'playing' || this.paused || !this.horizon) return;
    this.horizon.steer(dir);
  }

  private onSwipeDown(): void {
    if (this.state !== 'playing' || this.paused || this.rocket) return;
    if (this.horizon) {
      this.horizon.duck();
      return;
    }
    if (!this.tutorialMove('down')) return;
    if (this.chasing) {
      this.pendingMove = { kind: 'slide', at: this.clock() };
      return;
    }
    // Down pressed at almost the same moment as a jump: the jump wins
    if (!this.grounded && this.clock() - this.lastJumpAt < 200) return;
    if (!this.grounded) {
      // Fast-fall when in the air
      this.petBody.setVelocityY(900);
    }
    this.startSlide();
  }

  /**
   * When the press really happened. The game reads key presses once per
   * frame, so on a busy computer two presses a moment apart can be handled
   * further apart; the key event's own timestamp keeps them honest.
   */
  private eventTime?: number;
  private clock(): number {
    return this.eventTime ?? performance.now();
  }

  private withTime(e: KeyboardEvent, fn: () => void): void {
    this.eventTime = e.timeStamp || undefined;
    try {
      fn();
    } finally {
      this.eventTime = undefined;
    }
  }

  private holdSlide(): void {
    if (this.state === 'playing' && !this.paused && this.sliding && this.grounded && !this.chasing) this.slideLeftPx = PET.slideDistance;
  }

  private onSwipeUp(): void {
    if (this.state !== 'playing' || this.paused || this.rocket) return;
    // With nothing to call back, a swipe up is a jump: many players swipe up
    // to jump, and before it did nothing at all
    if (!this.distraction && this.tut?.want !== 'up') {
      this.onTap();
      return;
    }
    if (!this.tutorialMove('up')) return;
    if (this.distraction) this.callBack();
  }

  /** Hold to stop: the pet skids to a stop while the finger (or left arrow) is held, and runs on when it lifts. */
  private setBrake(on: boolean): void {
    if (!on) this.brakeSpent = false;
    if (on && (this.state !== 'playing' || this.paused || this.horizon || this.rocket || this.brakeSpent)) return;
    if (on === this.braking) return;
    this.braking = on;
    if (on) {
      this.brakeAt = this.time.now;
      this.stopSlide();
      if (this.grounded && !this.chasing) this.dust(4);
    }
  }

  // ---------- Run lifecycle ----------

  /** "Tap to run" with the level name, plus a small Map button (opens the trail map). */
  private showReady(): void {
    this.centerText.setFontSize(30);
    const b = this.boss;
    const d = this.daily;
    const title = b
      ? `${b.def.icon} Boss chase  ·  ${b.def.name}`
      : d
        ? `\u{1F4C5} Daily Trail  ·  ${this.level.name}\nStarts with ${POWERS[d.power].name}  ·  ${d.goalMeters} m`
        : `Level ${this.level.id}  ·  ${this.level.name}`;
    this.centerText.setText(`${title}\n\n${this.say('Tap to run!', 'Press Space to run!')}`);
    if (!b && !d) this.showBoosts();
    this.showChallengesReady();
    if (this.mapBtn) return;
    const btn = this.add.container(GAME_WIDTH - SAFE_X - 70, 70).setDepth(20);
    const bg = this.add
      .rectangle(0, 0, 110, 36, 0xfbf6ea, 0.95)
      .setStrokeStyle(2, 0xc79a3e)
      .setInteractive({ useHandCursor: true });
    bg.on('pointerdown', () => {
      this.uiTap = true;
      openHome(this.cardHost());
    });
    btn.add(bg);
    btn.add(
      this.add
        .text(0, 0, '\u{1F3E0} Home', { fontFamily: 'Arial, sans-serif', fontSize: '17px', fontStyle: 'bold', color: '#16202a', resolution: RENDER_SCALE })
        .setOrigin(0.5),
    );
    this.mapBtn = btn;
  }

  private startRun(): void {
    if (cardsOpen()) return;
    track('level_start', { mode: this.boss ? 'boss' : this.daily ? 'daily' : 'level', level: this.level.id });
    this.state = 'playing';
    this.runCalls = 0;
    this.runPowers = 0;
    this.startedAt = this.time.now;
    // Made now rather than at the first treat: making a picture mid-run makes
    // a slow phone stutter for a moment (about 50 ms each on a budget Android)
    outlined(this, this.choice.species === 'cat' ? 'fish' : 'bone');
    this.warmPops();
    savePet(this.choice);
    saveProgress(this.progress);
    this.centerText.setText('');
    this.mapBtn?.destroy();
    this.mapBtn = undefined;
    this.boostUi?.destroy();
    this.boostUi = undefined;
    this.chalReady?.destroy();
    this.chalReady = undefined;
    this.pauseBtn?.setVisible(true);
    // off the spot and into a run
    this.tweens.killTweensOf(this.petSprite);
    this.petSprite.setScale(this.look.scale * SIZE_SCALE[this.choice.size]);
    this.standing = false;
    this.petSprite.play(this.look.anim);
    if (this.level.id === 1 && !tutorialDone()) {
      // First run: the game stops at a fence, a branch and a squirrel to show each move
      this.tut = { step: 0, since: 0 };
      track('tutorial_begin');
      this.obstacleQueue = [...TUTORIAL_OBSTACLES];
    } else if (this.boss) {
      this.startBoss();
    } else {
      this.scheduleDistraction(DISTRACTION.firstAfterMs);
    }
    if (this.level.gravity) this.toast(this.level.arrive ?? 'Touchdown on the Moon! Jumps float up here', '#fff8e8');
    // a whole-level flight (or swim): the pack goes on as the pet sets off
    if (this.level.rocket?.whole && !this.tut) this.time.delayedCall(500, () => this.state === 'playing' && !this.rocket && this.startRocket());
    // the Daily Trail's free bonus
    if (this.daily) {
      const kind = this.daily.power;
      this.time.delayedCall(700, () => this.state === 'playing' && this.startPower(kind));
    }
    // a bonus bought on the start screen comes on once the pet is off and running
    const boost = this.boost;
    const free = this.boostFree;
    this.boost = undefined;
    this.boostFree = false;
    if (boost && !this.tut && (free || this.progress.bonusTreats >= POWERS[boost].price)) {
      if (!free) {
        this.progress.bonusTreats -= POWERS[boost].price;
        saveProgress(this.progress);
      }
      this.time.delayedCall(700, () => this.state === 'playing' && this.startPower(boost));
    }
    this.startGhost();
    this.letterIcons.forEach((l) => l.setVisible(!this.tut && !this.boss));
    this.chalHud.forEach((h) => h.setVisible(!this.tut));
    // each level has its own tune; a boss chase has its boss's take on the chase tune
    if (this.boss) music.playBoss(this.boss.def.id);
    else music.playLevel(this.level.art);
  }

  // ---------- 3D runs (src/three3d/, a test for now: Park Trail, dogs) ----------

  /** Plays this level in 3D over the scene, then saves the run and shows the usual end card. */
  private run3d(): void {
    const pet = pet3d(this.choice);
    if (!pet || this.state !== 'ready') return;
    this.state = 'over';
    this.scene.pause();
    music.playLevel(this.level.art);
    import('../three3d/runner')
      .then(async (m) => {
        const r = await m.play3d({ view: 'side', pet, goal: this.level.goalMeters });
        m.hide3d();
        this.scene.resume();
        this.finish3d(r);
      })
      .catch((e) => {
        console.error(e);
        this.scene.resume();
        this.scene.restart({ level: this.level.id, auto: true });
      });
  }

  /** The end of a 3D run: the same saving and end card as a 2D run (see endRun). */
  private finish3d(r: Result3d): void {
    music.stopMusic(r.won ? 0.3 : 0.15);
    const id = this.level.id;
    if (r.quit) {
      this.scene.restart({ level: id, auto: true });
      return;
    }
    const score = r.meters + r.treats * SCORE.treat + r.calls;
    const newBest = score > this.best;
    if (newBest) {
      this.best = score;
      this.progress.best[id] = score;
    }
    const goals = {
      finish: r.won,
      treats: r.treatsTotal > 0 && r.treats >= Math.ceil(r.treatsTotal * TREAT_STAR_SHARE),
      clean: r.bumps === 0,
    };
    const stars = r.won ? 1 + Number(goals.treats) + Number(goals.clean) : 0;
    this.progress.stars[id] = Math.max(this.progress.stars[id] ?? 0, stars);
    this.progress.bonusTreats += r.treats;
    if (r.won) {
      if (!this.progress.done.includes(id)) this.progress.done.push(id);
      const gate = bossAfter(id);
      const opens = gate && !bossBeaten(this.progress, gate) ? id : id + 1;
      if (gate && !bossBeaten(this.progress, gate)) armBoss(this.progress, gate);
      this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(LEVELS.length, opens));
    }
    saveProgress(this.progress);
    const run = { mode: 'level', level: id, won: r.won, clean: r.bumps === 0, ranOff: false, meters: r.meters, treats: r.treats, score, calls: r.calls / 50, powers: 0 } as const;
    queueMicrotask(() => recordRun(this.progress, run));
    openEnd(this.cardHost(), {
      level: id,
      won: r.won,
      reason: r.reason,
      score,
      best: this.best,
      newBest,
      meters: r.meters,
      treats: r.treats,
      treatsTotal: r.treatsTotal,
      goals,
      stars,
      bestStars: this.progress.stars[id] ?? 0,
    });
  }

  private endRun(reason: string, won = false): void {
    if (this.springFlight) this.endSpringFlight();
    if (this.state !== 'playing' && this.state !== 'finish') return;
    // caught the ball and already trotted to a stop (the cheer was at the catch)
    const finished = this.state === 'finish';
    this.state = 'over';
    music.stopMusic(won ? 0.3 : 0.15);
    this.braking = false;
    // (Don, 2 Dec: a bubble still on at the finish stayed on the home screen)
    this.clearBonuses();
    // (and nothing close up left frozen in front of the pet on the end screen)
    // (at once: the tweens are paused just below)
    this.clearNears(true);
    this.holdTimer?.remove();
    this.pauseBtn?.setVisible(false);
    this.tweens.killTweensOf(this.petSprite);
    this.petSprite.setAlpha(1);
    this.physics.pause();
    // Freeze what is moving now, but leave the tween manager running so the
    // finish effects (confetti) can still animate.
    this.tweens.getTweens().forEach((t) => t.pause());
    this.tweens.killTweensOf(this.toastText);
    this.toastText.setAlpha(0);
    this.scheduleTimer?.remove();
    this.distractionTimer?.remove();
    this.alertText.setVisible(false);
    this.swipeArrow.setVisible(false);
    this.clearWarnings();
    // (after the catch, the pet finishes its stop and stands)
    if (!finished) this.petSprite.anims.pause();
    if (!won) {
      this.petDim = true;
      this.petSprite.setTint(dim(this.look.tint ?? 0xffffff));
      this.dropToGround();
    }
    if (won) {
      if (!finished) this.cheer();
    } else if (reason.startsWith('Ran off')) {
      this.petSound(2);
    } else {
      sfx.bonk();
      this.shake(250, 8);
    }

    // The achievements and leaderboards (awards.ts) count the run once the
    // code below has saved its results (boss beaten, Daily streak, stars).
    const run = {
      mode: this.boss ? 'boss' : this.daily ? 'daily' : 'level',
      level: this.level.id,
      boss: this.boss?.def.id,
      won,
      clean: !this.bumped,
      ranOff: reason.startsWith('Ran off'),
      meters: this.meters(),
      treats: this.treatCount + this.extraTreats,
      score: this.score(),
      calls: this.runCalls,
      powers: this.runPowers,
    } as const;
    queueMicrotask(() => recordRun(this.progress, run));
    if (!this.boss && !this.daily) lostOn = won ? undefined : this.level.id;
    this.endGhost(won);

    if (this.boss) {
      this.endBoss(reason, won, finished);
      return;
    }
    if (this.daily) {
      this.endDaily(reason, won, finished);
      return;
    }
    const score = this.score();
    const newBest = score > this.best;
    const id = this.level.id;
    if (newBest) {
      this.best = score;
      this.progress.best[id] = score;
    }
    const goals = {
      finish: won,
      treats: this.treatsSpawned > 0 && this.treatCount >= Math.ceil(this.treatsSpawned * TREAT_STAR_SHARE),
      clean: !this.bumped,
    };
    const stars = won ? 1 + Number(goals.treats) + Number(goals.clean) : 0;
    this.progress.stars[id] = Math.max(this.progress.stars[id] ?? 0, stars);
    // Every treat caught goes in the treat jar, kept for the Wardrobe and treat rewards
    this.progress.bonusTreats += this.treatCount + this.extraTreats;
    if (won) {
      if (!this.progress.done.includes(id)) this.progress.done.push(id);
      // a boss after this level opens the next one when it's beaten (players already past it keep their levels)
      const gate = bossAfter(id);
      const opens = gate && !bossBeaten(this.progress, gate) ? id : id + 1;
      // the boss ran off with the ball: it can be chased now
      if (gate && !bossBeaten(this.progress, gate)) armBoss(this.progress, gate);
      this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(LEVELS.length, opens));
    }
    saveProgress(this.progress);
    this.updateHud();
    // the next level's pictures, while the card is up
    if (won) this.prefetch(id + 1);
    if (won) this.happySpin(stars);

    // Give the crash or the cheer (and the happy spin) a moment before the card slides in
    this.time.delayedCall(won ? 1500 : 650, () => {
      openEnd(this.cardHost(), {
        level: id,
        won,
        reason,
        score,
        best: this.best,
        newBest,
        meters: this.meters(),
        treats: this.treatCount,
        treatsTotal: this.treatsSpawned,
        goals,
        stars,
        bestStars: this.progress.stars[id] ?? 0,
        thief: won && this.stolen ? this.thief?.def.id : undefined,
        challenges: this.chal.map((ch) => ({ text: ch.c.text, n: Math.min(ch.n, ch.c.count), count: ch.c.count, done: ch.done || ch.before, newly: ch.done && !ch.before })),
      });
    });
  }

  /** On a loss in mid-air the pet drops to the ground (or the ledge under it) instead of hanging there behind the card. */
  private dropToGround(): void {
    if (this.horizon) return;
    const sp = this.petSprite;
    sp.anims.stop();
    if (this.extra.ready) sp.setTexture(this.extra.ready, 0).setAngle(0);
    else sp.setTexture(this.look.idle, this.look.stand).setAngle(0);
    const floor = this.onLedge?.top ?? this.shadowFloor();
    const y = floor - this.pet.height / 2;
    if (this.pet.y < y - 1) this.tweens.add({ targets: this.pet, y, duration: 260, ease: 'Quad.easeIn', onComplete: () => this.dust(5) });
  }

  /**
   * A level won: the pet hops and turns around for joy, and a gold star
   * pops up over it for each star earned, one by one.
   */
  private happySpin(stars: number): void {
    if (this.horizon) return;
    const sp = this.petSprite;
    const sx = sp.scaleX;
    const y = sp.y;
    this.tweens.add({ targets: sp, y: y - 44, duration: 280, yoyo: true, ease: 'Quad.easeOut', delay: 150 });
    this.tweens.add({ targets: sp, scaleX: -sx, duration: 140, yoyo: true, repeat: 1, ease: 'Sine.easeInOut', delay: 150, onComplete: () => sp.setScale(sx, sp.scaleY) });
    const top = y - sp.displayHeight - 40;
    for (let i = 0; i < stars; i++) {
      const star = this.add
        .text(sp.x, y - sp.displayHeight * 0.5, '\u2605', { fontFamily: 'Arial, sans-serif', fontSize: '46px', color: '#ffd23a', stroke: '#7a5200', strokeThickness: 5, resolution: RENDER_SCALE })
        .setOrigin(0.5)
        .setDepth(12)
        .setScale(0);
      this.tweens.add({
        targets: star,
        x: sp.x + (i - (stars - 1) / 2) * 58,
        y: top - (i === 1 ? 14 : 0),
        scale: 1,
        angle: { from: -40, to: 0 },
        delay: 420 + i * 260,
        duration: 340,
        ease: 'Back.easeOut',
        onStart: () => sfx.ding(),
      });
    }
  }

  private cheer(): void {
    music.stopMusic(0.3);
    sfx.cheer();
    this.petSound(3);
    this.confetti();
  }

  /**
   * Reached the ball: the pet grabs it on the run (or in the air and lands),
   * slows to a stop with it, and stands there. Then the end card comes up.
   */
  private startFinish(): void {
    this.state = 'finish';
    this.finishAt = this.time.now;
    this.braking = false;
    this.holdTimer?.remove();
    this.pauseBtn?.setVisible(false);
    this.scheduleTimer?.remove();
    this.distractionTimer?.remove();
    this.distraction = undefined;
    this.returning = false;
    this.pendingMove = undefined;
    this.alertText.setVisible(false);
    this.swipeArrow.setVisible(false);
    this.tweens.killTweensOf(this);
    this.speedFactor = 1;
    this.tweens.killTweensOf(this.petSprite);
    this.petSprite.setAlpha(1);
    this.stopSlide();
    this.clearNears();
    // the boss got there first (or grabs it now, if the pet somehow beat it there)
    if (this.thief && !this.stolen) this.thiefGrabs();
    if (this.stolen) {
      this.petSound(2);
      return;
    }
    // the ball comes off the trail and into the pet's mouth
    let ball = this.ball;
    if (!ball?.active) ball = this.ball = this.art(this.add.image(0, 0, this.ballKey()));
    if (ball.body) {
      this.decor.remove(ball);
      this.physics.world.disable(ball);
    }
    ball.setScale(ball.scaleX * 0.85);
    this.holdBall();
    this.toast('Got it!', '#1f6f2a');
    this.cheer();
  }

  /** Slowing down with the ball, then standing still: the run ends there. */
  private updateFinish(dt: number): void {
    this.brakeFactor = Math.max(0, this.brakeFactor - dt / FINISH_STOP_S);
    const dx = this.speed * dt;
    this.distancePx += dx;
    this.scrollWorld(dx);
    this.updatePetPosition();
    this.holdBall();
    this.updateThief(dt);
    this.updateHud();
    if (this.brakeFactor <= 0 && this.grounded && this.time.now - this.finishAt > FINISH_STOP_S * 1000 + 250) {
      this.endRun(this.stolen && this.thief ? `${this.thief.def.short} stole the ball!` : 'You caught the ball!', true);
    }
  }

  /** The caught ball sits in the pet's mouth, at the front of its head. */
  private holdBall(): void {
    const b = this.ball;
    if (!b?.active || this.stolen) return;
    // (the painted catch has the ball in its mouth already)
    b.setVisible(!(this.grounded && !this.level.ball && this.extra.catch));
    const sp = this.petSprite;
    const w = sp.displayWidth;
    const left = sp.x - w * sp.originX;
    b.setPosition(left + w * 0.92, sp.y - sp.displayHeight * (this.grounded ? 0.42 : 0.5)).setDepth(sp.depth + 0.1);
  }

  /** Moves everything on the trail along by dx (the scenery at its own pace). */
  private scrollWorld(dx: number): void {
    this.moveLedges(dx);
    this.moveDens(dx);
    // Scroll the background layers; farther layers move slower. A layer's
    // factor is its share of the trail's speed on screen; tilePosition counts
    // texture pixels, so it's divided by the tile scale.
    for (const l of this.layers) l.tile.tilePositionX += (dx * l.factor) / l.tile.tileScaleX;
    // Keep moving things in step with the current speed
    for (const g of [this.obstacles, this.treats, this.decor]) {
      g.children.each((c) => {
        const r = c as Img;
        // (a boss's rolling and flying things come at the pet faster than the trail)
        (r.body as Body).setVelocityX(-this.speed - ((r.getData('vx') as number | undefined) ?? 0));
        if (r.x < -140) r.destroy();
        return true;
      });
    }
  }

  // ---------- Main loop ----------

  update(_time: number, deltaMs: number): void {
    if (this.tut?.want && this.state === 'playing') {
      this.animateTutorial();
      return;
    }
    this.keepOnGround();
    if (this.sliding) this.reachTreatsWhileSliding();
    this.alertText.setPosition(this.pet.x, this.pet.y - 62);
    this.swipeArrow.setPosition(this.pet.x + 46, this.pet.y - 66);
    if (!this.horizon) this.updatePetSprite();
    this.syncMarks();
    this.followPet();
    this.drawGround();
    if (this.state === 'finish' && !this.paused) {
      this.updateFinish(deltaMs / 1000);
      return;
    }
    if (this.state !== 'playing' || this.paused) return;
    this.updateGhost(deltaMs);
    if (this.skyDue && this.petBody.bottom < -30) {
      this.goSky();
      return;
    }
    const dt = deltaMs / 1000;
    if (!this.horizon && !this.rocket) this.steerJump(dt);

    // A hold only stops the pet for so long: then it runs on, even with the finger still down
    if (this.braking && this.time.now - this.brakeAt > BRAKE.maxHoldS * 1000) {
      this.braking = false;
      this.brakeSpent = true;
      this.toast('Off we go!', this.darkSky ? '#fff8e8' : '#1d2b1f');
    }
    // The brakes: down to a stop quickly, back up to speed a little slower
    const wantStop = this.braking && !this.chasing;
    // Stopped a little short of a neighbor with a treat: walk up to them
    // (the same for a sniff spot)
    const g = this.greet;
    const sn = this.sniff;
    const short = (g && !g.done && g.person.x - this.pet.x > GREET.reach * 0.4) || (sn && !sn.done && sn.img.x - this.pet.x > SNIFF_REACH * 0.4);
    const creep = wantStop && short ? GREET.creepSpeed / Math.max(1, this.baseSpeed * this.speedFactor) : 0;
    const snap = wantStop && sn && !sn.done && this.inSniffZone(sn.img.x) ? SNIFF_SNAP : 1;
    this.brakeFactor = wantStop ? Math.max(creep, this.brakeFactor - (dt * snap) / BRAKE.stopS) : Math.min(1, this.brakeFactor + dt / BRAKE.goS);

    const sp = this.level.speed;
    if (!this.braking && !this.boss) this.baseSpeed = Math.min(sp.max, this.baseSpeed + sp.gainPerSecond * dt);
    const dx = this.speed * dt;
    this.distancePx += dx;
    this.updateGreet(dx);
    this.updateSniff(dx);
    this.updatePowers(deltaMs, dt);
    this.updateSecrets();
    this.updateDig(dx);
    this.updateWater(dt);
    this.updateHorizon(dt);
    this.updateBoss(deltaMs);
    this.updateIce(deltaMs);
    this.updateReef();
    this.updateRocket(dt);
    if (this.tut) this.checkTutorial();
    this.scrollWorld(dx);
    this.updateBoosts();
    this.updateRide(dx);
    this.updateNear(dx, deltaMs);
    this.updateClears();
    this.updateWarnings();
    this.updateMissedTreats();

    const remainingPx = this.goalPx() - this.distancePx;
    if (remainingPx <= 0) {
      this.startFinish();
      return;
    }
    if (!this.ballSpawned && remainingPx <= GAME_WIDTH - PET.homeX) this.spawnBall(remainingPx);
    this.updateThief(dt);

    // No new obstacles in the final stretch, so the finish stays clear
    this.nextSpawnIn -= dx;
    if (this.nextSpawnIn <= 0 && !this.boss && remainingPx > this.finishClearPx() && this.distraction?.kind !== 'chase') this.spawnNext();

    if (this.sliding) {
      this.slideLeftPx -= dx;
      // (never up into a banner or branch still overhead: the slide lasts until the pet is out from under it)
      if (this.slideLeftPx <= 0 && !this.underSomething()) this.stopSlide();
    }

    this.updatePetPosition();

    // Falling off the bottom should never happen, but just in case
    if (this.pet.y > GAME_HEIGHT + 100) this.endRun('Oops!');

    this.updateHud(false);
  }

  // ---------- Ground and hills ----------

  /** Screen y of the top of the ground at a screen x. */
  private groundAt(screenX: number): number {
    const wx = this.distancePx + screenX;
    let g = groundYAt(this.level, wx);
    // The hills flatten out under a climbing section, so its steps are always the same height
    for (const f of this.flats) {
      if (wx <= f.from || wx >= f.to) continue;
      const t = Math.min(1, (wx - f.from) / CLIMB.flatRamp, (f.to - wx) / CLIMB.flatRamp);
      g += ((f.y ?? GROUND_Y) - g) * t * t * (3 - 2 * t);
      break;
    }
    // In the water the pet's feet are below the surface: the bank slopes down into it
    for (const w of this.waters) {
      if (wx <= w.from || wx >= w.to) continue;
      const t = Math.min(1, (wx - w.from) / SWIM.bankPx, (w.to - wx) / SWIM.bankPx);
      g += SWIM.sink * t * t * (3 - 2 * t);
      break;
    }
    return g;
  }

  /**
   * Stands the pet on the ground. The ground isn't a physics body (it rolls
   * up and down on the hilly levels), so this does the landing by hand:
   * after each physics step, a pet at or below the ground is put back on
   * top of it. While running downhill it sticks to the slope instead of
   * floating off it.
   */
  private keepOnGround(): void {
    const b = this.petBody;
    let gy = this.groundAt(this.pet.x);
    // A ledge holds the pet up when it comes down onto it from above (it can
    // jump up through one from below)
    let ledge: Ledge | undefined;
    if (b.velocity.y >= 0) {
      const half = this.petW * 0.3;
      for (const l of this.ledges) {
        if (this.pet.x + half < l.img.x || this.pet.x - half > l.img.x + l.w) continue;
        const tol = this.onLedge === l ? 6 : 0;
        if (this.prevBottom <= l.top + 4 + tol && l.top < gy) {
          gy = l.top;
          ledge = l;
        }
      }
    }
    // Stick to the hill when running downhill (not when running off a ledge)
    const stick = this.grounded && b.velocity.y >= 0 && !ledge && !this.onLedge ? 12 : 0;
    this.onLedge = undefined;
    if (b.bottom >= gy - stick) {
      const landed = !this.grounded;
      this.onLedge = ledge;
      b.y = gy - b.height;
      if (b.velocity.y > 0) b.velocity.y = 0;
      this.grounded = true;
      this.lastGroundedAt = this.clock();
      // A jump pressed just before touching down happens now
      if (landed && this.state === 'playing' && !this.chasing && this.clock() - this.jumpQueuedAt < JUMP_BUFFER_MS) {
        this.jumpQueuedAt = -1000;
        this.jump();
      }
    } else {
      this.grounded = false;
    }
    // In a tunnel the pet bumps its head on the ceiling instead of jumping higher
    if (this.tunnel && b.y < this.tunnel.ceiling) {
      b.y = this.tunnel.ceiling;
      if (b.velocity.y < 0) b.velocity.y = 0;
    }
    this.prevBottom = b.bottom;
  }

  private drawGround(): void {
    // snapped to whole screen pixels
    const off = Math.round(this.distancePx * RENDER_SCALE) / RENDER_SCALE;
    const first = Math.floor(off / GROUND_COL);
    const shift = off - first * GROUND_COL;
    const cols = GROUND_TILE / GROUND_COL;
    this.groundBobs.forEach((bob, i) => {
      const x = i * GROUND_COL - shift;
      bob.x = x;
      bob.y = Math.round((this.groundAt(x + GROUND_COL / 2) - GROUND_TOP) * RENDER_SCALE) / RENDER_SCALE;
      bob.setFrame((first + i) % cols);
    });
  }

  private updatePetPosition(): void {
    if (this.chasing) {
      this.petBody.setVelocityX(-DISTRACTION.chaseDriftSpeed);
      if (this.pet.x <= DISTRACTION.loseX) this.chaseLost();
    } else if (this.rocket) {
      // (steering the rocket pack: see steerRocket)
      this.petBody.setVelocityX(this.rocketVx);
    } else if (this.returning) {
      // back to its place: from behind after a chase, or from in front after flying ahead with the rocket pack
      const d = PET.homeX - this.pet.x;
      if (Math.abs(d) > 4) {
        this.petBody.setVelocityX(Math.sign(d) * 260);
      } else {
        this.petBody.setVelocityX(0);
        this.pet.x = PET.homeX;
        this.returning = false;
      }
    } else if (Math.abs(this.pet.x - PET.homeX) > 4) {
      // (anything that left it out of place, such as a rocket pack that came off, walks it back)
      this.returning = true;
      this.petBody.setVelocityX(0);
    } else {
      this.petBody.setVelocityX(0);
    }
  }

  /** Keeps the pet sprite on its physics box and picks the right pose. */
  private updatePetSprite(): void {
    const sp = this.petSprite;
    sp.setPosition(this.pet.x, this.pet.y + this.pet.height / 2);
    // Shadow on the ground, smaller the higher the pet is
    const gy = this.onLedge?.top ?? this.shadowFloor();
    const air = Math.max(0, gy - (this.pet.y + this.pet.height / 2));
    const s = SIZE_SCALE[this.choice.size] * Math.max(0.35, 1 - air / 220);
    this.petShadow.setPosition(this.pet.x, gy + 2).setScale(s, s).setAlpha(Math.max(0.3, 1 - air / 260));
    if (this.state !== 'playing' && this.state !== 'finish') return;
    const d = this.distraction;
    sp.setFlipX(d?.kind === 'chase' && d.active); // turned around, after the critter
    const onGround = this.grounded;
    // Lean with the slope of the hill when running on it
    const slope = (this.groundAt(this.pet.x + 12) - this.groundAt(this.pet.x - 12)) / 24;
    const lean = onGround && !this.onLedge ? Phaser.Math.RadToDeg(Math.atan(slope)) * (sp.flipX ? -1 : 1) : 0;
    sp.setAngle(d?.kind === 'gawk' && d.active ? -12 : lean); // looking up at the bird or den
    // bobbing along in the water, or under it on a dive
    if (this.swimming && onGround && !this.onLedge) {
      const painted = this.sliding ? this.extra.dive : this.extra.swim;
      // (the painted swim and dive pictures have their water line on the surface, at every size)
      if (painted) sp.y = SURFACE_Y + SWIM_ART_LINE * sp.scaleY + (this.sliding ? 0 : Math.sin(this.time.now / 170) * 1.2);
      else sp.y += this.sliding ? SWIM.diveSink : Math.sin(this.time.now / 170) * 1.6;
    }
    if (onGround && !this.wasOnGround) {
      if (this.level.ice && !this.swimming && !this.onLedge && this.state === 'playing') this.skid();
      this.dust(5); // landing puff (drops, in the water)
      if (this.swimming) this.splashBurst();
    }
    this.wasOnGround = onGround;
    // (at the finish, it stands once it has almost stopped)
    const stopped = !this.chasing && !this.returning && (this.speed < BRAKE.standSpeed || (this.state === 'finish' && this.brakeFactor < 0.2) || (this.ride?.state === 'riding' && !!this.onLedge && this.onLedge === this.ride.ledge));
    if (onGround && !this.distraction && !stopped) {
      this.dustTimer += this.game.loop.delta;
      if (this.dustTimer > 260) {
        this.dustTimer = 0;
        this.dust(1);
      }
    }
    const look = this.look;
    const extra = this.extra;
    // the painted catch: trotting with the ball, then braking to a proud stand
    // (its ball is the tennis ball, so not on the Moon)
    const catchArt = this.state === 'finish' && !this.level.ball && !this.stolen ? extra.catch : undefined;
    if (this.sliding || !onGround) this.standing = false;
    if (this.sliding) {
      sp.anims.stop();
      sp.setTexture(this.swimming && extra.dive ? extra.dive : look.slide);
    } else if (!onGround) {
      sp.anims.stop();
      sp.setTexture(look.jump);
    } else if (catchArt) {
      this.playPose(this.brakeFactor > 0.2 ? `${catchArt}-trot` : `${catchArt}-stop`);
    } else if (this.swimming && extra.swim && !this.onLedge) {
      this.playPose(extra.swim);
    } else if (stopped && extra.ready) {
      // standing still, wagging
      this.playPose(extra.ready);
    } else if (stopped) {
      // Standing still: hold the run's most standing-like frame
      if (!this.standing) {
        this.standing = true;
        sp.play(look.anim);
        sp.anims.pause(sp.anims.currentAnim?.frames[look.stand ?? 0]);
      }
    } else {
      if (this.standing) {
        this.standing = false;
        sp.anims.resume();
      }
      this.playPose(look.anim, this.speed / this.level.speed.start);
    }
  }

  /** Plays a pose's animation unless it's already on (a finished one-off, like the catch's stop, stays on its last frame). */
  private playPose(key: string, timeScale = 1): void {
    const sp = this.petSprite;
    const a = sp.anims;
    const cur = a.currentAnim;
    if (cur?.key !== key || (!a.isPlaying && !a.isPaused && sp.texture.key !== cur.frames[0].textureKey)) sp.play(key);
    else if (a.isPaused) a.resume();
    a.timeScale = timeScale;
  }

  /** Where the pet's shadow falls: the highest ledge under it, or the ground. */
  private shadowFloor(): number {
    let y = this.groundAt(this.pet.x);
    const bottom = this.pet.y + this.pet.height / 2;
    for (const l of this.ledges) {
      if (this.pet.x >= l.img.x && this.pet.x <= l.img.x + l.w && l.top >= bottom - 2 && l.top < y) y = l.top;
    }
    return y;
  }

  // ---------- Obstacles, treats and the ball ----------

  private pickObstacle(): ObstacleKind {
    const queued = this.obstacleQueue.shift();
    if (queued) return queued;
    const entries = Object.entries(this.level.obstacles) as [ObstacleKind, number][];
    let roll = Math.random() * entries.reduce((s, [, w]) => s + w, 0);
    for (const [k, w] of entries) {
      roll -= w;
      if (roll <= 0) return k;
    }
    return entries[0][0];
  }

  private spawnNext(): void {
    const x = GAME_WIDTH + 60;
    this.flats = this.flats.filter((f) => f.to > this.distancePx - 200);
    const remainingPx = this.level.goalMeters * SCORE.pixelsPerMeter - this.distancePx;
    if (this.tunnel) {
      // Burrow Run: the tunnel turns into the screen now and then, in the dark (not in or near a deep cave)
      const hz0 = this.level.horizon;
      if (this.horizon || this.horizonAt < Infinity) {
        this.nextSpawnIn = 200;
        return;
      }
      if (hz0 && this.distancePx >= this.nextHorizonAt && !this.deep && !this.deepSpot && remainingPx > hz0.lengthM * SCORE.pixelsPerMeter + this.finishClearPx() + 3200) {
        this.turnToHorizon();
        return;
      }
      this.spawnInTunnel(x);
      return;
    }
    // On a ride: treats up where the pet is (and nothing on the ground under it)
    if (this.ride && this.ride.state !== 'parked') {
      if (this.ride.state === 'riding') this.spawnOnRide(x);
      else this.nextSpawnIn = 200;
      return;
    }
    // A run into the screen: a clear stretch while the trail turns, then nothing side-on until it's over
    if (this.horizon || this.horizonAt < Infinity) {
      this.nextSpawnIn = 200;
      return;
    }
    const hz = this.level.horizon;
    // (Burrow Run's dark run is in the tunnel: see above)
    // (a run that would run into the finish is cut to fit, down to HORIZON_MIN of its length; shorter than that, the trail stays side-on)
    const hzRoom = remainingPx - 2600 - GAME_WIDTH * 0.7;
    if (hz && !this.level.dig?.burrow && this.distancePx >= this.nextHorizonAt && hzRoom >= hz.lengthM * SCORE.pixelsPerMeter * HORIZON_MIN) {
      this.horizonLenPx = Math.min(hz.lengthM * SCORE.pixelsPerMeter, hzRoom);
      this.turnToHorizon();
      return;
    }
    // Swimming: things in the water, a clear bank at each end, and new stretches of water
    const wx = this.distancePx + x;
    const water = this.waters.find((w) => wx > w.from - 260 && wx < w.to + 220);
    if (water) {
      if (wx > water.from + SWIM.bankPx + 60 && wx < water.to - SWIM.bankPx - 260) this.spawnInWater(x);
      else this.nextSpawnIn = 120;
      return;
    }
    const sw = this.level.swim;
    if (sw && this.distancePx >= this.nextSwimAt && remainingPx > SWIM.clearEndPx + sw.lengthM[0] * SCORE.pixelsPerMeter) {
      this.spawnWater(x, Math.min(Phaser.Math.Between(sw.lengthM[0], sw.lengthM[1]) * SCORE.pixelsPerMeter, remainingPx - SWIM.clearEndPx));
      return;
    }
    // Rocket pack: floating rocks and treat trails while flying, and a new pack on the trail when one's due
    if (this.rocket) {
      this.spawnInSky(x);
      return;
    }
    const rk = this.level.rocket;
    if (rk && !this.rocketPickup && this.distancePx >= this.nextRocketAt && remainingPx > rk.lengthM * SCORE.pixelsPerMeter + 3200 && !this.tut) {
      this.spawnRocketPack(x + 120);
      return;
    }
    // (climbs and tunnels stretch with the run's speed, so the room they need at the end does too)
    const k = Math.max(1, this.baseSpeed / 300);
    const lead = x + 900 * k - (PET.homeX + this.petW / 2);
    const burrow = this.level.dig?.burrow;
    if (this.distancePx >= this.nextDigAt && (burrow ? remainingPx > 2400 : remainingPx > Math.max(CLIMB.clearEndPx + TUNNEL.lengthPx, lead + TUNNEL.lengthPx * k + FINISH_CLEAR_PX))) {
      this.spawnDigSpot(x);
      return;
    }
    const steps = this.level.climb?.tall ? CLIMB_TALL : CLIMB.steps;
    const climbSpan = (steps[steps.length - 1].dx + steps[steps.length - 1].w) * k;
    if (this.distancePx >= this.nextClimbAt && remainingPx > Math.max(CLIMB.clearEndPx, x - (PET.homeX + this.petW / 2) + climbSpan + CLIMB.flatRamp + FINISH_CLEAR_PX)) {
      // A climbing section instead of the next obstacle
      const span = this.spawnClimb(x);
      const c = this.level.climb!;
      this.nextClimbAt = this.distancePx + Phaser.Math.Between(c.everyM[0], c.everyM[1]) * SCORE.pixelsPerMeter;
      this.nextSpawnIn = span + SPAWN.minGap * (this.baseSpeed / this.level.speed.start);
      return;
    }
    // Never where a jump over the last one comes down: room to land, and a moment to react
    const g = this.level.gravity;
    const air = (2 * -PET.jumpVelocity * (g ? 1.2 * Math.sqrt(g) : 1)) / this.physics.world.gravity.y;
    const wait = this.lastObstacleEnd + this.baseSpeed * (air + LAND_REACT_S) - (wx - 50);
    if (wait > 0 && !this.tut) {
      this.nextSpawnIn = wait;
      return;
    }
    // A sniff spot: a clear stretch of trail with it in the middle, to stop on
    const sniffNext = this.sniffPlan[0];
    if (sniffNext && this.distancePx >= sniffNext.at && !this.tut && !this.greet && !this.sniff && !this.distraction) {
      this.sniffPlan.shift();
      this.spawnSniff(x + 160, sniffNext.prize);
      this.nextSpawnIn = 900 * (this.baseSpeed / this.level.speed.start);
      return;
    }
    // A ride waiting on the trail
    if (this.distancePx >= this.nextRideAt && !this.tut && !this.greet && !this.sniff && !this.distraction && !this.ride && remainingPx > (RIDE.lengthM + 40) * SCORE.pixelsPerMeter + this.finishClearPx()) {
      this.spawnRide(x);
      return;
    }
    // A springboard or a speed strip, now and then
    if (this.distancePx >= this.nextBoostAt && !this.tut && !this.greet && !this.sniff && !this.distraction && this.power?.kind !== 'zoomies') {
      this.spawnBoost(x);
      return;
    }
    const kind = this.pickObstacle();
    const d = OBSTACLES[kind].decor;
    if (d && 'tree' in d) {
      // A tree: placed a little farther out, with the ground made level under its roots
      const tx = x + TREE_LEAD;
      const level = groundYAt(this.level, this.distancePx + tx + 100);
      this.flats.push({ from: this.distancePx + tx + TREE_FLAT[0] - CLIMB.flatRamp, to: this.distancePx + tx + TREE_FLAT[1] + CLIMB.flatRamp, y: level });
      this.placeObstacle(tx, kind);
    } else {
      this.placeObstacle(x, kind);
    }
    if (this.powerDue()) this.spawnPowerAfter(x, kind);
    else if (Math.random() < SPAWN.treatChance || this.lettersDue.length) this.spawnTreats(x, kind);

    // Gaps grow with speed so the game stays fair as it speeds up
    // (and on the Moon, where a jump takes longer to come down)
    const scale = (this.baseSpeed / this.level.speed.start) / Math.sqrt(this.level.gravity ?? 1);
    this.nextSpawnIn = Phaser.Math.Between(SPAWN.minGap, SPAWN.maxGap) * scale;
    // A tree went in farther out, so the gap after it starts from there
    if (d && 'tree' in d) this.nextSpawnIn += TREE_LEAD;
    // The tutorial's last stop (calling the pet back) gets a clear stretch of trail
    if (this.tut && !this.obstacleQueue.length) this.nextSpawnIn = 1800;
  }

  /** One obstacle on the trail at x, with its tree, poles or shadow. */
  private placeObstacle(x: number, kind: ObstacleKind): void {
    const gy = this.groundAt(x);
    const o = OBSTACLES[kind];
    const d = o.decor;
    // Things to slide under hang lower over a smaller pet, so it still has to duck
    const drop = o.slide ? this.overheadDrop() : 0;
    const lift = o.lift - drop;
    if (d && 'tree' in d) {
      // A tree beside the trail with its low limb reaching over the path
      const [ox, oy] = TREE_ORIGIN[d.tree] ?? [0.29, 0.65];
      if (this.textures.exists(d.tree)) {
        const tree = this.art(this.add.image(x, gy - lift, d.tree).setOrigin(ox, oy).setDepth(0.95));
        // (lowered, its trunk is cut off at the ground)
        if (drop > 0) tree.setCrop(0, 0, tree.width, tree.height - drop / tree.scaleY);
        this.addDecor(tree);
      }
    } else if (d) {
      // An awning, a stone arch, a clothesline or a banner held up on poles
      for (const dx of d.poles) {
        const pole = this.add.image(x + dx, gy, d.pole ?? 'umbrella-pole').setOrigin(0.5, 1).setDisplaySize(d.width, d.height - drop).setDepth(0.95);
        if (d.tint !== 0xffffff) pole.setTint(d.tint);
        this.addDecor(pole);
      }
    }
    if (!o.slide && !o.flat && !o.ground) {
      // a soft shadow where it sits on the ground
      const w = artBox(this, kind).w / resOf(this, kind);
      this.addDecor(this.add.image(x, gy, 'shadow').setDisplaySize(w * 1.15, 9).setDepth(0.97));
    }
    const placed = this.addObstacle(x, gy - lift, kind);
    // a jack-o'-lantern glows over the dark; the print press stamps up and down
    if (kind === 'jack-o' && this.nightLight) this.addDecor(this.art(this.add.image(x, gy - lift, 'lantern-glow')).setDepth(3.55));
    if (kind === 'press') this.tweens.add({ targets: placed, y: placed.y - 14, duration: 260, yoyo: true, repeat: -1, repeatDelay: 380, ease: 'Quad.easeOut' });
    this.lastObstacleEnd = Math.max(this.lastObstacleEnd, this.distancePx + x + artBox(this, kind).w / resOf(this, kind) / 2);
    if (o.slide) this.hint(`slide-${kind}`, this.say('Swipe down to slide under, or jump over!', 'Press \u2193 to slide under, or jump over!'));
    else this.hint(`jump-${kind}`, kind === 'puddle' ? this.say('Tap to jump the puddle!', 'Press Space to jump the puddle!') : kind === 'creek' ? 'Jump the creek!' : kind === 'pond' ? 'Jump the pond!' : this.say('Tap to jump!', 'Press Space to jump!'));
  }

  /** How much lower overhead things hang for a pet shorter than the usual (a small one). */
  private overheadDrop(): number {
    return Math.max(0, (PET.height - this.petH) * 0.8);
  }

  private addDecor(img: Img): void {
    this.decor.add(img);
    (img.body as Body).setVelocityX(-this.speed);
  }

  /** `slide` says how to beat a picture that isn't a trail obstacle (things in the water, roots). */
  private addObstacle(x: number, y: number, key: string, slide?: boolean): Img {
    const r = this.art(this.add.image(x, y, key).setDepth(1));
    this.obstacles.add(r);
    const k: ObstacleDef | undefined = (OBSTACLES as Record<string, ObstacleDef | undefined>)[key] ?? (slide !== undefined ? { lift: 0, slide } : undefined);
    // a full jump clears things to slide under (see hits)
    r.setData('over', !!k?.slide);
    const spin: Phaser.GameObjects.Image[] = [r];
    if (k?.flat) {
      // lies flat, so it tilts with the hill under it
      r.setRotation(Math.atan2(this.groundAt(x + 30) - this.groundAt(x - 30), 60));
    } else {
    }
    if (key === 'tumbleweed') this.tweens.add({ targets: spin, angle: -360, duration: 900, repeat: -1 });
    const body = r.body as Body;
    body.setAllowGravity(false);
    body.setImmovable(true);
    body.setVelocityX(-this.speed);
    // Forgiving hit areas: a little smaller than the picture, so brushing a
    // leaf tip or a fence-post corner doesn't count as a bump. Things to
    // jump over lose some height from the top; things to slide under keep
    // their bottom edge where it is, so a standing pet still hits them.
    // Measured from the painted part of the picture: a painted prop can sit in
    // clear space.
    // (Sizes here are in the texture's own pixels: the body scales with the image.)
    const box = artBox(this, key);
    const share = k?.hit ?? HITBOX;
    const w = box.w * share.width;
    const x0 = box.x + (box.w - w) / 2;
    if (k?.flat) {
      // a thin band just above the ground line, whatever size the picture is
      const res = resOf(this, key);
      body.setSize(w, FLAT_HIT_H * res, false);
      body.setOffset(x0, r.height / 2 + (k.lift - FLAT_HIT_H) * res);
    } else if (k?.slide) {
      body.setSize(w, box.h, false);
      body.setOffset(x0, box.y);
    } else {
      const h = box.h * share.height;
      body.setSize(w, h, false);
      body.setOffset(x0, box.y + box.h - h);
    }
    return r;
  }

  /**
   * Four treats: a low line to run through, or a high arc to jump for. The
   * arc follows the path of a full jump at today's speed, through the middle
   * of the pet, so a full jump started anywhere in a window of about a fifth
   * of a second catches all four (not only one exact moment). The arc is
   * far enough past the obstacle at `x` to land from jumping it and jump again.
   */
  private spawnTreats(x: number, kind: ObstacleKind): void {
    if (this.level.gravity) {
      this.spawnFloatTreats(x, kind);
      return;
    }
    const g = this.physics.world.gravity.y;
    // An arc right over something to jump: a well-timed jump over it gets them all
    if (!OBSTACLES[kind].slide && Math.random() < 0.35) {
      this.spawnOverTreats(x);
      return;
    }
    const high = Math.random() < 0.5;
    const lift = this.level.gravity ? 1.2 * Math.sqrt(this.level.gravity) : 1;
    const v = -PET.jumpVelocity * lift;
    const top = (v * v) / (2 * g);
    const speed = Math.max(150, this.speed);
    const mid = x + speed * ((2 * v) / g) + 60;
    const gyMid = this.groundAt(mid);
    const made: Img[] = [];
    for (let i = 0; i < 4; i++) {
      const tx = high ? mid + (i - 1.5) * 45 : x + 220 + i * 45;
      let y: number;
      if (high) {
        const dt = (tx - mid) / speed;
        y = gyMid - (top - (g * dt * dt) / 2) - this.petH * 0.45;
      } else {
        y = this.groundAt(tx) - 30;
      }
      made.push(this.addTreat(tx, y));
    }
    // a letter that's due rides along: at the top of the arc, or at the end of the line
    this.letterInto(made[high ? 2 : 3]);
    // (and the next obstacle waits until after that jump comes down)
    if (high) this.lastObstacleEnd = Math.max(this.lastObstacleEnd, this.distancePx + mid - (speed * v) / g);
    if (high) this.hint('high-treats', this.say('Jump for the high treats!', 'Hold Space to jump higher for the high treats!'));
  }

  /** Five treats in an arc over the obstacle at x, along a full jump over its middle. */
  private spawnOverTreats(x: number): void {
    const g = this.physics.world.gravity.y;
    const v = -PET.jumpVelocity;
    const top = (v * v) / (2 * g);
    const speed = Math.max(150, this.speed);
    const gy = this.groundAt(x);
    const made: Img[] = [];
    for (let i = 0; i < 5; i++) {
      const tx = x + (i - 2) * 48;
      const dt = (tx - x) / speed;
      made.push(this.addTreat(tx, gy - (top - (g * dt * dt) / 2) - this.petH * 0.45));
    }
    this.letterInto(made[2]);
    this.hint('over-treats', 'Jump right over it to get the treats!');
  }

  /**
   * The jump over an obstacle at x, at today's speed: how long it's in the
   * air (s), how far it carries (px), and how far past x a jump that went up
   * a little late comes down, plus a moment to get going again.
   */
  private jumpOver(x: number): { air: number; carry: number; landX: number } {
    const g = this.physics.world.gravity.y;
    const lift = this.level.gravity ? 1.2 * Math.sqrt(this.level.gravity) : 1;
    const air = (2 * -PET.jumpVelocity * lift) / g;
    const carry = Math.max(150, this.speed) * air;
    return { air, carry, landX: x + carry * LAND_AFTER.share + LAND_AFTER.px };
  }

  /** Nothing new on the trail until the pet has had room to land after `endX` (px from the screen's left) and react. */
  private keepClearTo(endX: number): void {
    const { air } = this.jumpOver(endX);
    this.lastObstacleEnd = Math.max(this.lastObstacleEnd, this.distancePx + endX + Math.max(150, this.speed) * air * 0.6 - this.baseSpeed * (air + LAND_REACT_S));
  }

  /**
   * A power bone after the obstacle at x. It used to sit on the ground 240 px
   * past it, where the pet was still in the air from jumping it (on the Moon
   * always, and on fast levels too: Don, 8 Dec). Now it's either up along the
   * jump over the obstacle, or on the ground past where that jump comes down.
   */
  private spawnPowerAfter(x: number, kind: ObstacleKind): void {
    const { landX } = this.jumpOver(x);
    if (!OBSTACLES[kind].slide && Math.random() < AFTER_ROCK.powerUp) {
      const y = this.arcY(x, x + Phaser.Math.Between(-20, 20), 0.8);
      this.spawnPowerBone(x, y);
      return;
    }
    const bx = Math.max(x + 240, landX + 40);
    this.spawnPowerBone(bx, this.groundAt(bx) - 36);
    this.keepClearTo(bx + 30);
  }

  /** The height (y) at tx of a full jump that peaks over x, a share `top` of the way up, through the middle of the pet. */
  private arcY(x: number, tx: number, top: number): number {
    const g = this.physics.world.gravity.y;
    const v = -PET.jumpVelocity * (this.level.gravity ? 1.2 * Math.sqrt(this.level.gravity) : 1);
    const peak = ((v * v) / (2 * g)) * top;
    const dt = (tx - x) / Math.max(150, this.speed);
    return this.groundAt(x) - (peak - (g * dt * dt) / 2) - this.petH * 0.45;
  }

  /**
   * Treats on the Moon. A floaty jump carries the pet a long way, so treats
   * just past an obstacle fall where it's still in the air (Don, 8 Dec: "very
   * hard to land on"). They go where the pet can be, mixed up so a run isn't
   * the same arc every time (AFTER_ROCK):
   *   over   an arc along the jump over the obstacle (a little under the top,
   *          so a full jump and a short hop both get them)
   *   ground a low line on the ground past where the jump comes down
   *   high   a line at jump height past the landing: land, then jump again
   * or along the ground under something to slide under. The trail stays clear
   * until after the ones past the landing.
   */
  private spawnFloatTreats(x: number, kind: ObstacleKind): void {
    const made: Img[] = [];
    if (OBSTACLES[kind].slide) {
      for (let i = 0; i < 4; i++) {
        const tx = x + (i - 1.5) * 45;
        made.push(this.addTreat(tx, this.groundAt(tx) - 30));
      }
      this.letterInto(made[3]);
      return;
    }
    const roll = Math.random();
    const { landX } = this.jumpOver(x);
    if (roll < AFTER_ROCK.over) {
      for (let i = 0; i < 4; i++) {
        const tx = x + (i - 1.5) * 70;
        made.push(this.addTreat(tx, this.arcY(x, tx, 0.85)));
      }
      // a letter that's due rides along, near the top of the arc
      this.letterInto(made[2]);
      return;
    }
    if (roll < AFTER_ROCK.over + AFTER_ROCK.ground) {
      for (let i = 0; i < 4; i++) {
        const tx = landX + i * 48;
        made.push(this.addTreat(tx, this.groundAt(tx) - 30));
      }
      this.letterInto(made[3]);
      this.keepClearTo(landX + 3 * 48 + 30);
      return;
    }
    // high, past the landing: a jump from the flat gets them (centred on a jump taken at its first treat)
    const { carry } = this.jumpOver(landX);
    const mid = landX + 60 + carry * 0.5;
    for (let i = 0; i < 4; i++) {
      const tx = mid + (i - 1.5) * 60;
      made.push(this.addTreat(tx, this.arcY(mid, tx, 0.8)));
    }
    this.letterInto(made[2]);
    this.keepClearTo(mid + carry * 0.5);
    this.hint('high-treats', this.say('Jump for the high treats!', 'Hold Space to jump higher for the high treats!'));
  }

  /**
   * How far from the ball the last obstacle may be placed: far enough that it
   * (a tree sits farther out than the rest) and the treats after it are all
   * behind the pet, with a clear stretch, before the ball comes into reach.
   */
  private finishClearPx(): number {
    const g = this.physics.world.gravity.y;
    const lift = this.level.gravity ? 1.2 * Math.sqrt(this.level.gravity) : 1;
    const v = -PET.jumpVelocity * lift;
    const treatTail = Math.max(150, this.speed) * ((2 * v) / g) + 60 + 70;
    const farthest = GAME_WIDTH + 60 + TREE_LEAD - (PET.homeX + this.petW / 2);
    return farthest + Math.max(treatTail, 220 + 3 * 45) + FINISH_CLEAR_PX;
  }

  /** A treat counts as caught a little outside its picture, so a near miss still gets it. */
  private roomyTreat(t: Img): void {
    const b = t.body as Body;
    b.setSize(Math.max(t.width, TREAT_HIT / t.scaleX), Math.max(t.height, TREAT_HIT / t.scaleY), true);
  }

  /** What's thrown for the pet: the level's own ball (the Moon's), a ball of yarn for a cat, or the tennis ball. */
  private ballKey(): string {
    if (this.level.ball) return this.level.ball;
    return this.choice.species === 'cat' && this.textures.exists('toss-yarn') ? 'toss-yarn' : 'ball';
  }

  /** The thrown ball waits on the trail; reaching it finishes the level. */
  private spawnBall(remainingPx: number): void {
    this.ballSpawned = true;
    const x = PET.homeX + this.petW / 2 + remainingPx;
    this.ball = this.art(this.add.image(x, this.groundAt(x) - 14, this.ballKey()).setDepth(1));
    this.addDecor(this.ball);
    this.toast('There’s the ball!', '#1f6f2a');
  }

  private collectTreat(t: Img): void {
    if (!t.active) return;
    if (this.pickup(t)) return;
    this.treatPop(t.x, t.y);
    const golden = t.getData('golden') as number | boolean | undefined;
    if (golden) {
      // the golden treat at the top of a climb or the end of a tunnel
      const pts = typeof golden === 'number' ? golden : CLIMB.goldenBonus;
      this.bonus += pts;
      this.toast(`${this.tunnel ? 'Buried treasure!' : 'Top of the climb!'} +${pts}`, '#b8860b');
      sfx.ding();
    } else {
      this.gotTreat();
      // (caught well up off the ground: in mid-air)
      if (!this.rocket && this.petBody.bottom < this.shadowFloor() - 16) this.challengeEvent('air-treat');
    }
    t.destroy();
    sfx.crunch();
  }

  // ---------- Slide ----------

  private startSlide(): void {
    if (!this.sliding) {
      this.sliding = true;
      sfx.slide();
      // a dive: a splash going down and bubbles coming up
      if (this.swimming && this.grounded) {
        this.splash(10);
        this.splashBurst();
        if (!this.anims.exists('bubbles')) this.bubbles(7);
      }
      this.setPetHeight(Math.round(PET.slideHeight * SIZE_SCALE[this.choice.size]));
    }
    this.slideLeftPx = PET.slideDistance;
  }

  /**
   * Something to slide under is over the pet right now. A slide covers a set
   * stretch of trail (320 px), so on the fast late levels a slide started a
   * moment early ran out under a wide banner and the pet stood up into it:
   * the window to swipe was only about a sixth of a second (10 Dec playtest).
   */
  private underSomething(): boolean {
    const b = this.petBody;
    let under = false;
    this.obstacles.children.each((c) => {
      const o = c as Img;
      if (!o.active || !(o.getData('over') || o.getData('low'))) return true;
      const ob = o.body as Body;
      if (ob.right > b.left - 4 && ob.left < b.right + 4) under = true;
      return !under;
    });
    return under;
  }

  private stopSlide(): void {
    if (!this.sliding) return;
    this.sliding = false;
    this.setPetHeight(this.petH);
  }

  /**
   * A sliding pet's hit box is short so it fits under branches, which left the
   * low treat rows just above it (on a hill they missed by a pixel or two).
   * Treats are never harmful, so while sliding they're picked up anywhere in
   * the pet's standing height.
   */
  private reachTreatsWhileSliding(): void {
    const b = this.petBody;
    const top = b.bottom - Math.round(PET.height * SIZE_SCALE[this.choice.size]);
    for (const c of this.treats.getChildren()) {
      const t = c as Img;
      const tb = t.body as Body | null;
      if (!t.active || !tb) continue;
      if (tb.right < b.left || tb.left > b.right || tb.bottom < top || tb.top > b.bottom) continue;
      this.collectTreat(t);
    }
  }

  private setPetHeight(h: number): void {
    const bottom = this.petBody.bottom;
    this.pet.setSize(this.petW, h);
    this.petBody.setSize(this.petW, h);
    this.pet.y = bottom - h / 2;
    this.petBody.updateFromGameObject();
  }

  // ---------- Distractions ----------

  private scheduleDistraction(delayMs: number): void {
    this.scheduleTimer?.remove();
    // (the first levels space them out more: see EASY_START; quick retries stay quick)
    const ease = delayMs > DISTRACTION.retryMs ? (EASY_START.distractionGap[this.level.id - 1] ?? 1) : 1;
    this.scheduleTimer = this.time.delayedCall(delayMs * ease, () => {
      if (this.state !== 'playing') return;
      // (a chase needs the trail clear for longer: the pet runs back toward what's coming)
      const chase = Math.random() < DISTRACTION.chaseChance;
      // (in Burrow Run's tunnel, a mole pops up now and then instead)
      const moleOk = this.tunnel && this.level.dig?.burrow && !this.deep && !this.deepSpot;
      if (!this.distraction && (this.time.now < this.calmUntil || this.obstacleAhead(moleOk ? false : chase) || this.greet || this.sniff || this.power?.kind === 'zoomies' || this.ledges.length || this.braking || this.digSpot || (this.tunnel && !moleOk) || this.waters.length || this.horizon || this.horizonAt < Infinity || this.rocket || this.rocketPickup)) {
        // Wait until the pet has cleared what's coming, so a distraction
        // never lands right on top of a fence or branch.
        this.scheduleDistraction(DISTRACTION.retryMs);
        return;
      }
      if (!this.distraction) {
        const gawk = this.pickGawk();
        // A neighbor with a treat is a chance, not a problem: stop to get it
        if (this.tunnel) this.startMole();
        else if (gawk === 'person') this.startGreet();
        else if (chase) this.startChase();
        else this.startGawk(gawk);
      }
      this.scheduleDistraction(Phaser.Math.Between(DISTRACTION.minEveryMs, DISTRACTION.maxEveryMs));
    });
  }

  private pickGawk(): GawkKind {
    const cat = this.choice.species === 'cat';
    // Dogs stare into den holes; cats stare at butterflies. Neighbors have treats for both.
    const options = this.level.gawk.filter((g) => (cat ? g !== 'den' : g !== 'butterfly'));
    return Phaser.Utils.Array.GetRandom(options.length ? options : ['bird']);
  }

  private obstacleAhead(chase = false): boolean {
    // A chase: the warning, then the pet running back until it's lost, at the slowed speed
    const chaseS = DISTRACTION.chaseWarnMs / 1000 + (DISTRACTION.chaseSpeedFactor * (PET.homeX - DISTRACTION.loseX)) / DISTRACTION.chaseDriftSpeed;
    const reach = this.pet.x + this.speed * (chase ? chaseS : DISTRACTION.clearAheadMs / 1000) + (chase ? 200 : 0);
    let found = false;
    this.obstacles.children.each((c) => {
      const o = c as Img;
      if (o.x + o.displayWidth / 2 > this.pet.x - this.petW / 2 && o.x - o.displayWidth / 2 < reach) found = true;
      return true;
    });
    return found;
  }

  /** Something on the trail dashes past the pet the wrong way. */
  private startChase(): void {
    const cat = this.choice.species === 'cat';
    const c = CHASERS[cat ? this.level.catChaser : this.level.dogChaser];
    const sq = this.art(this.add.sprite(GAME_WIDTH + 30, 0, c.texture).setDepth(1));
    if (c.anim) sq.play(c.anim);
    // It runs along the ground (over the hills too) with little hops
    const hop = { h: 0 };
    const place = () => sq.setY(this.groundAt(sq.x) - c.lift - hop.h);
    place();
    // Fast enough that it has just dashed past the pet when the warning ends
    this.tweens.add({ targets: sq, x: -60, duration: 1300, onUpdate: place, onComplete: () => sq.destroy() });
    this.tweens.add({ targets: hop, h: c.hop, duration: 130, yoyo: true, repeat: 4, ease: 'Sine.easeOut' });
    if (['crab', 'frog', 'lizard'].includes(c.texture)) this.tweens.add({ targets: sq, angle: { from: -8, to: 8 }, duration: 90, yoyo: true, repeat: 7 });

    this.warn('chase', '!', DISTRACTION.chaseWarnMs, () => {
      this.setSpeedFactor(DISTRACTION.chaseSpeedFactor, 300);
      this.toast(`${c.label}! ${this.say('Swipe up!', 'Press \u2191!')}`, '#d6402b');
      this.petSound(2);
      this.hint('chase', this.say('Your pet turned around! Tap or swipe up to call it back.', 'Your pet turned around! Press \u2191 or Space to call it back.'));
    });
  }

  /** Something out of reach: a bird in the sky, a gull, a butterfly or a critter in a den hole. */
  private startGawk(what: GawkKind): void {
    const flyer = FLYERS[what];
    if (flyer) {
      const bird = this.art(this.add.sprite(GAME_WIDTH + 40, flyer.y, `${flyer.texture}-0`).setDepth(1), 1.3);
      bird.play(`${flyer.texture}-flap`);
      this.tweens.add({ targets: bird, x: -60, duration: flyer.ms, onComplete: () => bird.destroy() });
      this.tweens.add({ targets: bird, y: flyer.y - 30, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      if (what === 'pigeon' || what === 'duck') {
        // pigeons and ducks come in pairs
        const two = this.art(this.add.sprite(GAME_WIDTH + 100, flyer.y + 24, `${flyer.texture}-1`).setDepth(1), 1.1).play(`${flyer.texture}-flap`);
        this.tweens.add({ targets: two, x: 0, duration: flyer.ms, onComplete: () => two.destroy() });
      }
    } else if (what === 'person') {
      // A neighbor strolls by on the sidewalk and waves hello
      const gy = this.groundAt(GAME_WIDTH + 40);
      const p = this.art(this.add.sprite(GAME_WIDTH + 40, gy + 2, 'person-0').setOrigin(0.5, 1).setDepth(0.85), 1.25).play('person-wave');
      this.tweens.add({ targets: p, x: -60, duration: 5200, onComplete: () => p.destroy() });
    } else if (what === 'butterfly') {
      const b = this.art(this.add.sprite(GAME_WIDTH + 30, 300, 'butterfly-0').setDepth(1), 1.3);
      b.play('butterfly-flap');
      this.tweens.add({ targets: b, x: -60, duration: 5000, onComplete: () => b.destroy() });
      this.tweens.add({ targets: b, y: 250, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } else {
      // A den dug into the verge just behind the trail. It moves with the
      // ground, follows the hills and tilts with them. The mound is cut off at
      // the hole's front edge, so none of it hangs over the trail. The critter
      // pops up out of the hole, cut off at its lower edge, behind the lip.
      const x = GAME_WIDTH + 60;
      const d = paintDen(this, this.level.art, this.level.theme);
      const back = this.art(this.add.image(0, 0, d.back).setOrigin(0.5, 1), DEN_SCALE);
      const front = this.art(this.add.image(0, 0, d.lip).setOrigin(0.5, 1), DEN_SCALE);
      // cut the bottom of both pictures off at the hole's front edge (in texture pixels)
      const cutUp = d.holeUp - d.holeHalf;
      for (const img of [back, front]) img.setCrop(0, 0, img.width, img.height - (cutUp * img.height) / DEN_H_OF(img, DEN_SCALE));
      const holeY = -d.holeUp * DEN_SCALE;
      const holeBottom = holeY + d.holeHalf * DEN_SCALE;
      const critter = this.art(this.add.image((d.holeX - d.w / 2) * DEN_SCALE, holeY + 26, 'gopher'));
      const crop = () => {
        // how much of it is above the hole's lower edge, in game pixels, then in the texture's
        const h = Math.min(critter.displayHeight, holeBottom - (critter.y - critter.displayHeight / 2));
        critter.setVisible(h > 0.5);
        if (h > 0.5) critter.setCrop(0, 0, critter.width, h / critter.scaleY);
      };
      crop();
      const parts: Phaser.GameObjects.GameObject[] = [back, critter, front];
      // grass along the cut front edge, so the hole doesn't end on a hard line
      if (d.tufts) parts.push(this.art(this.add.image((d.holeX - d.w / 2) * DEN_SCALE, -cutUp * DEN_SCALE + 2, d.tufts).setOrigin(0.5, 1), DEN_SCALE));
      const den = this.add.container(x, 0, parts).setDepth(0.92);
      den.setData('cut', cutUp * DEN_SCALE);
      this.dens.push(den);
      this.placeDen(den);
      this.tweens.add({ targets: critter, y: holeY - 6, duration: 350, yoyo: true, hold: 500, repeat: -1, repeatDelay: 250, delay: 300, onUpdate: crop });
    }

    this.stare(flyer?.msg ?? { den: 'Something in that hole! Swipe up!', butterfly: 'Butterfly! Swipe up!', person: 'Someone waving! Swipe up!' }[what as string] ?? 'Look! Swipe up!');
  }

  /** The pet stops to stare at something out of reach, unless it's called back. */
  private stare(msg: string): void {
    this.warn('gawk', '?', DISTRACTION.gawkWarnMs, () => {
      this.setSpeedFactor(DISTRACTION.gawkSpeedFactor, 500);
      this.toast(this.say(msg, msg.replace('Swipe up!', 'Press \u2191!')), '#d6402b');
      this.petSound(1);
      // Eventually the pet loses interest by itself, but you lose the time
      this.distractionTimer = this.time.delayedCall(DISTRACTION.gawkMaxMs, () => this.clearDistraction());
    });
  }

  // ---------- First-run tutorial ----------

  /** Stops the game at the right moment for the next tutorial move. */
  private checkTutorial(): void {
    const t = this.tut!;
    if (t.step < TUTORIAL_OBSTACLES.length) {
      let near = false;
      this.obstacles.children.each((c) => {
        const o = c as Img;
        const d = o.x - o.displayWidth / 2 - this.pet.x;
        if (o.texture.key === TUTORIAL_OBSTACLES[t.step] && d > 0 && d < TUTORIAL_STOP_PX) near = true;
        return true;
      });
      if (near) this.tutorialHold(t.step === 0 ? 'tap' : 'down');
    } else if (!this.distraction && this.grounded && !this.sliding) {
      this.startChase();
      this.tutorialHold('up');
    }
  }

  /** Holds the game still and shows the hand and the move to make. */
  private tutorialHold(want: TutorialMove): void {
    const t = this.tut!;
    t.want = want;
    t.since = performance.now();
    this.physics.pause();
    this.tweens.pauseAll();
    this.time.paused = true;
    this.petSprite.anims.pause();
    const touch = this.sys.game.device.input.touch;
    const words = {
      tap: touch ? 'Tap anywhere to jump the fence!' : 'Press Space to jump the fence!',
      down: touch ? 'Swipe down to slide under the branch!' : 'Press \u2193 to slide under the branch!',
      up: touch ? 'Swipe up to call your pet back!' : 'Press \u2191 to call your pet back!',
    }[want];
    const ui = this.add.container(0, 0).setDepth(30);
    const font = { fontFamily: 'Arial, sans-serif', fontStyle: 'bold', resolution: RENDER_SCALE };
    const label = this.add
      .text(GAME_WIDTH / 2, 150, words, { ...font, fontSize: '28px', color: '#fff8e8', backgroundColor: 'rgba(22,32,42,0.78)', padding: { x: 16, y: 9 } })
      .setOrigin(0.5);
    ui.add(label);
    if (want !== 'tap') {
      // a ghost arrow showing the swipe
      const g = this.add.graphics();
      const x = 640;
      const [y0, y1] = want === 'down' ? [240, 380] : [380, 240];
      const dir = Math.sign(y1 - y0);
      g.lineStyle(14, 0xffffff, 0.35).lineBetween(x, y0, x, y1 - dir * 18);
      g.fillStyle(0xffffff, 0.45).fillTriangle(x, y1 + dir * 10, x - 24, y1 - dir * 22, x + 24, y1 - dir * 22);
      ui.add(g);
    }
    t.hand = this.add.text(640, 300, '\u{1F446}', { fontSize: '64px', resolution: RENDER_SCALE }).setOrigin(0.3, 0.1);
    ui.add(t.hand);
    t.ui = ui;
  }

  /** The hand taps or swipes over and over while the game waits. */
  private animateTutorial(): void {
    const t = this.tut!;
    const hand = t.hand;
    if (!hand) return;
    const ms = performance.now() - t.since;
    if (t.want === 'tap') {
      const k = (ms % 900) / 900;
      const press = k < 0.25 ? k / 0.25 : k < 0.45 ? 1 : Math.max(0, 1 - (k - 0.45) / 0.3);
      hand.setPosition(640, 300 + press * 14).setScale(1 - press * 0.12);
    } else {
      const k = (ms % 1100) / 1100;
      const [y0, y1] = t.want === 'down' ? [230, 370] : [370, 230];
      hand.setPosition(640, y0 + (y1 - y0) * Math.min(1, k / 0.7)).setAlpha(k < 0.85 ? 1 : 1 - (k - 0.85) / 0.15);
    }
  }

  /**
   * During the tutorial only the move it asks for works, and it lets the game
   * go on. Returns false when the move should be ignored.
   */
  private tutorialMove(move: TutorialMove): boolean {
    const t = this.tut;
    if (!t?.want) return true;
    if (t.want !== move) return false;
    t.ui?.destroy();
    t.ui = undefined;
    t.hand = undefined;
    t.want = undefined;
    this.physics.resume();
    this.tweens.resumeAll();
    this.time.paused = false;
    this.petSprite.anims.resume();
    t.step += 1;
    if (t.step > TUTORIAL_OBSTACLES.length) {
      // all done: from here on it's a normal run
      this.tut = undefined;
      setTutorialDone(true);
      track('tutorial_complete');
      this.time.delayedCall(900, () => this.toast('You\u2019re ready. Fetch that ball!', this.darkSky ? '#fff8e8' : '#1d2b1f'));
      this.scheduleDistraction(DISTRACTION.firstAfterMs);
    }
    return true;
  }

  // ---------- A neighbor with a treat ----------

  /** A neighbor stands by the trail holding out a treat. Hold to stop next to them and the pet gets it. */
  private startGreet(): void {
    const x = GAME_WIDTH + 50;
    const person = this.art(this.add.sprite(x, this.groundAt(x) + 2, 'person-0').setOrigin(0.5, 1).setDepth(0.85), 1.25).play('person-wave');
    const treat = this.art(this.add.image(x - 14, 0, this.choice.species === 'cat' ? 'fish' : 'bone').setDepth(1.1), 1.2);
    treat.setTint(0xffe08a);
    this.tweens.add({ targets: treat, scale: treat.scale * 1.18, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const touch = this.sys.game.device.input.touch;
    const label = this.add
      .text(x, 0, touch ? 'Hold to stop!' : 'Hold \u2190 to stop!', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#fff8e8',
        backgroundColor: 'rgba(31,111,42,0.85)',
        padding: { x: 7, y: 3 },
        resolution: RENDER_SCALE,
      })
      .setOrigin(0.5, 1)
      .setDepth(10);
    const zone = this.add.ellipse(x, 0, GREET.reach * 2, 16, 0xffe08a, 0.45).setStrokeStyle(2, 0xffffff, 0.8).setDepth(0.99);
    this.tweens.add({ targets: zone, alpha: 0.55, duration: 400, yoyo: true, repeat: -1 });
    this.greet = { person, treat, label, zone, done: false };
    this.placeGreet();
    sfx.chitter();
    this.hint('greet', touch ? 'A treat! Hold your finger down to stop by the neighbor' : 'A treat! Hold \u2190 to stop by the neighbor');
  }

  private placeGreet(): void {
    const g = this.greet;
    if (!g) return;
    const top = g.person.y - g.person.displayHeight;
    g.treat.setPosition(g.person.x - 16, top + 22);
    g.label.setPosition(g.person.x, top - 6).setVisible(!g.done);
    g.zone.setPosition(g.person.x, this.groundAt(g.person.x) + 4).setVisible(!g.done);
  }

  /** The neighbor stays put on the sidewalk (moves with the trail); stopping beside them earns the treat. */
  private updateGreet(dx: number): void {
    const g = this.greet;
    if (!g) return;
    g.person.x -= dx;
    g.person.y = this.groundAt(g.person.x) + 2;
    this.placeGreet();
    const near = Math.abs(g.person.x - this.pet.x) < GREET.reach;
    if (!g.done && near && this.speed < GREET.stopSpeed && this.grounded && !this.chasing) {
      g.done = true;
      this.tweens.killTweensOf(g.treat);
      // the treat hops from the neighbor's hand to the pet
      this.tweens.add({
        targets: g.treat,
        x: this.pet.x,
        y: this.pet.y - 10,
        duration: 320,
        ease: 'Quad.easeOut',
        onComplete: () => {
          this.treatPop(this.pet.x, this.pet.y - 20);
          g.treat.setVisible(false);
        },
      });
      this.bonus += GREET.bonus;
      this.treatCount += 1;
      this.treatsSpawned += 1;
      this.toast(`${this.choice.species === 'cat' ? 'Good kitty!' : 'Good pup!'} +${GREET.bonus}`, '#1f6f2a');
      sfx.ding();
      this.petSound(1);
    } else if (!g.done && g.person.x < this.pet.x - GREET.reach) {
      g.done = true;
      g.treat.setVisible(false);
      this.toast('Missed the treat!', this.darkSky ? '#fff8e8' : '#1d2b1f');
    }
    if (g.person.x < -60) {
      g.person.destroy();
      g.treat.destroy();
      g.label.destroy();
      g.zone.destroy();
      this.greet = undefined;
    }
  }

  // ---------- Climbing sections ----------

  /**
   * Stone ledges in steps up to a high ridge with treats (and a golden treat
   * at the far end) on top. The trail below keeps a couple of obstacles, so
   * the high road pays and the low road doesn't.
   */
  private spawnClimb(x0: number): number {
    const c = this.level.climb!;
    const k = Math.max(1, this.baseSpeed / 300); // faster runs need longer steps
    const steps = (c.tall ? CLIMB_TALL : CLIMB.steps).map((st) => ({ x: x0 + st.dx * k, w: st.w * k, h: st.h }));
    const end = steps[steps.length - 1];
    const span = end.x + end.w - x0;
    // Flat ground under the section (it's still off screen to the right)
    this.flats = this.flats.filter((f) => f.to > this.distancePx);
    this.flats.push({ from: this.distancePx + x0, to: this.distancePx + x0 + span + CLIMB.flatRamp });
    const base = GROUND_Y;
    const cat = this.choice.species === 'cat';
    steps.forEach((st, i) => {
      const top = base - st.h;
      const key = ledgeTexture(this, c.style, st.w);
      const img = this.art(this.add.image(st.x, top - 4, key).setOrigin(0, 0).setDepth(1.05));
      const w = img.displayWidth;
      const pillars = (w > 300 ? [0.25, 0.75] : [0.5]).map((f) => {
        const px = st.x + w * f;
        const pk = pillarTexture(this, c.style);
        const ph = this.groundAt(px) - (top + LEDGE_H - 8) + 6;
        // Elon's painted pillar tiles top to bottom, so it's shown at its height, not stretched
        if (pillarIsArt(this, c.style)) {
          return this.add.tileSprite(px, top + LEDGE_H - 8, 44, ph, pk).setOrigin(0.5, 0).setTileScale(artScale(this, pk)).setDepth(0.94);
        }
        const p = this.art(this.add.image(px, top + LEDGE_H - 8, pk).setOrigin(0.5, 0).setDepth(0.94));
        p.displayHeight = ph;
        return p;
      });
      this.ledges.push({ img, pillars, w, top });
      // Treats along the high steps, a golden one at the very end
      if (st.h >= CLIMB.treatsAbove) {
        const n = Math.max(2, Math.floor(w / 70));
        for (let j = 0; j < n; j++) {
          const golden = i === steps.length - 1 && j === n - 1;
          const t = this.art(this.add.image(st.x + 30 + j * ((w - 60) / Math.max(1, n - 1)), top - 30, cat ? 'fish' : 'bone').setDepth(1.1), golden ? 1.5 : 1);
          if (golden) {
            t.setTint(0xffd24a).setData('golden', true);
            this.tweens.add({ targets: t, angle: { from: -10, to: 10 }, duration: 400, yoyo: true, repeat: -1 });
          } else {
            this.treatsSpawned += 1;
          }
          this.treats.add(t);
          const body = t.body as Body;
          body.setAllowGravity(false);
          body.setVelocityX(-this.speed);
        }
      }
    });
    // The low road: obstacles to jump under the ridge
    const jumps = (Object.keys(this.level.obstacles) as ObstacleKind[]).filter((kd) => !OBSTACLES[kd].slide);
    for (const f of CLIMB.lowRoad) {
      if (jumps.length) this.placeObstacle(x0 + span * f, Phaser.Utils.Array.GetRandom(jumps));
    }
    this.hint('climb', 'Jump up the ledges for treats!');
    return span;
  }

  // ---------- Swimming ----------

  /** A stretch of water starting a little past x (screen px), `len` trail px long. */
  private spawnWater(x: number, len: number): void {
    const from = this.distancePx + x + 120;
    const to = from + len;
    // level ground under the water and its banks
    this.flats.push({ from: from - CLIMB.flatRamp, to: to + CLIMB.flatRamp });
    const top = SURFACE_Y - WATER_SURFACE;
    const inset = WATER_CAP_W * 1.1;
    // the painted blend cap fades over the strip; otherwise the plain cap gets a short fade here
    const blend = this.textures.exists('water-cap-blend');
    const cap = blend ? 'water-cap-blend' : this.softCap();
    const fade = blend ? CAP_BLEND_FADE : CAP_FADE;
    // (the strip runs a little under each shore piece, where it fades out)
    const span = len - inset * 2 + fade * 2;
    const strip = this.add
      .tileSprite(0, top, Math.min(span, GAME_WIDTH + STRIP_MARGIN * 2), GAME_HEIGHT - top, 'water')
      .setOrigin(0, 0)
      .setTileScale(artScale(this, 'water'))
      .setDepth(2.6);
    const ends = [0, 1].map((i) => this.art(this.add.image(0, top, cap).setOrigin(i ? 0 : 1, 0).setFlipX(i === 1).setDepth(2.6)));
    // stretch the ends down to the bottom of the screen
    ends.forEach((e) => e.setScale(e.scaleX, ((GAME_HEIGHT - top) / e.height) * 1.0001));
    // The lake behind the pet, so it swims out in the water instead of along
    // the shore. Drawn squashed (it's farther away), behind the pet and the
    // things floating in it; its shore pieces turned over, so the far bank
    // curves away from the camera.
    let back: Phaser.GameObjects.TileSprite;
    let backEnds: Img[];
    if (this.textures.exists('water-far') && this.textures.exists('water-far-cap')) {
      // the painted far water, out to a soft far shore (it fades into the bank at each end)
      const farTop = SURFACE_Y - FAR_WATER_UP;
      back = this.add.tileSprite(0, farTop, strip.width, FAR_WATER_H, 'water-far').setOrigin(0, 0).setTileScale(artScale(this, 'water-far')).setDepth(0.93);
      backEnds = [0, 1].map((i) => this.art(this.add.image(0, farTop, 'water-far-cap').setOrigin(i ? 0 : 1, 0).setFlipX(i === 1).setDepth(0.93)));
    } else {
      const backTop = GROUND_Y - BACK_WATER_H;
      // (down past the front water's wavy top edge, so nothing behind shows between the waves)
      const backH = top - backTop + 12;
      back = this.add
        .tileSprite(0, backTop, strip.width, backH, 'water')
        .setOrigin(0, 0)
        .setTileScale(artScale(this, 'water'), artScale(this, 'water') * 0.5)
        .setDepth(0.93);
      backEnds = [0, 1].map((i) => this.art(this.add.image(0, backTop, cap).setOrigin(i ? 0 : 1, 0).setFlip(i === 1, true).setDepth(0.93)));
      backEnds.forEach((e) => e.setScale(e.scaleX, (backH / e.height) * 1.0001));
    }
    if (this.level.theme.storm) {
      for (const o of [strip, back, ...ends, ...backEnds]) o.setTint(0xc8bca0);
    }
    this.waters.push({ from, to, strip, ends, back, backEnds, fade, span, spawned: false });
    this.placeWater();
    // (a boss chase in the water is one long stretch, on a level that may have no swimming of its own)
    const sw = this.level.swim;
    this.nextSwimAt = sw && !this.boss ? to + Phaser.Math.Between(sw.gapM[0], sw.gapM[1]) * SCORE.pixelsPerMeter - GAME_WIDTH : Infinity;
    this.nextSpawnIn = 300;
  }

  /** Lines the water up with the trail (it moves with it). */
  private placeWater(): void {
    const inset = WATER_CAP_W * 1.1;
    const drift = (this.time.now / 1000) * 14;
    for (const w of this.waters) {
      const x0 = w.from + inset - this.distancePx;
      // the strips cover the part of the water on screen, their pattern fixed to the water
      const start = x0 - w.fade;
      const x = Phaser.Math.Clamp(-STRIP_MARGIN, start, start + w.span - w.strip.width);
      for (const strip of [w.strip, w.back]) {
        strip.x = x;
        strip.tilePositionX = (x - start + drift * (strip === w.back ? 0.6 : 1)) / strip.tileScaleX;
      }
      // the curved ends meet the strip at each bank (and fade into it)
      const x1 = x0 + w.span - w.fade * 2;
      w.ends[0].x = x0;
      w.ends[1].x = x1;
      w.backEnds[0].x = x0;
      w.backEnds[1].x = x1;
    }
  }

  /**
   * The shore piece with its water side fading out, so it blends into the
   * water strip under it instead of meeting it in a straight seam.
   */
  private softCap(): string {
    const key = 'water-cap-soft';
    if (this.textures.exists(key)) return key;
    const src = this.textures.get('water-cap').getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const res = resOf(this, 'water-cap');
    const cv = document.createElement('canvas');
    cv.width = src.width;
    cv.height = src.height;
    const g = cv.getContext('2d')!;
    g.drawImage(src, 0, 0);
    const fade = CAP_FADE * res;
    const grad = g.createLinearGradient(cv.width - fade, 0, cv.width, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = grad;
    g.fillRect(cv.width - fade, 0, fade, cv.height);
    const tex = this.textures.addCanvas(key, cv);
    if (tex) (tex.customData as { res?: number }).res = res;
    return key;
  }

  private updateWater(dt: number): void {
    if (!this.waters.length && !this.swimming && this.waterFactor === 1) return;
    this.placeWater();
    this.waters = this.waters.filter((w) => {
      if (w.to - this.distancePx > -200) return true;
      w.strip.destroy();
      w.back.destroy();
      [...w.ends, ...w.backEnds].forEach((e) => e.destroy());
      return false;
    });
    // Swimming once the pet is past the top of the bank
    const px = this.distancePx + this.pet.x;
    const inWater = this.waters.some((w) => px > w.from + SWIM.bankPx * 0.4 && px < w.to - SWIM.bankPx * 0.4);
    if (inWater !== this.swimming) {
      this.swimming = inWater;
      if (inWater) {
        this.splash(14);
        this.splashBurst();
        sfx.slide();
        this.hint('swim', this.say('Swimming! Tap to hop over, swipe down to dive under', 'Swimming! Space hops over, \u2193 dives under'));
      } else {
        this.splash(6);
      }
    }
    // Slower in the water (cats more so), and back up to speed on land
    const onPad = !!this.onLedge?.img.getData('pad');
    const want = this.swimming && !onPad ? SPECIES[this.choice.species].swimSpeed : 1;
    this.waterFactor += (want - this.waterFactor) * Math.min(1, dt * 3);
    if (Math.abs(want - this.waterFactor) < 0.002) this.waterFactor = want;
    this.updateDiveBubbles();
    this.updateChain();
    this.updateDuckFamily(dt);
    // a ripple now and then behind the paddling pet, bubbles while it dives
    if (this.swimming && this.grounded && Math.random() < dt * 6) {
      if (this.sliding) this.bubbles(2);
      else this.splash(1);
    }
  }

  /** Drops of water kicked up around the pet. */
  private splash(count: number): void {
    const x = this.pet.x;
    const y = SURFACE_Y;
    for (let i = 0; i < count; i++) {
      const d = this.art(this.add.image(x + Phaser.Math.Between(-18, 14), y, 'splash'), Phaser.Math.FloatBetween(0.7, 1.4)).setDepth(2.65).setAlpha(0.9);
      this.tweens.add({
        targets: d,
        x: d.x - Phaser.Math.Between(10, 50),
        y: y - Phaser.Math.Between(8, 34),
        alpha: 0,
        duration: Phaser.Math.Between(300, 520),
        ease: 'Quad.easeOut',
        onComplete: () => d.destroy(),
      });
    }
  }

  /** The painted splash where the pet meets the water (on going in, a dive and landing a hop); it drifts off with the water. */
  private splashBurst(): void {
    if (!this.anims.exists('splash-burst')) return;
    const s = this.art(this.add.sprite(this.pet.x + 6, SURFACE_Y, 'splash-burst', 0)).setOrigin(0.5, 0.83).setDepth(2.65);
    s.play('splash-burst');
    s.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => s.destroy());
    this.tweens.add({ targets: s, x: s.x - this.speed * 0.33, duration: 333 });
  }

  /** The painted bubbles over the diving pet, while it's under. */
  private updateDiveBubbles(): void {
    const diving = this.swimming && this.sliding && this.grounded && this.state === 'playing';
    if (diving && !this.diveBubbles && this.anims.exists('bubbles')) {
      this.diveBubbles = this.art(this.add.sprite(0, SURFACE_Y, 'bubbles', 0)).setOrigin(0.5, 0.06).setDepth(2.62);
      this.diveBubbles.play('bubbles');
    } else if (!diving && this.diveBubbles) {
      this.diveBubbles.destroy();
      this.diveBubbles = undefined;
    }
    this.diveBubbles?.setX(this.pet.x + 10);
  }

  /** Bubbles rising from the diving pet to the surface. */
  private bubbles(count: number): void {
    for (let i = 0; i < count; i++) {
      const b = this.add.circle(this.pet.x + Phaser.Math.Between(-20, 24), SURFACE_Y + Phaser.Math.Between(10, 34), Phaser.Math.FloatBetween(1.5, 3.5), 0xffffff, 0).setStrokeStyle(1.2, 0xffffff, 0.85).setDepth(2.65);
      this.tweens.add({
        targets: b,
        y: SURFACE_Y - 2,
        x: b.x - Phaser.Math.Between(20, 60),
        alpha: 0,
        delay: i * 60,
        duration: Phaser.Math.Between(420, 700),
        ease: 'Sine.easeOut',
        onComplete: () => b.destroy(),
      });
    }
  }

  /** Something in the water: a floating log, crate or lily pad to hop, or a footbridge to dive under. */
  private spawnInWater(x: number): void {
    // a lily pad chain or a duck family now and then, if there's room before the far bank
    const ex = this.level.swim!.extras ?? [];
    const wx = this.distancePx + x;
    const water = this.waters.find((w) => wx > w.from && wx < w.to);
    const room = water ? water.to - SWIM.bankPx - 260 - wx : 0;
    if (ex.includes('chain') && !this.chain && Math.random() < 0.3 && room > 4 * this.lilyPitch() + 200) {
      this.spawnLilyChain(x);
      return;
    }
    if (ex.includes('ducks') && !this.duckFamily && Math.random() < 0.25 && room > 1600) {
      this.spawnDuckFamily(x);
      return;
    }
    const kinds = this.level.swim!.obstacles;
    const kind = Phaser.Utils.Array.GetRandom(kinds);
    const def = SWIMMERS[kind];
    // (a floating thing painted half under the water goes over the water strip)
    const painted = !!def.fallback && this.textures.exists(def.key);
    const { key, lift } = painted || !def.fallback ? def : def.fallback;
    const y = SURFACE_Y - lift + (def.dive ? this.overheadDrop() : 0);
    if (this.textures.exists(key)) {
      if (kind === 'footbridge') {
        const pile = ['footbridge-post', 'wood-post', 'umbrella-pole'].find((k) => this.textures.exists(k))!;
        for (const dx of [-72, 72]) {
          const post = this.add.image(x + dx, GAME_HEIGHT, pile).setOrigin(0.5, 1).setDisplaySize(7, GAME_HEIGHT - y).setDepth(1.95);
          this.addDecor(post);
          // a ring where the post goes into the water
          if (this.textures.exists('post-ripple')) this.addDecor(this.art(this.add.image(x + dx, SURFACE_Y, 'post-ripple')).setDepth(2.62));
        }
        // the shade under the deck
        if (this.textures.exists('footbridge-gap')) this.addDecor(this.art(this.add.image(x, y + 6, 'footbridge-gap')).setOrigin(0.5, 0).setDepth(1.94));
      }
      this.addObstacle(x, y, key, def.dive);
      const o = this.obstacles.getLast(true) as Img | null;
      // floating things sit low in the water, behind its surface (or over it, painted half under)
      if (o) {
        o.setDepth(painted ? 2.65 : 1.95);
        if (!def.dive) {
          // landing on top of it is fine (see hits)
          o.setData('float', true);
          this.tweens.add({ targets: o, angle: { from: -3, to: 3 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        }
      }
      if (def.dive) this.hint('dive', this.sys.game.device.input.touch ? 'Swipe down to dive under the bridge!' : 'Press \u2193 to dive under the bridge!');
      else this.hint('hop', this.say('Tap to hop over it!', 'Press Space to hop over it!'));
    }
    // treats bobbing on the water, in a line or over the thing in an arc
    const arc = !def.dive && Math.random() < 0.5;
    for (let i = 0; i < 4; i++) {
      const tx = arc ? x - 60 + i * 40 : x + 200 + i * 45;
      this.addTreat(tx, SURFACE_Y - 24 - (arc ? Math.sin((i / 3) * Math.PI) * 70 : 0));
    }
    const k = Math.max(1, this.baseSpeed / 300);
    this.nextSpawnIn = Phaser.Math.Between(SWIM.gap[0], SWIM.gap[1]) * k;
  }

  // ---------- Runs into the screen ----------

  /** The trail is about to turn toward the horizon: a clear stretch first, then the turn. */
  private turnToHorizon(): void {
    this.horizonAt = this.distancePx + GAME_WIDTH * 0.7;
    this.nextSpawnIn = 200;
    const sc = this.level.horizon?.scenery;
    const line =
      sc === 'burrow'
        ? 'The tunnel turns! Follow your light'
        : sc === 'woods'
          ? 'Into the dark woods! Follow your light'
          : sc === 'mine'
            ? 'All aboard the mine cart! Switch tracks to dodge'
            : sc === 'snow'
              ? 'Down the ski slope! Steer round the flags'
              : sc === 'comet'
                ? 'Onto the comet! Jumps float up here'
                : 'The trail turns toward the horizon!';
    this.toast(line, this.darkSky ? '#fff8e8' : '#1f6f2a');
  }

  private updateHorizon(dt: number): void {
    if (!this.horizon && this.distancePx >= this.horizonAt) this.enterHorizon();
    const h = this.horizon;
    if (!h) return;
    // (the ski slope: faster and faster the farther down it)
    this.slopeFactor = this.level.horizon?.scenery === 'snow' ? 1 + SLOPE_SPEEDUP * h.share : 1;
    h.update(dt, this.speed);
    if (h.done) {
      this.slopeFactor = 1;
      this.exitHorizon();
    }
  }

  private enterHorizon(bossChase = false): void {
    this.horizonAt = Infinity;
    const hz = this.level.horizon!;
    const cat = this.choice.species === 'cat';
    const tune = SPECIES[this.choice.species];
    this.stopSlide();
    this.backLook = backLookFor(this, this.choice, this.look);
    this.horizon = new HorizonRun(
      {
        scene: this,
        level: this.level,
        petSprite: this.petSprite,
        petShadow: this.petShadow,
        petScale: this.look.scale * SIZE_SCALE[this.choice.size],
        jumpTexture: this.look.jump,
        runAnim: this.look.anim,
        standFrame: this.look.stand,
        back: this.backLook,
        treatKey: cat ? 'fish' : 'bone',
        tune: { laneMs: tune.laneMs, jump: tune.horizonJump },
        onTreatSpawned: (n) => (this.treatsSpawned += n),
        onTreat: (x, y, golden, air) => {
          this.treatPop(x, y);
          if (air && !golden) this.challengeEvent('air-treat');
          if (golden) {
            this.bonus += TUNNEL.goldenBonus;
            this.toast(`Golden treat! +${TUNNEL.goldenBonus}`, '#b8860b');
            sfx.ding();
          } else {
            this.gotTreat();
          }
          sfx.crunch();
        },
        onBump: (img) => this.bump(img),
        onPickup: (img) => this.pickup(img),
        takePickup: () => this.takePickup(),
        magnet: () => this.power?.kind === 'magnet',
        zooming: () => this.power?.kind === 'zoomies',
        slideTexture: this.look.slide,
        hint: (key, text) => this.hint(key, text),
        onCleared: (how, key) => this.challengeEvent(`${how}:${key}`),
        onSpring: () => this.challengeEvent('spring'),
        onMissedTreat: () => this.breakStreak(),
        boss: bossChase ? this.horizonBoss() : undefined,
      },
      // (a boss chase runs until the ball is caught)
      bossChase ? 1e9 : (this.horizonLenPx ?? hz.lengthM * SCORE.pixelsPerMeter),
    );
    // what was on the side-on trail is left behind (its treats don't count)
    this.leaveTreatsBehind();
    for (const g of [this.obstacles, this.treats, this.decor]) g.clear(true, true);
    const cam = this.cameras.main;
    cam.flash(250, 255, 255, 255);
    if (hz.dark) this.setHudDark(true);
    this.hint('horizon', this.sys.game.device.input.touch ? 'Swipe left and right to change lanes, tap to jump' : '\u2190 \u2192 change lanes, Space jumps');
  }

  private exitHorizon(): void {
    const h = this.horizon!;
    this.horizon = undefined;
    this.horizonLenPx = undefined;
    h.destroy();
    const hz = this.level.horizon!;
    this.nextHorizonAt = this.distancePx + Phaser.Math.Between(hz.gapM[0], hz.gapM[1]) * SCORE.pixelsPerMeter;
    this.nextSpawnIn = 500;
    this.cameras.main.flash(250, 255, 255, 255);
    this.backLook = undefined;
    this.applyPet();
    this.updatePetSprite();
    if (hz.dark) this.setHudDark(!!this.tunnel || this.skyIsDark);
    this.calmUntil = this.time.now + CALM_AFTER_MS;
    this.toast('Back on the trail!', this.darkSky ? '#fff8e8' : '#1d2b1f');
  }

  // ---------- Night Woods, the storm, the Moon ----------

  /** The dark and the pet's light, lightning in a storm, and the space helmet. */
  private setupExtras(): void {
    if (this.level.dark) {
      this.nightLight = this.add.image(0, 0, paintNightLight(this)).setDepth(3.5);
      this.hint('dark', 'It\u2019s dark! Your pet\u2019s little light shows the way');
    }
    if (this.level.theme.storm) {
      const strike = () => {
        if (!this.sys.isActive()) return;
        if (this.state === 'playing' && !this.paused && !this.tunnel) {
          const flash = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0xf4f6ff, 0.55).setOrigin(0, 0).setDepth(3.4);
          this.tweens.add({ targets: flash, alpha: 0, duration: 380, ease: 'Quad.easeIn', onComplete: () => flash.destroy() });
          this.time.delayedCall(120, () => flash.active && flash.setAlpha(0.4));
        }
        this.time.delayedCall(Phaser.Math.Between(4500, 9000), strike);
      };
      this.time.delayedCall(3000, strike);
    }
    if (this.level.gravity) {
      const stand = headTop(this, this.look.idle, this.look.stand ?? '__BASE', false);
      if (stand) {
        this.helmetBaseH = stand.h;
        this.helmet = this.add.image(0, 0, 'helmet').setDepth(2.05);
        this.slothBubble = this.add.image(0, 0, 'sloth-bubble').setDepth(2.07).setVisible(false);
        if (paintedWithSloth(this.choice)) this.chewyTop = this.add.image(0, 0, this.look.idle).setVisible(false);
      }
    }
    this.followPet();
  }

  /** Keeps the light, the helmet and the bubble on the pet. */
  private followPet(): void {
    const sh = this.shield;
    if (sh) {
      const sp = this.petSprite;
      const size = Math.max(sp.displayWidth, sp.displayHeight) * 1.35;
      sh.bubble.setPosition(sp.x, sp.y - sp.displayHeight * 0.5).setDepth(sp.depth + 0.06).setScale(artScale(this, 'shield-bubble', size / 96));
    }
    if (this.nightLight) this.nightLight.setPosition(this.pet.x, this.pet.y);
    this.syncHelmet();
  }

  /** Puts the helmet on the pet's head in the frame showing (hidden from behind, or if the head can't be found). */
  private syncHelmet(): void {
    const hm = this.helmet;
    if (!hm) return;
    const sp = this.petSprite;
    const back = sp.texture.key.includes('-back-');
    const o = sp.visible && !back ? headTop(this, sp.texture.key, sp.frame.name, false) : undefined;
    if (!o) {
      hm.setVisible(false);
      this.chewyTop?.setVisible(false);
      this.slothBubble?.setVisible(false);
      return;
    }
    const drop = paintedWithSloth(this.choice) ? HELMET.chewyDrop * this.helmetBaseH : 0;
    const dx = ((sp.flipX ? sp.frame.realWidth - o.x : o.x) - sp.originX * sp.frame.realWidth) * sp.scaleX;
    const dy = (o.y + drop - sp.originY * sp.frame.realHeight) * sp.scaleY;
    const c = Math.cos(sp.rotation);
    const n = Math.sin(sp.rotation);
    const tall = HELMET.size[this.choice.species === 'cat' ? 'cat' : 'dog'] * this.helmetBaseH * Math.abs(sp.scaleY);
    hm.setOrigin(sp.flipX ? 1 - HELMET.seat.x : HELMET.seat.x, HELMET.seat.y)
      .setPosition(sp.x + dx * c - dy * n, sp.y + dx * n + dy * c)
      .setRotation(sp.rotation)
      .setFlipX(sp.flipX)
      .setScale(tall / hm.height)
      .setDepth(sp.depth + 0.04)
      .setAlpha(sp.alpha)
      .setVisible(true);
    // Chewy's own sloth: the part above his head is drawn again over the helmet, and gets its bubble
    // (a brought-along sloth gets it in syncSloth)
    const top = this.chewyTop;
    if (top) {
      top.setTexture(sp.texture.key, sp.frame.name)
        .setOrigin(sp.originX, sp.originY)
        .setPosition(sp.x, sp.y)
        .setScale(sp.scaleX, sp.scaleY)
        .setRotation(sp.rotation)
        .setFlipX(sp.flipX)
        .setDepth(sp.depth + 0.05)
        .setAlpha(sp.alpha)
        .setVisible(true);
      const w = HELMET.chewyDrop * this.helmetBaseH * 1.6;
      const fx = sp.flipX ? sp.frame.realWidth - o.x : o.x;
      top.setCrop(fx - w / 2, 0, w, o.y + drop * 1.05);
    }
    if (paintedWithSloth(this.choice) && this.slothBubble) {
      this.slothBubble
        .setPosition(sp.x + (dx + 0.02 * tall * (sp.flipX ? -1 : 1)) * c - (dy - drop * sp.scaleY + 0.12 * tall) * n, sp.y + dx * n + (dy - drop * sp.scaleY + 0.12 * tall) * c)
        .setScale((0.36 * tall) / this.slothBubble.height)
        .setDepth(sp.depth + 0.06)
        .setVisible(true);
    }
  }

  // ---------- Dig spots and tunnels ----------

  /** Loose dirt on the trail with a bone poking out. Slide on it to dig into a tunnel. */
  private spawnDigSpot(x: number): void {
    const key = paintDigSpot(this, this.level.theme.dirt);
    const img = this.art(this.add.image(x, this.groundAt(x) + 6, key).setOrigin(0.5, 1).setDepth(1.02));
    const touch = this.sys.game.device.input.touch;
    const label = this.add
      .text(x, 0, touch ? 'Swipe down to dig!' : 'Press \u2193 to dig!', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#fff8e8',
        backgroundColor: 'rgba(110,70,30,0.88)',
        padding: { x: 7, y: 3 },
        resolution: RENDER_SCALE,
      })
      .setOrigin(0.5, 1)
      .setDepth(10);
    this.digSpot = { img, label, done: false };
    const k = Math.max(1, this.baseSpeed / 300);
    // flat ground from the spot through the whole tunnel (in Burrow Run, to the ball)
    const to = this.level.dig?.burrow ? this.level.goalMeters * SCORE.pixelsPerMeter + 2000 : this.distancePx + x + (TUNNEL.lengthPx + 900) * k;
    this.flats.push({ from: this.distancePx + x - 200, to });
    this.nextSpawnIn = 900 * k; // a clear stretch after the spot
    const d = this.level.dig!;
    this.nextDigAt = this.distancePx + Phaser.Math.Between(d.everyM[0], d.everyM[1]) * SCORE.pixelsPerMeter;
    this.hint('dig', touch ? 'A dig spot! Swipe down on it to dig in' : 'A dig spot! Press \u2193 on it to dig in');
  }

  private updateDig(dx: number): void {
    const s = this.digSpot;
    if (s) {
      s.img.x -= dx;
      s.label.setPosition(s.img.x, s.img.y - s.img.displayHeight - 4 + Math.sin(performance.now() / 130) * 3);
      if (!s.done && this.sliding && this.grounded && this.pet.x - s.img.x > -TUNNEL.digReach && this.pet.x - s.img.x < TUNNEL.digPast) this.enterTunnel();
      if (s.img.x < -80) {
        s.img.destroy();
        s.label.destroy();
        this.digSpot = undefined;
      }
    }
    const t = this.tunnel;
    if (t) {
      t.strip.tilePositionX += dx / t.strip.tileScaleX;
      if (this.distancePx >= t.endAt) this.exitTunnel();
      this.updateBurrow(dx);
    }
  }

  /** Down the hole: a quick fade, then the run goes on underground. */
  private enterTunnel(): void {
    const s = this.digSpot!;
    s.done = true;
    this.challengeEvent('dig');
    s.label.setVisible(false);
    this.dust(10);
    sfx.slide();
    const k = Math.max(1, this.baseSpeed / 300);
    const cam = this.cameras.main;
    cam.fadeOut(150, 40, 26, 14);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (this.state !== 'playing') return;
      const ceiling = this.tunnelCeiling();
      const key = paintTunnel(this, ceiling);
      const strip = this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, key).setOrigin(0, 0).setDepth(0.92).setTileScale(artScale(this, key));
      // (Burrow Run's tunnel goes all the way to the ball)
      const burrow = this.level.dig?.burrow;
      this.tunnel = { endAt: burrow ? Infinity : this.distancePx + TUNNEL.lengthPx * k, strip, golden: false, ceiling };
      // what was on the trail stays up there (and its treats don't count against the treat star)
      this.leaveTreatsBehind();
      for (const g of [this.obstacles, this.treats, this.decor]) g.clear(true, true);
      this.dens.forEach((den) => (this.tweens.killTweensOf(den.list), den.destroy()));
      this.dens = [];
      this.fgLayer?.setVisible(false);
      this.weather.forEach((w) => w.setVisible(false));
      this.setHudDark(true);
      this.nextSpawnIn = 300;
      cam.fadeIn(220, 40, 26, 14);
      this.toast(burrow ? 'Digging in! This tunnel goes all the way' : 'Digging in! Bones down here', '#fff8e8');
      this.hint('tunnel', 'Jump the stones, slide under the roots');
      this.digSpot?.label.destroy();
      this.digSpot?.img.destroy();
      this.digSpot = undefined;
    });
  }

  /**
   * How high the tunnel's ceiling sits for this pet (the y its head stops at).
   * Every pet gets the same leeway to time a jump over a stone: the ceiling
   * goes up until the jump keeps the pet's feet above the stone long enough
   * to carry its whole length over it (TUNNEL.jumpWindow to spare at
   * TUNNEL.windowSpeed). Bigger pets are taller and longer, so they get more
   * headroom, and then TUNNEL.roomPerPx more on top so it feels roomy. Never lower than TUNNEL_CEILING.
   */
  private tunnelCeiling(): number {
    // the stone's hit area: its height above the ground and its width
    const box = artBox(this, 'rock');
    const res = resOf(this, 'rock');
    const imgH = (this.textures.get('rock').getSourceImage() as HTMLImageElement).height / res;
    const hitBottom = GROUND_Y - OBSTACLES.rock.lift - imgH / 2 + (box.y + box.h) / res;
    const stoneH = GROUND_Y - (hitBottom - (box.h * HITBOX.height) / res);
    const stoneW = (box.w * HITBOX.width) / res;
    const g = this.physics.world.gravity.y;
    const v = -PET.jumpVelocity;
    const top = (v * v) / (2 * g); // a full jump with nothing overhead
    // time the feet spend above the stone when the head stops the rise at `lift`
    const air = (lift: number): number => {
      const t1 = (v - Math.sqrt(v * v - 2 * g * stoneH)) / g;
      const t2 = (v - Math.sqrt(v * v - 2 * g * lift)) / g;
      return t2 - t1 + Math.sqrt((2 * (lift - stoneH)) / g);
    };
    const need = TUNNEL.jumpWindow + (stoneW + this.petW) / TUNNEL.windowSpeed;
    let lo = stoneH + 1;
    let hi = top;
    if (air(hi) <= need) lo = hi;
    for (let i = 0; i < 30 && hi - lo > 0.5; i++) {
      const mid = (lo + hi) / 2;
      if (air(mid) < need) lo = mid;
      else hi = mid;
    }
    // plus extra room for a bigger pet (a large one gets about 50 px more)
    const extra = TUNNEL.roomPerPx * Math.max(0, this.petH - PET.height * SIZE_SCALE.small);
    const ceiling = Math.round(GROUND_Y - this.petH - Math.max(lo, hi) - extra);
    return Phaser.Math.Clamp(ceiling, TUNNEL.highestCeiling, TUNNEL_CEILING);
  }

  /** Light text over a dark background (a night sky or a tunnel), dark text over a light one. */
  private setHudDark(dark: boolean): void {
    this.darkSky = dark;
    this.scoreText.setColor(dark ? '#fff8e8' : '#1d2b1f').setShadow(0, 2, dark ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.5)', 0);
  }

  /** Out of the hole and back on the trail. */
  private exitTunnel(): void {
    const t = this.tunnel!;
    this.tunnel = undefined;
    const cam = this.cameras.main;
    cam.fadeOut(150, 40, 26, 14);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      t.strip.destroy();
      for (const g of [this.obstacles, this.decor]) g.clear(true, true);
      this.fgLayer?.setVisible(true);
      this.weather.forEach((w) => w.setVisible(true));
      this.setHudDark(this.skyIsDark);
      cam.fadeIn(220, 40, 26, 14);
      this.dust(10);
      this.calmUntil = this.time.now + CALM_AFTER_MS;
      this.toast('Back on the trail!', this.darkSky ? '#fff8e8' : '#1d2b1f');
    });
  }

  /** Underground: stones to jump, roots to slide under, and lines of buried bones. */
  private spawnInTunnel(x: number): void {
    const t = this.tunnel!;
    const k = Math.max(1, this.baseSpeed / 300);
    const burrow = this.level.dig?.burrow;
    const left = burrow ? this.level.goalMeters * SCORE.pixelsPerMeter - (this.distancePx + x - this.pet.x) : t.endAt - (this.distancePx + x - this.pet.x);
    const deep = this.deep;
    if (deep && this.distancePx + x - this.pet.x > deep.endAt - TUNNEL.clearEndPx * k) {
      // the end of a deep cave: a golden bone, then back up
      this.nextSpawnIn = 200;
      if (!deep.golden) {
        deep.golden = true;
        this.addTreat(x, this.groundAt(x) - 30, true);
      }
      return;
    }
    if (left < TUNNEL.clearEndPx * k || (burrow && left < this.finishClearPx() + 900)) {
      this.nextSpawnIn = 200;
      if (!t.golden) {
        t.golden = true;
        this.addTreat(x, this.groundAt(x) - 30, true);
      }
      return;
    }
    // Burrow Run's crystal cave: crystals along the walls on the last stretch
    if (burrow && left < CRYSTAL_PX) this.crystals(x);
    if (deep) this.glowworms(x);
    const roll = Math.random();
    // (a deeper hole now and then, but not in a deep cave or near the end)
    const holeOk = burrow && !deep && !this.deepSpot && this.distancePx - this.lastDeepAt > 3200 * k && left > DEEP_PX * k + CRYSTAL_PX;
    if (holeOk && roll < 0.22) {
      this.spawnDeepSpot(x);
      this.nextSpawnIn = 820 * k;
      return;
    }
    const pebbles = burrow ? (deep ? 0.4 : 0.22) : 0;
    if (roll < pebbles) {
      this.spawnPebble(x);
    } else if (Math.random() < 0.5) {
      this.placeObstacle(x, 'rock');
    } else {
      const key = paintRoots(this, t.ceiling);
      const h = (this.textures.get(key).getSourceImage() as HTMLCanvasElement).height / resOf(this, key);
      // ('low': slide under it, for the warning sign and the challenges)
      this.addObstacle(x, t.ceiling - 6 + h / 2, key).setData('low', true);
      this.hint('roots', this.say('Swipe down to slide under the roots!', 'Press \u2193 to slide under the roots!'));
    }
    if (this.powerDue()) {
      this.spawnPowerBone(x + 200 * k, this.groundAt(x + 200 * k) - 34);
    } else {
      // a line of bones, low or in a little arc (longer lines down in a deep cave)
      const arc = Math.random() < 0.5;
      const n = deep ? 6 : 4;
      let last: Img | undefined;
      for (let i = 0; i < n; i++) {
        const tx = x + 200 * k + i * 45;
        last = this.addTreat(tx, this.groundAt(tx) - 30 - (arc ? Math.sin((i / (n - 1)) * Math.PI) * 45 : 0));
      }
      this.letterInto(last);
    }
    // Burrow Run gets a little busier the deeper into the level you go
    const busy = burrow ? 1 - 0.22 * Math.min(1, this.distancePx / (this.level.goalMeters * SCORE.pixelsPerMeter)) : 1;
    this.nextSpawnIn = Phaser.Math.Between(TUNNEL.gap[0], TUNNEL.gap[1]) * k * busy;
  }

  private addTreat(x: number, y: number, golden = false): Img {
    // (outlined, so a pale bone still shows on a pale sky, like Blossom Garden's)
    const key = outlined(this, this.choice.species === 'cat' ? 'fish' : 'bone');
    const t = this.art(this.add.image(x, y, key).setDepth(1.1), golden ? 1.5 : 1);
    if (golden) {
      t.setTint(0xffd24a).setData('golden', TUNNEL.goldenBonus);
      this.tweens.add({ targets: t, angle: { from: -10, to: 10 }, duration: 400, yoyo: true, repeat: -1 });
    } else {
      this.treatsSpawned += 1;
    }
    this.treats.add(t);
    const body = t.body as Body;
    body.setAllowGravity(false);
    body.setVelocityX(-this.speed);
    this.roomyTreat(t);
    return t;
  }

  /** Dens move with the ground, sit on it and tilt with the hill. */
  private moveDens(dx: number): void {
    if (!this.dens.length) return;
    this.dens = this.dens.filter((den) => {
      den.x -= dx;
      if (den.x < -80) {
        this.tweens.killTweensOf(den.list);
        den.destroy();
        return false;
      }
      this.placeDen(den);
      return true;
    });
  }

  private placeDen(den: Phaser.GameObjects.Container): void {
    const slope = Math.atan2(this.groundAt(den.x + 30) - this.groundAt(den.x - 30), 60);
    den.setRotation(slope);
    // the container's origin is the pictures' uncut bottom: lower it by the cut, so the hole's front edge sits on the line
    den.y = this.groundAt(den.x) - DEN_SINK + (den.getData('cut') as number);
  }

  /** Ledges and their pillars move with the trail (by hand: they're wider than the usual clean-up allows). */
  private moveLedges(dx: number): void {
    if (!this.ledges.length) return;
    this.ledges = this.ledges.filter((l) => {
      l.img.x -= dx;
      for (const p of l.pillars) {
        p.x -= dx;
        // stand the pillar on the ground under it, over the hills too
        const top = l.top + LEDGE_H - 8;
        const h = this.groundAt(p.x) - top + 6;
        // (a painted pillar tiles: it grows, a code-painted one stretches)
        if (p instanceof Phaser.GameObjects.TileSprite) p.setSize(p.width, h);
        else p.displayHeight = h;
      }
      if (l.img.x + l.w > -40) return true;
      l.img.destroy();
      l.pillars.forEach((p) => p.destroy());
      if (this.onLedge === l) this.onLedge = undefined;
      return false;
    });
  }

  /** Show the warning, then let the distraction take over if the player doesn't act. */
  private warn(kind: DistractionKind, mark: string, warnMs: number, onGiveIn: () => void): void {
    this.distraction = { kind, active: false };
    this.alertText.setText(mark).setVisible(true);
    this.swipeArrow.setVisible(true);
    sfx.chitter();
    this.distractionTimer?.remove();
    this.distractionTimer = this.time.delayedCall(warnMs, () => {
      if (!this.distraction || this.state !== 'playing') return;
      this.distraction.active = true;
      onGiveIn();
    });
  }

  private callBack(): void {
    sfx.whistle();
    this.runCalls++;
    const quick = this.distraction && !this.distraction.active;
    this.clearDistraction();
    this.doPendingMove();
    if (quick) {
      this.challengeEvent('focus');
      this.bonus += DISTRACTION.focusBonus;
      this.toast(`Good focus! +${DISTRACTION.focusBonus}`, '#1f6f2a');
      sfx.ding();
    } else {
      this.toast(this.choice.species === 'cat' ? 'Here, kitty!' : 'Here, pup!', '#1f6f2a');
    }
  }

  /**
   * Lets the player press up and down (or tap) together, in either order:
   * a slide or jump pressed just before the call-back happens right after it.
   * Holding the down arrow also counts.
   */
  private doPendingMove(): void {
    const p = this.pendingMove;
    this.pendingMove = undefined;
    const recent = p && this.clock() - p.at < DISTRACTION.comboWindowMs;
    // The most recent press wins; a held down arrow counts as a slide
    if (recent && p.kind === 'jump' && this.grounded) {
      this.jump();
    } else if ((recent && p.kind === 'slide') || this.downKey?.isDown) {
      this.startSlide();
    }
  }

  private clearDistraction(): void {
    this.distraction = undefined;
    this.returning = true;
    this.distractionTimer?.remove();
    this.alertText.setVisible(false);
    this.swipeArrow.setVisible(false);
    this.setSpeedFactor(1, 600);
  }

  private setSpeedFactor(target: number, ms: number): void {
    this.tweens.killTweensOf(this);
    this.tweens.add({ targets: this, speedFactor: target, duration: ms, ease: 'Sine.easeInOut' });
  }

  // ---------- Power bonuses ----------

  /** Whether a power bone is due on the trail. */
  private powerDue(): boolean {
    return !this.tut && this.distancePx >= this.nextPowerAt;
  }

  /** Which bonus the next power bone holds: any but the one that's on. */
  private nextPowerKind(): PowerKind {
    this.nextPowerAt = this.distancePx + Phaser.Math.Between(POWER_EVERY_M[0], POWER_EVERY_M[1]) * SCORE.pixelsPerMeter;
    const options = POWER_KINDS.filter((k) => k !== this.power?.kind && !(k === 'shield' && this.shield));
    return Phaser.Utils.Array.GetRandom(options);
  }

  /** A glowing power bone on the trail, with its bonus's badge: run through it. */
  private spawnPowerBone(x: number, y: number): void {
    const kind = this.nextPowerKind();
    const t = this.art(this.add.image(x, y, 'power-bone').setDepth(1.1));
    t.setData('power', kind);
    this.treats.add(t);
    const body = t.body as Body;
    body.setAllowGravity(false);
    body.setVelocityX(-this.speed);
    this.roomyTreat(t);
    const icon = this.art(this.add.image(x + 14, y - 14, `pw-${kind}`).setDepth(1.12), 0.55);
    this.addDecor(icon);
    t.setData('icon', icon);
    this.tweens.add({ targets: t, angle: { from: -8, to: 8 }, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.hint('power-bone', 'A power bone! Run through it for a bonus');
  }

  /** A power bone or a letter was picked up (true), or it's an ordinary treat (false). */
  private pickup(t: Img): boolean {
    const ch = t.getData('letter') as string | undefined;
    if (ch) {
      this.collectLetter(ch, t.x, t.y);
      t.destroy();
      return true;
    }
    if (t.getData('fuel')) {
      const r = this.rocket;
      if (r && !r.out) {
        const full = this.distancePx + (this.level.rocket?.lengthM ?? 0) * SCORE.pixelsPerMeter;
        r.endAt = Math.min(full, this.flightCap(), Math.max(r.endAt, this.distancePx) + FLIGHT.cellM * SCORE.pixelsPerMeter);
      }
      const ring = this.add.circle(t.x, t.y, 16, 0xffffff, 0).setStrokeStyle(5, 0x6aff8a).setDepth(5);
      this.tweens.add({ targets: ring, scale: 4, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
      sfx.ding();
      this.toast('Fuel cell! Tank topped up', '#fff8e8');
      this.challengeEvent('fuel');
      t.destroy();
      return true;
    }
    if (t.getData('rocket')) {
      (t.getData('extras') as Phaser.GameObjects.GameObject[] | undefined)?.forEach((e) => e.destroy());
      const ring = this.add.circle(t.x, t.y, 16, 0xffffff, 0).setStrokeStyle(5, 0xffc93c).setDepth(5);
      this.tweens.add({ targets: ring, scale: 4, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
      t.destroy();
      this.rocketPickup = undefined;
      this.startRocket();
      return true;
    }
    const kind = t.getData('power') as PowerKind | undefined;
    if (kind) {
      (t.getData('icon') as Img | undefined)?.destroy();
      const ring = this.add.circle(t.x, t.y, 14, 0xffffff, 0).setStrokeStyle(4, POWERS[kind].color).setDepth(5);
      this.tweens.add({ targets: ring, scale: 4, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
      t.destroy();
      this.startPower(kind);
      return true;
    }
    return false;
  }

  /** For a run into the screen: a letter that's due, or a power bone, to put on the trail there. */
  private takePickup(): { key: string; data: Record<string, unknown>; faded?: boolean } | undefined {
    if (this.tut) return undefined;
    const ch = this.lettersDue.shift();
    if (ch) return { key: `letter-${ch}`, data: { letter: ch }, faded: this.lettersFound.includes(ch) };
    if (this.powerDue()) return { key: 'power-bone', data: { power: this.nextPowerKind() } };
    return undefined;
  }

  /** An ordinary treat: counted, and counted again while Double Treats is on. */
  private gotTreat(): void {
    this.treatCount += 1;
    if (this.power?.kind === 'double') this.extraTreats += 1;
    this.challengeEvent('treat');
    if (this.rocket) this.challengeEvent('fly-treat');
    this.addToStreak();
  }

  /** `ms` and `tip`: a shorter burst with its own line (a speed strip's Zoomies). */
  private startPower(kind: PowerKind, ms?: number, tip?: string): void {
    if (this.state !== 'playing') return;
    this.runPowers++;
    const def = POWERS[kind];
    sfx.ding();
    this.petSound(1);
    this.toast(tip ?? def.tip, this.darkSky ? '#fff8e8' : '#1d2b1f');
    if (kind === 'shield') {
      if (this.shield) return;
      const bubble = this.art(this.add.image(0, 0, 'shield-bubble'));
      this.shield = { bubble, badge: this.makeBadge('shield', 142) };
      this.tweens.add({ targets: bubble, alpha: { from: 0.75, to: 1 }, duration: 500, yoyo: true, repeat: -1 });
      this.followPet();
      return;
    }
    this.endPower(true);
    const badge = this.makeBadge(kind, 106);
    this.power = { kind, leftMs: ms ?? def.ms, totalMs: ms ?? def.ms, badge, bar: badge.getData('bar') as Rect };
    if (kind === 'zoomies') {
      this.easePower(ZOOMIES_SPEED, 300);
      // nothing distracts a pet with the zoomies
      if (this.distraction) this.clearDistraction();
    }
  }

  /** The timed bonus runs out (or makes way for a new one). */
  private endPower(replaced = false): void {
    const p = this.power;
    if (!p) return;
    this.power = undefined;
    p.badge.destroy();
    if (p.kind === 'zoomies') {
      this.easePower(1, 500);
      // a moment to get your bearings at the usual speed
      this.safeUntil = Math.max(this.safeUntil, this.time.now + POWER_GRACE_MS);
    }
    if (!replaced) this.toast(`${POWERS[p.kind].name} is over`, this.darkSky ? '#fff8e8' : '#1d2b1f');
  }

  private easePower(to: number, ms: number): void {
    this.powerTween?.stop();
    this.powerTween = this.tweens.addCounter({ from: this.powerFactor, to, duration: ms, onUpdate: (tw) => (this.powerFactor = tw.getValue() ?? to) });
  }

  /** The run is over: the bubble, the bonus badge and the rocket pack come off (quietly). */
  private clearBonuses(): void {
    const sh = this.shield;
    if (sh) {
      this.shield = undefined;
      sh.badge.destroy();
      this.tweens.killTweensOf(sh.bubble);
      sh.bubble.destroy();
    }
    if (this.power) {
      this.power.badge.destroy();
      this.power = undefined;
    }
    const r = this.rocket;
    if (r) {
      this.rocket = undefined;
      r.flames.forEach((f) => f.destroy());
      r.pack.destroy();
      if (!r.out) r.fuel.destroy();
    }
  }

  /** The bubble takes a bump and pops. */
  private popShield(): void {
    const sh = this.shield;
    if (!sh) return;
    this.shield = undefined;
    sh.badge.destroy();
    this.tweens.killTweensOf(sh.bubble);
    this.tweens.add({ targets: sh.bubble, scale: sh.bubble.scale * 1.5, alpha: 0, duration: 260, onComplete: () => sh.bubble.destroy() });
    sfx.whistle();
    this.toast('Pop! The bubble took the bump', '#1f6f2a');
  }

  /** A badge in the corner while a bonus is on: its picture, its name and (if it runs out) a bar. */
  private makeBadge(kind: PowerKind, y: number): Phaser.GameObjects.Container {
    const def = POWERS[kind];
    const c = this.add.container(SAFE_X + 22, y).setDepth(20);
    const bg = this.add.rectangle(0, 0, 150, 32, 0x16202a, 0.55).setOrigin(0, 0.5);
    const icon = this.art(this.add.image(16, 0, `pw-${kind}`), 0.8);
    const name = this.add.text(36, def.ms ? -7 : 0, def.name, { fontFamily: 'Arial, sans-serif', fontSize: '14px', fontStyle: 'bold', color: '#fff8e8', resolution: RENDER_SCALE }).setOrigin(0, 0.5);
    c.add([bg, icon, name]);
    if (def.ms) {
      c.add(this.add.rectangle(36, 8, 104, 6, 0xffffff, 0.3).setOrigin(0, 0.5));
      const bar = this.add.rectangle(36, 8, 104, 6, def.color).setOrigin(0, 0.5);
      c.add(bar);
      c.setData('bar', bar);
    }
    this.tweens.add({ targets: c, scale: { from: 1.25, to: 1 }, duration: 260, ease: 'Back.easeOut' });
    return c;
  }

  /** Each frame of a run: the bonus's clock, the Zoomies streaks, the magnet's pull. */
  private updatePowers(deltaMs: number, dt: number): void {
    const p = this.power;
    if (p) {
      p.leftMs -= deltaMs;
      p.bar.width = 104 * Math.max(0, p.leftMs / p.totalMs);
      if (p.leftMs <= 0) this.endPower();
    }
    const kind = this.power?.kind;
    if (kind === 'zoomies') {
      this.zoomTrail += deltaMs;
      if (this.zoomTrail > 40) {
        this.zoomTrail = 0;
        const sp = this.petSprite;
        const y = sp.y - Phaser.Math.FloatBetween(0.15, 0.85) * sp.displayHeight;
        const streak = this.add.rectangle(sp.x - sp.displayWidth * 0.45, y, Phaser.Math.Between(22, 40), 3, 0xfff2c8, 0.9).setOrigin(1, 0.5).setDepth(1.95);
        this.tweens.add({ targets: streak, x: streak.x - 140, alpha: 0, duration: 260, onComplete: () => streak.destroy() });
      }
    } else if (kind === 'magnet' && !this.horizon) {
      const k = Math.min(1, dt * 7);
      this.treats.children.each((c) => {
        const t = c as Img;
        // (the F-E-T-C-H letters are left where they are: they bob on a tween that holds
        // their height, so a pull only slid them sideways, over the pet too early, and past it)
        if (t.active && !t.getData('letter') && t.x > this.pet.x - 30 && t.x - this.pet.x < MAGNET_REACH) {
          t.x += (this.pet.x - t.x) * k;
          t.y += (this.pet.y - t.y) * k;
        }
        return true;
      });
    }
  }

  /** Zoomies: an obstacle goes flying instead of tripping the pet. */
  private knockAway(o: Img): void {
    o.setData('safe', true).setData('knocked', true);
    if (o.body) this.physics.world.disable(o);
    this.tweens.add({ targets: o, x: o.x + 260, y: o.y - 220, angle: 540, alpha: 0, duration: 650, ease: 'Quad.easeOut', onComplete: () => o.destroy() });
    sfx.bonk();
  }

  /** "Start with a bonus?": four buttons under "Tap to run", paid for from the treat jar. */
  private showBoosts(): void {
    this.boostUi?.destroy();
    this.boostUi = undefined;
    if (this.level.id === 1 && !tutorialDone()) return;
    const jar = this.progress.bonusTreats;
    const c = this.add.container(GAME_WIDTH / 2, 296).setDepth(20);
    const color = this.darkSky ? '#fff8e8' : '#1d2b1f';
    c.add(
      this.add
        .text(0, -40, `Start with a bonus?   Treat jar: ${jar}`, { fontFamily: 'Arial, sans-serif', fontSize: '16px', fontStyle: 'bold', color, resolution: RENDER_SCALE })
        .setOrigin(0.5)
        .setShadow(0, 1, this.darkSky ? 'rgba(0,0,0,0.4)' : 'rgba(255,255,255,0.6)', 0),
    );
    const short: Record<PowerKind, string> = { zoomies: 'Zoomies', magnet: 'Magnet', shield: 'Bubble', double: 'Double' };
    const frames: [PowerKind, Rect][] = [];
    const refresh = () => frames.forEach(([k, bg]) => bg.setStrokeStyle(k === this.boost ? 4 : 2, k === this.boost ? 0x3f9a3a : 0xc79a3e));
    POWER_KINDS.forEach((kind, i) => {
      const def = POWERS[kind];
      const afford = jar >= def.price;
      const b = this.add.container((i - 1.5) * 124, 0).setAlpha(afford ? 1 : 0.5);
      const bg = this.add.rectangle(0, 0, 114, 50, 0xfbf6ea, 0.94).setInteractive({ useHandCursor: true });
      const icon = this.art(this.add.image(-36, 0, `pw-${kind}`), 0.95);
      const font = { fontFamily: 'Arial, sans-serif', fontStyle: 'bold', color: '#16202a', resolution: RENDER_SCALE };
      const name = this.add.text(-14, -9, short[kind], { ...font, fontSize: '15px' }).setOrigin(0, 0.5);
      const price = this.add.text(-14, 10, `${def.price} treats`, { ...font, fontSize: '12px', fontStyle: 'normal' }).setOrigin(0, 0.5);
      b.add([bg, icon, name, price]);
      c.add(b);
      frames.push([kind, bg]);
      bg.on('pointerdown', () => {
        this.uiTap = true;
        if (!afford) {
          this.toast(`${def.name} needs ${def.price} treats in the jar`, color);
          return;
        }
        if (this.boostFree) {
          this.toast(`Your free ${POWERS[this.boost!].name} comes on when you start`, color);
          return;
        }
        this.boost = this.boost === kind ? undefined : kind;
        refresh();
        if (this.boost) this.toast(`${def.name} comes on when you start`, color);
      });
    });
    if (this.boost && !this.boostFree && jar < POWERS[this.boost].price) this.boost = undefined;
    refresh();
    // Retrying a level just lost: a free bonus for a short video (a few a day, phone app only)
    if (lostOn === this.level.id && !this.boostFree && rewardedReady() && freeBonusLeft()) {
      const font = { fontFamily: 'Arial, sans-serif', fontStyle: 'bold', color: '#16202a', resolution: RENDER_SCALE };
      const bg = this.add.rectangle(0, 48, 300, 34, 0xffe9a8, 0.96).setStrokeStyle(2, 0xc79a3e).setInteractive({ useHandCursor: true });
      const label = this.add.text(0, 48, '🎬 Watch a video for a free bonus', { ...font, fontSize: '15px' }).setOrigin(0.5);
      c.add([bg, label]);
      bg.on('pointerdown', () => {
        this.uiTap = true;
        bg.disableInteractive();
        watchForBonus((earned) => {
          if (!earned || this.state !== 'ready') {
            bg.setInteractive({ useHandCursor: true });
            return;
          }
          const kind = Phaser.Utils.Array.GetRandom([...POWER_KINDS]);
          this.boost = kind;
          this.boostFree = true;
          refresh();
          bg.destroy();
          label.destroy();
          this.toast(`Free ${POWERS[kind].name}! It comes on when you start`, color);
        });
      });
    }
    this.boostUi = c;
  }

  // ---------- Ghost run: race your own best (ghost.ts) ----------

  /** A level run (not the tutorial, a boss chase or the Daily Trail) records itself, and races the best one so far. */
  private startGhost(): void {
    this.ghost?.sprite.destroy();
    this.ghost?.label.destroy();
    this.ghost = undefined;
    this.ghostRec = undefined;
    if (this.tut || this.boss || this.daily) return;
    this.ghostRec = { ms: 0, d: [], h: [] };
    const run = loadGhost(this.level.id);
    if (!run) return;
    const sprite = this.add.sprite(-200, 0, this.petSprite.texture.key, this.petSprite.frame.name).setOrigin(this.petSprite.originX, 1).setAlpha(0.38).setTint(0xcfe8ff).setDepth(1.95).setVisible(false);
    const label = this.add
      .text(-200, 0, `Best ${runTime(run.ms)}`, { fontFamily: 'Arial, sans-serif', fontSize: '12px', fontStyle: 'bold', color: '#ffffff', resolution: RENDER_SCALE })
      .setOrigin(0.5, 1)
      .setAlpha(0.8)
      .setShadow(0, 1, 'rgba(0,0,0,0.5)', 2)
      .setDepth(1.96)
      .setVisible(false);
    this.ghost = { run, sprite, label };
  }

  /** Each frame of a run: a sample every GHOST_STEP_MS, and the ghost moved to where the best run was at this time. */
  private updateGhost(deltaMs: number): void {
    const rec = this.ghostRec;
    if (!rec) return;
    rec.ms += deltaMs;
    const air = Math.max(0, this.groundAt(this.pet.x) - (this.pet.y + this.pet.height / 2));
    while (rec.d.length * GHOST_STEP_MS <= rec.ms) {
      rec.d.push(Math.round(this.distancePx));
      rec.h.push(Math.round(air));
    }
    const g = this.ghost;
    if (!g) return;
    const at = ghostAt(g.run, rec.ms);
    const x = at ? PET.homeX + (at.d - this.distancePx) : NaN;
    // only on the plain trail: in the 3D horizon runs, the rocket pack or the sky it would be in the wrong place
    const show = !!at && x > -80 && x < GAME_WIDTH + 80 && !this.horizon && !this.rocket && !this.inSky && Math.abs(x - this.pet.x) > 6;
    g.sprite.setVisible(show);
    g.label.setVisible(show);
    if (!show || !at) return;
    const sp = this.petSprite;
    if (g.sprite.texture.key !== sp.texture.key || g.sprite.frame.name !== sp.frame.name) g.sprite.setTexture(sp.texture.key, sp.frame.name);
    const y = this.groundAt(x) - at.h;
    g.sprite.setPosition(x, y).setScale(sp.scaleX, sp.scaleY).setFlipX(false);
    g.label.setPosition(x, y - sp.displayHeight - 4);
  }

  /** At the end of a run: a faster finish becomes the level's ghost. */
  private endGhost(won: boolean): void {
    const rec = this.ghostRec;
    this.ghostRec = undefined;
    this.ghost?.sprite.setVisible(false);
    this.ghost?.label.setVisible(false);
    if (!rec || !won || rec.d.length < 20) return;
    const had = this.ghost?.run;
    if (offerGhost(this.level.id, { ms: Math.round(rec.ms), d: rec.d, h: rec.h }) && had) {
      this.toast(`New best time ${runTime(rec.ms)}! (${((had.ms - rec.ms) / 1000).toFixed(1)} s faster than your ghost)`, this.darkSky ? '#fff8e8' : '#1d2b1f');
    }
  }

  // ---------- Secrets: the F-E-T-C-H letters and sniff spots ----------

  /** Where this run's letters and sniff spots go. */
  private planSecrets(): void {
    const goal = this.level.goalMeters * SCORE.pixelsPerMeter;
    this.letterPlan = [...LETTERS].map((ch, i) => ({ ch, at: goal * LETTER_AT[i] }));
    this.sniffPlan = [];
    // On a level with plain trail to stop on, one letter is buried under a sniff spot
    const plain = !this.level.dig?.burrow && !(this.level.horizon && this.level.horizon.lengthM > 400) && !this.level.gravity;
    if (plain) {
      const [l] = this.letterPlan.splice(Phaser.Math.Between(1, 3), 1);
      this.sniffPlan.push({ at: l.at, prize: { kind: 'letter', ch: l.ch } });
      this.sniffPlan.push({ at: goal * SNIFF_PRIZE_AT, prize: Math.random() < 0.5 ? { kind: 'gold' } : { kind: 'power' } });
      this.sniffPlan.sort((a, b) => a.at - b.at);
    }
  }

  /** The five letters along the top, gold once found. */
  private addLetterHud(): void {
    this.letterIcons = [...LETTERS].map((ch, i) =>
      this.add
        .text(SAFE_X + 232 + i * 25, 70, ch, { fontFamily: 'Arial, sans-serif', fontSize: '16px', fontStyle: 'bold', padding: { x: 5, y: 2 }, resolution: RENDER_SCALE })
        .setOrigin(0.5)
        .setDepth(20),
    );
    this.refreshLetterHud();
  }

  private refreshLetterHud(popped?: string): void {
    this.letterIcons.forEach((t, i) => {
      const ch = LETTERS[i];
      const got = this.lettersFound.includes(ch);
      // on a replay with the chest on, letters found before show pale gold until grabbed again
      const pale = got && this.lettersAgain !== undefined && !this.lettersAgain.includes(ch);
      t.setColor(got ? '#fffbe8' : 'rgba(255,255,255,0.8)').setBackgroundColor(pale ? 'rgba(184,134,11,0.4)' : got ? 'rgba(184,134,11,0.95)' : 'rgba(22,32,42,0.35)');
      if (ch === popped) this.tweens.add({ targets: t, scale: { from: 1.8, to: 1 }, duration: 380, ease: 'Back.easeOut' });
    });
  }

  /** Letters come due as the run goes on; a buried one that never got its sniff spot rides on the treats instead. */
  private updateSecrets(): void {
    while (this.letterPlan.length && this.distancePx >= this.letterPlan[0].at) this.lettersDue.push(this.letterPlan.shift()!.ch);
    const sp = this.sniffPlan[0];
    if (sp && this.distancePx > sp.at + 220 * SCORE.pixelsPerMeter) {
      this.sniffPlan.shift();
      if (sp.prize.kind === 'letter') this.lettersDue.push(sp.prize.ch);
    }
  }

  /** Turns a treat into the next letter that's due. */
  private letterInto(t?: Img): void {
    if (!t?.active || this.tut || !this.lettersDue.length) return;
    const ch = this.lettersDue.shift()!;
    t.setTexture(`letter-${ch}`).clearTint().setData('letter', ch);
    this.art(t, 1.05);
    this.roomyTreat(t);
    this.treatsSpawned -= 1;
    // one found on an earlier run shows faintly (still worth a few points)
    // (on a replay with the daily replay chest still to win, it shows bright: it counts again)
    if (this.lettersFound.includes(ch) && this.lettersAgain === undefined) t.setAlpha(0.55);
    this.tweens.add({ targets: t, y: t.y - 6, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.hint('letter', 'A letter! Find all of F-E-T-C-H on this level');
  }

  /** The trail's treats are left behind (a tunnel or a run into the screen begins): they don't count, and their letters come again. */
  private leaveTreatsBehind(): void {
    this.treats.children.each((c) => {
      const t = c as Img;
      const ch = t.getData('letter') as string | undefined;
      if (ch) this.lettersDue.unshift(ch);
      else if (!t.getData('golden') && !t.getData('power')) this.treatsSpawned -= 1;
      return true;
    });
  }

  private collectLetter(ch: string, x: number, y: number): void {
    const ring = this.add.circle(x, y, 12, 0xffffff, 0).setStrokeStyle(4, 0xf2c14e).setDepth(5);
    this.tweens.add({ targets: ring, scale: 3.5, alpha: 0, duration: 400, onComplete: () => ring.destroy() });
    if (this.lettersFound.includes(ch)) {
      this.bonus += SCORE.treat;
      if (this.lettersAgain === undefined || this.lettersAgain.includes(ch)) {
        sfx.crunch();
        return;
      }
      // a replay: the letter lights up again, and all five in one run win the daily replay chest
      this.lettersAgain += ch;
      this.refreshLetterHud(ch);
      sfx.ding();
      if ([...LETTERS].every((c) => this.lettersAgain!.includes(c))) {
        this.lettersAgain = undefined;
        takeReplayChest(this.level.id);
        this.progress.bonusTreats += LETTER_REPLAY_CHEST;
        saveProgress(this.progress);
        this.refreshLetterHud();
        this.toast(`F-E-T-C-H again! Today's replay chest: +${LETTER_REPLAY_CHEST} treats`, '#b8860b');
        this.confetti(false);
        this.petSound(2);
      } else {
        this.toast(`${ch} again! Grab all five this run for a treat chest`, '#b8860b');
      }
      return;
    }
    this.lettersFound += ch;
    this.progress.letters[this.level.id] = [...LETTERS].filter((c) => this.lettersFound.includes(c)).join('');
    this.refreshLetterHud(ch);
    sfx.ding();
    if (allLetters(this.progress, this.level.id)) {
      this.progress.bonusTreats += LETTER_CHEST;
      this.toast(`F-E-T-C-H! A treat chest: +${LETTER_CHEST} treats`, '#b8860b');
      // (mid-run: it lands, then fades away)
      this.confetti(false);
      this.petSound(2);
    } else {
      this.toast(`You found the letter ${ch}!`, '#b8860b');
    }
    saveProgress(this.progress);
  }

  /** A sniff spot on the trail: stop on it (hold) and the pet digs up what's buried there. */
  private spawnSniff(x: number, prize: SniffPrize): void {
    const gy = this.groundAt(x);
    const img = this.art(this.add.image(x, gy + 4, 'sniff-spot').setOrigin(0.5, 1).setDepth(1.02), 1.4);
    this.tweens.add({ targets: img, alpha: { from: 0.6, to: 1 }, scaleY: img.scaleY * 1.12, duration: 380, yoyo: true, repeat: -1 });
    const touch = this.sys.game.device.input.touch;
    const label = this.add
      .text(x, 0, touch ? 'Hold to sniff!' : 'Hold ← to sniff!', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#fff8e8',
        backgroundColor: 'rgba(150,104,20,0.9)',
        padding: { x: 7, y: 3 },
        resolution: RENDER_SCALE,
      })
      .setOrigin(0.5, 1)
      .setDepth(10);
    // the glow covers everywhere a stop counts: a little short of the spot and further past it
    const zone = this.add.ellipse(x, gy + 2, SNIFF_REACH + SNIFF_PAST, 14, 0xffe08a, 0.35).setStrokeStyle(2, 0xffffff, 0.8).setDepth(0.99);
    this.sniff = { img, label, zone, prize, done: false, cue: false };
    this.hint('sniff', touch ? 'Something smells good! Hold your finger down to stop on the sparkles' : 'Something smells good! Hold ← to stop on the sparkles');
  }

  private updateSniff(dx: number): void {
    const sn = this.sniff;
    if (!sn) return;
    sn.img.x -= dx;
    sn.img.y = this.groundAt(sn.img.x) + 4;
    sn.label.setPosition(sn.img.x, sn.img.y - 34 + Math.sin(performance.now() / 130) * 3).setVisible(!sn.done);
    sn.zone.setPosition(sn.img.x + (SNIFF_PAST - SNIFF_REACH) / 2, sn.img.y - 2).setVisible(!sn.done);
    // An early cue: "Hold now!" once it's time to put a finger down to stop on it
    if (!sn.done) {
      const ahead = sn.img.x - this.pet.x;
      const touch = this.sys.game.device.input.touch;
      const lead = this.speed * (BRAKE.stopS / 2 + (touch ? 0.45 : 0.3));
      const cue = !this.braking && ahead < lead + SNIFF_REACH && ahead > -SNIFF_PAST * 0.5;
      if (cue !== sn.cue) {
        sn.cue = cue;
        sn.label.setText(cue ? (touch ? 'Hold now!' : 'Hold \u2190 now!') : touch ? 'Hold to sniff!' : 'Hold \u2190 to sniff!');
        sn.label.setBackgroundColor(cue ? 'rgba(200,60,30,0.95)' : 'rgba(150,104,20,0.9)');
        sn.zone.setFillStyle(0xffe08a, cue ? 0.6 : 0.35);
      }
    }
    if (!sn.done && this.inSniffZone(sn.img.x) && this.speed < GREET.stopSpeed && this.grounded && !this.chasing) {
      sn.done = true;
      this.digUp(sn.img.x, sn.img.y, sn.prize);
    } else if (!sn.done && sn.img.x < this.pet.x - SNIFF_PAST) {
      sn.done = true;
      // a missed letter isn't lost: it turns up on the trail later
      if (sn.prize.kind === 'letter') this.lettersDue.push(sn.prize.ch);
      this.toast('Missed the sniff spot!', this.darkSky ? '#fff8e8' : '#1d2b1f');
    }
    if (sn.img.x < -80) {
      sn.img.destroy();
      sn.label.destroy();
      sn.zone.destroy();
      this.sniff = undefined;
    }
  }

  /** Is the pet where a stop counts for the sniff spot at x (a little short of it, or further past it)? */
  private inSniffZone(x: number): boolean {
    const d = this.pet.x - x;
    return d > -SNIFF_REACH && d < SNIFF_PAST;
  }

  /**
   * A finger going down now should slow the pet at once: a sniff spot is
   * coming up (or the pet is on it) and there's nothing to jump in between.
   */
  private sniffBrakeNow(): boolean {
    const sn = this.sniff;
    if (!sn || sn.done || this.chasing || this.horizon || this.rocket || this.brakeSpent) return false;
    const ahead = sn.img.x - this.pet.x;
    if (ahead < -SNIFF_PAST || ahead > this.speed * SNIFF_QUICK_S + SNIFF_REACH) return false;
    let blocked = false;
    this.obstacles.children.each((c) => {
      const o = c as Img;
      if (o.x + o.displayWidth / 2 > this.pet.x - this.petW / 2 && o.x - o.displayWidth / 2 < sn.img.x) blocked = true;
      return true;
    });
    return !blocked;
  }

  /** Sniff, sniff, dig: the prize pops up out of the ground. */
  private digUp(x: number, y: number, prize: SniffPrize): void {
    this.dust(8);
    sfx.slide();
    this.petSound(1);
    const key = prize.kind === 'letter' ? `letter-${prize.ch}` : prize.kind === 'gold' ? (this.choice.species === 'cat' ? 'fish' : 'bone') : 'power-bone';
    const img = this.art(this.add.image(x, y - 8, key).setDepth(5), prize.kind === 'gold' ? 1.6 : 1.1);
    if (prize.kind === 'gold') img.setTint(0xffd24a);
    this.tweens.add({ targets: img, y: y - 80, duration: 420, ease: 'Quad.easeOut', onComplete: () => this.tweens.add({ targets: img, alpha: 0, scale: img.scale * 1.4, duration: 300, onComplete: () => img.destroy() }) });
    this.time.delayedCall(300, () => {
      if (this.state !== 'playing') return;
      if (prize.kind === 'letter') this.collectLetter(prize.ch, x, y - 60);
      else if (prize.kind === 'gold') {
        this.bonus += CLIMB.goldenBonus;
        this.toast(`Buried treasure! +${CLIMB.goldenBonus}`, '#b8860b');
        sfx.ding();
      } else this.startPower(this.nextPowerKind());
    });
  }

  // ---------- Burrow Run: deep caves, pebbles, moles, crystals ----------

  /** A deeper hole in the tunnel floor: swipe down on it to dig into a dark cave full of bones. */
  private spawnDeepSpot(x: number): void {
    const img = this.art(this.add.image(x, this.groundAt(x) + 5, 'deep-hole').setOrigin(0.5, 1).setDepth(1.02));
    const touch = this.sys.game.device.input.touch;
    const label = this.add
      .text(x, 0, touch ? 'Swipe down to dig deeper!' : 'Press ↓ to dig deeper!', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#eaffc8',
        backgroundColor: 'rgba(30,20,10,0.88)',
        padding: { x: 7, y: 3 },
        resolution: RENDER_SCALE,
      })
      .setOrigin(0.5, 1)
      .setDepth(10);
    this.deepSpot = { img, label };
    this.lastDeepAt = this.distancePx;
    this.hint('deep', 'A deeper hole! Dig down for more bones (it’s dark down there)');
  }

  /** Each frame underground: the deeper hole, the deep cave's end, falling pebbles and moles. */
  private updateBurrow(dx: number): void {
    const ds = this.deepSpot;
    if (ds) {
      ds.img.x -= dx;
      ds.label.setPosition(ds.img.x, ds.img.y - 26 + Math.sin(performance.now() / 130) * 3);
      if (!this.deep && this.sliding && this.grounded && this.pet.x - ds.img.x > -TUNNEL.digReach && this.pet.x - ds.img.x < TUNNEL.digPast) this.enterDeep();
      else if (ds.img.x < -90) {
        ds.img.destroy();
        ds.label.destroy();
        this.deepSpot = undefined;
      }
    }
    const d = this.deep;
    if (d && d.endAt > 0 && this.distancePx >= d.endAt) this.exitDeep();
    // pebbles let go of the ceiling when the pet is about a second away, and land on the floor ahead of it
    this.obstacles.children.each((c) => {
      const o = c as Img;
      if (!o.getData('pebble') || o.getData('fallen') || o.x - this.pet.x > this.speed * 0.95 + 40) return true;
      o.setData('fallen', true);
      this.tweens.killTweensOf(o);
      o.setAngle(0);
      const floor = this.groundAt(o.x) - OBSTACLES.rock.lift;
      this.tweens.add({
        targets: o,
        y: floor,
        duration: 340,
        ease: 'Quad.easeIn',
        onUpdate: () => (o.y = Math.min(o.y, this.groundAt(o.x) - OBSTACLES.rock.lift)),
        onComplete: () => {
          for (let i = 0; i < 5; i++) {
            const puff = this.add.circle(o.x + Phaser.Math.Between(-12, 12), floor + 14, Phaser.Math.Between(3, 6), 0xc8a880, 0.8).setDepth(1.5);
            this.tweens.add({ targets: puff, y: puff.y - Phaser.Math.Between(6, 16), scale: 2, alpha: 0, duration: 420, onComplete: () => puff.destroy() });
          }
        },
      });
      const sh = o.getData('shade') as Img | undefined;
      if (sh?.active) this.tweens.add({ targets: sh, alpha: 0.6, scaleX: sh.scaleX * 1.4, duration: 340 });
      return true;
    });
    this.moles = this.moles.filter((m) => {
      m.x -= dx;
      if (m.x > -60) return true;
      this.tweens.killTweensOf(m.list);
      m.destroy();
      return false;
    });
  }

  /** The tunnel's ceiling line for this pet (bigger pets get a higher one). */
  private ceiling(): number {
    return this.tunnel?.ceiling ?? TUNNEL_CEILING;
  }

  /** A pebble hanging from the ceiling with its shadow on the floor; it drops as the pet comes. */
  private spawnPebble(x: number): void {
    const o = this.addObstacle(x, this.ceiling() + 18, 'rock');
    o.setData('pebble', true);
    this.tweens.add({ targets: o, angle: { from: -5, to: 5 }, duration: 120, yoyo: true, repeat: -1 });
    const w = artBox(this, 'rock').w / resOf(this, 'rock');
    const shade = this.add.image(x, this.groundAt(x), 'shadow').setDisplaySize(w * 0.9, 7).setAlpha(0.3).setDepth(0.97);
    this.addDecor(shade);
    o.setData('shade', shade);
    this.lastObstacleEnd = Math.max(this.lastObstacleEnd, this.distancePx + x + w / 2);
    this.hint('pebble', 'Pebbles drop from the ceiling! Jump them once they land');
  }

  private enterDeep(): void {
    this.challengeEvent('deep');
    const ds = this.deepSpot;
    if (ds) {
      ds.img.destroy();
      ds.label.destroy();
      this.deepSpot = undefined;
    }
    const k = Math.max(1, this.baseSpeed / 300);
    // (endAt is set once the fade is done; until then the cave isn't over)
    this.deep = { endAt: -1, golden: false };
    this.dust(10);
    sfx.slide();
    const cam = this.cameras.main;
    cam.fadeOut(150, 10, 8, 20);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (this.state !== 'playing' || !this.deep || !this.tunnel) return;
      this.deep.endAt = this.distancePx + DEEP_PX * k;
      this.leaveTreatsBehind();
      for (const g of [this.obstacles, this.treats, this.decor]) g.clear(true, true);
      this.tunnel.strip.setTint(0x8a7ab0);
      if (!this.nightLight) this.nightLight = this.add.image(0, 0, paintNightLight(this)).setDepth(3.5);
      this.followPet();
      this.glowworms(GAME_WIDTH * 0.3);
      this.glowworms(GAME_WIDTH * 0.75);
      this.nextSpawnIn = 300;
      cam.fadeIn(220, 10, 8, 20);
      this.toast('Down into the glow-worm cave!', '#eaffc8');
    });
  }

  private exitDeep(): void {
    this.deep = undefined;
    const cam = this.cameras.main;
    cam.fadeOut(150, 10, 8, 20);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (!this.tunnel) return;
      this.leaveTreatsBehind();
      for (const g of [this.obstacles, this.treats, this.decor]) g.clear(true, true);
      this.tunnel.strip.clearTint();
      if (!this.level.dark) {
        this.nightLight?.destroy();
        this.nightLight = undefined;
      }
      this.nextSpawnIn = 300;
      this.calmUntil = this.time.now + CALM_AFTER_MS;
      cam.fadeIn(220, 10, 8, 20);
      this.dust(8);
      this.toast('Back up to the main tunnel', '#fff8e8');
    });
  }

  /** Glow-worms on the cave ceiling, over the dark (they light themselves). */
  private glowworms(x: number): void {
    for (let i = 0; i < 4; i++) {
      const g = this.art(this.add.image(x + Phaser.Math.Between(0, 380), this.ceiling() + Phaser.Math.Between(4, 40), 'glowworm').setDepth(3.6), Phaser.Math.FloatBetween(0.6, 1.1));
      this.addDecor(g);
      this.tweens.add({ targets: g, alpha: { from: 0.45, to: 1 }, duration: Phaser.Math.Between(500, 900), yoyo: true, repeat: -1 });
    }
  }

  /** The crystal cave at the end of Burrow Run: crystals hanging from the ceiling and growing from the wall. */
  private crystals(x: number): void {
    for (let i = 0; i < 2; i++) {
      const key = `crystal-${Phaser.Math.Between(0, 2)}`;
      const top = i === 0;
      const c = this.art(this.add.image(x + Phaser.Math.Between(-60, 260), top ? this.ceiling() - 4 : GROUND_Y - Phaser.Math.Between(50, 80), key).setOrigin(0.5, 1).setDepth(0.95), Phaser.Math.FloatBetween(0.7, 1.05));
      if (top) c.setFlipY(true).setOrigin(0.5, 0);
      this.addDecor(c);
    }
    this.hint('crystals', 'The crystal cave! The ball is close');
  }

  /** In Burrow Run's tunnel: a mole pops up out of the floor ahead, and the pet wants to stare. */
  private startMole(): void {
    const x = GAME_WIDTH + 50;
    const gy = this.groundAt(x);
    const hole = this.art(this.add.image(0, 3, 'mole-hole'));
    const mole = this.art(this.add.image(0, 16, 'gopher'));
    const crop = () => {
      const h = Math.min(mole.displayHeight, 6 - (mole.y - mole.displayHeight / 2));
      mole.setVisible(h > 0.5);
      if (h > 0.5) mole.setCrop(0, 0, mole.width, h / mole.scaleY);
    };
    crop();
    const m = this.add.container(x, gy, [mole, hole]).setDepth(0.98);
    this.moles.push(m);
    this.tweens.add({ targets: mole, y: -6, duration: 320, yoyo: true, hold: 700, repeat: -1, repeatDelay: 300, delay: 200, onUpdate: crop });
    this.stare('A mole! Swipe up!');
  }

  // ---------- Treat streak ----------

  private streakMult(): number {
    return 1 + STREAK.steps.filter((n) => this.streak >= n).length;
  }

  /** A treat caught: the streak grows, and from x2 up each treat scores extra points. */
  private addToStreak(): void {
    const before = this.streakMult();
    this.streak += 1;
    this.streakBest = Math.max(this.streakBest, this.streak);
    const m = this.streakMult();
    if (m > 1) this.bonus += (m - 1) * SCORE.treat;
    if (m > before) {
      this.streakText.setText(`x${m} streak`).setVisible(true);
      this.tweens.add({ targets: this.streakText, scale: { from: 1.8, to: 1 }, duration: 380, ease: 'Back.easeOut' });
      this.toast(`Treat streak! Treats score x${m}`, '#d6402b');
      sfx.ding();
    }
  }

  /** A bump, or a treat let past: the streak starts over. */
  private breakStreak(): void {
    if (this.streakMult() > 1) {
      const t = this.streakText;
      this.tweens.add({ targets: t, alpha: 0, duration: 300, onComplete: () => t.setVisible(false).setAlpha(1) });
    }
    this.streak = 0;
  }

  /** Side-on: a plain treat that went past the pet without being caught breaks the streak. */
  private updateMissedTreats(): void {
    if (!this.streak) return;
    const behind = this.pet.x - this.petW;
    this.treats.children.each((c) => {
      const t = c as Img;
      if (!t.active || t.getData('missed') || t.x > behind) return true;
      t.setData('missed', true);
      if (!t.getData('letter') && !t.getData('golden') && !t.getData('power') && !t.getData('pickup')) this.breakStreak();
      return true;
    });
  }

  // ---------- Save me ----------

  /**
   * The last paw is gone: once a run, the game stops and offers to keep going
   * from right here, for treats from the jar or a short video (phone app).
   * False when it can't be offered (the run ends as usual).
   */
  private offerSaveMe(): boolean {
    if (this.saveOffered || this.boss || this.tut || this.state !== 'playing') return false;
    const video = rewardedReady();
    if (this.progress.bonusTreats < SAVE_ME.treats && !video) return false;
    this.saveOffered = true;
    sfx.bonk();
    this.paws = 0;
    this.updatePaws();
    // everything stops where it is
    this.paused = true;
    this.physics.pause();
    this.tweens.pauseAll();
    this.time.paused = true;
    this.anims.pauseAll();
    this.weather.forEach((w) => w.pause());
    this.pauseBtn?.setVisible(false);
    this.petSprite.setTint(dim(this.look.tint ?? 0xffffff));
    const unfreeze = () => {
      this.paused = false;
      this.time.paused = false;
      this.petSprite.setTint(this.look.tint ?? 0xffffff);
      if (this.look.tint === undefined) this.petSprite.clearTint();
    };
    const no = () => {
      unfreeze();
      this.physics.resume();
      this.tweens.resumeAll();
      // (the animation clock is shared by the whole game: left paused, the next
      // level started with the pet frozen mid-stride until a pause and resume)
      this.anims.resumeAll();
      this.weather.forEach((w) => w.resume());
      this.endRun('Bonk!');
    };
    track('save_me_offer', { level: this.level.id, video, treats: this.progress.bonusTreats >= SAVE_ME.treats });
    openSaveMe(this.cardHost(), { price: SAVE_ME.treats, video, seconds: SAVE_ME.seconds }, {
      treats: () => {
        track('save_me_treats', { level: this.level.id, price: SAVE_ME.treats });
        this.progress.bonusTreats -= SAVE_ME.treats;
        saveProgress(this.progress);
        unfreeze();
        this.saveMe();
      },
      video: () => showRewarded((earned) => {
        track('video_reward', { placement: 'saveme', earned });
        if (!earned) return no();
        unfreeze();
        this.saveMe();
      }),
      no,
    });
    return true;
  }

  /** Saved: all paws back, the trail just ahead cleared, a moment of blinking, and off again. */
  private saveMe(): void {
    this.paused = true;
    this.resume();
    this.pauseBtn?.setVisible(true);
    this.paws = PAWS;
    this.updatePaws();
    this.pawIcons.forEach((p) => this.tweens.add({ targets: p, scale: { from: 1.7, to: 1 }, duration: 320, ease: 'Back.easeOut' }));
    if (this.distraction) this.clearDistraction();
    // clear the way
    this.obstacles.children.each((c) => {
      const o = c as Img;
      if (o.active && o.x < this.pet.x + SAVE_ME.clearPx) {
        o.setData('safe', true).setData('knocked', true);
        this.tweens.add({ targets: o, alpha: 0, duration: 250, onComplete: () => o.destroy() });
      }
      return true;
    });
    this.horizon?.clearNear(SAVE_ME.clearPx);
    this.safeUntil = this.time.now + SAVE_ME.safeMs;
    this.tweens.add({ targets: this.petSprite, alpha: 0.35, duration: 150, yoyo: true, repeat: Math.floor(SAVE_ME.safeMs / 300) - 1, onComplete: () => this.petSprite.setAlpha(1) });
    this.setSpeedFactor(1, 300);
    sfx.ding();
    this.petSound(2);
    this.toast('Saved! Keep going!', '#1f6f2a');
  }

  // ---------- Mini-challenges (challenges.ts) and warning signs ----------

  /** This level's two challenges, and their counter at the top right (shown once the run starts). */
  private setupChallenges(): void {
    this.chalHud.forEach((c) => c.destroy());
    this.chalHud = [];
    this.chalReady?.destroy();
    this.chalReady = undefined;
    const id = this.level.id;
    const list = this.boss || this.daily ? [] : challengesFor(this.level.name);
    this.chal = list.map((c, i) => ({ c, n: 0, done: false, before: challengeDone(this.progress, id, i) }));
    const right = GAME_WIDTH - SAFE_X - 20;
    this.chal.forEach((_, i) => {
      const box = this.add.container(right, CHALLENGE_HUD.y + i * CHALLENGE_HUD.gap).setDepth(20).setVisible(false);
      const bg = this.add.rectangle(0, 0, CHALLENGE_HUD.width, 22, 0x16202a, 0.55).setOrigin(1, 0.5);
      const text = this.add
        .text(-8, 0, '', { fontFamily: 'Arial, sans-serif', fontSize: '14px', fontStyle: 'bold', color: '#fff8e8', resolution: RENDER_SCALE })
        .setOrigin(1, 0.5);
      box.add([bg, text]);
      box.setData('bg', bg).setData('text', text);
      this.chalHud.push(box);
    });
    this.refreshChallenges();
  }

  private refreshChallenges(popped?: number): void {
    this.chal.forEach((ch, i) => {
      const box = this.chalHud[i];
      if (!box) return;
      const bg = box.getData('bg') as Rect;
      const text = box.getData('text') as Phaser.GameObjects.Text;
      const tick = ch.done || ch.before;
      text.setText(`${tick ? '✔' : '\u{1F3AF}'} ${ch.c.text}   ${Math.min(ch.n, ch.c.count)}/${ch.c.count}`).setAlpha(ch.before && !ch.done ? 0.75 : 1);
      bg.setSize(text.width + 16, 22).setFillStyle(ch.done ? 0x2f7d32 : 0x16202a, ch.done ? 0.85 : ch.before ? 0.35 : 0.55);
      if (i === popped) this.tweens.add({ targets: box, scale: { from: ch.done ? 1.35 : 1.15, to: 1 }, duration: 300, ease: 'Back.easeOut' });
    });
  }

  /** Under "Tap to run": what this level's challenges are. */
  private showChallengesReady(): void {
    this.chalReady?.destroy();
    this.chalReady = undefined;
    if (!this.chal.length || (this.level.id === 1 && !tutorialDone())) return;
    const line = this.chal.map((ch) => `${ch.before ? '✔' : '\u{1F3AF}'} ${ch.c.text}`).join('      ');
    this.chalReady = this.add
      .text(GAME_WIDTH / 2, 356, `Challenges:   ${line}`, {
        fontFamily: 'Arial, sans-serif',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#fff8e8',
        backgroundColor: 'rgba(22,32,42,0.6)',
        padding: { x: 12, y: 5 },
        resolution: RENDER_SCALE,
      })
      .setOrigin(0.5)
      .setDepth(20);
  }

  /** Something happened that a challenge might count (see the list in challenges.ts). */
  private challengeEvent(ev: string): void {
    if (this.state !== 'playing' || this.tut) return;
    this.chal.forEach((ch, i) => {
      if (ch.done || !counts(ch.c, ev)) return;
      ch.n += 1;
      if (ch.n >= ch.c.count) {
        ch.done = true;
        sfx.ding();
        if (!ch.before) {
          markChallenge(this.progress, this.level.id, i);
          this.progress.bonusTreats += CHALLENGE_TREATS;
          saveProgress(this.progress);
          this.toast(`Challenge done! +${CHALLENGE_TREATS} treats`, '#b8860b');
          this.confetti(false);
        } else {
          this.toast('Challenge done again!', '#b8860b');
        }
      }
      this.refreshChallenges(i);
    });
  }

  // ---------- Lily pad chains and duck families (swimming) ----------

  /** How far apart a chain's pads are: one hop out of the water at full speed. */
  private lilyPitch(): number {
    const v = -PET.jumpVelocity * SPECIES[this.choice.species].swimHop;
    return Math.max(150, this.baseSpeed) * ((2 * v) / this.physics.world.gravity.y);
  }

  /**
   * Four big lily pads in a row, one hop apart: hop up onto the first and on
   * along them, pad to pad, running at full speed instead of swimming, with
   * treats over each hop. All four is a hop chain bonus.
   */
  private spawnLilyChain(x: number): void {
    const pitch = this.lilyPitch();
    const pads: Img[] = [];
    const v = -PET.jumpVelocity * SPECIES[this.choice.species].swimHop;
    const top = (v * v) / (2 * this.physics.world.gravity.y);
    for (let i = 0; i < 4; i++) {
      // (the first is bigger: hopping up onto it out of the water lands a little short)
      const W = i ? 130 : 170;
      const left = x + i * pitch - (i ? 0 : 40);
      const pad = this.art(this.add.image(left, SURFACE_Y + 3, 'lily')).setOrigin(0, 0.5).setDepth(2.65);
      pad.setScale((W / pad.width) * (pad.scaleX / Math.abs(pad.scaleX)), (W / pad.width) * 0.9);
      pad.setData('pad', true);
      pads.push(pad);
      this.ledges.push({ img: pad, pillars: [], w: W, top: SURFACE_Y - 3 });
      // treats over the hop to the next pad
      if (i < 3) {
        for (const f of [0.3, 0.5, 0.7]) {
          this.addTreat(left + W / 2 + pitch * f, SURFACE_Y - 3 - 4 * top * f * (1 - f) - this.petH * 0.45);
        }
      }
    }
    this.chain = { pads, landed: new Set() };
    this.nextSpawnIn = 4 * pitch + 260;
    this.hint('lily-chain', this.say('Lily pads! Hop on and hop along them, pad to pad', 'Lily pads! Hop on (Space) and hop along them, pad to pad'));
  }

  private updateChain(): void {
    const c = this.chain;
    if (!c) return;
    const pad = this.onLedge?.img;
    if (pad && c.pads.includes(pad) && !c.landed.has(pad)) {
      c.landed.add(pad);
      this.splash(3);
      this.tweens.add({ targets: pad, y: pad.y + 3, duration: 120, yoyo: true });
      if (c.landed.size === c.pads.length) {
        this.bonus += 50;
        sfx.ding();
        this.toast('Hop chain! +50', '#1f6f2a');
        this.challengeEvent('chain');
      }
    }
    if (c.pads.every((p) => !p.active || p.x < -140)) this.chain = undefined;
  }

  /**
   * A mother duck and three ducklings paddle along ahead of the pet, a bit
   * slower than it swims, leaving a trail of treats to follow. When the pet
   * catches up they flap off out of the way, with a bonus.
   */
  private spawnDuckFamily(x: number): void {
    const imgs = ['hz-duck', 'hz-duckling', 'hz-duckling', 'hz-duckling'].map((key, i) => {
      const img = this.art(this.add.image(x - i * (i ? 26 : 0) - (i ? 20 : 0), SURFACE_Y + 9, key), 1.2).setOrigin(0.5, 1).setDepth(1.96);
      return img;
    });
    this.duckFamily = { imgs, dropMs: 0, done: false };
    this.nextSpawnIn = 1800;
    this.hint('duck-family', 'A duck family! Follow their trail of treats');
  }

  private updateDuckFamily(dt: number): void {
    const f = this.duckFamily;
    if (!f) return;
    if (f.done) {
      if (f.imgs.every((d) => !d.active)) this.duckFamily = undefined;
      return;
    }
    // they paddle forward at about half the pet's pace, so it slowly catches up
    const dx = this.speed * dt * 0.5;
    f.imgs.forEach((d, i) => {
      d.x -= dx;
      d.y = SURFACE_Y + 9 + Math.sin(this.time.now / 260 + i) * 1.5;
    });
    // a treat bobbing behind the last duckling now and then
    f.dropMs -= dt * 1000;
    const last = f.imgs[f.imgs.length - 1];
    const wx = this.distancePx + last.x - 30;
    const inWater = this.waters.some((w) => wx > w.from + SWIM.bankPx && wx < w.to - SWIM.bankPx);
    if (f.dropMs <= 0 && inWater && last.x < GAME_WIDTH) {
      f.dropMs = 320;
      this.addTreat(last.x - 30, SURFACE_Y - 24);
    }
    // caught up: they flap off out of the way
    if (f.imgs[0].x - this.pet.x < 150 || !inWater) {
      f.done = true;
      const caught = f.imgs[0].x - this.pet.x < 150;
      f.imgs.forEach((d, i) => {
        this.tweens.add({ targets: d, x: d.x + 160 + i * 30, y: d.y - 160 - i * 20, alpha: 0, angle: -20, duration: 900, delay: i * 80, ease: 'Quad.easeOut', onComplete: () => d.destroy() });
      });
      this.splash(6);
      if (caught) {
        this.bonus += 30;
        sfx.ding();
        this.toast('Quack! Thanks for following! +30', '#1f6f2a');
        this.challengeEvent('ducks');
      }
    }
  }

  // ---------- Near things ----------

  /** Now and then something right in front of the camera whips past (a side-on trail only). */
  private updateNear(dx: number, deltaMs: number): void {
    for (const n of this.nears) n.x -= dx * NEAR.speed;
    this.nears = this.nears.filter((n) => {
      if (n.x > -80) return true;
      n.destroy();
      return false;
    });
    if (!this.nearKey || this.tut || this.horizon || this.horizonAt < Infinity || this.tunnel || this.rocket) return;
    // (none in the last stretch: one must be off the screen before the pet reaches the ball and stops, or it stands over the win)
    if (this.goalPx() - this.distancePx < this.nearClearPx()) return;
    this.nearInMs -= deltaMs;
    if (this.nearInMs > 0) return;
    this.nearInMs = Phaser.Math.Between(NEAR.everyS[0] * 1000, NEAR.everyS[1] * 1000);
    const img = this.art(this.add.image(GAME_WIDTH + 70, GAME_HEIGHT + 6, this.nearKey)).setOrigin(0.5, 1).setDepth(2.55).setAlpha(NEAR.alpha);
    // (a little bigger or smaller, and turned around now and then, so no two look the same)
    const k = Phaser.Math.FloatBetween(1, 1.35);
    img.setScale(img.scaleX * k * (Math.random() < 0.5 ? -1 : 1), img.scaleY * k);
    this.nears.push(img);
  }

  /** How far before the ball the last near thing may come in: far enough to cross the whole screen, at its biggest, before the finish. */
  private nearClearPx(): number {
    return (GAME_WIDTH + 70 + NEAR_W * 1.35 * 0.5 + 80) / NEAR.speed + 120;
  }

  /** The win: a near thing still on the screen slips away, so nothing stands in front of the pet with the ball. */
  private clearNears(now = false): void {
    for (const n of this.nears) {
      if (now) n.destroy();
      else this.tweens.add({ targets: n, alpha: 0, duration: 220, onComplete: () => n.destroy() });
    }
    this.nears = [];
  }

  // ---------- Rides ----------

  /** A ride waits on the trail just past x: hop on (or run up to it and the pet hops on by itself). */
  private spawnRide(x: number): void {
    const def = RIDES[this.level.ride!.kind];
    this.nextRideAt = Infinity; // (set again once this one is left behind)
    const img = this.art(this.add.image(0, 0, def.key)).setOrigin(0, 1).setDepth(1.9);
    const k = img.displayWidth / def.w;
    const left = x + 60;
    const gy = this.groundAt(left + img.displayWidth / 2);
    img.setPosition(left, gy + def.sink * k);
    const anchor = this.add.image(left + def.roof[0] * k, 0, 'shadow').setVisible(false);
    const ledge: Ledge = { img: anchor, pillars: [], w: (def.roof[1] - def.roof[0]) * k, top: img.y - (def.h - def.top) * k };
    this.ledges.push(ledge);
    this.ride = { def, img, ledge, k, state: 'waiting', leftPx: RIDE.lengthM * SCORE.pixelsPerMeter, hopped: false };
    if (def.hang) this.rideCable = this.add.graphics().setDepth(1.89);
    if (this.level.ride!.kind === 'boat') this.addRideWater(left - 40);
    this.nextSpawnIn = 200;
    this.hint(`ride-${this.level.ride!.kind}`, this.say('Hop on for a ride! Tap to jump on', 'Hop on for a ride! Press Space to jump on'));
  }

  /** A boat's water: from the end of the pier (trail px) on past the boat, until the ride is over. */
  private addRideWater(screenX: number): void {
    const top = SURFACE_Y - WATER_SURFACE;
    const blend = this.textures.exists('water-cap-blend');
    const cap = blend ? 'water-cap-blend' : this.softCap();
    const fade = blend ? CAP_BLEND_FADE : CAP_FADE;
    const strip = this.add.tileSprite(0, top, GAME_WIDTH + STRIP_MARGIN * 2, GAME_HEIGHT - top, 'water').setOrigin(0, 0).setTileScale(artScale(this, 'water')).setDepth(2.6);
    const ends = [0, 1].map((i) => this.art(this.add.image(0, top, cap).setOrigin(i ? 0 : 1, 0).setFlipX(i === 1).setDepth(2.6)));
    ends.forEach((e) => e.setScale(e.scaleX, ((GAME_HEIGHT - top) / e.height) * 1.0001));
    const from = this.distancePx + screenX;
    this.ride!.water = { from, to: from + GAME_WIDTH * 2, strip, ends, fade };
  }

  /** Each frame: boarding, riding (the ride stays under the pet), the hop off, and the ride left behind. */
  private updateRide(dx: number): void {
    const r = this.ride;
    if (!r) return;
    const anchor = r.ledge.img;
    if (r.state === 'riding') {
      anchor.x += dx; // (the ledge scrolled with the trail: the ride goes along instead)
      // the pet lands near the deck's back edge: it walks up onto the deck (the ride eases
      // back under it), so its back legs stand on the ride instead of hanging off the end
      const pw = Math.max(this.petW, this.petSprite.displayWidth * 0.85);
      const want = Math.min(Math.max(pw * 0.5 + 12, r.ledge.w * 0.3), r.ledge.w - pw * 0.4);
      const gap = this.pet.x - anchor.x - want;
      if (gap < 0) anchor.x += Math.max(gap, -RIDE.settlePx);
    } else if (r.state === 'parked') anchor.x -= dx;
    r.img.x = anchor.x - r.def.roof[0] * r.k;
    const mid = r.img.x + r.img.displayWidth / 2;
    const base = this.groundAt(mid) + r.def.sink * r.k;
    const bob = r.state === 'riding' ? Math.sin(this.time.now / (r.def.key === 'ride-boat' ? 320 : 110)) * (r.def.key === 'ride-sled' ? 0.6 : 1.4) : 0;
    r.img.y = base + bob;
    const top = base - (r.def.h - r.def.top) * r.k;
    const on = this.onLedge === r.ledge;
    if (top !== r.ledge.top) {
      r.ledge.top = top;
      // (over the hills: the pet rides up and down with it)
      if (on) this.petBody.y = top - this.petBody.height;
    }
    this.drawRideCable(r.def, r.img);
    const front = this.pet.x + this.petW / 2;
    if (r.state === 'waiting') {
      const over = this.pet.x > anchor.x + 10 && this.pet.x < anchor.x + r.ledge.w;
      if (on || (over && this.petBody.bottom <= top + 6)) {
        this.startRide();
      } else if (over) {
        // came in low beside it: up onto it (and held there: the landing check looks at last frame's feet)
        this.petBody.y = top - this.petBody.height;
        this.petBody.setVelocityY(0);
        this.prevBottom = top;
        this.startRide();
      } else if (!r.hopped && this.grounded && front > r.img.x - RIDE.hopLeadPx && this.pet.x < anchor.x) {
        r.hopped = true;
        this.jump();
      }
    } else if (r.state === 'riding') {
      r.leftPx -= dx;
      if (r.water) r.water.to = this.distancePx + GAME_WIDTH + 400;
      if (r.leftPx <= 0 && on && this.grounded) this.endRide();
      // fell off (only a ride up off the ground can be fallen off): it goes on without the pet
      else if (!on && this.grounded) this.endRide(false);
    } else if (r.img.x + r.img.displayWidth < -60 && (!r.water || r.water.to - this.distancePx < -200)) {
      r.img.destroy();
      anchor.destroy();
      this.rideCable?.destroy();
      this.rideCable = undefined;
      if (r.water) {
        r.water.strip.destroy();
        r.water.ends.forEach((e) => e.destroy());
      }
      this.ride = undefined;
      const rd = this.level.ride!;
      this.nextRideAt = this.distancePx + Phaser.Math.Between(rd.everyM[0], rd.everyM[1]) * SCORE.pixelsPerMeter;
      return;
    }
    const w = r.water;
    if (w) {
      const x0 = w.from - this.distancePx;
      const x1 = w.to - this.distancePx;
      const start = x0 - w.fade;
      const span = x1 - x0 + w.fade * 2;
      w.strip.width = Math.max(1, Math.min(span, GAME_WIDTH + STRIP_MARGIN * 2));
      const sx = Phaser.Math.Clamp(-STRIP_MARGIN, start, start + span - w.strip.width);
      w.strip.x = sx;
      w.strip.tilePositionX = (sx - start + (this.time.now / 1000) * 14) / w.strip.tileScaleX;
      w.ends[0].x = x0;
      w.ends[1].x = x1;
    }
  }

  private startRide(): void {
    const r = this.ride!;
    r.state = 'riding';
    sfx.ding();
    this.petSound(1);
    this.toast(r.def.hello, this.darkSky ? '#fff8e8' : '#1d2b1f');
    this.easeRide(RIDE.speed, 700);
    this.challengeEvent('ride');
    this.nextSpawnIn = 260;
  }

  /** The ride's over: the pet hops off forward, and the ride stays behind. */
  private endRide(hop = true): void {
    const r = this.ride!;
    r.state = 'parked';
    this.ledges = this.ledges.filter((l) => l !== r.ledge);
    if (this.onLedge === r.ledge) this.onLedge = undefined;
    if (hop) {
      this.jump();
      this.toast(r.def.bye, this.darkSky ? '#fff8e8' : '#1d2b1f');
    }
    this.easeRide(1, 900);
    const end = this.distancePx + r.img.x + r.img.displayWidth;
    if (r.water) r.water.to = end - 10 * r.k;
    // the next obstacle comes after the hop off has landed
    this.lastObstacleEnd = Math.max(this.lastObstacleEnd, end + 160);
    this.nextSpawnIn = 300;
  }

  private easeRide(to: number, ms: number): void {
    this.rideTween?.stop();
    this.rideTween = this.tweens.addCounter({ from: this.rideFactor, to, duration: ms, onUpdate: (tw) => (this.rideFactor = tw.getValue() ?? to) });
  }

  /** Treats up on the ride: a row to run through, or an arc to jump for (jumping from the ride). */
  private spawnOnRide(x: number): void {
    const r = this.ride!;
    const scale = this.baseSpeed / this.level.speed.start;
    if (r.leftPx < 900) {
      // nothing more near the end, so the hop off is clear
      this.nextSpawnIn = 200;
      return;
    }
    const top = r.ledge.top;
    const made: Img[] = [];
    if (Math.random() < 0.5) {
      for (let i = 0; i < 6; i++) made.push(this.addTreat(x + i * 45, top - this.petH * 0.45));
    } else {
      const g = this.physics.world.gravity.y;
      const v = -PET.jumpVelocity * (this.level.gravity ? 1.2 * Math.sqrt(this.level.gravity) : 1);
      const speed = Math.max(150, this.speed);
      const mid = x + 120;
      const peak = (v * v) / (2 * g);
      for (let i = 0; i < 5; i++) {
        const tx = mid + (i - 2) * 45;
        const dt = (tx - mid) / speed;
        made.push(this.addTreat(tx, top - (peak - (g * dt * dt) / 2) - this.petH * 0.45));
      }
    }
    this.letterInto(made[made.length - 1]);
    this.nextSpawnIn = Phaser.Math.Between(380, 520) * scale;
  }

  // ---------- Springboards and speed strips ----------

  /** A springboard or a speed strip on the trail at x (whichever this level has). */
  private spawnBoost(x: number): void {
    const bo = this.level.boost!;
    this.nextBoostAt = this.distancePx + Phaser.Math.Between(bo.everyM[0], bo.everyM[1]) * SCORE.pixelsPerMeter;
    const kinds: ('spring' | 'strip')[] = [];
    if (bo.springs) kinds.push('spring');
    if (bo.strips) kinds.push('strip');
    if (Phaser.Utils.Array.GetRandom(kinds) === 'spring') this.spawnSpring(x);
    else this.spawnStrip(x);
  }

  /** How a springboard jump goes: its starting speed up and its (lighter) pull down. */
  private springArc(superBounce = false): { vy: number; g: number; t: number; h: number } {
    const t = superBounce ? BOOST.superAirS : BOOST.springAirS;
    const h = superBounce ? BOOST.superHeight : BOOST.springHeight;
    return { vy: (4 * h) / t, g: (8 * h) / (t * t), t, h };
  }

  /**
   * A springboard: run onto it (don't jump) and it throws the pet up in a big,
   * floaty jump, with treats along the arc and something to sail over under the top.
   */
  private spawnSpring(x: number): void {
    const gy = this.groundAt(x);
    // the gold one: the second springboard of the run in a level that has one (not in a boss chase)
    this.springsMade++;
    const gold = !!this.level.boost?.gold && !this.goldMade && !this.boss && this.springsMade >= BOOST.goldAfter;
    const goldArt = gold && artFromFile('springboard-gold');
    const img = this.art(this.add.image(x, gy + 1, goldArt ? 'springboard-gold' : 'springboard').setOrigin(0.5, 1).setDepth(0.98));
    this.addDecor(img);
    if (gold) {
      this.goldMade = true;
      // (Elon's gold board; until then the plain one tinted)
      if (!goldArt) img.setTint(0xffe27a, 0xffe27a, 0xffc93a, 0xffc93a);
      img.preFX?.addGlow(0xffd54a, 4, 0, false, 0.1, 12);
      // a warm glow on the ground under it, and sparkles over it
      const halo = this.add.ellipse(x, gy - 4, BOOST.springW * 1.6, 40, 0xffe066, 0.5).setDepth(0.975);
      this.addDecor(halo as unknown as Img);
      this.tweens.add({ targets: halo, alpha: { from: 0.2, to: 0.65 }, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      for (let i = 0; i < 4; i++) {
        const sp = this.add.star(x - 45 + i * 30, gy - 28 - (i % 2) * 16, 4, 2.5, 8, 0xfff3b0).setDepth(1.1);
        this.addDecor(sp as unknown as Img);
        this.tweens.add({ targets: sp, scale: { from: 0.4, to: 1.3 }, alpha: { from: 1, to: 0.25 }, duration: 480, delay: i * 140, yoyo: true, repeat: -1 });
      }
    }
    // a bobbing "Run on!" marker above it, so it reads as something to use, not jump
    const tag = this.add
      .text(x, gy - 58, 'Run on! \u2193', { fontFamily: 'Arial, sans-serif', fontSize: '17px', fontStyle: 'bold', color: gold ? '#ffe066' : '#fff8e8', stroke: '#16202a', strokeThickness: 4, resolution: RENDER_SCALE })
      .setOrigin(0.5)
      .setDepth(1.12);
    this.decor.add(tag);
    (tag.body as Body).setVelocityX(-this.speed);
    this.tweens.add({ targets: tag, y: gy - 68, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.boosts.push({ img, kind: 'spring', used: false, tag, gold });
    this.addDecor(this.add.image(x, gy, 'shadow').setDisplaySize(BOOST.springW * 1.1, 8).setDepth(0.97));
    // where the pet will be when the board throws it (just onto the board's near end)
    const from = x - BOOST.springW / 2 + 8;
    const a = this.springArc();
    const speed = Math.max(150, this.speed);
    const reach = speed * a.t;
    const made: Img[] = [];
    for (let i = 1; i <= 7; i++) {
      const f = i / 8;
      const tx = from + reach * f;
      made.push(this.addTreat(tx, this.groundAt(from) - 4 * a.h * f * (1 - f) - this.petH * 0.45));
    }
    this.letterInto(made[3]);
    // something to sail over, under the top of the jump (jumped the usual way if the board was missed)
    const jumps = (Object.keys(this.level.obstacles) as ObstacleKind[]).filter((k) => !OBSTACLES[k].slide && !OBSTACLES[k].decor);
    if (jumps.length && reach > 420) this.placeObstacle(from + reach * 0.5, Phaser.Utils.Array.GetRandom(jumps));
    // the next obstacle waits until after the landing
    this.lastObstacleEnd = Math.max(this.lastObstacleEnd, this.distancePx + from + reach);
    const scale = this.baseSpeed / this.level.speed.start;
    this.nextSpawnIn = reach + SPAWN.minGap * scale;
    if (gold) this.hint('gold-spring', 'A gold springboard! Land a jump right on it to find a secret');
    else this.hint('springboard', 'A springboard! Run onto it for a big bounce');
  }

  /** A speed strip: run over it for a short burst of the Zoomies, with a line of treats to zoom through. */
  private spawnStrip(x: number): void {
    const gy = this.groundAt(x);
    const img = this.art(this.add.image(x, gy + 4, 'speed-strip').setOrigin(0.5, 1).setDepth(0.96));
    img.setRotation(Math.atan2(this.groundAt(x + 40) - this.groundAt(x - 40), 80));
    this.addDecor(img);
    this.boosts.push({ img, kind: 'strip', used: false });
    this.tweens.add({ targets: img, alpha: { from: 1, to: 0.55 }, duration: 380, yoyo: true, repeat: -1 });
    const made: Img[] = [];
    for (let i = 0; i < BOOST.stripTreats; i++) {
      const tx = x + 160 + i * 48;
      made.push(this.addTreat(tx, this.groundAt(tx) - 30));
    }
    this.letterInto(made[made.length - 1]);
    this.nextSpawnIn = 380 * (this.baseSpeed / this.level.speed.start);
    this.hint('speed-strip', 'A speed strip! Run over it for a burst of the Zoomies');
  }

  /** Each frame: the pet running onto a springboard or over a strip, and landing from a springboard jump. */
  private updateBoosts(): void {
    if (this.springFlight && this.grounded && this.time.now - this.springAt > 200) this.endSpringFlight();
    if (!this.boosts.length) return;
    const px = this.pet.x;
    for (const b of this.boosts) {
      if (b.used || !b.img.active) continue;
      const half = (b.kind === 'spring' ? BOOST.springW : BOOST.stripW) / 2;
      if (px > b.img.x + half) {
        b.used = true; // went over it in the air
        continue;
      }
      if (px < b.img.x - half + 6) continue;
      if (b.kind === 'spring') {
        // run onto it for the bounce; a jump that comes down right onto it is a super bounce
        if (this.chasing || this.state !== 'playing' || this.springFlight) continue;
        const above = b.img.y - b.img.displayHeight - this.petBody.bottom;
        const landing = !this.grounded && this.petBody.velocity.y > 0 && above <= BOOST.superLandH;
        if (!this.grounded && !landing) continue; // (in the air over it: sails on by)
        b.used = true;
        b.tag?.destroy();
        this.springLaunch(b.img, landing, b.gold);
      } else if (this.petBody.bottom >= this.groundAt(px) - 24 && this.state === 'playing' && !this.chasing) {
        b.used = true;
        this.startPower('zoomies', BOOST.stripMs, 'Speed strip! Zoom!');
        const ring = this.add.circle(px, this.petBody.bottom - 8, 14, 0xffffff, 0).setStrokeStyle(4, 0xffa63c).setDepth(5);
        this.tweens.add({ targets: ring, scaleX: 5, scaleY: 1.6, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
      }
    }
    this.boosts = this.boosts.filter((b) => b.img.active && b.img.x > -100);
  }

  /** Thrown up by a springboard: a big jump with a lighter pull, until the pet lands. */
  private springLaunch(board: Img, superBounce = false, gold = false): void {
    this.jump();
    this.jumpFromKey = false; // (holding Space doesn't change this one)
    const a = this.springArc(superBounce);
    // (from a little above the ground: thrown to the same top, not higher)
    const up = Math.max(0, board.y - this.petBody.bottom);
    const vy = up > 0 ? Math.sqrt(2 * a.g * Math.max(40, a.h - up)) : a.vy;
    this.petBody.setVelocityY(-vy);
    if (superBounce) {
      // off the top of the screen and back down a long way on: nothing to bump into on the way down
      const reach = Math.max(150, this.speed) * a.t;
      this.safeUntil = Math.max(this.safeUntil, this.time.now + a.t * 1000 + 600);
      this.lastObstacleEnd = Math.max(this.lastObstacleEnd, this.distancePx + this.pet.x + reach + 120);
      this.nextSpawnIn = Math.max(this.nextSpawnIn, reach + 120);
      if (gold) {
        // up and away to the secret sky run (it goes once the pet is off the top of the screen)
        this.skyDue = true;
        this.toast('Super bounce! Up, up and away...', this.darkSky ? '#fff8e8' : '#1d2b1f');
      } else if (!this.progress.found?.includes('super-bounce')) {
        // the first one ever on a plain board: a secret found, with a one-time prize in the jar
        // (in the jar now, so it's kept even if the run is lost after)
        (this.progress.found ??= []).push('super-bounce');
        this.progress.bonusTreats += BOOST.secretTreats;
        saveProgress(this.progress);
        track('secret_found', { secret: 'super_bounce', level: this.level.id });
        this.secretBanner('Secret found: Super Bounce!', `+${BOOST.secretTreats} treats in your jar`);
        this.confetti(false);
        this.petSound(2);
      } else {
        this.extraTreats += BOOST.superTreats;
        this.toast(`Super bounce! +${BOOST.superTreats} treats`, this.darkSky ? '#fff8e8' : '#1d2b1f');
      }
      sfx.ding();
    }
    this.petBody.setGravityY(a.g - this.physics.world.gravity.y);
    this.springFlight = true;
    this.springAt = this.time.now;
    this.time.delayedCall(90, () => sfx.jump());
    const sy = board.scaleY;
    this.tweens.add({ targets: board, scaleY: { from: sy * 0.55, to: sy }, duration: 420, ease: 'Back.easeOut' });
    this.challengeEvent('spring');
  }

  /** A big gold note for a secret found: pops in, stays a moment, then floats away. */
  private secretBanner(title: string, sub: string): void {
    const font = { fontFamily: 'Arial, sans-serif', fontStyle: 'bold', resolution: RENDER_SCALE, align: 'center' };
    const c = this.add.container(GAME_WIDTH / 2, 215).setDepth(16); // (under the toasts)
    const t1 = this.add.text(0, -18, title, { ...font, fontSize: '34px', color: '#ffe066', stroke: '#5a3a00', strokeThickness: 7 }).setOrigin(0.5);
    const t2 = this.add.text(0, 24, sub, { ...font, fontSize: '22px', color: '#fff8e8', stroke: '#16202a', strokeThickness: 5 }).setOrigin(0.5);
    const w = Math.max(t1.width, t2.width) + 48;
    const bg = this.add.graphics();
    bg.fillStyle(0x16202a, 0.72).fillRoundedRect(-w / 2, -50, w, 100, 18);
    bg.lineStyle(3, 0xffd54a, 1).strokeRoundedRect(-w / 2, -50, w, 100, 18);
    c.add([bg, t1, t2]);
    c.setScale(0.3).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 380, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, y: 185, alpha: 0, delay: 2600, duration: 500, onComplete: () => c.destroy() });
  }

  /** Off the top of the screen from the gold springboard: the run waits while the pet plays the sky run. */
  private goSky(): void {
    this.skyDue = false;
    this.inSky = true;
    music.stopMusic(0.2);
    this.events.once(Phaser.Scenes.Events.RESUME, (_s: unknown, data?: { treats?: number }) => this.backFromSky(data?.treats ?? 0));
    this.scene.pause();
    this.scene.launch('sky');
    this.scene.bringToTop('sky');
  }

  /** Back from the sky run: the treats it got, and the pet drops back in from the top of the screen. */
  private backFromSky(treats: number): void {
    this.inSky = false;
    this.extraTreats += treats;
    this.challengeEvent('sky');
    music.playLevel(this.level.art);
    this.petBody.setVelocityY(0);
    const lift = this.petBody.bottom + 10; // (just above the top of the screen)
    if (lift > 0) this.pet.y -= lift;
    // (time went on while the run waited: nothing to bump into while the pet drops back down)
    const fall = Math.max(150, this.speed) * 1.6;
    this.safeUntil = this.time.now + 2200;
    this.lastObstacleEnd = Math.max(this.lastObstacleEnd, this.distancePx + this.pet.x + fall + 120);
    this.nextSpawnIn = Math.max(this.nextSpawnIn, fall + 120);
    this.toast(treats ? `Secret sky run! +${treats} treats` : 'Back down!', this.darkSky ? '#fff8e8' : '#1d2b1f');
  }

  private endSpringFlight(): void {
    this.springFlight = false;
    this.petBody.setGravityY(0);
  }

  /**
   * Obstacles going past the pet: one it jumped (or slid or dove under)
   * without a bump counts for the challenges.
   */
  private updateClears(): void {
    const pb = this.petBody;
    this.obstacles.children.each((c) => {
      const o = c as Img;
      const b = o.body as Body | null;
      if (!o.active || !b || o.getData('passed')) return true;
      if (b.right < pb.left) {
        o.setData('passed', true);
        if (!o.getData('touched') && !o.getData('knocked')) {
          const how = o.getData('under') ? 'duck' : o.getData('air') ? 'jump' : undefined;
          if (how) this.challengeEvent(`${how}:${o.texture.key}`);
          if (how) this.onCleared(o);
        }
      } else if (b.left < pb.right) {
        if (this.sliding && (o.getData('over') || o.getData('low'))) o.setData('under', true);
        if (!this.grounded) o.setData('air', true);
      }
      return true;
    });
  }

  /**
   * A sign pops up over a hard obstacle as it comes on screen (one to slide
   * or dive under, a tall, wide or rolling one, the first of each kind, and
   * on the first levels every one), and goes once it's close.
   */
  private updateWarnings(): void {
    this.obstacles.children.each((c) => {
      const o = c as Img;
      if (!o.active || o.getData('warned') !== undefined || o.x > GAME_WIDTH + 30) return true;
      const key = o.texture.key;
      const first = !this.warnSeen.has(key);
      this.warnSeen.add(key);
      const box = artBox(this, key);
      const under = !!(o.getData('over') || o.getData('low'));
      const hard = under || first || this.level.id <= WARN.allUntilLevel || box.h * o.scaleY >= WARN.tall || box.w * o.scaleX >= WARN.wide || key === 'tumbleweed';
      o.setData('warned', hard);
      if (!hard || this.tut || this.boss) return true;
      const sign = this.art(this.add.image(o.x, 0, under ? 'warn-duck' : 'warn-jump').setOrigin(0.5, 1).setDepth(9));
      const scale = sign.scaleX;
      sign.setScale(0);
      this.tweens.add({ targets: sign, scale, duration: 260, ease: 'Back.easeOut' });
      sign.setData('top', -o.displayHeight * o.originY + box.y * o.scaleY);
      this.warnSigns.push({ o, sign });
      return true;
    });
    this.warnSigns = this.warnSigns.filter(({ o, sign }) => {
      const near = !o.active || o.x - this.pet.x < WARN.goneAtPx;
      if (near) {
        this.tweens.add({ targets: sign, alpha: 0, y: sign.y - 14, duration: 200, onComplete: () => sign.destroy() });
        return false;
      }
      sign.setPosition(o.x, o.y + (sign.getData('top') as number) - WARN.above + Math.sin(this.time.now / 140) * 3);
      return true;
    });
  }

  private clearWarnings(): void {
    this.warnSigns.forEach(({ sign }) => sign.destroy());
    this.warnSigns = [];
  }

  // ---------- Score and HUD ----------

  private meters(): number {
    return Math.floor(this.distancePx / SCORE.pixelsPerMeter);
  }

  private score(): number {
    return this.meters() + (this.treatCount + this.extraTreats) * SCORE.treat + this.bonus;
  }

  private hudAt = 0;

  /** Redrawing the score text sends a new picture to the graphics chip, so
   * during a run it's redrawn about 8 times a second, not every frame (a
   * budget phone stutters otherwise). Other changes show at once. */
  private updateHud(now = true): void {
    if (!now && this.time.now - this.hudAt < 120) return;
    this.hudAt = this.time.now;
    this.scoreText.setText(`Score ${this.score()}   Treats ${this.treatCount + this.extraTreats}${this.boss || this.daily ? '' : `   Best ${this.best}`}`);
    this.progressFill.width = 200 * (this.boss ? this.boss.tags / BOSS_TAGS : Math.min(1, this.meters() / this.level.goalMeters));
  }

  /** Shows a one-time tip the first time each thing appears in a run. */
  private hint(key: string, text: string): void {
    if (this.tut || this.shownHints.has(key)) return;
    this.shownHints.add(key);
    this.toast(text, this.darkSky ? '#fff8e8' : '#1d2b1f');
  }

  private toast(text: string, color: string): void {
    this.toastText
      .setText(text)
      .setColor(color)
      .setShadow(0, 2, color === '#fff8e8' ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.7)', 0)
      .setAlpha(1);
    this.tweens.killTweensOf(this.toastText);
    this.tweens.add({ targets: this.toastText, alpha: 0, delay: 900, duration: 500 });
  }

  // ---------- Sound and effects ----------

  private petSound(times: number): void {
    if (this.choice.species === 'cat') sfx.meow();
    else sfx.bark(times);
  }

  /** Little dust puffs kicked up behind the pet's feet. */
  private dust(count: number): void {
    if (this.swimming) {
      this.splash(count);
      return;
    }
    const x = this.pet.x - this.petW / 3;
    const y = this.pet.y + this.pet.height / 2 - 3;
    const color = { sand: 0xf3dfae, snow: 0xffffff, street: 0xc8c4bd, boards: 0xc8a882, grass: 0xd9c3a0, moon: 0xe0e0ea, ice: 0xeaf6ff, roof: 0xa8a4a0, floor: 0xd8d0c0 }[this.level.theme.tufts];
    for (let i = 0; i < count; i++) {
      const puff = this.add.circle(x + Phaser.Math.Between(-8, 8), y, Phaser.Math.Between(3, 6), color, 0.8).setDepth(1.5);
      this.tweens.add({
        targets: puff,
        x: puff.x - Phaser.Math.Between(20, 45),
        y: y - Phaser.Math.Between(4, 14),
        scale: 2,
        alpha: 0,
        duration: 450,
        onComplete: () => puff.destroy(),
      });
    }
  }

  /** Treats come in lines of four, so four "+10" labels are made up front. */
  private warmPops(): void {
    while (this.popPool.length < 4) this.popPool.push(this.newPop().setVisible(false));
  }

  private newPop(): Phaser.GameObjects.Text {
    return this.add
      .text(0, 0, `+${SCORE.treat}`, { fontFamily: 'Arial, sans-serif', fontSize: '20px', fontStyle: 'bold', color: '#b8860b', resolution: RENDER_SCALE })
      .setOrigin(0.5)
      .setDepth(5);
  }

  /** A sparkle and a floating "+10" where a treat was grabbed. */
  private treatPop(x: number, y: number): void {
    const ring = this.add.circle(x, y, 8, 0xffffff, 0).setStrokeStyle(3, 0xffe08a).setDepth(5);
    this.tweens.add({ targets: ring, scale: 2.5, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
    // The labels are reused: a run grabs dozens of treats, often four at a time
    const label = this.popPool.pop() ?? this.newPop();
    label.setText(`+${SCORE.treat * (this.power?.kind === 'double' ? 2 : 1)}`).setPosition(x, y - 10).setAlpha(1).setVisible(true);
    this.tweens.add({
      targets: label,
      y: y - 50,
      alpha: 0,
      duration: 700,
      onComplete: () => {
        label.setVisible(false);
        this.popPool.push(label);
      },
    });
  }

  /** Confetti falling to the ground. At the finish it stays (behind the end card); `stay` false fades it once it lands. */
  private confetti(stay = true): void {
    const colors = [0xd6402b, 0xf2c14e, 0x3f7d3a, 0x5aa7e6, 0xe07ab8];
    for (let i = 0; i < 70; i++) {
      const piece = this.add
        .rectangle(Phaser.Math.Between(0, GAME_WIDTH), Phaser.Math.Between(-120, -10), 8, 12, colors[i % colors.length])
        .setDepth(15);
      this.tweens.add({
        targets: piece,
        y: this.groundAt(piece.x) + Phaser.Math.Between(-10, 40),
        x: piece.x + Phaser.Math.Between(-80, 80),
        angle: Phaser.Math.Between(-360, 360),
        duration: Phaser.Math.Between(1400, 2600),
        ease: 'Sine.easeIn',
        onComplete: () => {
          if (!stay) this.tweens.add({ targets: piece, alpha: 0, delay: 300, duration: 500, onComplete: () => piece.destroy() });
        },
      });
    }
  }

  // ---------- Bumps, paws and pause ----------

  /**
   * Whether touching an obstacle is a bump. A full jump clears the things to
   * slide under (the pet's feet above their lowest edge), and coming down on
   * top of something floating in the water is fine. Once cleared, a thing
   * stays cleared for that pass.
   */
  private hits(o: Img): boolean {
    if (o.getData('safe')) return false;
    const ob = o.body as Body;
    const pb = this.petBody;
    const over = o.getData('over') && !this.grounded && pb.bottom < ob.bottom - 2;
    const onTop = o.getData('float') && pb.velocity.y >= 0 && this.prevBottom <= ob.top + 14;
    if (over || onTop) {
      o.setData('safe', true);
      return false;
    }
    // (a bump: it doesn't count as cleared for the challenges)
    o.setData('touched', true);
    return true;
  }

  /**
   * Shakes the view without showing past the edge of the world: zoomed in
   * just enough while it shakes. `px` is the most it moves, in game px.
   */
  private shake(ms: number, px: number): void {
    const cam = this.cameras.main;
    const home = () => cam.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    cam.setZoom(RENDER_SCALE * (1 + (px + 1) / (GAME_HEIGHT / 2)));
    const k = { t: 0 };
    this.tweens.add({
      targets: k,
      t: 1,
      duration: ms,
      onUpdate: () => {
        const m = px * (1 - k.t);
        cam.centerOn(GAME_WIDTH / 2 + Phaser.Math.FloatBetween(-m, m), GAME_HEIGHT / 2 + Phaser.Math.FloatBetween(-m, m));
      },
      onComplete: home,
      onStop: home,
    });
  }

  /** The words for a phone (touch) or a computer (keys). */
  private say(touch: string, keys: string): string {
    return this.sys.game.device.input.touch ? touch : keys;
  }

  /** Hit an obstacle: stumble while paws are left, otherwise the run ends. (Zoomies knocks it away; the bubble takes the bump.) */
  private bump(o?: Img): boolean {
    if (this.state !== 'playing' || this.paused) return false;
    if (this.power?.kind === 'zoomies') {
      // (on a run into the screen, the run knocks it away itself)
      if (o?.active && !this.horizon) this.knockAway(o);
      this.bonus += 5;
      return true;
    }
    if (this.time.now < this.safeUntil) return false;
    if (this.shield) {
      this.popShield();
      this.safeUntil = this.time.now + STUMBLE_SAFE_MS;
      if (o?.active) o.setData('safe', true);
      return false;
    }
    this.paws -= 1;
    this.bumped = true;
    this.updatePaws();
    this.breakStreak();
    if (this.paws <= 0) {
      if (!this.offerSaveMe()) this.endRun('Bonk!');
      return false;
    }
    this.safeUntil = this.time.now + STUMBLE_SAFE_MS;
    sfx.bonk();
    this.shake(150, 4);
    this.tweens.add({ targets: this.petSprite, alpha: 0.3, duration: 120, yoyo: true, repeat: 5, onComplete: () => this.petSprite.setAlpha(1) });
    const lost = this.pawIcons[this.paws];
    if (lost) this.tweens.add({ targets: lost, scale: { from: 1.6, to: 1 }, duration: 300 });
    this.toast(this.paws === 1 ? 'Ouch! Last paw!' : `Ouch! ${this.paws} paws left`, '#d6402b');
    // A stumble slows the pet for a moment (unless a distraction already has)
    if (!this.distraction?.active) {
      this.setSpeedFactor(0.55, 120);
      this.time.delayedCall(700, () => {
        if (this.state === 'playing' && !this.distraction?.active) this.setSpeedFactor(1, 600);
      });
    }
    return false;
  }

  /**
   * Chased it too far back: it costs a paw, like a bump, and the pet trots
   * back to its place. Only on the last paw does the run end (with Save me!
   * first, if it can be had). Before 10 Dec a lost chase ended the run at
   * once, even with all three paws left.
   */
  private chaseLost(): void {
    const c = CHASERS[this.choice.species === 'cat' ? this.level.catChaser : this.level.dogChaser];
    this.clearDistraction();
    const bubble = !!this.shield;
    if (bubble) {
      this.popShield();
    } else {
      this.paws -= 1;
      this.bumped = true;
      this.updatePaws();
      this.breakStreak();
      if (this.paws <= 0) {
        if (!this.offerSaveMe()) this.endRun(c.ranOff);
        return;
      }
      const lost = this.pawIcons[this.paws];
      if (lost) this.tweens.add({ targets: lost, scale: { from: 1.6, to: 1 }, duration: 300 });
      sfx.bonk();
    }
    // (a moment to get back into place before anything can bump it)
    this.safeUntil = Math.max(this.safeUntil, this.time.now + STUMBLE_SAFE_MS);
    this.toast(bubble ? `${c.ranOff} The bubble saved you` : `${c.ranOff} ${this.paws === 1 ? 'Last paw!' : `${this.paws} paws left`}`, '#d6402b');
  }

  /** A bobbing "swipe up" arrow next to the pet while something distracts it. */
  private makeSwipeArrow(): Phaser.GameObjects.Container {
    const c = this.add.container(0, 0).setDepth(10).setVisible(false);
    const g = this.add.graphics();
    g.fillStyle(0xc79a3e, 1);
    g.lineStyle(3, 0x16202a, 1);
    g.beginPath();
    g.moveTo(0, -24);
    g.lineTo(18, -4);
    g.lineTo(7, -4);
    g.lineTo(7, 18);
    g.lineTo(-7, 18);
    g.lineTo(-7, -4);
    g.lineTo(-18, -4);
    g.closePath();
    g.fillPath();
    g.strokePath();
    const label = this.add
      .text(0, 32, this.say('Swipe up', 'Press \u2191'), {
        fontFamily: 'Arial, sans-serif',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#16202a',
        backgroundColor: 'rgba(255,248,232,0.85)',
        padding: { x: 5, y: 2 },
        resolution: RENDER_SCALE,
      })
      .setOrigin(0.5, 0);
    c.add([g, label]);
    this.tweens.add({ targets: g, y: -8, duration: 300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return c;
  }

  private updatePaws(): void {
    this.pawIcons.forEach((icon, i) => icon.setAlpha(i < this.paws ? 1 : 0.22));
  }

  private addPauseAndPaws(): void {
    this.pawIcons = [];
    for (let i = 0; i < PAWS; i++) {
      this.pawIcons.push(this.add.text(SAFE_X + 132 + i * 30, 70, '\u{1F43E}', { fontSize: '22px', resolution: RENDER_SCALE }).setOrigin(0.5).setDepth(20));
    }
    this.updatePaws();
    const btn = this.add
      .text(SAFE_X + 84, 70, '\u23F8\uFE0F', { fontSize: '24px', resolution: RENDER_SCALE })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);
    bigTapArea(btn);
    btn.on('pointerdown', () => {
      this.uiTap = true;
      this.togglePause();
    });
    this.pauseBtn = btn;
  }

  private togglePause(): void {
    if (this.paused) this.resume();
    else this.pause();
  }

  private pause(auto = false): void {
    if (this.state !== 'playing' || this.paused || this.tut?.want || this.inSky) return;
    this.paused = true;
    music.pauseMusic();
    this.physics.pause();
    this.tweens.pauseAll();
    this.time.paused = true;
    this.anims.pauseAll();
    this.weather.forEach((w) => w.pause());
    this.tweens.killTweensOf(this.toastText);
    this.toastText.setAlpha(0);
    this.showPausePanel(auto);
    this.pauseBtn?.setText('\u25B6\uFE0F');
  }

  /**
   * The pause screen: the game dimmed, with a clear card in the middle (Don, 2 Dec:
   * an automatic pause read as the pet just stopping running).
   */
  private showPausePanel(auto: boolean): void {
    this.pausePanel?.destroy();
    const touch = this.sys.game.device.input.touch;
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2 - 10;
    const font = { fontFamily: 'Arial, sans-serif', fontStyle: 'bold', color: '#fff8e8', align: 'center', resolution: RENDER_SCALE };
    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x0e1a12, 0.5).setOrigin(0, 0);
    const card = this.add.graphics();
    card.fillStyle(0x16202a, 0.92).fillRoundedRect(cx - 250, cy - 120, 500, 240, 22);
    card.lineStyle(3, 0xf2c14e, 1).strokeRoundedRect(cx - 250, cy - 120, 500, 240, 22);
    const title = this.add.text(cx, cy - 78, 'Paused', { ...font, fontSize: '40px' }).setOrigin(0.5);
    const play = this.add.circle(cx, cy - 6, 34, 0xf2c14e);
    const tri = this.add.triangle(cx + 4, cy - 6, 0, 0, 0, 32, 28, 16, 0x16202a);
    const why = auto ? (touch ? 'The game paused while you were away.' : 'The game paused because its window lost focus.') : '';
    const how = touch ? 'Tap to keep going' : 'Click the game or press Space to keep going';
    const lines = this.add.text(cx, cy + 72, why ? `${why}\n${how}` : how, { ...font, fontSize: '19px', lineSpacing: 6 }).setOrigin(0.5);
    this.pausePanel = this.add.container(0, 0, [shade, card, title, play, tri, lines]).setDepth(25);
    this.tweens.add({ targets: play, scale: { from: 1, to: 1.12 }, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private resume(): void {
    if (!this.paused) return;
    this.paused = false;
    music.resumeMusic();
    this.physics.resume();
    this.tweens.resumeAll();
    this.time.paused = false;
    this.anims.resumeAll();
    this.weather.forEach((w) => w.resume());
    this.centerText.setText('');
    this.pausePanel?.destroy();
    this.pausePanel = undefined;
    // (a click on the game brings the keys back to it too)
    try {
      window.focus();
    } catch {
      /* ignore */
    }
    this.pauseBtn?.setText('\u23F8\uFE0F');
    this.startedAt = this.time.now;
  }

  /** Small speaker button in the top-left corner, under the score: sound and music, sound only, or silent. */
  private addMuteButton(): void {
    const btn = this.add
      .text(SAFE_X + 36, 70, music.soundIcon(), { fontSize: '26px', resolution: RENDER_SCALE })
      .setOrigin(0.5)
      .setDepth(20);
    bigTapArea(btn);
    btn.on('pointerdown', () => {
      this.uiTap = true;
      sfx.unlock();
      const mode = music.nextSoundMode();
      btn.setText(mode.icon);
      this.toast(mode.say, this.darkSky ? '#fff8e8' : '#1d2b1f');
    });
  }

  // ---------- Pet and scenery ----------

  /** Sizes the physics box and sprite to the chosen pet and starts its run animation. */
  private applyPet(): void {
    this.look = this.petLook();
    this.extra = extraLookFor(this, this.choice, this.look);
    const scale = SIZE_SCALE[this.choice.size];
    this.petW = Math.round(PET.width * scale);
    this.petH = Math.round(PET.height * scale);
    this.setPetHeight(this.petH);
    this.petSprite.setOrigin(this.look.originX, 1).setScale(this.look.scale * scale).clearTint();
    if (this.look.tint !== undefined) this.petSprite.setTint(this.look.tint);
    if (this.state === 'playing') this.petSprite.play(this.look.anim);
    else this.standStill();
    // one sprite per marking layer, kept in step with the pet (see syncMarks)
    this.petMarks.forEach((m) => m.destroy());
    this.petMarks = this.look.marks.map((k, i) => this.add.sprite(this.petSprite.x, this.petSprite.y, k.run, 0).setOrigin(this.look.originX, 1).setDepth(2.01 + i * 0.001));
    this.setupSloth();
    this.setupTopper();
    this.syncMarks();
  }

  /**
   * Waiting at the start: the pet stands (no running in place while the
   * trail stands still), breathing a little.
   */
  private standStill(): void {
    const sp = this.petSprite;
    this.standing = false;
    this.tweens.killTweensOf(sp);
    sp.setScale(this.look.scale * SIZE_SCALE[this.choice.size]);
    // the painted standing pose, wagging its tail
    if (this.extra.ready) {
      if (this.state === 'ready') {
        sp.play(this.extra.ready);
      } else {
        sp.anims.stop();
        sp.setTexture(this.extra.ready, 0);
      }
      return;
    }
    sp.anims.stop();
    sp.setTexture(this.look.idle, this.look.stand);
    if (this.state !== 'ready') return;
    const sy = sp.scaleY;
    this.tweens.add({ targets: sp, scaleY: sy * 1.025, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** How the pet is drawn now: its painted sheet once that's loaded, otherwise the code-drawn pet. */
  private petLook(): PetLook {
    return petLookFor(this, this.choice);
  }

  /** Fetches the chosen pet's painted sprites if they aren't here yet, then switches to them. */
  private loadLook(): void {
    const side = queuePetArt(this, this.choice);
    const poses = queuePoses(this, this.choice, posesFor(this.level, !!this.level.swim || bossById((this.scene.settings.data as { boss?: string } | undefined)?.boss)?.view === 'swim'));
    if (this.choice.species === 'cat') queueArt(this, ['toss-yarn']);
    if (this.wantsSloth()) queueSloth(this);
    const worn = wornTopper();
    if (worn) queueTopper(this, worn.id);
    if (!side && !poses && this.load.list.size === 0) return;
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      if (!this.sys.isActive() || !this.petSprite?.active) return;
      markArt(this);
      this.applyPet();
      this.updatePetSprite();
      refreshPetFrames(this.cardHost());
    });
    this.load.start();
  }

  /** Marking layers follow the pet: same picture frame, place, size, tilt and fade. */
  private syncMarks(): void {
    const sp = this.petSprite;
    const base = sp.texture.key;
    const back = this.horizon ? this.backLook : undefined;
    this.petMarks.forEach((m, i) => {
      const k = this.look.marks[i];
      const bk = back?.marks[i];
      if (back && bk && base === back.jump) m.setTexture(bk.jump);
      else if (back && bk && base === back.leanLeft) m.setTexture(bk.leanLeft, sp.frame.name);
      else if (back && bk && base === back.leanRight) m.setTexture(bk.leanRight, sp.frame.name);
      else if (back && bk && base === back.anim) m.setTexture(bk.run, sp.frame.name);
      else if (base === this.look.jump) m.setTexture(k.jump);
      else if (base === this.look.slide) m.setTexture(k.slide);
      else if (this.extra.marks.has(base)) m.setTexture(this.extra.marks.get(base)![i], sp.frame.name);
      else m.setTexture(k.run, sp.frame.name);
      // (the depth too: a run into the screen draws the pet over its own backdrop)
      m.setPosition(sp.x, sp.y)
        .setOrigin(sp.originX, sp.originY)
        .setScale(sp.scaleX, sp.scaleY)
        .setAngle(sp.angle)
        .setFlipX(sp.flipX)
        .setDepth(sp.depth + 0.001 * (i + 1))
        .setAlpha(sp.alpha * (k.alpha ?? 1))
        .setVisible(sp.visible);
      const tint = k.tint ?? 0xffffff;
      m.setTint(this.petDim ? dim(tint) : tint);
    });
    this.syncSloth();
    this.syncTopper();
  }

  /** The sloth rides on this pet (the player ticked "Bring the sloth along", or it's Chewy by default). */
  private wantsSloth(): boolean {
    return slothRides(this.choice);
  }

  private setupSloth(): void {
    this.sloth?.destroy();
    this.sloth = undefined;
    if (!this.wantsSloth() || !this.textures.exists(SLOTH.side)) return;
    const stand = headTop(this, this.look.idle, this.look.stand ?? '__BASE', false);
    if (!stand) return;
    this.slothBaseH = stand.h;
    this.sloth = this.add.image(0, 0, SLOTH.side).setDepth(2.05);
  }

  /** The sloth stays on top of the pet's head, whatever picture the pet shows. */
  private syncSloth(): void {
    const s = this.sloth;
    if (!s) return;
    const sp = this.petSprite;
    const back = sp.texture.key.includes('-back-');
    const o = sp.visible ? headTop(this, sp.texture.key, sp.frame.name, back) : undefined;
    if (!o) {
      s.setVisible(false);
      return;
    }
    // his picture follows what the pet is doing
    const key = sp.texture.key;
    let pose: SlothPose = 'side';
    if (back) pose = 'back';
    else if (this.extra.dive && key === this.extra.dive) pose = 'dive';
    else if (key === this.look.slide) pose = 'flat';
    else if (key === this.look.jump) pose = 'jump';
    if (pose !== 'side' && !this.textures.exists(SLOTH[pose])) pose = 'side'; // not loaded: fall back
    const seat = SLOTH.seat[pose];
    if (s.texture.key !== SLOTH[pose]) s.setTexture(SLOTH[pose]);
    const dx = ((sp.flipX ? sp.frame.realWidth - o.x : o.x) - sp.originX * sp.frame.realWidth) * sp.scaleX;
    let dy = (o.y + slothFit(this.choice).sink * this.slothBaseH - sp.originY * sp.frame.realHeight) * sp.scaleY;
    // with a space helmet on, it sits up on top of the helmet
    const hm = this.helmet?.visible ? this.helmet : undefined;
    if (hm) dy -= HELMET.slothLift * hm.displayHeight;
    const c = Math.cos(sp.rotation);
    const n = Math.sin(sp.rotation);
    const size = slothFit(this.choice).size;
    s.setOrigin(sp.flipX ? 1 - seat.x : seat.x, seat.y)
      .setPosition(sp.x + dx * c - dy * n, sp.y + dx * n + dy * c)
      .setRotation(sp.rotation)
      .setFlipX(sp.flipX)
      .setScale((size * (SLOTH.poseScale[pose] ?? 1) * this.slothBaseH * Math.abs(sp.scaleX)) / s.height)
      .setDepth(sp.depth + 0.05)
      .setAlpha(sp.alpha)
      .setTint(this.petDim ? dim(0xffffff) : 0xffffff)
      .setVisible(sp.visible);
    const bb = this.slothBubble;
    if (bb) {
      // the bubble goes round the sloth's face
      const face = SLOTH.face[pose];
      const hx = s.x + (sp.flipX ? -1 : 1) * (face.x - seat.x) * s.displayWidth;
      const hy = s.y + (face.y - seat.y) * s.displayHeight;
      bb.setPosition(hx, hy)
        .setScale((0.5 * s.displayHeight) / bb.height)
        .setDepth(s.depth + 0.01)
        .setVisible(!!hm && s.visible);
    }
  }

  /** The wardrobe topper the player put on, once its side picture is loaded. */
  private setupTopper(): void {
    this.topper?.destroy();
    this.topperDetail?.destroy();
    this.topperShade?.destroy();
    this.topper = undefined;
    this.topperDetail = undefined;
    this.topperShade = undefined;
    const worn = wornTopper();
    const def = topperById(worn?.id);
    if (!worn || !def || !this.textures.exists(topperKey(def.id, 'side'))) return;
    const stand = headTop(this, this.look.idle, this.look.stand ?? '__BASE', false);
    if (!stand) return;
    this.topperBaseH = stand.h;
    this.topper = this.add.image(0, 0, topperKey(def.id, 'side')).setDepth(2.06);
    if (def.tint && this.textures.exists(topperKey(def.id, 'side', true))) this.topperDetail = this.add.image(0, 0, topperKey(def.id, 'side', true)).setDepth(2.061);
    // the shadow under the hat, cut to the pet's outline so it only falls on fur (Dec 13)
    const shade = topperShadeKey(this, topperKey(def.id, 'side'));
    if (shade && this.renderer.type === Phaser.WEBGL) {
      this.topperShade = this.add.image(0, 0, shade).setDepth(2.055);
      this.topperShade.setMask(this.petSprite.createBitmapMask());
    }
  }

  /**
   * The topper stays on top of the pet's head, whatever picture the pet shows:
   * the side, back or flat (slide) picture, hidden in the dive and under a
   * space helmet. With the sloth riding it goes on the sloth's head, a little
   * smaller.
   */
  private syncTopper(): void {
    const t = this.topper;
    if (!t) return;
    const d = this.topperDetail;
    const sh = this.topperShade;
    const hide = () => {
      t.setVisible(false);
      d?.setVisible(false);
      sh?.setVisible(false);
    };
    const worn = wornTopper();
    if (!worn) return hide();
    const sp = this.petSprite;
    const key = sp.texture.key;
    const back = key.includes('-back-');
    const flat = key === this.look.slide;
    if (!sp.visible || (this.extra.dive && key === this.extra.dive) || this.helmet?.visible) return hide();
    const view: TopperView = back ? 'back' : flat ? 'flat' : 'side';
    if (!this.textures.exists(topperKey(worn.id, view))) return hide();
    const baseH = this.topperBaseH;
    const s = this.sloth;
    const onRider = !!s && s.visible;
    const onPainted = paintedWithSloth(this.choice);
    const size = TOPPER.size[this.choice.species === 'cat' ? 'cat' : 'dog'] * (onRider || onPainted ? TOPPER.onSloth : 1);
    const c = Math.cos(sp.rotation);
    const n = Math.sin(sp.rotation);
    let x: number;
    let y: number;
    let lean = 0;
    if (onRider && s) {
      // the top of the sloth's head, from whichever of his pictures is showing
      const pose = (Object.keys(TOPPER.slothCrown) as SlothPose[]).find((p) => s.texture.key === SLOTH[p]) ?? 'side';
      const crown = TOPPER.slothCrown[pose];
      // (a flipped picture is mirrored inside its own frame, so the crown is at 1 - x)
      const ox = ((s.flipX ? 1 - crown.x : crown.x) - s.originX) * s.displayWidth;
      const oy = (crown.y - s.originY) * s.displayHeight + TOPPER.slothSink * baseH * Math.abs(sp.scaleY);
      x = s.x + ox * c - oy * n;
      y = s.y + ox * n + oy * c;
    } else {
      const o = crownTop(this, key, sp.frame.name, back, baseH, !onPainted) ?? headTop(this, key, sp.frame.name, back);
      if (!o) return hide();
      const sink = onPainted ? TOPPER.paintedSlothSink : TOPPER.sink[back ? 'back' : 'side'];
      const dx = ((sp.flipX ? sp.frame.realWidth - o.x : o.x) - sp.originX * sp.frame.realWidth) * sp.scaleX;
      const dy = (o.y + sink * baseH - sp.originY * sp.frame.realHeight) * sp.scaleY;
        x = sp.x + dx * c - dy * n;
      y = sp.y + dx * n + dy * c;
      // along the slope of the skull (mirrored with the picture)
      const tilt = 'tilt' in o && o.tilt ? o.tilt : 0;
      lean = sp.flipX ? -tilt : tilt;
    }
    const seat = TOPPER.seat[view];
    const tint = topperTint(worn);
    const place = (img: Phaser.GameObjects.Image, k: string, color: number, depth: number) => {
      img
        .setTexture(k)
        .setOrigin(sp.flipX ? 1 - seat.x : seat.x, seat.y)
        .setPosition(x, y)
        .setRotation(sp.rotation + lean)
        .setFlipX(sp.flipX)
        .setScale((size * baseH * Math.abs(sp.scaleX)) / img.height)
        .setDepth(sp.depth + depth)
        .setAlpha(sp.alpha)
        .setTint(this.petDim ? dim(color) : color)
        .setVisible(true);
    };
    place(t, topperKey(worn.id, view), tint, 0.06);
    if (sh) {
      const k = onRider || onPainted ? undefined : topperShadeKey(this, topperKey(worn.id, view));
      if (k) {
        place(sh, k, 0xffffff, 0.055);
        // dropped a little down the head, along the hat's own down
        const drop = TOPPER.shade.drop * baseH * Math.abs(sp.scaleY);
        const a = sp.rotation + lean;
        sh.setPosition(x - Math.sin(a) * drop, y + Math.cos(a) * drop).setAlpha(sp.alpha * TOPPER.shade.alpha);
      } else sh.setVisible(false);
    }
    if (d) {
      if (this.textures.exists(topperKey(worn.id, view, true))) place(d, topperKey(worn.id, view, true), 0xffffff, 0.061);
      else d.setVisible(false);
    }
  }

  private drawBackground(): void {
    const t = this.level.theme;
    if (t.skyImage && this.textures.exists(`sky-${this.level.art}`)) {
      // A painted sky already has its sun and clouds
      const sky = this.add.image(0, 0, `sky-${this.level.art}`).setOrigin(0, 0);
      const at = skyPlacement(sky.width, sky.height, t.skyFit, GROUND_Y);
      sky.setPosition(at.x, at.y).setScale(at.scaleX, at.scaleY);
    } else {
      this.drawSky();
    }
    // A painted strip that didn't load (no connection, say) is left out, so
    // the level shows its sky and trail instead of a placeholder pattern.
    const layers = t.layers.filter((l) => !l.src || this.textures.exists(l.key));
    if (layers.length < t.layers.length) console.warn(`Level ${this.level.id}: some painted scenery didn't load`);
    layers.forEach((l, i) => {
      const scale = l.scale ?? 1;
      // Painted strips have 4 clear rows on top. Showing from row 2 to just short of
      // the bottom keeps the strip's top and bottom edges from bleeding into each other.
      const h = l.src ? Math.round((this.textures.get(l.key).getSourceImage().height - 4) * scale) : (l.h ?? 0);
      // A strip shown smaller than the screen's pixels is shrunk once, ahead of
      // time, with the browser's good filter (the GPU's quick one makes leaves
      // shimmer as they scroll). It keeps the same size and speed on screen.
      const shrunk = l.src && scale * RENDER_SCALE < 1;
      const key = shrunk ? resized(this, l.key, scale * RENDER_SCALE) : l.key;
      // (a layer painted in code holds RENDER_SCALE pixels per game pixel)
      const tileScale = shrunk ? 1 / RENDER_SCALE : l.src ? scale : artScale(this, l.key, scale);
      const tile = this.addLayer(key, GROUND_Y - h - (l.lift ?? 0), h, l.factor * scale);
      if (tileScale !== 1) tile.setTileScale(tileScale);
      if (l.src) tile.tilePositionY = (2 * scale) / tileScale;
      if (l.tint !== undefined) tile.setTint(l.tint);
      if (i > 0) return;
      if (t.sunGlint && t.sun) {
        // The low sun's reflection stays put on the water while the waves drift
        for (let k = 0; k < 9; k++) {
          const w = t.sun.r * (1.5 - k * 0.12);
          const glint = this.add.rectangle(t.sun.x, 322 + k * 12, w, 4, 0xffd27a, 0.75 - k * 0.06);
          this.tweens.add({ targets: glint, scaleX: { from: 0.8, to: 1.15 }, duration: 900 + k * 130, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        }
      }
      // A pale haze between the far and near layers adds depth
      this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, t.haze, 0.12).setOrigin(0, 0);
    });
    // Atmosphere: the scenery fades a little toward the trail. Things on the
    // trail stay crisp, with dark edges, so they stand out from what's behind.
    const haze = this.add.graphics();
    haze.fillGradientStyle(t.haze, t.haze, t.haze, t.haze, 0, 0, TRAIL_HAZE, TRAIL_HAZE);
    haze.fillRect(0, 120, GAME_WIDTH, GROUND_Y - 120);
    haze.fillStyle(t.haze, TRAIL_HAZE);
    haze.fillRect(0, GROUND_Y, GAME_WIDTH, GAME_HEIGHT - GROUND_Y);
    // Night gets a soft wash over everything behind the trail
    if (t.night) this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x0f1a3a, 0.18).setOrigin(0, 0);
  }

  /** Sky drawn in code: gradient, stars, sun or moon, drifting clouds. */
  private drawSky(): void {
    const t = this.level.theme;
    const sky = this.add.graphics();
    sky.fillGradientStyle(t.skyTop, t.skyTop, t.skyBottom, t.skyBottom, 1);
    sky.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    if (t.night) this.addStars();
    if (t.sun) {
      const sun = t.sun;
      // Sun with a soft glow and slow-turning rays (or the moon, on a night level)
      if (t.raysAlpha > 0) {
        const rays = this.add.image(sun.x, sun.y, 'rays').setScale((sun.r * 4) / 400).setAlpha(t.raysAlpha);
        this.tweens.add({ targets: rays, angle: 360, duration: 90000, repeat: -1 });
      }
      this.add.circle(sun.x, sun.y, sun.r * 1.9, sun.glow, 0.12);
      this.add.circle(sun.x, sun.y, sun.r * 1.35, sun.glow, 0.25);
      this.add.circle(sun.x, sun.y, sun.r, sun.color);
      if (t.night) {
        // a few soft craters
        for (const [dx, dy, r] of [[-12, -8, 7], [10, 6, 9], [-4, 16, 5], [14, -14, 4]]) this.add.circle(sun.x + dx, sun.y + dy, r, 0xd9d6c0, 0.7);
      }
    }
    const clouds = this.addLayer('clouds', 20, 160, 0.08).setAlpha(t.cloudsAlpha);
    if (t.cloudTint !== undefined) clouds.setTint(t.cloudTint);
  }

  /** Twinkling stars for a night sky. */
  private addStars(): void {
    const rand = new Phaser.Math.RandomDataGenerator(['stars']);
    for (let i = 0; i < 70; i++) {
      const star = this.add.circle(rand.between(0, GAME_WIDTH), rand.between(0, 300), rand.realInRange(0.7, 1.8), 0xffffff, rand.realInRange(0.4, 0.95));
      if (i % 4 === 0) this.tweens.add({ targets: star, alpha: 0.15, duration: rand.between(700, 1800), yoyo: true, repeat: -1, delay: rand.between(0, 1500) });
    }
  }

  /** Rain, snow, falling leaves or petals, or fireworks over the pier. */
  private startWeather(): void {
    const w = this.level.theme.weather;
    if (w === 'rain') {
      this.weather.push(
        this.add
          .particles(0, -20, 'raindrop', {
            x: { min: -60, max: GAME_WIDTH + 200 },
            speedY: { min: 760, max: 920 },
            speedX: { min: -190, max: -150 },
            rotate: 11,
            lifespan: 800,
            frequency: 14,
            quantity: 2,
            alpha: { min: 0.3, max: 0.65 },
          })
          .setDepth(3),
      );
    } else if (w === 'snow' || w === 'leaves' || w === 'petals') {
      const look = {
        snow: { texture: 'snowflake', tint: [0xffffff], every: 55, spin: 0, scale: { min: 0.35, max: 1 } },
        leaves: { texture: 'leaf', tint: [0xd9692a, 0xc9452c, 0xe8b030, 0xb5552a], every: 260, spin: 360, scale: { min: 0.7, max: 1.2 } },
        petals: { texture: 'petal', tint: [0xf4b6c8, 0xfbdde6, 0xe8a0b8], every: 150, spin: 300, scale: { min: 0.7, max: 1.3 } },
      }[w];
      const e = this.add
        .particles(0, -10, look.texture, {
          x: { min: -40, max: GAME_WIDTH + 260 },
          speedY: { min: 40, max: 95 },
          speedX: { min: -90, max: -30 },
          scale: { min: artScale(this, look.texture, look.scale.min), max: artScale(this, look.texture, look.scale.max) },
          alpha: { min: 0.7, max: 1 },
          tint: look.tint,
          rotate: look.spin ? { start: 0, end: look.spin } : 0,
          lifespan: 9000,
          frequency: look.every,
          quantity: 1,
        })
        .setDepth(3);
      // Start with the air already full
      e.fastForward(9000, 50);
      this.weather.push(e);
    } else if (w === 'fireflies') {
      // little lights drifting about in the dark, above it so they glow
      const e = this.add
        .particles(0, 0, 'firefly', {
          x: { min: 0, max: GAME_WIDTH + 100 },
          y: { min: 140, max: GROUND_Y - 10 },
          speedX: { min: -60, max: -10 },
          speedY: { min: -12, max: 12 },
          scale: { min: artScale(this, 'firefly', 0.6), max: artScale(this, 'firefly', 1.2) },
          alpha: { onEmit: () => 0, onUpdate: (_p: Phaser.GameObjects.Particles.Particle, _k: string, t: number) => Math.sin(t * Math.PI) },
          lifespan: 4000,
          frequency: 160,
          quantity: 1,
          blendMode: 'ADD',
        })
        .setDepth(3.6);
      e.fastForward(4000, 50);
      this.weather.push(e);
    } else if (w === 'fireworks') {
      const colors = [0xff5a7a, 0xffd25a, 0x5ad0ff, 0x9aff6a, 0xd08aff];
      const bursts = colors.map((c) =>
        this.add
          .particles(0, 0, 'snowflake', {
            speed: { min: 50, max: 170 },
            lifespan: 1300,
            scale: { start: 0.9, end: 0 },
            alpha: { start: 1, end: 0.2 },
            gravityY: 70,
            tint: c,
            emitting: false,
          }),
      );
      // Bursts go in the sky: behind the sea and the carnival, in front of the stars
      const firstLayer = this.layers[0]?.tile;
      if (firstLayer) bursts.forEach((e) => this.children.moveBelow(e as never, firstLayer as never));
      this.weather.push(...bursts);
      this.time.addEvent({
        delay: 1100,
        loop: true,
        callback: () => {
          const b = Phaser.Utils.Array.GetRandom(bursts);
          b.explode(46, Phaser.Math.Between(80, GAME_WIDTH - 80), Phaser.Math.Between(60, 220));
        },
      });
    }
  }

  // ---------- Rocket pack (Mars Dash, Ring Planet) ----------

  /** A rocket pack waiting on the trail, glowing: run into it to put it on. */
  private spawnRocketPack(x: number): void {
    // It floats up off the ground in a glowing ring with sparkles, like a prize,
    // so it doesn't read as one more rock on the trail.
    // (low enough that the smallest pets still run into it)
    const y = this.groundAt(x) - 46;
    const halo = this.add.circle(x, y, 40, 0xfffbe6, 0.6).setStrokeStyle(4, 0xffc93c).setDepth(1.05);
    this.decor.add(halo);
    (halo.body as Body).setVelocityX(-this.speed);
    this.tweens.add({ targets: halo, scale: { from: 0.92, to: 1.1 }, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const t = this.art(this.add.image(x, y, 'rocket-pack').setDepth(1.1), 1.05);
    t.setData('rocket', true);
    this.treats.add(t);
    const body = t.body as Body;
    body.setAllowGravity(false);
    body.setVelocityX(-this.speed);
    this.roomyTreat(t);
    this.tweens.add({ targets: t, angle: { from: -8, to: 8 }, duration: 480, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const extras: Phaser.GameObjects.GameObject[] = [halo];
    [[-38, -30, 0], [40, -20, 260], [34, 34, 520], [-36, 30, 780]].forEach(([dx, dy, delay]) => {
      const st = this.add.text(x + dx, y + dy, '\u2726', { fontFamily: 'Arial, sans-serif', fontSize: '20px', color: '#fff3a8', resolution: RENDER_SCALE }).setOrigin(0.5).setDepth(1.12);
      this.decor.add(st);
      (st.body as Body).setVelocityX(-this.speed);
      this.tweens.add({ targets: st, alpha: { from: 1, to: 0.15 }, scale: { from: 1.15, to: 0.6 }, duration: 520, delay, yoyo: true, repeat: -1 });
      extras.push(st);
    });
    const tag = this.add
      .text(x, y - 56, 'Grab it!', { fontFamily: 'Arial, sans-serif', fontSize: '16px', fontStyle: 'bold', color: '#fff8e8', stroke: '#16202a', strokeThickness: 4, resolution: RENDER_SCALE })
      .setOrigin(0.5)
      .setDepth(1.12);
    this.decor.add(tag);
    (tag.body as Body).setVelocityX(-this.speed);
    extras.push(tag);
    t.setData('extras', extras);
    this.rocketPickup = t;
    this.nextRocketAt = Infinity;
    this.nextSpawnIn = 700;
    this.hint('rocket-pack', 'A rocket pack! Run into the glowing ring to grab it');
  }

  /** The pack goes on: a fuel gauge in the corner, and holding now flies. endless: it never runs out (the saucer chase), and there's no gauge. */
  private startRocket(endless = false): void {
    const rk = this.level.rocket ?? (endless ? { lengthM: 1 } : undefined);
    if (!rk || this.state !== 'playing') return;
    if (this.distraction) this.clearDistraction();
    this.stopSlide();
    this.braking = false;
    const pack = this.art(this.add.image(0, 0, 'rocket-pack').setDepth(1.95), ROCKET.packScale);
    const flames = [this.add.ellipse(0, 0, 9, 24, 0xff8a3d, 0.95), this.add.ellipse(0, 0, 9, 24, 0xff8a3d, 0.95), this.add.ellipse(0, 0, 4, 14, 0xfff0a0), this.add.ellipse(0, 0, 4, 14, 0xfff0a0)];
    flames.forEach((f) => f.setOrigin(0.5, 0).setDepth(1.94));
    const fuel = this.add.container(SAFE_X + 22, 142).setDepth(20);
    fuel.add(this.add.rectangle(0, 0, 150, 32, 0x16202a, 0.55).setOrigin(0, 0.5));
    fuel.add(this.art(this.add.image(17, 0, 'rocket-pack'), 0.32));
    fuel.add(this.add.text(36, -7, 'Rocket fuel', { fontFamily: 'Arial, sans-serif', fontSize: '14px', fontStyle: 'bold', color: '#fff8e8', resolution: RENDER_SCALE }).setOrigin(0, 0.5));
    fuel.add(this.add.rectangle(36, 8, 104, 6, 0xffffff, 0.3).setOrigin(0, 0.5));
    const bar = this.add.rectangle(36, 8, 104, 6, 0xff8a3d).setOrigin(0, 0.5);
    fuel.add(bar);
    this.rocketVx = 0;
    this.steer = undefined;
    this.rocket = { endAt: endless ? Infinity : Math.min(this.flightCap(), this.distancePx + rk.lengthM * SCORE.pixelsPerMeter), pack, flames, out: false, fuel, bar };
    const sea = !!this.level.underwater;
    fuel.setVisible(!endless && !sea);
    // (under the sea there's no pack: the pet just swims)
    if (sea) {
      pack.setVisible(false);
      flames.forEach((f) => f.setVisible(false));
    }
    this.skyTrails = 0;
    this.ringFuelM = 0;
    sfx.ding();
    this.petSound(1);
    if (sea) this.toast(this.say('Hold your finger down to swim up, let go to sink', 'Hold Space to swim up, let go to sink'), '#fff8e8');
    else if (!endless) this.toast(this.say('Rocket pack! Hold your finger down and slide it to steer', 'Rocket pack! Arrow keys steer, Space flies up'), '#fff8e8');
    this.nextSpawnIn = 520;
    this.followRocket(false);
  }

  /** Each frame with the pack on: the push up while held, the ceiling, the flames and the fuel. */
  private updateRocket(dt: number): void {
    const pk = this.rocketPickup;
    if (pk && !pk.active) {
      // ran past it: another one a little later
      this.rocketPickup = undefined;
      this.nextRocketAt = this.distancePx + 1600;
    }
    const r = this.rocket;
    if (!r) return;
    const b = this.petBody;
    const sea = !!this.level.underwater;
    let hold: boolean;
    if (sea) {
      // (under the sea it's still hold to swim up, let go to sink)
      hold = !r.out && (this.spaceDown || !!this.upKey?.isDown || !!this.pointerStart);
      const k = SWIM_FLIGHT;
      if (hold) b.setVelocityY(Math.max(k.maxUp, b.velocity.y - (this.physics.world.gravity.y + k.lift) * dt));
      else if (b.velocity.y > k.maxFall) b.setVelocityY(k.maxFall);
    } else hold = this.steerRocket(r, dt);
    if (sea && hold && this.time.now >= this.bubbleAt) {
      this.bubbleAt = this.time.now + SWIM_FLIGHT.bubbleMs;
      const sp = this.petSprite;
      this.bubble(sp.x + sp.displayWidth * 0.35, sp.y - sp.displayHeight * 0.7, 2 + Math.random() * 3, 1400);
    }
    if (b.y < ROCKET.topY) {
      b.y = ROCKET.topY;
      if (b.velocity.y < 0) b.setVelocityY(0);
    }
    const left = r.endAt === Infinity ? 1 : Math.max(0, r.endAt - this.distancePx) / (this.level.rocket!.lengthM * SCORE.pixelsPerMeter);
    r.bar.width = 104 * Math.min(1, left);
    this.followRocket(hold);
    this.updateRings();
    if (!r.out && left <= 0) {
      r.out = true;
      r.fuel.destroy();
      const landing = r.endAt >= this.flightCap() - 1;
      this.toast(this.level.underwater ? 'Down to the sand for the ball!' : landing && this.level.rocket?.whole ? 'Coming in to land for the ball!' : 'Out of fuel! Coming in to land', '#fff8e8');
    }
    if (r.out && this.grounded) this.dropPack();
  }

  /**
   * The pack's steering (STEER), each frame: the speed it wants, reached
   * smoothly. True while it's pushing up (long flames).
   */
  private steerRocket(r: NonNullable<GameScene['rocket']>, dt: number): boolean {
    const b = this.petBody;
    // (the saucer's chase keeps the pet in its place, and an empty pack just comes down)
    const sideways = r.endAt !== Infinity && !r.out;
    const minX = PET.homeX - STEER.back;
    const maxX = Math.min(GAME_WIDTH - 180, PET.homeX + STEER.ahead);
    const minY = ROCKET.topY;
    const maxY = this.groundAt(this.pet.x) - this.petH / 2;
    let wantY: number;
    let wantX = 0;
    // (the finger was already down when the pack went on: it holds where it is until the finger slides)
    if (this.pointerStart && !this.steer) this.steer = { x: NaN, y: NaN, tx: this.pet.x, ty: b.center.y };
    const f = this.steer;
    if (r.out) {
      // out of fuel: it falls as it used to
      if (b.velocity.y > ROCKET.maxFall) b.setVelocityY(ROCKET.maxFall);
      this.rocketVx = this.homeDrift();
      return false;
    }
    if (f && this.pointerStart) {
      f.tx = Phaser.Math.Clamp(f.tx, minX, maxX);
      f.ty = Phaser.Math.Clamp(f.ty, minY, maxY);
      wantY = Phaser.Math.Clamp((f.ty - b.center.y) * STEER.follow, -STEER.maxVy, STEER.maxVy);
      if (sideways) wantX = Phaser.Math.Clamp((f.tx - this.pet.x) * STEER.follow, -STEER.maxVx, STEER.maxVx);
    } else {
      const up = this.spaceDown || !!this.upKey?.isDown;
      const down = !!this.downKey?.isDown;
      wantY = up ? -STEER.maxVy : down ? STEER.maxVy : STEER.glide;
      const lr = (this.rightKey?.isDown ? 1 : 0) - (this.leftKey?.isDown ? 1 : 0);
      if (sideways) wantX = lr ? lr * STEER.maxVx : this.homeDrift(STEER.home);
    }
    if (!sideways) wantX = this.homeDrift();
    // (and never past the edges it can fly to)
    if (this.pet.x <= minX && wantX < 0) wantX = 0;
    if (this.pet.x >= maxX && wantX > 0) wantX = 0;
    // ease toward it (and hold off the level's gravity while it does)
    const g = this.physics.world.gravity.y * dt;
    const vy = b.velocity.y;
    b.setVelocityY(vy + Phaser.Math.Clamp(wantY - vy, -STEER.ease * dt, STEER.ease * dt) - g);
    const vx = this.rocketVx;
    this.rocketVx = vx + Phaser.Math.Clamp(wantX - vx, -STEER.ease * dt, STEER.ease * dt);
    return wantY < -40;
  }

  /** Back toward the pet's usual place, at `speed` (px/s), or still once it's there. */
  private homeDrift(speed = STEER.home): number {
    const d = PET.homeX - this.pet.x;
    return Math.abs(d) < 3 ? 0 : Math.sign(d) * Math.min(speed, Math.abs(d) * 4);
  }

  /** The pack on the pet's back, and its flames (long while flying up, a flicker otherwise). */
  private followRocket(hold: boolean): void {
    const r = this.rocket;
    if (!r) return;
    const sp = this.petSprite;
    const x = sp.x - sp.displayWidth * 0.2;
    const y = sp.y - sp.displayHeight * 0.58;
    r.pack.setPosition(x, y).setAngle(sp.angle);
    const by = y + r.pack.displayHeight * 0.42;
    const dx = r.pack.displayWidth * 0.12;
    const k = r.out ? 0 : hold ? Phaser.Math.FloatBetween(0.85, 1.25) : Phaser.Math.FloatBetween(0.2, 0.35);
    r.flames.forEach((f, i) => f.setPosition(x - dx + (i % 2) * dx * 2 + dx * 0.4, by).setScale(1, k).setVisible(k > 0 && !this.level.underwater));
  }

  /** Landed with an empty pack: it drops off behind, and the next one comes later. */
  private dropPack(): void {
    const r = this.rocket!;
    this.rocket = undefined;
    r.flames.forEach((f) => f.destroy());
    this.tweens.add({ targets: r.pack, x: r.pack.x - 160, y: r.pack.y + 30, angle: -120, alpha: 0, duration: 700, ease: 'Quad.easeIn', onComplete: () => r.pack.destroy() });
    const rk = this.level.rocket!;
    this.nextRocketAt = this.distancePx + Phaser.Math.Between(rk.everyM[0], rk.everyM[1]) * SCORE.pixelsPerMeter;
    this.nextSpawnIn = Math.max(this.nextSpawnIn, 420);
    this.calmUntil = this.time.now + 2500;
  }

  /** While flying: a floating rock at some height, with a trail of treats along another, and clear sky at the end to land in. */
  private spawnInSky(x: number): void {
    const r = this.rocket!;
    const rk = this.level.rocket!;
    const scale = this.baseSpeed / this.level.speed.start;
    if (r.out || this.distancePx + x - this.pet.x > r.endAt - 500) {
      this.nextSpawnIn = 300;
      return;
    }
    const gy = this.groundAt(x);
    // (in a whole-level flight they drift farther up and down, so the way round keeps changing)
    const drift = rk.whole ? FLIGHT.drift : 12;
    // (a rock bobs up by `drift` from where it's put: even at the top of its bob it stays below the score and paws)
    const top = ROCKET.topY + 36 + drift;
    const bottom = gy - 64;
    const rock = (rx: number, ry: number) => {
      const o = this.addObstacle(rx, ry, Phaser.Utils.Array.GetRandom(rk.rocks ?? [rk.rock]));
      o.setScale(o.scaleX * (o.texture.key === 'jelly' || o.texture.key === 'puffer' ? 1.15 : 1.35));
      this.tweens.add({ targets: o, y: ry - drift, duration: Phaser.Math.Between(900, 1300) * (rk.whole ? 1.8 : 1), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.tweens.add({ targets: o, angle: Phaser.Math.Between(-20, 20), duration: 1600, yoyo: true, repeat: -1 });
    };
    const ry = Phaser.Math.Between(top, bottom);
    rock(x, ry);
    // treats along the part of the sky away from the rock
    const mid = (top + bottom) / 2;
    const ty = ry > mid ? Phaser.Math.Between(top, Math.max(top, ry - 120)) : Phaser.Math.Between(Math.min(bottom, ry + 120), bottom);
    // (the trail starts a little way past the rock, never tight behind it, so there's room to steer across)
    const lead = Phaser.Math.Between(120, 230) * Math.max(1, scale * 0.85);
    // (some trails end in a boost ring: a straight line of treats leading into it)
    this.skyTrails++;
    if (rk.whole && !this.level.underwater && this.skyTrails % FLIGHT.cellEvery === 0) {
      // a fuel cell at the end of the trail
      for (let i = 0; i < 4; i++) this.addTreat(x + lead + i * 42, ty);
      this.addFuelCell(x + lead + 4 * 42 + 30, ty);
    } else if (this.skyTrails > 1 && Math.random() < RING.share) {
      // (not so high it crowds the score, nor so low it brushes the ground)
      const ringY = Phaser.Math.Clamp(ty, Math.min(ROCKET.topY + 110, bottom - 50), bottom - 50);
      for (let i = 0; i < 4; i++) this.addTreat(x + lead + i * 42, ringY);
      this.addRing(x + lead + 4 * 42 + 40, ringY);
    } else {
      for (let i = 0; i < 6; i++) this.addTreat(x + lead + i * 42, ty + Math.sin(i * 0.9) * 22);
    }
    // now and then a second rock a little later, at another height
    // (a second rock only on later packs, and never so close it can't be flown round)
    if (this.distancePx > 1600 * SCORE.pixelsPerMeter / 4 && Math.random() < 0.3) {
      const ry2 = ry > mid ? Phaser.Math.Between(top, Math.max(top, ry - 170)) : Phaser.Math.Between(Math.min(bottom, ry + 170), bottom);
      rock(x + Math.max(380 * scale, lead + 6 * 42 + 110), ry2);
      this.nextSpawnIn = Phaser.Math.Between(820, 940) * scale;
    } else {
      this.nextSpawnIn = Phaser.Math.Between(560, 700) * scale;
    }
    if (this.level.underwater) this.hint('reef-swim', this.say('Swim over or under them: hold to swim up, let go to sink', 'Swim over or under them: hold Space to swim up'));
    else this.hint('rocket-steer', this.say('Slide your finger to steer round the rocks. Let go to glide', 'Arrow keys steer round the rocks. Let go to glide'));
  }

  /** The end of a whole-level flight: far enough before the ball to land and run to it. */
  private flightCap(): number {
    return this.level.rocket?.whole ? this.goalPx() - FLIGHT.landPx : Infinity;
  }

  /** A fuel cell floating in the sky (Asteroid Belt): fly into it for more fuel. */
  private addFuelCell(x: number, y: number): void {
    const t = this.art(this.add.image(x, y, 'fuel-cell').setDepth(1.1), 1.1);
    t.setData('fuel', true);
    this.treats.add(t);
    const body = t.body as Body;
    body.setAllowGravity(false);
    body.setVelocityX(-this.speed);
    this.tweens.add({ targets: t, angle: { from: -10, to: 10 }, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.hint('fuel-cell', 'A fuel cell! Fly into it to top up the rocket');
  }

  /** A bubble rising and wobbling (under the sea), gone after `ms`. */
  private bubble(x: number, y: number, r: number, ms: number): void {
    const b = this.add.circle(x, y, r, 0xdff8ff, 0.25).setStrokeStyle(1.2, 0xffffff, 0.7).setDepth(2.4);
    this.tweens.add({ targets: b, y: y - Phaser.Math.Between(90, 160), x: x + Phaser.Math.Between(-20, 20), alpha: 0, duration: ms, ease: 'Sine.easeOut', onComplete: () => b.destroy() });
  }

  /** Under the sea: bubbles rising from the reef now and then. */
  private updateReef(): void {
    if (!this.level.underwater || this.time.now < this.reefBubbleAt) return;
    this.reefBubbleAt = this.time.now + Phaser.Math.Between(120, 300);
    this.bubble(Phaser.Math.Between(0, GAME_WIDTH), GAME_HEIGHT - Phaser.Math.Between(0, 120), 2 + Math.random() * 4, Phaser.Math.Between(2200, 3600));
  }

  /** A boost ring in the sky: the back half behind the pet, the front half over it. */
  private addRing(x: number, y: number): void {
    const back = this.art(this.add.image(x, y, 'boost-ring-back').setDepth(1.85));
    const front = this.art(this.add.image(x, y, 'boost-ring-front').setDepth(2.05));
    // (under the sea it's a ring of bubbles)
    if (this.level.underwater) for (const o of [back, front]) o.setTint(0x9ae8ff).setAlpha(0.85);
    for (const o of [back, front]) this.decor.add(o);
    this.tweens.add({ targets: [back, front], scaleY: { from: back.scaleY * 0.96, to: back.scaleY * 1.04 }, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.rings.push({ back, front, used: false });
    if (this.level.underwater) this.hint('bubble-ring', 'A bubble ring! Swim through it for a burst of speed');
    else this.hint('boost-ring', 'A boost ring! Fly through it for more fuel and a burst of speed');
  }

  /** Through a ring: more fuel, a burst of speed and treats. Past it outside: it fades. */
  private updateRings(): void {
    if (!this.rings.length) return;
    const r = this.rocket;
    const px = this.pet.x;
    const cy = this.petBody.center.y;
    for (const g of this.rings) {
      if (g.used || !g.front.active) continue;
      if (px < g.front.x - 8) continue;
      g.used = true;
      if (r && !r.out && Math.abs(cy - g.front.y) <= RING.reach && px < g.front.x + 40) {
        const full = this.distancePx + this.level.rocket!.lengthM * SCORE.pixelsPerMeter;
        const addM = Math.min(RING.fuelM, RING.maxFuelM - this.ringFuelM);
        this.ringFuelM += addM;
        r.endAt = Math.min(full, this.flightCap(), r.endAt + addM * SCORE.pixelsPerMeter);
        this.bonus += RING.bonus;
        this.startPower('zoomies', RING.zoomMs, `Boost ring! +${RING.bonus}`);
        this.challengeEvent('ring');
        for (const o of [g.back, g.front]) {
          this.tweens.killTweensOf(o);
          this.tweens.add({ targets: o, scaleX: o.scaleX * 2.2, scaleY: o.scaleY * 1.3, alpha: 0, duration: 420, ease: 'Quad.easeOut', onComplete: () => o.destroy() });
        }
        const burst = this.add.circle(g.front.x, g.front.y, 20, 0xfff6c0, 0.8).setDepth(2.1);
        this.tweens.add({ targets: burst, scale: 4, alpha: 0, duration: 380, onComplete: () => burst.destroy() });
      } else {
        for (const o of [g.back, g.front]) o.setAlpha(0.45);
      }
    }
    this.rings = this.rings.filter((g) => g.front.active && g.front.x > -100);
  }

  // ---------- Daily Trail (daily.ts) ----------

  /** The end of a Daily Trail: the first finish today pays the streak reward; the trail's own scores aren't touched. */
  private endDaily(reason: string, won: boolean, finished: boolean): void {
    const p = this.progress;
    const reward = won ? finishDaily(p) : 0;
    p.bonusTreats += this.treatCount + this.extraTreats;
    saveProgress(p);
    this.updateHud();
    const score = this.score();
    const goals = {
      finish: won,
      treats: this.treatsSpawned > 0 && this.treatCount >= Math.ceil(this.treatsSpawned * TREAT_STAR_SHARE),
      clean: !this.bumped,
    };
    const stars = won ? 1 + Number(goals.treats) + Number(goals.clean) : 0;
    this.time.delayedCall(won ? (finished ? 450 : 1100) : 650, () => {
      openEnd(this.cardHost(), {
        level: this.level.id,
        won,
        reason,
        score,
        best: score,
        newBest: false,
        meters: this.meters(),
        treats: this.treatCount,
        treatsTotal: this.treatsSpawned,
        goals,
        stars,
        bestStars: stars,
        daily: { goalMeters: this.level.goalMeters, reward, streak: dailyStreak(p) },
      });
    });
  }

  // ---------- The worlds' new levels (3 December) ----------

  /** Ice (Frozen Pond): a skid on landing, with a spray of ice. */
  private skid(): void {
    this.iceTween?.stop();
    this.iceFactor = ICE.skid;
    this.iceTween = this.tweens.addCounter({ from: ICE.skid, to: 1, duration: ICE.ms, ease: 'Quad.easeIn', onUpdate: (tw) => (this.iceFactor = tw.getValue() ?? 1) });
    sfx.slide();
    const x = this.pet.x + this.petW / 3;
    const y = this.pet.y + this.pet.height / 2 - 2;
    for (let i = 0; i < 7; i++) {
      const bit = this.add.circle(x + Phaser.Math.Between(-6, 10), y, Phaser.Math.FloatBetween(1.2, 2.6), 0xffffff, 0.95).setDepth(1.5);
      this.tweens.add({ targets: bit, x: bit.x + Phaser.Math.Between(10, 50), y: y - Phaser.Math.Between(4, 18), alpha: 0, duration: Phaser.Math.Between(260, 460), onComplete: () => bit.destroy() });
    }
    this.hint('ice-skid', 'Slippery! You skid after landing, so jump a little early');
  }

  /** Ice: now and then a fish swims by under the ice, in front of the trail. */
  private updateIce(deltaMs: number): void {
    if (!this.level.ice || this.state !== 'playing' || !this.textures.exists('ice-fish')) return;
    this.iceFishAt -= deltaMs;
    if (this.iceFishAt > 0) return;
    this.iceFishAt = Phaser.Math.Between(ICE.fishMs[0], ICE.fishMs[1]);
    const y = Phaser.Math.Between(GROUND_Y + 60, GAME_HEIGHT - 20);
    const fish = this.art(this.add.image(GAME_WIDTH + 40, y, 'ice-fish'), Phaser.Math.FloatBetween(0.8, 1.3)).setDepth(0.91).setAlpha(0.6);
    this.addDecor(fish);
    // (it swims along, a little slower than the trail goes by)
    (fish.body as Body).setVelocityX(-this.speed * 0.7);
    this.tweens.add({ targets: fish, y: y + 6, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** Something cleared clean (jumped, slid or dove): the judges at a dog show score it; the print press prints a shirt. */
  private onCleared(o: Img): void {
    const key = o.texture.key;
    if (this.level.judges && AGILITY.has(key)) this.judgeCard();
    if (key === 'press') this.freshPrint(o);
  }

  /** A judge holds up a score card over the trail, and the score goes on the run. */
  private judgeCard(): void {
    const scores = ['9.0', '9.5', '9.5', '10', '10'];
    const score = Phaser.Utils.Array.GetRandom(scores);
    const x = this.pet.x + Phaser.Math.Between(60, 160);
    const y = GROUND_Y - 150;
    const card = this.add.container(x, y + 30).setDepth(10).setAlpha(0);
    card.add(this.art(this.add.image(0, 0, 'judge-card')));
    card.add(
      this.add
        .text(0, -5, score, { fontFamily: 'Arial, sans-serif', fontSize: '20px', fontStyle: 'bold', color: score === '10' ? '#d6402b' : '#1d2b1f', resolution: RENDER_SCALE })
        .setOrigin(0.5),
    );
    this.bonus += score === '10' ? 10 : 5;
    this.updateHud();
    this.tweens.add({ targets: card, y, alpha: 1, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({ targets: card, alpha: 0, y: y - 20, delay: 900, duration: 380, onComplete: () => card.destroy() });
    if (score === '10') sfx.ding();
    this.hint('judges', 'The judges score every course piece you clear without a bump!');
  }

  /** Under the press: a fresh shirt with the pet's own picture on it pops out (and points). */
  private freshPrint(o: Img): void {
    const x = o.x;
    const y = o.y + 30;
    const shirt = this.add.container(x, y).setDepth(9.5);
    shirt.add(this.art(this.add.image(0, 0, 'print-shirt'), 1.2));
    const sp = this.petSprite;
    const pic = this.add.image(0, 6, sp.texture.key, sp.frame.name).setFlipX(false);
    pic.setScale(Math.min(30 / pic.width, 26 / pic.height));
    shirt.add(pic);
    this.bonus += PRESS_BONUS;
    this.updateHud();
    sfx.ding();
    this.tweens.add({ targets: shirt, y: y - 120, x: x - 60, angle: -12, duration: 900, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: shirt, alpha: 0, delay: 1100, duration: 400, onComplete: () => shirt.destroy() });
    this.toast(`Fresh print! +${PRESS_BONUS}`, this.darkSky ? '#fff8e8' : '#1f6f2a');
    this.challengeEvent('print');
  }

  /** The cable a hanging ride runs on: across the screen for the zip-line, up to the roof for the lift. */
  private drawRideCable(def: RideDef, img: Img): void {
    const g = this.rideCable;
    if (!g || !def.hang) return;
    g.clear();
    const k = img.displayWidth / def.w;
    const top = img.y - img.displayHeight;
    if (def.hang === 'zip') {
      // (the cable runs a little downhill, to the next tree)
      const y = top + 6 * k;
      g.lineStyle(2, 0x2a2a2a, 0.9).lineBetween(-20, y - 18, GAME_WIDTH + 20, y + 18);
    } else {
      g.lineStyle(1.6, 0x2a2a2a, 0.9);
      for (const px of [14, 186]) g.lineBetween(img.x + px * k, 0, img.x + px * k, top + 2);
    }
  }

  // ---------- Boss chases (bosses.ts) ----------

  /** Where the ball waits on this run (trail px): the level's end, or on a boss chase wherever the boss dropped it. */
  private goalPx(): number {
    return this.boss ? this.boss.goalPx : this.level.goalMeters * SCORE.pixelsPerMeter;
  }

  /** Makes this run a boss chase: the boss waits ahead with the ball, and the level's own extras are off. */
  /**
   * The end of the level before an unbeaten boss: once the ball is in sight,
   * the boss runs in, grabs it and runs off with it. The pet still finishes
   * the level, just without the ball, and the boss chase comes next.
   */
  private updateThief(dt: number): void {
    const th = this.thief;
    if (!th || th.phase === 'gone') return;
    const def = th.def;
    const ball = this.ball;
    if (th.phase === 'wait') {
      if (this.state !== 'playing' || this.horizon || !ball?.active || ball.x - (this.pet.x + this.petW / 2) > THIEF.startAhead) return;
      const x = GAME_WIDTH + 140;
      th.img = this.art(this.add.image(x, this.groundAt(x) + 4, def.art.run).setOrigin(0.5, 1).setDepth(1.6).setFlipX(true), THIEF.scale);
      // (its run cycle is done in code: bossMotion.ts)
      Object.assign(th, { x, sx: th.img.scaleX, sy: th.img.scaleY, t0: this.time.now, puffAt: 0, turned: false });
      th.phase = 'in';
      this.toast(`Hey! It\u2019s ${def.name}!`, this.darkSky ? '#fff8e8' : '#d6402b');
      sfx.whistle();
      return;
    }
    const img = th.img;
    if (!img?.active) {
      th.phase = 'gone';
      return;
    }
    const v = this.speed;
    if (th.phase === 'in') {
      th.x -= (v + THIEF.inVx) * dt;
      if (!ball?.active || th.x - img.displayWidth * 0.3 <= ball.x) this.thiefGrabs();
    } else if (th.phase === 'grab') {
      // it skids to a stop with the ball (moving back with the trail), turns round, and is off
      th.x -= v * dt;
      if (!th.turned && this.time.now - th.at > THIEF.grabMs - MOTION.turnMs / 2) {
        th.turned = true;
        img.setFlipX(false);
      }
      if (this.time.now - th.at > THIEF.grabMs) th.phase = 'out';
    } else if (th.phase === 'out') {
      th.x += THIEF.outVx * dt;
      if (th.x - img.displayWidth / 2 > GAME_WIDTH + 40) {
        img.destroy();
        this.ball?.destroy();
        th.phase = 'gone';
        return;
      }
    }
    this.poseThief();
    this.carryBall();
  }

  /** The thief's run cycle on top of where it is, its skid and its turn round with the ball. */
  private poseThief(): void {
    const th = this.thief!;
    const img = th.img!;
    const now = this.time.now;
    const gy = this.groundAt(th.x) + 4;
    const grab = th.phase === 'grab' ? now - th.at : Infinity;
    const pose = bossPose(th.def.moves, { t: now - th.t0, mode: grab < Infinity ? 'wait' : 'run', toThrow: Infinity, sinceThrow: Infinity, sinceHit: Infinity, sinceTaunt: grab < Infinity ? grab : Infinity, sinceAway: Infinity });
    if (grab < Infinity) {
      // the skid: leaning back on its heels at first
      const k = Math.max(0, 1 - grab / 260);
      pose.angle += 10 * k;
      // the turn: squeezed thin through the middle of it
      const turn = (grab - (THIEF.grabMs - MOTION.turnMs)) / MOTION.turnMs;
      if (turn > 0 && turn < 1) pose.sx *= Math.max(0.08, Math.abs(Math.cos(turn * Math.PI)));
    }
    applyPose(img, th.x, gy, th.sx, th.sy, pose, !img.flipX);
    // dust from its feet (a flying thief drops a feather, the saucer sparkles)
    const kind: BossTrail = th.def.moves.trail === 'splash' ? 'dust' : th.def.moves.trail;
    if (now - th.puffAt > TRAIL_EVERY[kind] * (grab < 300 ? 0.4 : 1) && th.x < GAME_WIDTH + 20) {
      th.puffAt = now;
      const back = img.flipX ? 0.3 : -0.3;
      const at = kind === 'dust' ? gy - 2 : img.y - img.displayHeight * 0.4;
      trailPuff(this, kind, th.x + back * img.displayWidth, at, this.speed, img.depth - 0.01);
    }
  }

  /** The boss has the ball: it goes where the boss holds it. */
  private thiefGrabs(): void {
    const th = this.thief!;
    this.stolen = true;
    th.phase = th.img?.active ? 'grab' : 'gone';
    th.at = this.time.now;
    const ball = this.ball;
    if (ball?.active) {
      if (ball.body) {
        this.decor.remove(ball);
        this.physics.world.disable(ball);
      }
      if (!th.img?.active) ball.destroy();
    }
    this.toast(`${th.def.short} stole the ball!`, this.darkSky ? '#fff8e8' : '#d6402b');
    sfx.bonk();
    const img = th.img;
    if (img?.active) speechBubble(this, th.def.moves.grab, () => (img.active ? { x: img.x, y: img.y - img.displayHeight - 4 } : undefined), 9);
    this.carryBall();
  }

  private carryBall(): void {
    const th = this.thief;
    const img = th?.img;
    const ball = this.ball;
    if (!th || !img?.active || !ball?.active || !this.stolen) return;
    const c = th.def.carry;
    const fx = img.flipX ? 1 - c.x : c.x;
    ball.setPosition(img.x + (fx - 0.5) * img.displayWidth, img.y - (1 - c.y) * img.displayHeight).setDepth(img.depth + 0.01);
  }

  private setupBoss(def: BossDef): void {
    this.baseSpeed = def.speed * lapSpeed(this.progress);
    // just the boss and what it throws: no tunnels, climbs, water, runs into the screen, bonuses or secrets
    this.nextDigAt = Infinity;
    this.nextClimbAt = Infinity;
    this.nextSwimAt = Infinity;
    this.nextHorizonAt = Infinity;
    this.nextPowerAt = Infinity;
    this.nextRocketAt = Infinity;
    this.nextBoostAt = Infinity;
    this.nextRideAt = Infinity;
    this.letterPlan = [];
    this.sniffPlan = [];
    this.letterIcons.forEach((l) => l.setVisible(false));
    // the boss has the ball
    this.ballSpawned = true;
    const extras = bossExtras(def);
    for (const k of bossArt(def)) if (!this.textures.exists(k) && !extras.has(k)) this.paintBossStandIn(k);
    const homeX = GAME_WIDTH - SAFE_X - 190;
    // the otter's chase is all in the river: it starts a little way in front of the pet
    if (def.view === 'swim') this.spawnWater(PET.homeX + 40, 1e7);
    const gy = this.groundAt(homeX);
    const img = this.art(this.add.image(homeX, gy + 4, def.art.ride).setOrigin(0.5, 1).setDepth(1.6), BOSS_SCALE);
    const shadow = this.add.image(homeX, gy + 2, 'shadow').setDisplaySize(img.displayWidth * 0.8, 12).setDepth(1.55);
    // (a chase into the screen draws the boss itself, down the trail; the otter swims, with no shadow)
    if (def.view === 'horizon' && this.level.horizon) [img, shadow].forEach((o) => o.setVisible(false));
    if (def.view === 'swim') shadow.setVisible(false);
    // the owl's chase is in the dark (on a level that isn't, it brings the dark), and its eyes glow over it
    let eyes: Img | undefined;
    if (def.view === 'dark') {
      if (!this.nightLight) this.nightLight = this.add.image(0, 0, paintNightLight(this)).setDepth(3.5);
      if (!this.textures.exists('owl-eyes')) paintBossArt2(this, 'owl');
      eyes = this.art(this.add.image(homeX, gy, 'owl-eyes').setDepth(3.6), BOSS_SCALE);
      this.tweens.add({ targets: eyes, alpha: { from: 1, to: 0.75 }, duration: 600, yoyo: true, repeat: -1 });
    }
    const label = this.add
      .text(GAME_WIDTH - SAFE_X - 120, 44, '', { fontFamily: 'Arial, sans-serif', fontSize: '15px', fontStyle: 'bold', color: this.darkSky ? '#fff8e8' : '#1d2b1f', resolution: RENDER_SCALE })
      .setOrigin(0.5, 0)
      .setDepth(10)
      .setShadow(0, 1, this.darkSky ? 'rgba(0,0,0,0.4)' : 'rgba(255,255,255,0.6)', 0)
      // (shown once the chase starts: the Home button sits there before)
      .setVisible(false);
    const lift = this.bossLiftGoal(def, 'wait', 0);
    ensureBossBits(this);
    const never = -Infinity;
    this.boss = {
      def, img, shadow, homeX, mode: 'wait', tags: 0, plan: [], t: 0, nextAt: Infinity, lastArrive: 0, until: 0, hop: 0, lift, eyes, label, goalPx: Infinity,
      x: homeX, y: gy + 4, sx: img.scaleX, sy: img.scaleY, threwAt: never, hitAt: never, tauntAt: never, awayAt: never, taunt: 0, puffAt: 0, stars: new DizzyStars(this),
    };
    // (its ride's motion, wind-ups, wobbles and spins are done each frame: bossMotion.ts)
    this.updateHud();
    this.bossLabel();
  }

  /** A plain stand-in for a boss picture whose file didn't come (a slow or broken connection). */
  private paintBossStandIn(key: string): void {
    const g = this.add.graphics();
    if (key.startsWith('boss-')) {
      const fly = key.endsWith('-fly');
      const [w, h] = key === 'boss-peel' ? [52, 30] : fly ? [48, 30] : [40, 48];
      g.fillStyle(key === 'boss-peel' ? 0xf2d23c : 0xa9adb3, 1).fillEllipse(w / 2, h / 2, w, h);
      g.generateTexture(key, w, h);
    } else {
      g.fillStyle(0xd6402b, 1).fillRect(10, 110, 150, 60);
      g.fillStyle(0x6f6a66, 1).fillEllipse(90, 80, 90, 110);
      g.fillStyle(0x2b2b2b, 1).fillCircle(40, 182, 10).fillCircle(140, 182, 10);
      g.generateTexture(key, 174, 192);
    }
    g.destroy();
  }

  private bossLabel(): void {
    const b = this.boss;
    if (b) b.label.setText(`${b.def.icon} Tag ${b.def.short}: ${b.tags} of ${BOSS_TAGS}`);
  }

  private startBoss(): void {
    const b = this.boss!;
    b.label.setVisible(true);
    this.toast(b.def.intro, this.darkSky ? '#fff8e8' : '#1d2b1f');
    // a chase into the screen: the run into the screen does the boss (horizon.ts)
    if (b.def.view === 'horizon' && this.level.horizon) this.enterHorizon(true);
    else {
      // the saucer's chase: the rocket pack goes on at once, and never runs out
      if (b.def.view === 'rocket') {
        this.startRocket(true);
        this.hint('boss-rocket2', this.say('Hold your finger down and slide it up or down to fly', 'Up or Space flies up, Down dives, let go to glide'));
      }
      this.bossRound(b.def.view === 'rocket' ? 2200 : 1700);
      this.time.delayedCall(350, () => this.bossTaunt());
    }
  }

  /** Two hops and a line in a speech bubble (or `line` instead of the next taunt). */
  private bossTaunt(line?: string, hop = true): void {
    const b = this.boss;
    if (!b || !b.img.active || this.state !== 'playing') return;
    if (hop) b.tauntAt = b.t;
    const m = b.def.moves;
    const text = line ?? m.taunts[b.taunt++ % m.taunts.length];
    b.bubble?.destroy();
    const img = b.img;
    b.bubble = speechBubble(this, text, () => (img.active && img.visible ? { x: b.x - img.displayWidth * 0.15, y: b.y - img.displayHeight - 2 } : undefined), 9);
  }

  /**
   * How high a flying boss wants to be (px above the ground) in this part of
   * the chase: the owl flies high and lands when it's dizzy; the saucer bobs
   * up and down (so its throws come at all heights) and sinks when it's dizzy.
   */
  private bossLiftGoal(def: BossDef, mode: BossFight['mode'], t: number): number {
    const m = BOSS_MOVES;
    if (def.view === 'dark') return mode === 'dizzy' ? 0 : m.owlLift + Math.sin(t / 420) * 10 + (mode === 'away' ? 120 : 0);
    if (def.view === 'rocket') {
      if (mode === 'dizzy') return m.ufoDizzy;
      if (mode === 'wait') return (m.ufoLow + m.ufoHigh) / 2;
      return m.ufoLow + (m.ufoHigh - m.ufoLow) * (0.5 - 0.5 * Math.cos((t / m.ufoBobMs) * Math.PI * 2));
    }
    return 0;
  }

  /** A chase into the screen: what the run into the screen tells the game. */
  private horizonBoss(): HorizonBossHost {
    const b = this.boss!;
    return {
      def: b.def,
      ballKey: this.ballKey(),
      toast: (text) => this.toast(text, this.darkSky ? '#fff8e8' : '#1f6f2a'),
      onTag: (tags, x, y) => {
        b.tags = tags;
        this.bonus += BOSS_TAG_BONUS;
        sfx.ding();
        this.petSound(2);
        this.treatPop(x, y);
        this.shake(160, 4);
        this.bossLabel();
        this.updateHud();
        this.toast(tags >= BOSS_TAGS ? `${b.def.short} dropped the ball! Go get it!` : `Tag! ${tags} of ${BOSS_TAGS}`, this.darkSky ? '#fff8e8' : '#1f6f2a');
      },
      onBall: () => {
        if (this.state === 'playing') this.endRun('You caught the ball!', true);
      },
    };
  }

  /** The next round of throws for the tags so far (a short one after a missed tag). */
  private bossRound(delayMs: number, short = false): void {
    const b = this.boss!;
    const ph = b.def.phases[Math.min(b.tags, b.def.phases.length - 1)];
    b.plan = short ? ph.throws.slice(0, 2) : [...ph.throws];
    b.mode = 'throwing';
    b.nextAt = b.t + delayMs;
    b.lastArrive = 0;
  }

  /** Each frame of a chase: the boss's throws, its dizzy spell and the tags. */
  private updateBoss(deltaMs: number): void {
    const b = this.boss;
    if (!b) return;
    b.t += deltaMs;
    const gy = this.groundAt(b.img.x);
    b.lift += (this.bossLiftGoal(b.def, b.mode, b.t) - b.lift) * Math.min(1, (deltaMs / 1000) * 3);
    // (the otter swims, low in the river and bobbing)
    const baseY = b.def.view === 'swim' ? SURFACE_Y + BOSS_MOVES.swimSink - b.hop : gy + 4 - b.hop - b.lift;
    this.bossFrame();
    const pose = bossPose(b.def.moves, {
      t: b.t,
      mode: b.mode,
      toThrow: b.mode === 'throwing' && b.plan.length ? b.nextAt - b.t : Infinity,
      sinceThrow: b.t - b.threwAt,
      sinceHit: b.t - b.hitAt,
      sinceTaunt: b.t - b.tauntAt,
      sinceAway: b.t - b.awayAt,
    });
    b.y = baseY;
    applyPose(b.img, b.x, baseY, b.sx, b.sy, pose, b.img.flipX);
    this.bossExtras(gy);
    b.shadow.setPosition(b.img.x, gy + 2).setAlpha(Math.max(0.15, 1 - (b.hop + b.lift) / 60) * (b.lift > 0 ? 0.6 : 1));
    if (b.eyes) {
      // the glow is on its eyes while it flies (it's dizzy on the ground in the light)
      const e = BOSS_MOVES.owlEyes[b.img.texture.key.replace(`${b.def.id}-`, '')];
      if (e) {
        const fx = b.img.flipX ? 1 - e.x : e.x;
        b.eyes.setPosition(b.img.x + (fx - 0.5) * b.img.displayWidth, b.img.y - (1 - e.y) * b.img.displayHeight);
      }
      b.eyes.setVisible(!!e && b.img.x < GAME_WIDTH + 100);
    }
    if (b.mode === 'throwing') {
      if (b.plan.length && b.t >= b.nextAt) this.bossThrow(b.plan.shift()!);
      // the last throw has gone by: time for the dizzy spell
      else if (!b.plan.length && b.t >= b.lastArrive + 650) this.bossDizzy();
    } else if (b.mode === 'dizzy') {
      if (!this.grounded && this.bossTouch()) this.bossTagged();
      else if (b.t >= b.until) this.bossRecover();
    }
  }

  /**
   * Which painted pose the boss shows this frame: ouch just after a tag,
   * beaten once it has dropped the ball, dizzy, the throw as it lets go, the
   * wind-up just before, and otherwise its two ride frames in turn. (A frame
   * that didn't load falls back to ride, or dizzy for beaten.)
   */
  private bossFrame(): void {
    const b = this.boss!;
    const a = b.def.art;
    const has = (k?: string) => (k && this.textures.exists(k) ? k : undefined);
    let key: string;
    if (b.t - b.hitAt < BOSS_OUCH_MS) key = has(a.ouch) ?? (b.mode === 'away' ? a.dizzy : a.ride);
    else if (b.mode === 'away') key = has(a.beaten) ?? a.dizzy;
    else if (b.mode === 'dizzy') key = a.dizzy;
    else if (b.t - b.threwAt < BOSS_THROW_MS) key = a.throw;
    else if (b.mode === 'throwing' && b.plan.length && b.nextAt - b.t < MOTION.windupMs) key = has(a.windup) ?? a.ride;
    else {
      const ms = BOSS_RIDE_FRAME_MS[b.def.moves.ride];
      // (the owl's wings are down, its second frame, on the up-swing of its flap: bossMotion.ts)
      const second = b.def.moves.ride === 'fly' ? Math.sin((b.t / ms) * Math.PI) > 0 : Math.floor(b.t / ms) % 2 === 1;
      key = (second && has(a.ride2)) || a.ride;
    }
    if (b.img.texture.key !== key) b.img.setTexture(key);
  }

  /** The stars round a dizzy boss's head, and what it kicks up as it goes. */
  private bossExtras(gy: number): void {
    const b = this.boss!;
    const img = b.img;
    const on = img.visible && (b.mode === 'dizzy' || b.mode === 'away');
    b.stars.update(b.t, on, { x: b.x, y: img.y - img.displayHeight * 0.92 }, img.displayWidth, img.depth);
    const kind = b.def.moves.trail;
    if (!img.visible || this.state !== 'playing' || b.t - b.puffAt < TRAIL_EVERY[kind] || b.x > GAME_WIDTH + 60) return;
    // (the owl drops a feather only while it flies; the otter's ripples are at the water's surface)
    if (kind === 'feather' && b.mode === 'dizzy') return;
    b.puffAt = b.t;
    const w = img.displayWidth;
    const h = img.displayHeight;
    const side = Phaser.Math.FloatBetween(-0.3, 0.35);
    if (kind === 'dust') trailPuff(this, kind, b.x + side * w, gy, this.speed, img.depth - 0.01);
    else if (kind === 'splash') trailPuff(this, kind, b.x + side * w, SURFACE_Y + 2, this.speed, img.depth + 0.01);
    else if (kind === 'feather') trailPuff(this, kind, b.x + side * w, img.y - h * 0.5, this.speed, img.depth - 0.01);
    else trailPuff(this, kind, b.x + w * 0.42, img.y - h * 0.3, this.speed, img.depth - 0.01);
  }

  /** How long (ms) a throw of this kind takes to reach the pet from where it lands. */
  private bossTravel(kind: BossThrow): number {
    const land = this.bossLandX(kind);
    return 320 + ((land - (this.pet.x + this.petW / 2)) / Math.max(120, this.speed + BOSS_VX[kind])) * 1000;
  }

  private bossLandX(kind: BossThrow): number {
    const b = this.boss!;
    return b.img.x - b.img.displayWidth * 0.55 - (kind === 'fly' || b.def.view === 'rocket' ? 0 : 20);
  }

  /**
   * Where a thrown thing goes (its middle's y) for a picture whose painted bottom
   * is `bottom` px below its middle: on the trail, or at head height for a fly;
   * floating in the river (or at head height, to dive under) in the otter's
   * chase; at the saucer's own height in the rocket chase.
   */
  private bossThrowY(kind: BossThrow, landX: number, bottom: number): number {
    const b = this.boss!;
    const gy = this.groundAt(landX);
    const view = b.def.view;
    if (view === 'swim') return kind === 'fly' ? SURFACE_Y - 14 + this.overheadDrop() - bottom : SURFACE_Y + 8 - bottom;
    if (view === 'rocket') {
      const at = b.img.y - b.img.displayHeight * 0.4;
      return Phaser.Math.Clamp(at, ROCKET.topY + 30, gy - 2 - bottom);
    }
    return kind === 'fly' ? gy - BOSS_FLY_BOTTOM + this.overheadDrop() - bottom : gy + 2 - bottom;
  }

  /** The hint for the first thrown thing of each kind: what to do about it in this chase. */
  private bossHint(kind: BossThrow): void {
    const def = this.boss!.def;
    if (def.view === 'rocket') this.hint('boss-dodge-rocket2', this.say('Slide up over it, or down under it!', 'Fly up over it, or press Down to dive under it!'));
    else if (def.view === 'swim' && kind === 'fly') this.hint('boss-dive', this.say(`Swipe down to dive under ${def.flyName}!`, `Press ↓ to dive under ${def.flyName}!`));
    else if (def.view === 'swim') this.hint('boss-hop', this.say('Tap to hop over it!', 'Press Space to hop over it!'));
    else if (kind === 'fly') this.hint('boss-fly', this.say(`Swipe down to slide under ${def.flyName}!`, `Press ↓ to slide under ${def.flyName}!`));
    else this.hint('boss-jump', this.say('Tap to jump it!', 'Press Space to jump it!'));
  }

  /** The boss throws one thing: it arcs out of its paw onto the trail (or straight at the pet's head). */
  private bossThrow(kind: BossThrow): void {
    const b = this.boss!;
    const def = b.def;
    b.img.setTexture(def.art.throw);
    b.threwAt = b.t;
    sfx.whistle();
    const key = def.things[kind];
    const landX = this.bossLandX(kind);
    // (its painted part's bottom on the ground, or BOSS_FLY_BOTTOM above it; lower over a small pet)
    const res = resOf(this, key);
    const box = artBox(this, key);
    const h = this.textures.get(key).getSourceImage().height / res;
    const bottom = (box.y + box.h) / res - h / 2;
    const y = this.bossThrowY(kind, landX, bottom);
    const view = def.view;
    // (the saucer zaps things straight out of its front; the owl drops them from its talons)
    const from = view === 'rocket' ? { x: b.img.x - b.img.displayWidth * 0.4, y } : view === 'dark' ? { x: b.img.x - b.img.displayWidth * 0.1, y: b.img.y - b.img.displayHeight * 0.15 } : { x: b.img.x - b.img.displayWidth * 0.3, y: b.img.y - b.img.displayHeight * 0.72 };
    const arc = view === 'rocket' ? 0 : kind === 'fly' ? 20 : 70;
    const spins = kind !== 'fly' && view !== 'rocket';
    const phase = def.phases[Math.min(b.tags, def.phases.length - 1)];
    // (the saucer zaps some out two at a time: the second at another height, with room to fly between, over or under)
    const y2 = view === 'rocket' && Math.random() < (phase.pairs ?? 0) ? this.bossPairY(y, landX, bottom) : undefined;
    for (const yy of y2 === undefined ? [y] : [y, y2]) this.bossLaunch(kind, key, from, landX, yy, arc, spins);
    // when it gets to the pet, and when the next throw goes so the one after comes a fair while later
    b.lastArrive = b.t + this.bossTravel(kind);
    const next = b.plan[0];
    if (next) {
      const [lo, hi] = phase.gapMs;
      b.nextAt = Math.max(b.t + 450, b.lastArrive + Phaser.Math.Between(lo, hi) - this.bossTravel(next));
    }
  }

  /** The other height for a pair of zaps from the saucer: at least BOSS_PAIR_GAP from the first, or none if the sky is too short. */
  private bossPairY(y: number, landX: number, bottom: number): number | undefined {
    const lo = ROCKET.topY + 30;
    const hi = this.groundAt(landX) - 2 - bottom;
    const far = y - lo > hi - y ? lo : hi;
    if (Math.abs(far - y) < BOSS_PAIR_GAP) return undefined;
    // (somewhere between the gap and the far edge, so the pair isn't always the same shape)
    const d = Phaser.Math.Between(BOSS_PAIR_GAP, Math.abs(far - y));
    return y + Math.sign(far - y) * d;
  }

  /** One thrown thing on its way from the boss's paw (or the saucer's front) to where it lands. */
  private bossLaunch(kind: BossThrow, key: string, from: { x: number; y: number }, landX: number, y: number, arc: number, spins: boolean): void {
    const view = this.boss!.def.view;
    const flying = this.art(this.add.image(from.x, from.y, key).setDepth(1.7));
    const k = { t: 0 };
    this.tweens.add({
      targets: k,
      t: 1,
      duration: 320,
      onUpdate: () => {
        const t = k.t;
        flying.setPosition(from.x + (landX - from.x) * t, from.y + (y - from.y) * t - arc * 4 * t * (1 - t));
        if (spins) flying.setAngle(-300 * t);
      },
      onComplete: () => {
        flying.destroy();
        if (this.state !== 'playing' || !this.boss) return;
        const o = this.addObstacle(landX, y, key, kind === 'fly');
        o.setData('vx', BOSS_VX[kind]);
        if (view === 'swim' && kind !== 'fly') {
          // floating, low in the water behind its surface (landing on top is fine, as on a log)
          o.setDepth(1.95).setData('float', true);
          this.tweens.add({ targets: o, angle: { from: -4, to: 4 }, duration: kind === 'roll' ? 420 : 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        } else if (view === 'rocket') {
          this.tweens.add({ targets: o, angle: kind === 'drop' ? 360 : { from: -6, to: 6 }, duration: kind === 'drop' ? 5000 : 200, yoyo: kind !== 'drop', repeat: -1 });
        } else {
          if (kind === 'roll') this.tweens.add({ targets: o, angle: { from: -8, to: 8 }, duration: 160, yoyo: true, repeat: -1 });
          if (kind === 'fly') this.tweens.add({ targets: o, scaleY: o.scaleY * 0.8, duration: 120, yoyo: true, repeat: -1 });
        }
        this.bossHint(kind);
      },
    });
  }

  /** The boss hits a pothole and gets dizzy, and drifts back to the pet: a jump into it now is a tag. */
  private bossDizzy(): void {
    const b = this.boss!;
    b.mode = 'dizzy';
    b.img.setTexture(b.def.art.dizzy);
    sfx.bonk();
    this.toast(b.def.dizzy, this.darkSky ? '#fff8e8' : '#1f6f2a');
    this.tweens.add({ targets: b, hop: 26, duration: 170, yoyo: true, ease: 'Quad.easeOut' });
    const drift = 1500;
    b.move?.stop();
    b.move = this.tweens.add({ targets: b, x: this.pet.x + BOSS_REACH, duration: drift, delay: 250, ease: 'Sine.easeInOut' });
    b.until = b.t + 250 + drift + BOSS_DIZZY_MS;
  }

  /** Whether the pet (in the air) is touching the boss's body (not the wheels). */
  private bossTouch(): boolean {
    const i = this.boss!.img;
    const w = i.displayWidth;
    const h = i.displayHeight;
    const left = i.x - w / 2;
    const top = i.y - h;
    const pb = this.petBody;
    return pb.right > left + w * 0.1 && pb.left < left + w * 0.85 && pb.bottom > top + h * 0.1 && pb.top < top + h * 0.62;
  }

  /** Tagged! A bounce off the boss, points and a few treats, then it's back to its spot (or it drops the ball). */
  private bossTagged(): void {
    const b = this.boss!;
    b.tags += 1;
    b.mode = 'wait';
    b.move?.stop();
    this.bonus += BOSS_TAG_BONUS;
    sfx.ding();
    this.petSound(2);
    this.petBody.setVelocityY(-560);
    this.treatPop(b.img.x, b.img.y - b.img.displayHeight * 0.6);
    // squashed flat with a white flash and a burst of stars, then a jelly wobble
    b.hitAt = b.t;
    b.img.setTintFill(0xffffff);
    this.time.delayedCall(70, () => b.img.active && b.img.clearTint());
    starBurst(this, b.img.x, b.img.y - b.img.displayHeight * 0.55, b.img.depth + 0.05);
    this.shake(160, 4);
    for (let i = 0; i < 5; i++) {
      const x = this.pet.x + 190 + i * 44;
      this.addTreat(x, this.groundAt(x) - 30 - (i % 2) * 22);
    }
    this.bossLabel();
    this.updateHud();
    if (b.tags >= BOSS_TAGS) {
      this.bossDropsBall();
      return;
    }
    this.toast(`Tag! ${b.tags} of ${BOSS_TAGS}`, this.darkSky ? '#fff8e8' : '#1f6f2a');
    b.img.setTexture(b.def.art.ride);
    this.bossTaunt(b.def.moves.ouch, false);
    // knocked spinning, then back to its spot, and a taunt
    this.tweens.add({ targets: b, hop: 34, duration: 220, yoyo: true, ease: 'Quad.easeOut' });
    b.move = this.tweens.add({ targets: b, x: b.homeX, duration: 1200, ease: 'Sine.easeInOut', onComplete: () => this.bossTaunt() });
    this.bossRound(2000);
  }

  /** Not tagged in time: the boss shakes it off and goes back to throwing (a short round, then dizzy again). */
  private bossRecover(): void {
    const b = this.boss!;
    b.img.setTexture(b.def.art.ride);
    this.toast(`${b.def.short} shook it off! Next time, jump into ${b.def.he === 'it' ? 'it' : 'him'}`, this.darkSky ? '#fff8e8' : '#1d2b1f');
    b.move?.stop();
    this.bossTaunt(b.def.moves.missed);
    b.move = this.tweens.add({ targets: b, x: b.homeX, duration: 900, ease: 'Sine.easeInOut' });
    this.bossRound(1400, true);
  }

  /** The last tag: the ball pops out onto the trail ahead and the boss rolls off, still dizzy. */
  private bossDropsBall(): void {
    const b = this.boss!;
    b.mode = 'away';
    b.awayAt = b.t;
    b.img.setTexture(b.def.art.dizzy);
    this.toast(`${b.def.short} dropped the ball!`, this.darkSky ? '#fff8e8' : '#1f6f2a');
    // spun out: round and round with stars, then off
    starBurst(this, b.img.x, b.img.y - b.img.displayHeight * 0.6, b.img.depth + 0.05, 10);
    this.time.delayedCall(250, () => this.bossTaunt(b.def.moves.bye, false));
    const ball = (this.ball = this.art(this.add.image(b.img.x, b.img.y - b.img.displayHeight * 0.6, this.ballKey()).setDepth(1.7)));
    const from = { x: ball.x, y: ball.y };
    const toX = this.pet.x + 430;
    const k = { t: 0 };
    this.tweens.add({
      targets: k,
      t: 1,
      duration: 750,
      onUpdate: () => {
        const t = k.t;
        const toY = this.groundAt(toX) - 14;
        ball.setPosition(from.x + (toX - from.x) * t, from.y + (toY - from.y) * t - 130 * 4 * t * (1 - t));
      },
      onComplete: () => {
        if (!this.boss || this.state !== 'playing') return;
        this.addDecor(ball);
        this.boss.goalPx = this.distancePx + toX - (PET.homeX + this.petW / 2);
        this.toast('Go get the ball!', this.darkSky ? '#fff8e8' : '#1f6f2a');
      },
    });
    b.move?.stop();
    b.move = this.tweens.add({ targets: b, x: GAME_WIDTH + 280, duration: 2400, delay: 400, ease: 'Quad.easeIn' });
  }

  /** The end of a chase: a win opens the next level (and the first one fills the treat jar); no level scores are touched. */
  private endBoss(reason: string, won: boolean, finished: boolean): void {
    const b = this.boss!;
    const def = b.def;
    const p = this.progress;
    let chest = 0;
    if (won) {
      if (!bossBeaten(p, def)) {
        p.bosses.push(def.id);
        // (the first-win chest pays on the first lap only: Start over can't win it again)
        chest = firstLap(p) ? def.chest : 0;
        p.bonusTreats += chest;
      }
      p.unlocked = Math.max(p.unlocked, Math.min(LEVELS.length, def.after + 1));
    } else if (!bossBeaten(p, def)) {
      // lost: win the level before again (the boss steals the ball at its end) for another try
      disarmBoss(p, def);
    }
    p.bonusTreats += this.treatCount + this.extraTreats;
    saveProgress(p);
    this.updateHud();
    if (won) this.prefetch(def.after + 1);
    const score = this.score();
    const goals = {
      finish: won,
      treats: this.treatsSpawned > 0 && this.treatCount >= Math.ceil(this.treatsSpawned * TREAT_STAR_SHARE),
      clean: !this.bumped,
    };
    const stars = won ? 1 + Number(goals.treats) + Number(goals.clean) : 0;
    this.time.delayedCall(won ? (finished ? 450 : 1100) : 650, () => {
      openEnd(this.cardHost(), {
        level: def.after,
        won,
        reason: won ? reason : `${def.short} got away!`,
        score,
        best: score,
        newBest: false,
        meters: this.meters(),
        treats: this.treatCount,
        treatsTotal: this.treatsSpawned,
        goals,
        stars,
        bestStars: stars,
        boss: { id: def.id, tags: b.tags, chest },
      });
    });
  }

  /** Sizes a picture painted in code (which holds RENDER_SCALE pixels per game pixel) to `scale` times its game size. */
  private art<T extends Phaser.GameObjects.Image | Phaser.GameObjects.Sprite>(o: T, scale = 1): T {
    o.setScale(artScale(this, o.texture.key, scale));
    return o;
  }

  private addLayer(key: string, y: number, h: number, factor: number): Phaser.GameObjects.TileSprite {
    const tile = this.add.tileSprite(0, y, GAME_WIDTH, h, key).setOrigin(0, 0);
    this.layers.push({ tile, factor });
    return tile;
  }

  private makeAnimations(): void {
    // Made once all its pictures exist: a level loads only the painted critters it uses
    const flap = (key: string, frames: string[], rate: number) => {
      if (!frames.every((k) => this.textures.exists(k))) return;
      const made = this.anims.get(key);
      if (made && made.frames.length === frames.length) return;
      if (made) this.anims.remove(key);
      this.anims.create({ key, frames: frames.map((k) => ({ key: k })), frameRate: rate, repeat: -1 });
    };
    flap('butterfly-flap', ['butterfly-0', 'butterfly-1'], 10);
    flap('bird-flap', ['bird-0', 'bird-1'], 8);
    flap('gull-flap', ['gull-0', 'gull-1'], 6);
    flap('pigeon-flap', ['pigeon-0', 'pigeon-1'], 9);
    flap('duck-flap', ['duck-0', 'duck-1'], 8);
    flap('owl-flap', ['owl-0', 'owl-1'], 4);
    flap('cardinal-flap', ['cardinal-0', 'cardinal-1'], 9);
    flap('person-wave', ['person-0', 'person-1'], 4);
    flap('crow-flap', ['crow-0', 'crow-1'], 8);
    flap('hawk-flap', ['hawk-0', 'hawk-1'], 4);
    flap('parrot-flap', ['parrot-0', 'parrot-1'], 10);
    flap('balloon-flap', ['balloon-0', 'balloon-1'], 2);
    flap('ufo-flap', ['ufo-0', 'ufo-1'], 5);
    // the painted splash (once) and dive bubbles (a loop)
    for (const [key, rate, repeat] of [['splash-burst', 12, 0], ['bubbles', 8, -1]] as const) {
      if (this.anims.exists(key) || !this.textures.exists(key) || this.textures.get(key).frameTotal < 3) continue;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers(key), frameRate: rate, repeat });
    }
  }
}

/** The pet's extra poses a level uses: from behind on the runs into the screen, swimming and diving in the water. */
function posesFor(l: LevelDef, swim = !!l.swim): Pose[] {
  return [...(l.horizon ? BACK_POSES : []), 'ready', 'catch', ...(swim ? (['swim', 'dive'] as Pose[]) : [])];
}

/** The painted pictures a level needs (each fetched only once): sky, scenery, the pet, props and critters. */
/** swimChase: a boss chase in the water on this level (the otter), so the water and the swim poses come too. */
function queueLevel(scene: Phaser.Scene, l: LevelDef, pet: PetChoice, swimChase = false): void {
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
function horizonExtras(h: NonNullable<LevelDef['horizon']>): string[] {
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
function luma(color: number): number {
  return ((color >> 16) & 255) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11;
}

/** A pet color dimmed for the game-over moment. */
function dim(color: number): number {
  const f = 0.6;
  return (Math.round(((color >> 16) & 255) * f) << 16) | (Math.round(((color >> 8) & 255) * f) << 8) | Math.round((color & 255) * f);
}

/** The textures a level's obstacles need (with their trees and poles), and the treats and ball. */
function propKeys(kinds: ObstacleKind[]): string[] {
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
function critterKeys(l: LevelDef): string[] {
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

/** The 3D model for a pet, while there is one: dogs get the test chihuahua; cats stay 2D for now. */
function pet3d(c: PetChoice): string | undefined {
  return c.species === 'dog' ? 'chihuahua' : undefined;
}
let webgl2: boolean | undefined;
/**
 * The 3D test is switched on per device while it's being tested (the models
 * aren't in the builds yet): open the game once with ?3d=1 (?3d=0 turns it off).
 */
function testing3d(): boolean {
  try {
    const q = new URLSearchParams(location.search).get('3d');
    if (q === '1') localStorage.setItem('fetch-dash-3d', '1');
    if (q === '0') localStorage.removeItem('fetch-dash-3d');
    return localStorage.getItem('fetch-dash-3d') === '1';
  } catch {
    return false;
  }
}
/** Whether a level can be played in 3D on this device for this pet (Park Trail only, for now). */
function has3d(level: number, c: PetChoice): boolean {
  if (!testing3d()) return false;
  if (webgl2 === undefined) {
    try {
      webgl2 = !!document.createElement('canvas').getContext('webgl2');
    } catch {
      webgl2 = false;
    }
  }
  return webgl2 && levelById(level).art === 1 && !!pet3d(c);
}
