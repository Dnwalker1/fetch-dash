import Phaser from 'phaser';
import { fontPx, lessMotion } from '../access';
import { connectStore } from '../store';
import { rewardedReady, showRewarded } from '../ads';
import { type Ghost } from '../ghost';
import { decodeRace, type Race } from '../race';
import { track } from '../analytics';
import { makeTextures } from '../art/textures';
import { paintProps } from '../art/props';
import { paintCritters } from '../art/critters';
import { paintCritters2 } from '../art/critters2';
import { paintDen, paintProps2 } from '../art/props2';
import { artScale, outlined, resized, resOf } from '../art/paint';
import { artBox, artFromFile, markArt, queueArt } from '../art/artFiles';
import { GROUND_COL, GROUND_TILE, GROUND_TOP, paintGround } from '../art/ground';
import { FG_H, FG_SPEED, paintForeground } from '../art/foreground';
import { makeLevelArt } from '../art/levelArt';
import { makeLevelArt2 } from '../art/levelArt2';
import { paintHorizonArt, paintMoonArt, paintWater } from '../art/round2';
import { HorizonRun } from './horizon';
import { POWERS, paintPowerArt, type PowerKind } from '../art/powers';
import * as sfx from '../audio/sfx';
import * as music from '../audio/music';
import { SIZE_SCALE, hasSavedPet, loadPet, makePetTextures, petKey, savePet, type PetChoice } from '../art/pets';
import { backLookFor, extraLookFor, petFrameUrls, petLookFor, queuePetArt, queuePoses, type BackLook, type ExtraLook, type PetLook } from '../art/petLook';
import { BOOST, NEAR, BRAKE, CLIMB, CLIMB_TALL, DISTRACTION, EASY_START, TUNNEL, GAME_HEIGHT, GAME_WIDTH, GREET, GROUND_Y, PET, RENDER_SCALE, SAFE_X, SAVE_ME, SCORE, SPAWN, SPECIES, SWIM, skyPlacement } from '../config';
import { allLetters, groundYAt, levelById, loadProgress, saveProgress, LEVELS, LETTERS, LETTER_CHEST, LETTER_REPLAY_CHEST, replayChestOpen, takeReplayChest, TREAT_STAR_SHARE, type GawkKind, type LevelDef, type ObstacleKind, type Progress } from '../levels';
import type { Result3d, Sound3d } from '../three3d/runner';
import { remoteBool } from '../remote';
import { level3d } from '../three3d/levels3d';
import { load3d } from '../three3d/load';
import { BOSS_LEVEL3D, toBoss3d } from '../three3d/boss3d';
import { cardsOpen, closeCards, isUiEvent, onHomeScreen, openEnd, openHome, openReady3d, openSaveMe, openTitle, refreshPetFrames, type CardHost } from '../ui/cards';
import { loadHero } from '../hero/store';
import { ageAsked, loadAgeBand, markAgeAsked, saveAgeBand } from '../hero/age';
import { openAgeGate } from '../ui/ageGate';
import { checkBackup } from '../cloudSave';
import { openWelcomeBack } from '../ui/cloudUi';
import { SLOTH, SLOTH_RIDE, backSeat, headTop, isChewy, paintedWithSloth, queueSloth, slothFit, slothRides, type SlothPose } from '../art/rider';
import { TOPPER, crownTop, queueTopper, topperKey, topperById, topperShadeKey, topperTint, wornTopper, type TopperView } from '../art/topper';
import { addDebugOverlay } from '../ui/debug';
import { tutorialDone } from '../tutorial';
import { todaysRun, type DailyRun } from '../daily';
import { legLevel, newEndless, type EndlessRun } from '../endless';
import { counts, type Challenge } from '../challenges';
import { paintWarnArt } from '../art/warnArt';
import { paintBoostArt } from '../art/boostArt';
import { paintRideArt } from '../art/rideArt';
import { paintBossArt2 } from '../art/bossArt2';
import { lapSpeed } from '../tower';
import { paintWorldProps, paintWorldScenery } from '../art/worldArt';
import { paintWorldProps2, paintWorldScenery2 } from '../art/worldArt2';
import { NEAR_W, paintNearArt } from '../art/nearArt';
import { paintStreetArt, paintZoneArt } from '../art/horizon3d';
import { RIDE, type RideDef } from '../rides';
import { recordRun } from '../awards';
import { BOSS_TAGS, armBoss, bossAfter, bossArt, bossBeaten, bossById, type BossDef } from '../bosses';
import { AFTER_ROCK, BOSS_TAG_BONUS, Body, BossFight, CALM_AFTER_MS, CHASERS, COYOTE_MS, DEN_H_OF, DEN_SCALE, Distraction, FINISH_CLEAR_PX, FINISH_STOP_S, FLAT_HIT_H, FLYERS, Greet, HELMET, HITBOX, HORIZON_MIN, Img, JUMP_BUFFER_MS, JUMP_CUT, JUMP_FLOAT, JUMP_FLOAT_MS, JUMP_MIN_MS, LAND_AFTER, LAND_REACT_S, Ledge, OBSTACLES, ObstacleDef, PAWS, PET_COLOR, POWER_FIRST_M, Rect, SLOPE_SPEEDUP, SNIFF_REACH, SNIFF_SNAP, STEER, STUMBLE_SAFE_MS, SURFACE_Y, SWIM_ART_LINE, SWIPE_PX, SniffPrize, State, TRAIL_HAZE, TREAT_HIT, TREE_FLAT, TREE_LEAD, TREE_ORIGIN, TUTORIAL_OBSTACLES, Tutorial, Water, bigTapArea, dim, luma, posesFor, queueLevel } from './game/shared';

// The play-style files (src/scenes/game/): their methods are GameScene's own.
import { swim } from './game/swim';
import { tunnels } from './game/tunnels';
import { powers } from './game/powers';
import { secrets } from './game/secrets';
import { rides } from './game/rides';
import { rocket } from './game/rocket';
import { bossChase } from './game/bossChase';
import { tutorial } from './game/tutorial';
import { ghostRun } from './game/ghostRun';
import { extras } from './game/extras';
import { endless } from './game/endless';
import { season } from './game/season';
import { eventWeather } from '../season';

export const runMemo: { titleShown: boolean; lostOn?: number } = { titleShown: false };

export class GameScene extends Phaser.Scene {

  // ---------- The play-style files (src/scenes/game/) ----------
  // (their methods, added to the prototype at the end of this file)
  declare spawnWater: (typeof swim)['spawnWater'];
  declare placeWater: (typeof swim)['placeWater'];
  declare softCap: (typeof swim)['softCap'];
  declare updateWater: (typeof swim)['updateWater'];
  declare splash: (typeof swim)['splash'];
  declare splashBurst: (typeof swim)['splashBurst'];
  declare updateDiveBubbles: (typeof swim)['updateDiveBubbles'];
  declare bubbles: (typeof swim)['bubbles'];
  declare spawnInWater: (typeof swim)['spawnInWater'];
  declare lilyPitch: (typeof swim)['lilyPitch'];
  declare spawnLilyChain: (typeof swim)['spawnLilyChain'];
  declare updateChain: (typeof swim)['updateChain'];
  declare spawnDuckFamily: (typeof swim)['spawnDuckFamily'];
  declare updateDuckFamily: (typeof swim)['updateDuckFamily'];
  declare spawnDigSpot: (typeof tunnels)['spawnDigSpot'];
  declare updateDig: (typeof tunnels)['updateDig'];
  declare enterTunnel: (typeof tunnels)['enterTunnel'];
  declare tunnelCeiling: (typeof tunnels)['tunnelCeiling'];
  declare setHudDark: (typeof tunnels)['setHudDark'];
  declare exitTunnel: (typeof tunnels)['exitTunnel'];
  declare spawnInTunnel: (typeof tunnels)['spawnInTunnel'];
  declare addTreat: (typeof tunnels)['addTreat'];
  declare moveDens: (typeof tunnels)['moveDens'];
  declare placeDen: (typeof tunnels)['placeDen'];
  declare moveLedges: (typeof tunnels)['moveLedges'];
  declare warn: (typeof tunnels)['warn'];
  declare callBack: (typeof tunnels)['callBack'];
  declare doPendingMove: (typeof tunnels)['doPendingMove'];
  declare clearDistraction: (typeof tunnels)['clearDistraction'];
  declare setSpeedFactor: (typeof tunnels)['setSpeedFactor'];
  declare spawnDeepSpot: (typeof tunnels)['spawnDeepSpot'];
  declare updateBurrow: (typeof tunnels)['updateBurrow'];
  declare ceiling: (typeof tunnels)['ceiling'];
  declare spawnPebble: (typeof tunnels)['spawnPebble'];
  declare enterDeep: (typeof tunnels)['enterDeep'];
  declare exitDeep: (typeof tunnels)['exitDeep'];
  declare glowworms: (typeof tunnels)['glowworms'];
  declare crystals: (typeof tunnels)['crystals'];
  declare startMole: (typeof tunnels)['startMole'];
  declare powerDue: (typeof powers)['powerDue'];
  declare nextPowerKind: (typeof powers)['nextPowerKind'];
  declare spawnPowerBone: (typeof powers)['spawnPowerBone'];
  declare pickup: (typeof powers)['pickup'];
  declare takePickup: (typeof powers)['takePickup'];
  declare gotTreat: (typeof powers)['gotTreat'];
  declare startPower: (typeof powers)['startPower'];
  declare endPower: (typeof powers)['endPower'];
  declare easePower: (typeof powers)['easePower'];
  declare clearBonuses: (typeof powers)['clearBonuses'];
  declare popShield: (typeof powers)['popShield'];
  declare makeBadge: (typeof powers)['makeBadge'];
  declare updatePowers: (typeof powers)['updatePowers'];
  declare knockAway: (typeof powers)['knockAway'];
  declare showBoosts: (typeof powers)['showBoosts'];
  declare streakMult: (typeof powers)['streakMult'];
  declare addToStreak: (typeof powers)['addToStreak'];
  declare breakStreak: (typeof powers)['breakStreak'];
  declare updateMissedTreats: (typeof powers)['updateMissedTreats'];
  declare offerSaveMe: (typeof powers)['offerSaveMe'];
  declare saveMe: (typeof powers)['saveMe'];
  declare planSecrets: (typeof secrets)['planSecrets'];
  declare addLetterHud: (typeof secrets)['addLetterHud'];
  declare refreshLetterHud: (typeof secrets)['refreshLetterHud'];
  declare updateSecrets: (typeof secrets)['updateSecrets'];
  declare letterInto: (typeof secrets)['letterInto'];
  declare leaveTreatsBehind: (typeof secrets)['leaveTreatsBehind'];
  declare collectLetter: (typeof secrets)['collectLetter'];
  declare spawnSniff: (typeof secrets)['spawnSniff'];
  declare updateSniff: (typeof secrets)['updateSniff'];
  declare inSniffZone: (typeof secrets)['inSniffZone'];
  declare sniffBrakeNow: (typeof secrets)['sniffBrakeNow'];
  declare digUp: (typeof secrets)['digUp'];
  declare spawnRide: (typeof rides)['spawnRide'];
  declare addRideWater: (typeof rides)['addRideWater'];
  declare updateRide: (typeof rides)['updateRide'];
  declare startRide: (typeof rides)['startRide'];
  declare endRide: (typeof rides)['endRide'];
  declare easeRide: (typeof rides)['easeRide'];
  declare spawnOnRide: (typeof rides)['spawnOnRide'];
  declare spawnBoost: (typeof rides)['spawnBoost'];
  declare springArc: (typeof rides)['springArc'];
  declare spawnSpring: (typeof rides)['spawnSpring'];
  declare spawnStrip: (typeof rides)['spawnStrip'];
  declare updateBoosts: (typeof rides)['updateBoosts'];
  declare springLaunch: (typeof rides)['springLaunch'];
  declare secretBanner: (typeof rides)['secretBanner'];
  declare goSky: (typeof rides)['goSky'];
  declare backFromSky: (typeof rides)['backFromSky'];
  declare endSpringFlight: (typeof rides)['endSpringFlight'];
  declare updateClears: (typeof rides)['updateClears'];
  declare updateWarnings: (typeof rides)['updateWarnings'];
  declare clearWarnings: (typeof rides)['clearWarnings'];
  declare spawnRocketPack: (typeof rocket)['spawnRocketPack'];
  declare startRocket: (typeof rocket)['startRocket'];
  declare updateRocket: (typeof rocket)['updateRocket'];
  declare steerRocket: (typeof rocket)['steerRocket'];
  declare homeDrift: (typeof rocket)['homeDrift'];
  declare followRocket: (typeof rocket)['followRocket'];
  declare dropPack: (typeof rocket)['dropPack'];
  declare spawnInSky: (typeof rocket)['spawnInSky'];
  declare flightCap: (typeof rocket)['flightCap'];
  declare addFuelCell: (typeof rocket)['addFuelCell'];
  declare bubble: (typeof rocket)['bubble'];
  declare updateReef: (typeof rocket)['updateReef'];
  declare addRing: (typeof rocket)['addRing'];
  declare updateRings: (typeof rocket)['updateRings'];
  declare goalPx: (typeof bossChase)['goalPx'];
  declare updateThief: (typeof bossChase)['updateThief'];
  declare poseThief: (typeof bossChase)['poseThief'];
  declare thiefGrabs: (typeof bossChase)['thiefGrabs'];
  declare carryBall: (typeof bossChase)['carryBall'];
  declare setupBoss: (typeof bossChase)['setupBoss'];
  declare paintBossStandIn: (typeof bossChase)['paintBossStandIn'];
  declare bossLabel: (typeof bossChase)['bossLabel'];
  declare startBoss: (typeof bossChase)['startBoss'];
  declare bossTaunt: (typeof bossChase)['bossTaunt'];
  declare bossLiftGoal: (typeof bossChase)['bossLiftGoal'];
  declare horizonBoss: (typeof bossChase)['horizonBoss'];
  declare bossRound: (typeof bossChase)['bossRound'];
  declare updateBoss: (typeof bossChase)['updateBoss'];
  declare bossFrame: (typeof bossChase)['bossFrame'];
  declare bossExtras: (typeof bossChase)['bossExtras'];
  declare bossTravel: (typeof bossChase)['bossTravel'];
  declare bossLandX: (typeof bossChase)['bossLandX'];
  declare bossThrowY: (typeof bossChase)['bossThrowY'];
  declare bossHint: (typeof bossChase)['bossHint'];
  declare bossThrow: (typeof bossChase)['bossThrow'];
  declare bossPairY: (typeof bossChase)['bossPairY'];
  declare bossLaunch: (typeof bossChase)['bossLaunch'];
  declare bossDizzy: (typeof bossChase)['bossDizzy'];
  declare bossTouch: (typeof bossChase)['bossTouch'];
  declare bossTagged: (typeof bossChase)['bossTagged'];
  declare bossRecover: (typeof bossChase)['bossRecover'];
  declare bossDropsBall: (typeof bossChase)['bossDropsBall'];
  declare endBoss: (typeof bossChase)['endBoss'];
  declare art: (typeof bossChase)['art'];
  declare addLayer: (typeof bossChase)['addLayer'];
  declare makeAnimations: (typeof bossChase)['makeAnimations'];
  declare checkTutorial: (typeof tutorial)['checkTutorial'];
  declare tutorialHold: (typeof tutorial)['tutorialHold'];
  declare animateTutorial: (typeof tutorial)['animateTutorial'];
  declare tutorialMove: (typeof tutorial)['tutorialMove'];
  declare startGreet: (typeof tutorial)['startGreet'];
  declare placeGreet: (typeof tutorial)['placeGreet'];
  declare updateGreet: (typeof tutorial)['updateGreet'];
  declare startGhost: (typeof ghostRun)['startGhost'];
  declare updateGhost: (typeof ghostRun)['updateGhost'];
  declare endGhost: (typeof ghostRun)['endGhost'];
  declare spawnClimb: (typeof extras)['spawnClimb'];
  declare setupExtras: (typeof extras)['setupExtras'];
  declare followPet: (typeof extras)['followPet'];
  declare syncHelmet: (typeof extras)['syncHelmet'];
  declare skid: (typeof extras)['skid'];
  declare updateIce: (typeof extras)['updateIce'];
  declare onCleared: (typeof extras)['onCleared'];
  declare judgeCard: (typeof extras)['judgeCard'];
  declare freshPrint: (typeof extras)['freshPrint'];
  declare drawRideCable: (typeof extras)['drawRideCable'];
  declare endDaily: (typeof extras)['endDaily'];
  declare endlessMeters: (typeof endless)['endlessMeters'];
  declare endlessPrefetch: (typeof endless)['endlessPrefetch'];
  declare endlessNextLeg: (typeof endless)['endlessNextLeg'];
  declare eventPreload: (typeof season)['eventPreload'];
  declare eventRunStart: (typeof season)['eventRunStart'];
  declare eventItemDue: (typeof season)['eventItemDue'];
  declare eventInto: (typeof season)['eventInto'];
  declare collectEventItem: (typeof season)['collectEventItem'];
  declare eventStarBonus: (typeof season)['eventStarBonus'];
  /** the seasonal event's item picture for this run, and how many more it can bring (season.ts) */
  evKey?: string;
  evLeft = 0;
  evTotal = 0;
  declare endEndless: (typeof endless)['endEndless'];
  declare setupChallenges: (typeof extras)['setupChallenges'];
  declare refreshChallenges: (typeof extras)['refreshChallenges'];
  declare showChallengesReady: (typeof extras)['showChallengesReady'];
  declare challengeEvent: (typeof extras)['challengeEvent'];
  declare countChallenge: (typeof extras)['countChallenge'];
  state: State = 'ready';
  level!: LevelDef;
  progress!: Progress;
  pet!: Rect;
  petBody!: Body;
  petSprite!: Phaser.GameObjects.Sprite;
  petMarks: Phaser.GameObjects.Sprite[] = [];
  /** the sloth riding on the pet's head, if the player brought it along (see syncSloth) */
  sloth?: Phaser.GameObjects.Image;
  /** the standing pet's height in its picture's pixels, which sizes the sloth */
  slothBaseH = 0;
  /** the wardrobe topper on the pet's head (or the sloth's), and its untinted parts (see syncTopper) */
  topper?: Phaser.GameObjects.Image;
  topperDetail?: Phaser.GameObjects.Image;
  /** the soft shadow the topper casts on the head, shown only over the pet (WebGL only) */
  topperShade?: Phaser.GameObjects.Image;
  /** the standing pet's height in its picture's pixels, which sizes the topper */
  topperBaseH = 0;
  look!: PetLook;
  /** the pet from behind, while it runs into the screen (if it's painted that way) */
  backLook?: BackLook;
  /** standing, the catch, swimming and the dive, where they're painted */
  extra: ExtraLook = { marks: new Map() };
  /** the bubbles over a diving pet */
  diveBubbles?: Phaser.GameObjects.Sprite;
  petDim = false;
  petShadow!: Img;
  choice!: PetChoice;
  petW = PET.width;
  petH = PET.height;
  grounded = true;
  lastJumpAt = -1000;
  lastGroundedAt = 0;
  jumpQueuedAt = -1000;
  /** Space is held down; a jump started with it goes higher the longer it's held (see cutJump) */
  spaceDown = false;
  tapFromKey = false;
  jumpFromKey = false;
  jumpCut = false;
  paws = PAWS;
  safeUntil = 0;
  /**
   * A paw was lost this run (a bump or a lost chase). The "No bumps" star goes
   * by this, not by the paws left: Save me! gives all the paws back (Don, 10 Dec:
   * Comet Run gave the star after several bumps and two Save mes).
   */
  bumped = false;
  pawIcons: Phaser.GameObjects.Text[] = [];
  paused = false;
  treatsSpawned = 0;
  swipeArrow!: Phaser.GameObjects.Container;
  pauseBtn?: Phaser.GameObjects.Text;
  startedAt = 0;
  uiTap = false; // set when a tap lands on a game button, so it doesn't also jump or start
  mapBtn?: Phaser.GameObjects.Container;
  wasOnGround = true;
  dustTimer = 0;
  obstacles!: Phaser.Physics.Arcade.Group;
  treats!: Phaser.Physics.Arcade.Group;
  decor!: Phaser.Physics.Arcade.Group;
  shownHints = new Set<string>();
  groundBobs: Img[] = [];
  popPool: Phaser.GameObjects.Text[] = [];
  frameCache = new Map<string, string[]>();
  darkSky = false;
  weather: Phaser.GameObjects.Particles.ParticleEmitter[] = [];

  baseSpeed = 300; // full running speed, rises over time
  speedFactor = 1; // drops while the pet is distracted
  /** a skid on the ice after landing (LevelDef.ice) */
  iceFactor = 1;
  slopeFactor = 1;
  /** when the next bubble rises (under the sea): from the pet, and from the reef */
  bubbleAt = 0;
  reefBubbleAt = 0;
  iceTween?: Phaser.Tweens.Tween;
  iceFishAt = 0;
  /** the cable a hanging ride runs on (RideDef.hang) */
  rideCable?: Phaser.GameObjects.Graphics;
  distancePx = 0;
  treatCount = 0;
  bonus = 0;
  best = 0;
  nextSpawnIn = 0;
  ballSpawned = false;
  /** the boss after this level, when it isn't beaten yet: it steals the ball at the end (see updateThief) */
  thief?: { def: BossDef; img?: Img; phase: 'wait' | 'in' | 'grab' | 'out' | 'gone'; at: number; x: number; sx: number; sy: number; t0: number; puffAt: number; turned: boolean; bubble?: Phaser.GameObjects.Container };
  /** the ball was stolen: the level still ends where the ball was, but nothing is caught */
  stolen = false;
  ball?: Img;
  finishAt = 0;
  /** no distractions before this time (just back from a run into the screen or a tunnel) */
  calmUntil = 0;
  /** where the last obstacle on the trail ends (trail px), so the next one isn't where a jump comes down */
  lastObstacleEnd = -Infinity;
  loading?: { ui: Phaser.GameObjects.Container; onProgress: (p: number) => void; slow: Phaser.Time.TimerEvent };
  sliding = false;
  slideLeftPx = 0;

  // Hold to stop: a finger held down (or the left arrow) puts the brakes on
  braking = false;
  brakeFactor = 1;
  /** when this hold started (scene time), and whether it ran out (no stopping again until the finger lifts) */
  brakeAt = 0;
  brakeSpent = false;
  holdTimer?: Phaser.Time.TimerEvent;
  greet?: Greet;
  standing = false;
  tut?: Tutorial;
  obstacleQueue: ObstacleKind[] = [];

  // Climbing sections
  ledges: Ledge[] = [];
  onLedge?: Ledge;
  prevBottom = 0;
  nextClimbAt = Infinity;
  /** Stretches where the hills are eased to a level (GROUND_Y unless `y` is given) */
  flats: { from: number; to: number; y?: number }[] = [];

  // Dig spots and tunnels
  nextDigAt = Infinity;
  digSpot?: { img: Img; label: Phaser.GameObjects.Text; done: boolean };
  tunnel?: { endAt: number; strip: Phaser.GameObjects.TileSprite; golden: boolean; ceiling: number };
  fgLayer?: Phaser.GameObjects.TileSprite;
  dens: Phaser.GameObjects.Container[] = [];
  skyIsDark = false;
  // Swimming stretches: where the water is, in trail px from the start
  waters: Water[] = [];
  nextSwimAt = Infinity;
  swimming = false;
  waterFactor = 1;
  // Runs into the screen
  horizon?: HorizonRun;
  nextHorizonAt = Infinity;
  horizonAt = Infinity;
  /** How long the coming run into the screen is (px), when it was cut to fit before the finish. */
  horizonLenPx?: number;
  // Night Woods: the dark, with the pet's light cut out of it
  nightLight?: Img;
  // The Moon: the pet's space helmet
  helmet?: Img;
  /** the standing pet's height in its picture's pixels, which sizes the helmet */
  helmetBaseH = 0;
  /** a little glass bubble on the sloth's head, when the pet wears a helmet */
  slothBubble?: Img;
  /** Chewy's painted sloth, drawn again over his helmet so it rides on top of it */
  chewyTop?: Phaser.GameObjects.Image;

  // Power bonuses (see art/powers.ts): the one that's on, and the bubble shield
  power?: { kind: PowerKind; leftMs: number; totalMs: number; badge: Phaser.GameObjects.Container; bar: Rect };
  shield?: { bubble: Img; badge: Phaser.GameObjects.Container };
  /** Zoomies makes the run this much faster (eased in and out) */
  powerFactor = 1;
  nextPowerAt = Infinity;
  zoomTrail = 0;
  /** treats counted a second time by Double Treats (in the score and the jar, not the treat star) */
  extraTreats = 0;
  /** For the achievements (awards.ts): call-backs and bonuses on this run */
  runCalls = 0;
  runPowers = 0;
  /** a bonus picked on the "Tap to run" screen, paid for from the treat jar */
  boost?: PowerKind;
  /** the start bonus was paid for with a video, not treats */
  boostFree = false;
  /** Ghost run (ghost.ts): this run as it is recorded, and the best run racing alongside */
  ghostRec?: { ms: number; d: number[]; h: number[] };
  ghost?: { run: Ghost; sprite: Phaser.GameObjects.Sprite; label: Phaser.GameObjects.Text };
  boostUi?: Phaser.GameObjects.Container;

  // Secrets: the F-E-T-C-H letters and the sniff spots
  /** letters found on this level so far (this run and earlier ones) */
  lettersFound = '';
  /** the letters still to be hidden this run, and where (trail px) each one comes due */
  letterPlan: { ch: string; at: number }[] = [];
  /** letters that are due: the next treats on the trail carry one */
  lettersDue: string[] = [];
  letterIcons: Phaser.GameObjects.Text[] = [];
  /** A replay of a level whose letters were all found already: the letters grabbed again this run, for the daily replay chest (undefined when that chest isn't on) */
  lettersAgain?: string;
  /** This run's mini-challenges (challenges.ts): how far along each is, and whether it was done before */
  chal: { c: Challenge; n: number; done: boolean; before: boolean }[] = [];
  chalHud: Phaser.GameObjects.Container[] = [];
  chalReady?: Phaser.GameObjects.Text;
  /** Warning signs over hard obstacles coming up, and the kinds already seen this run */
  warnSigns: { o: Img; sign: Img }[] = [];
  /** Springboards and speed strips on the trail ahead (see BOOST). */
  boosts: { img: Img; kind: 'spring' | 'strip'; used: boolean; tag?: Phaser.GameObjects.Text; gold?: boolean }[] = [];
  nextBoostAt = Infinity;
  /**
   * The secret sky run (Don, 3 Dec): one gold springboard per run in each world's
   * springboard level (LevelDef.boost.gold). A super bounce on it throws the pet
   * off the top of the screen into SkyScene, then it drops back in.
   */
  springsMade = 0;
  goldMade = false;
  skyDue = false;
  inSky = false;
  /** In the air off a springboard: a lighter pull, until the pet lands. */
  springFlight = false;
  springAt = 0;
  /** A ride waiting on the trail, being ridden, or left behind (see src/rides.ts). */
  ride?: {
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
  nextRideAt = Infinity;
  /** Near things passing in front of the camera, and how long until the next. */
  nearKey: string | null = null;
  nears: Img[] = [];
  nearInMs = 0;
  /** A row of lily pads to hop along (see spawnLilyChain): its pads, and how many the pet landed on. */
  chain?: { pads: Img[]; landed: Set<Img> };
  /** A duck family paddling ahead with a trail of treats (see spawnDuckFamily). */
  duckFamily?: { imgs: Img[]; dropMs: number; done: boolean };
  rideFactor = 1;
  rideTween?: Phaser.Tweens.Tween;
  warnSeen = new Set<string>();
  /** Save me was offered this run (it comes once a run) */
  saveOffered = false;
  /** Treats caught in a row, and the points multiplier it has built (see STREAK) */
  streak = 0;
  streakBest = 0;
  streakText!: Phaser.GameObjects.Text;
  /** sniff spots still to come this run */
  sniffPlan: { at: number; prize: SniffPrize }[] = [];
  sniff?: { img: Img; label: Phaser.GameObjects.Text; zone: Phaser.GameObjects.Ellipse; prize: SniffPrize; done: boolean; cue: boolean };

  // Burrow Run: the deeper caves and the crystal cave at the end
  deep?: { endAt: number; golden: boolean };
  deepSpot?: { img: Img; label: Phaser.GameObjects.Text };
  lastDeepAt = -Infinity;
  /** moles popping up out of the tunnel floor */
  moles: Phaser.GameObjects.Container[] = [];
  powerTween?: Phaser.Tweens.Tween;
  // Boss chases (bosses.ts)
  boss?: BossFight;
  // Daily Trail (daily.ts): today's run, when this is one
  daily?: DailyRun;
  /** a friend race (race.ts): their run as the ghost; `open` = the level is open, so the run counts */
  race?: Race & { code: string; open: boolean };
  /** the last finished run's time and distances, for a challenge (race.ts) */
  lastRun?: { ms: number; d: number[] };
  // Zoomies Run, the endless run (endless.ts): the run so far, carried from trail to trail
  endless?: EndlessRun;
  /** the next trail's pictures were asked for */
  endlessFetched = false;
  // Rocket pack stretches (Mars Dash, Ring Planet)
  rocket?: { endAt: number; pack: Img; flames: Phaser.GameObjects.Ellipse[]; out: boolean; fuel: Phaser.GameObjects.Container; bar: Rect };
  nextRocketAt = Infinity;
  rocketPickup?: Img;
  pausePanel?: Phaser.GameObjects.Container;
  /** boost rings in the sky this flight */
  rings: { back: Img; front: Img; used: boolean }[] = [];
  skyTrails = 0;
  ringFuelM = 0;
  upKey?: Phaser.Input.Keyboard.Key;

  distraction?: Distraction;
  returning = false;
  /** Sideways speed while steering the rocket pack (px/s): see steerRocket. */
  rocketVx = 0;
  // A jump or slide pressed while the pet was turned around; done right after the call-back
  pendingMove?: { kind: 'jump' | 'slide'; at: number };
  downKey?: Phaser.Input.Keyboard.Key;
  distractionTimer?: Phaser.Time.TimerEvent;
  scheduleTimer?: Phaser.Time.TimerEvent;
  alertText!: Phaser.GameObjects.Text;

  scoreText!: Phaser.GameObjects.Text;
  centerText!: Phaser.GameObjects.Text;
  toastText!: Phaser.GameObjects.Text;
  progressFill!: Rect;
  layers: { tile: Phaser.GameObjects.TileSprite; factor: number }[] = [];

  pointerStart?: { x: number; y: number; handled: boolean };
  /** Steering the rocket pack with a finger: where the finger last was (screen px), and where it puts the pet (game px). */
  steer?: { x: number; y: number; tx: number; ty: number };
  leftKey?: Phaser.Input.Keyboard.Key;
  rightKey?: Phaser.Input.Keyboard.Key;

  constructor() {
    super('game');
  }

  get speed(): number {
    return this.baseSpeed * this.speedFactor * this.brakeFactor * this.waterFactor * this.powerFactor * this.rideFactor * this.iceFactor * this.slopeFactor;
  }

  /** The painted pictures for the level about to start (each fetched only once). */
  preload(): void {
    const data = this.scene.settings.data as { level?: number; boss?: string; endless?: EndlessRun | true } | undefined;
    const p0 = loadProgress();
    // (a new Zoomies Run starts on the first trail of today's route)
    if (data?.endless === true) data.endless = newEndless(p0, PAWS);
    const l = data?.endless ? legLevel(data.endless) : levelById(data?.level ?? p0.current);
    const boss = bossById(data?.boss);
    queueLevel(this, l, loadPet(), boss?.view === 'swim');
    // (and the rocket pack for the saucer's chase)
    if (boss) queueArt(this, [...bossArt(boss), ...(boss.view === 'rocket' ? ['rocket-pack'] : [])]);
    // the boss who steals the ball at the end of this level (its whole chase, so the chase starts quickly)
    const thief = !boss && !(data as { daily?: boolean } | undefined)?.daily && !data?.endless ? bossAfter(l.id) : undefined;
    if (thief && !bossBeaten(loadProgress(), thief)) queueArt(this, bossArt(thief));
    // a seasonal event's item (season.ts)
    this.eventPreload();
    // A sign while the pictures come, so a slow connection doesn't look like
    // a blank screen. (A file that doesn't come gives up after a while, see
    // loader.timeout in main.ts, and the level is drawn without it.)
    if (this.load.list.size > 0) this.showLoading(l);
  }

  /** The level's name and a progress bar over its sky colors, while its pictures load. */
  showLoading(l: LevelDef): void {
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

  hideLoading(): void {
    const l = this.loading;
    if (!l) return;
    this.loading = undefined;
    this.load.off(Phaser.Loader.Events.PROGRESS, l.onProgress);
    l.slow.remove();
    l.ui.destroy();
  }

  /** Fetches the next level's pictures in the background (on the end card), so it starts straight away. */
  prefetch(id: number): void {
    const next = LEVELS.find((l) => l.id === id);
    if (!next || !this.sys.isActive()) return;
    queueLevel(this, next, this.choice);
    if (this.load.list.size > 0) this.load.start();
  }

  create(data?: { level?: number; auto?: boolean; boss?: string; daily?: boolean; endless?: EndlessRun | true; race?: string; three?: boolean }): void {
    this.hideLoading();
    // The canvas is RENDER_SCALE times the world's size; zoom in so the world fills it
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.popPool = [];
    this.progress = loadProgress();
    // treat packs bought in the app are added to this scene's progress (store.ts)
    connectStore(() => this.progress);
    // a friend race (race.ts) runs the friend's level; on a level not open yet it's a practice race that changes no progress
    const race = data?.race ? decodeRace(data.race) : undefined;
    this.race = race && data?.race ? { ...race, code: data.race, open: race.level <= this.progress.unlocked } : undefined;
    this.level = levelById(this.race?.level ?? data?.level ?? this.progress.current);
    // (a Daily Trail or a Zoomies Run leaves the player's place on the trail map where it was)
    if (!data?.daily && !data?.endless && (!this.race || this.race.open)) this.progress.current = this.level.id;
    this.best = this.progress.best[this.level.id] ?? 0;
    // Daily Trail: today's trail, shorter (a copy of the level, so its own length is untouched)
    this.daily = data?.daily ? todaysRun(this.progress) : undefined;
    if (this.daily) this.level = { ...levelById(this.daily.level), goalMeters: this.daily.goalMeters };
    // Zoomies Run: this leg's trail (preload made the run when it's a new one)
    this.endless = data?.endless && data.endless !== true ? data.endless : undefined;
    this.endlessFetched = false;
    if (this.endless) {
      this.level = legLevel(this.endless);
      this.best = this.progress.endless?.best ?? 0;
    }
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
    const gate = !data?.boss && !this.daily && !this.endless && !this.race ? bossAfter(this.level.id) : undefined;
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
    this.lettersAgain = !this.daily && !this.endless && allLetters(this.progress, this.level.id) && replayChestOpen(this.level.id) ? '' : undefined;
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
    if (this.daily || this.endless) this.letterPlan = [];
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
    // a Zoomies Run carries its paws and its one Save me from trail to trail
    if (this.endless) {
      this.paws = this.endless.paws;
      this.saveOffered = this.endless.saveUsed;
    }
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
      .text(SAFE_X + 20, 16, '', { ...font, fontSize: fontPx(24), fontStyle: 'bold', color: dark ? '#fff8e8' : '#1d2b1f' })
      .setDepth(10)
      .setShadow(0, 2, dark ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.5)', 0);
    this.add.rectangle(GAME_WIDTH - SAFE_X - 220, 30, 200, 14, 0xffffff, 0.7).setOrigin(0, 0.5).setDepth(10);
    this.progressFill = this.add.rectangle(GAME_WIDTH - SAFE_X - 220, 30, 0, 14, 0x3f7d3a).setOrigin(0, 0.5).setDepth(10);
    this.add.circle(GAME_WIDTH - SAFE_X - 14, 30, 10, 0xd8e65a).setStrokeStyle(2, 0x7a8a1a).setDepth(10);
    this.centerText = this.add
      .text(GAME_WIDTH / 2, 190, '', { ...font, fontSize: fontPx(30), fontStyle: 'bold', align: 'center', color: dark ? '#fff8e8' : '#1d2b1f' })
      .setOrigin(0.5)
      .setDepth(10)
      .setShadow(0, 2, dark ? 'rgba(0,0,0,0.4)' : 'rgba(255,255,255,0.6)', 0);
    this.toastText = this.add
      .text(GAME_WIDTH / 2, 110, '', { ...font, fontSize: fontPx(28), fontStyle: 'bold', color: '#1f6f2a' })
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
    if (this.daily || this.endless) this.letterIcons.forEach((l) => l.setVisible(false));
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
    } else if (this.endless && this.endless.leg > 0) {
      // the next trail of a Zoomies Run: straight on running
      this.cameras.main.fadeIn(320, 251, 246, 234);
      this.startRun();
    } else if (data?.auto) {
      this.showReady();
    } else {
      this.showReady();
      // Play first, make your pet after (review action 6, Don 14 Dec): a
      // brand-new player goes straight to "Tap to run" on level 1 with Chewy,
      // and the end card offers "Make this YOUR pet". Anyone who has played
      // before gets the home screen (its guide note offers the pet maker).
      const go = () => {
        const fresh = !loadHero() && !hasSavedPet() && this.progress.done.length === 0;
        if (fresh) {
          closeCards();
          track('play_first');
          if (this.level.id !== 1) this.cardHost().play(1);
        } else openHome(this.cardHost());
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
      if (runMemo.titleShown) next();
      else {
        runMemo.titleShown = true;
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

  hudHidden: (Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Visible)[] = [];

  /** Hides (or brings back) the pet on the trail and everything drawn over it: the score, the progress bar, the buttons and the center text. */
  hideHud(on: boolean): void {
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

  cardHost(): CardHost {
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
        if (lvl === this.level.id && this.state === 'ready' && !this.boss && !this.daily && !this.endless) {
          this.startedAt = this.time.now;
          this.showReady();
        } else {
          this.scene.restart({ level: lvl, auto: true });
        }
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
      playEndless: () => {
        closeCards();
        saveProgress(this.progress);
        savePet(this.choice);
        this.scene.restart({ endless: true, auto: true });
      },
      has3d: (lvl) => has3d(lvl, this.choice),
      play3dBoss: (id) => {
        const b = bossById(id);
        if (!b) return;
        closeCards();
        this.progress.current = b.after;
        saveProgress(this.progress);
        savePet(this.choice);
        this.scene.restart({ level: b.after, boss: id, auto: true, three: true });
      },
      play3d: (lvl) => {
        closeCards();
        this.progress.current = lvl;
        saveProgress(this.progress);
        savePet(this.choice);
        if (lvl === this.level.id && this.state === 'ready' && !this.boss && !this.daily && !this.endless && !this.race) this.run3d();
        else this.scene.restart({ level: lvl, auto: true, three: true });
      },
      playRace: (code) => {
        closeCards();
        saveProgress(this.progress);
        savePet(this.choice);
        this.scene.restart({ race: code, auto: true });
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

  setupInput(): void {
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

  get chasing(): boolean {
    return this.distraction?.kind === 'chase' && this.distraction.active;
  }

  onTap(): void {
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

  jump(): void {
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
  steerJump(dt: number): void {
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
  onSwipeSide(dir: number): void {
    if (this.state !== 'playing' || this.paused || !this.horizon) return;
    this.horizon.steer(dir);
  }

  onSwipeDown(): void {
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
  eventTime?: number;
  clock(): number {
    return this.eventTime ?? performance.now();
  }

  withTime(e: KeyboardEvent, fn: () => void): void {
    this.eventTime = e.timeStamp || undefined;
    try {
      fn();
    } finally {
      this.eventTime = undefined;
    }
  }

  holdSlide(): void {
    if (this.state === 'playing' && !this.paused && this.sliding && this.grounded && !this.chasing) this.slideLeftPx = PET.slideDistance;
  }

  onSwipeUp(): void {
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
  setBrake(on: boolean): void {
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
  showReady(): void {
    this.centerText.setFontSize(30);
    const b = this.boss;
    const d = this.daily;
    const z = this.endless;
    const title = b
      ? `${b.def.icon} Boss chase  ·  ${b.def.name}`
      : z
        ? `\u26A1 Zoomies Run  ·  ${this.best ? `Best ${this.best.toLocaleString()} m` : 'How far can you go?'}`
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

  startRun(): void {
    if (cardsOpen()) return;
    track('level_start', { mode: this.boss ? 'boss' : this.daily ? 'daily' : this.endless ? 'endless' : 'level', level: this.level.id, ...(this.endless ? { leg: this.endless.leg } : {}) });
    this.state = 'playing';
    this.runCalls = 0;
    this.runPowers = 0;
    this.eventRunStart();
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
    this.letterIcons.forEach((l) => l.setVisible(!this.tut && !this.boss && !this.daily && !this.endless));
    this.chalHud.forEach((h) => h.setVisible(!this.tut));
    // each level has its own tune; a boss chase has its boss's take on the chase tune
    if (this.boss) music.playBoss(this.boss.def.id);
    else music.playLevel(this.level.art);
  }

  // ---------- 3D runs (src/three3d/: World 1 and Bandit, dogs and cats) ----------

  /** Plays this level (or its boss chase) in 3D over the scene, then saves the run and shows the usual end card. */
  private run3d(): void {
    if (!pet3d(this.choice) || this.state !== 'ready') return;
    // (as in 2D: no bonus shop on a boss chase, or before the very first run)
    if (this.boss || (this.level.id === 1 && !tutorialDone() && !this.progress.done.includes(1))) {
      this.go3d();
      return;
    }
    load3d().catch(() => undefined); // (the models start downloading behind the start card)
    openReady3d(this.cardHost(), this.level, { freeVideo: runMemo.lostOn === this.level.id }, (kind, free) => this.go3d(kind, free));
  }

  /** boost: the bonus picked on the start card; free: it was won with a video, so it costs no treats. */
  private go3d(boost?: PowerKind, free = false): void {
    const pet = pet3d(this.choice);
    if (!pet || this.state !== 'ready') return;
    this.state = 'over';
    this.scene.pause();
    const boss = this.boss?.def;
    const gate = boss ? undefined : bossAfter(this.level.id);
    if (boss) music.playBoss(boss.id);
    else music.playLevel(this.level.art);
    // (the same sounds as a 2D run; the runner can't play them itself: Play3d.sound)
    const extras = {
      // (the dev server has no pet models, unless they're downloaded: a box stands in, for the smoke test too)
      standIn: import.meta.env.DEV,
      sound: (s: Sound3d) => this.sound3d(s),
      onPause: (on: boolean) => (on ? music.pauseMusic() : music.resumeMusic()),
      goals: () => this.chal.map((ch) => ({ text: ch.c.text, n: ch.n, count: ch.c.count, done: ch.done || ch.before })),
      onEvent: (ev: string) => this.chal.map((ch, i) => (!ch.done && counts(ch.c, ev) ? this.countChallenge(i) : undefined)).find((say) => say),
      sky: () => this.sky3d(),
      onSuperBounce: () => this.superBounce3d(),
      onStart: () => {
        track('level_start', { mode: boss ? 'boss' : 'level', level: this.level.id, view: '3d' });
        if (boost && !free) {
          this.progress.bonusTreats -= POWERS[boost].price;
          saveProgress(this.progress);
        }
      },
    };
    load3d()
      .then(async (m) => {
        const r = boss
          ? await m.play3d({ ...extras, level: BOSS_LEVEL3D[boss.id], view: 'side', pet, boss: toBoss3d(boss), intro: `<h1>${boss.name}</h1><p>${boss.blurb}</p>` })
          : await m.play3d({ ...extras, level: this.level.art, pet, thief: gate && !bossBeaten(this.progress, gate) ? toBoss3d(gate) : undefined, goal: this.level.goalMeters, boost, saveMe: () => this.saveMe3d(),
              letters: { found: this.lettersFound, again: this.lettersAgain, got: (ch) => this.letter3d(ch) } });
        m.hide3d();
        this.scene.resume();
        if (boss) this.finishBoss3d(r);
        else this.finish3d(r);
      })
      .catch((e) => {
        console.error(e);
        this.scene.resume();
        this.scene.restart({ level: this.level.id, boss: boss?.id, auto: true });
      });
  }

  /** A 3D run's sounds: what the 2D game plays for the same thing. */
  private sound3d(s: Sound3d): void {
    sfx.unlock(); // (the phone may have put the sound to sleep while the game was away)
    switch (s) {
      case 'jump': return sfx.jump();
      case 'spring':
        sfx.jump();
        window.setTimeout(() => sfx.jump(), 90);
        return;
      case 'slide': return sfx.slide();
      case 'treat': return sfx.crunch();
      case 'bump':
      case 'lose':
      case 'dizzy': return sfx.bonk();
      case 'ding':
      case 'call':
      case 'letter':
      case 'streak': return sfx.ding();
      case 'knock': return sfx.bonk();
      case 'shield': return sfx.whistle();
      case 'power':
      case 'distracted': return this.petSound(2);
      case 'throw': return sfx.whistle();
      case 'sniff':
        sfx.slide();
        return this.petSound(1);
      case 'greet':
        sfx.ding();
        return this.petSound(1);
      case 'tag':
        sfx.ding();
        return this.petSound(2);
      case 'win':
        sfx.cheer();
        return this.petSound(3);
    }
  }

  /** The gold springboard in 3D: the secret sky run plays over this scene (goSky), then the 3D run goes on. Its treats go in the jar at once. */
  private sky3d(): Promise<number> {
    music.stopMusic(0.2);
    return new Promise((res) => {
      this.events.once(Phaser.Scenes.Events.RESUME, (_s: unknown, data?: { treats?: number }) => {
        this.scene.pause(); // (this scene goes on waiting under the 3D run)
        const n = data?.treats ?? 0;
        this.progress.bonusTreats += n;
        saveProgress(this.progress);
        music.playLevel(this.level.art);
        res(n);
      });
      this.scene.launch('sky');
      this.scene.bringToTop('sky');
    });
  }

  /** A super bounce on a plain springboard in 3D: the same prizes as in 2D (springLaunch). Returns what to say. */
  private superBounce3d(): string {
    const first = !this.progress.found?.includes('super-bounce');
    const n = first ? BOOST.secretTreats : BOOST.superTreats;
    if (first) {
      (this.progress.found ??= []).push('super-bounce');
      track('secret_found', { secret: 'super_bounce', level: this.level.id });
    }
    this.progress.bonusTreats += n;
    saveProgress(this.progress);
    return first ? `Secret found: Super Bounce! +${n} treats` : `Super bounce! +${n} treats`;
  }

  /** A F-E-T-C-H letter picked up or dug up in a 3D run: saved at once, as in 2D (collectLetter). Returns what to say. */
  private letter3d(ch: string): string {
    const id = this.level.id;
    if (this.lettersFound.includes(ch)) {
      // a replay: all five again in one run win the daily replay chest
      this.lettersAgain = (this.lettersAgain ?? '') + ch;
      if (![...LETTERS].every((c) => this.lettersAgain!.includes(c))) return `${ch} again! Grab all five this run for a treat chest`;
      this.lettersAgain = undefined;
      takeReplayChest(id);
      this.progress.bonusTreats += LETTER_REPLAY_CHEST;
      saveProgress(this.progress);
      return `F-E-T-C-H again! Today's replay chest: +${LETTER_REPLAY_CHEST} treats`;
    }
    this.lettersFound += ch;
    this.progress.letters[id] = [...LETTERS].filter((c) => this.lettersFound.includes(c)).join('');
    const all = allLetters(this.progress, id);
    if (all) this.progress.bonusTreats += LETTER_CHEST;
    saveProgress(this.progress);
    return all ? `F-E-T-C-H! A treat chest: +${LETTER_CHEST} treats` : `You found the letter ${ch}!`;
  }

  /** Out of paws in 3D: the 2D game's Save me card, over the stopped run (offerSaveMe). Null when it can't be offered. */
  private saveMe3d(): Promise<boolean> | null {
    const video = rewardedReady();
    const pays = this.progress.bonusTreats >= SAVE_ME.treats;
    if (!pays && !video) return null;
    sfx.bonk();
    track('save_me_offer', { level: this.level.id, video, treats: pays, view: '3d' });
    return new Promise((done) => {
      const answer = (yes: boolean) => {
        document.getElementById('ui')?.classList.remove('over3d');
        done(yes);
      };
      openSaveMe(this.cardHost(), { price: SAVE_ME.treats, video, seconds: SAVE_ME.seconds }, {
        treats: () => {
          track('save_me_treats', { level: this.level.id, price: SAVE_ME.treats, view: '3d' });
          this.progress.bonusTreats -= SAVE_ME.treats;
          saveProgress(this.progress);
          answer(true);
        },
        video: () => showRewarded((earned) => {
          track('video_reward', { placement: 'saveme', earned });
          answer(earned);
        }),
        no: () => answer(false),
      });
      document.getElementById('ui')?.classList.add('over3d');
    });
  }

  /** The end of a 3D boss chase: the same saving and end card as the 2D chase (endBoss). */
  private finishBoss3d(r: Result3d): void {
    const b = this.boss!;
    if (r.quit) {
      this.scene.restart({ level: this.level.id, boss: b.def.id, auto: true });
      return;
    }
    music.stopMusic(r.won ? 0.3 : 0.15);
    b.tags = r.tags;
    this.treatCount = r.treats;
    this.treatsSpawned = r.treatsTotal;
    this.bumped = r.bumps > 0;
    this.distancePx = r.meters * SCORE.pixelsPerMeter;
    this.bonus = r.tags * BOSS_TAG_BONUS;
    // (counted once endBoss has saved its results, as endRun does for a 2D chase)
    const run = { mode: 'boss', level: this.level.id, boss: b.def.id, won: r.won, clean: r.bumps === 0, ranOff: false, meters: r.meters, treats: r.treats, score: this.score(), calls: 0, powers: 0, three: true } as const;
    queueMicrotask(() => recordRun(this.progress, run));
    this.endBoss(r.won ? 'Got the ball back' : `${b.def.short} got away!`, r.won, true, true);
  }

  /** The end of a 3D run: the same saving and end card as a 2D run (see endRun). */
  private finish3d(r: Result3d): void {
    music.stopMusic(r.won ? 0.3 : 0.15);
    const id = this.level.id;
    if (r.quit) {
      this.scene.restart({ level: id, auto: true });
      return;
    }
    runMemo.lostOn = r.won ? undefined : id;
    const score = r.meters + r.treats * SCORE.treat + r.calls + r.extra;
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
    this.progress.bonusTreats += r.treats + r.extraTreats;
    if (r.won) {
      if (!this.progress.done.includes(id)) this.progress.done.push(id);
      const gate = bossAfter(id);
      const opens = gate && !bossBeaten(this.progress, gate) ? id : id + 1;
      if (gate && !bossBeaten(this.progress, gate)) armBoss(this.progress, gate);
      this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(LEVELS.length, opens));
    }
    saveProgress(this.progress);
    const run = { mode: 'level', level: id, won: r.won, clean: r.bumps === 0, ranOff: false, meters: r.meters, treats: r.treats + r.extraTreats, score, calls: r.calls / 50, powers: r.powers, three: true } as const;
    queueMicrotask(() => recordRun(this.progress, run));
    openEnd(this.cardHost(), {
      three: true,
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
      thief: r.won && r.stolen ? bossAfter(id)?.id : undefined,
      challenges: this.challengeResults(),
    });
  }

  endRun(reason: string, won = false): void {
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
    // (Don, 14 Dec: after level 5 the boss who stole the ball, its "Mine now!"
    // bubble and the ball stayed frozen behind the pet on the home screen.
    // The end card tells the story, so they go.)
    const th = this.thief;
    if (th) {
      th.bubble?.destroy();
      th.img?.setVisible(false);
      th.phase = 'gone';
      if (this.stolen) this.ball?.setVisible(false);
    }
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
      mode: this.boss ? 'boss' : this.daily ? 'daily' : this.endless ? 'endless' : 'level',
      level: this.level.id,
      boss: this.boss?.def.id,
      won,
      clean: !this.bumped && !this.endless?.bumped,
      ranOff: reason.startsWith('Ran off'),
      // (a Zoomies Run counts the whole run, every trail of it)
      meters: this.endless ? this.endlessMeters() : this.meters(),
      treats: (this.endless?.treatsBefore ?? 0) + this.treatCount + this.extraTreats,
      score: (this.endless?.scoreBefore ?? 0) + this.score(),
      calls: (this.endless?.calls ?? 0) + this.runCalls,
      powers: (this.endless?.powers ?? 0) + this.runPowers,
    } as const;
    queueMicrotask(() => recordRun(this.progress, run));
    if (!this.boss && !this.daily && !this.endless) runMemo.lostOn = won ? undefined : this.level.id;
    this.endGhost(won);

    if (this.boss) {
      this.endBoss(reason, won, finished);
      return;
    }
    if (this.daily) {
      this.endDaily(reason, won, finished);
      return;
    }
    if (this.endless) {
      this.endEndless(reason);
      return;
    }
    const score = this.score();
    // a practice race (a friend's level that isn't open yet) changes no progress, only the treat jar
    const counts = !this.race || this.race.open;
    const newBest = counts && score > this.best;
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
    if (counts) this.progress.stars[id] = Math.max(this.progress.stars[id] ?? 0, stars);
    // a 3-star finish: the seasonal event's bonus (season.ts)
    if (stars === 3) this.eventStarBonus();
    // Every treat caught goes in the treat jar, kept for the Wardrobe and treat rewards
    this.progress.bonusTreats += this.treatCount + this.extraTreats;
    if (won && counts) {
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
        challenges: this.challengeResults(),
        run: won && this.lastRun ? { ms: this.lastRun.ms, goalPx: this.goalPx(), d: this.lastRun.d } : undefined,
        race: this.race ? { code: this.race.code, practice: !this.race.open } : undefined,
      });
    });
  }

  /** The run's mini-challenges, for the end card. */
  private challengeResults(): { text: string; n: number; count: number; done: boolean; newly: boolean }[] {
    return this.chal.map((ch) => ({ text: ch.c.text, n: Math.min(ch.n, ch.c.count), count: ch.c.count, done: ch.done || ch.before, newly: ch.done && !ch.before }));
  }

  /** On a loss in mid-air the pet drops to the ground (or the ledge under it) instead of hanging there behind the card. */
  dropToGround(): void {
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
  happySpin(stars: number): void {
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

  cheer(): void {
    music.stopMusic(0.3);
    sfx.cheer();
    this.petSound(3);
    this.confetti();
  }

  /**
   * Reached the ball: the pet grabs it on the run (or in the air and lands),
   * slows to a stop with it, and stands there. Then the end card comes up.
   */
  startFinish(): void {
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
  updateFinish(dt: number): void {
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
  holdBall(): void {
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
  scrollWorld(dx: number): void {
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
      // (a Zoomies Run has no ball: on to the next trail)
      if (this.endless) this.endlessNextLeg();
      else this.startFinish();
      return;
    }
    if (this.endless) this.endlessPrefetch();
    else if (!this.ballSpawned && remainingPx <= GAME_WIDTH - PET.homeX) this.spawnBall(remainingPx);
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
  groundAt(screenX: number): number {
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
  keepOnGround(): void {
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

  drawGround(): void {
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

  updatePetPosition(): void {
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
  updatePetSprite(): void {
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
  playPose(key: string, timeScale = 1): void {
    const sp = this.petSprite;
    const a = sp.anims;
    const cur = a.currentAnim;
    if (cur?.key !== key || (!a.isPlaying && !a.isPaused && sp.texture.key !== cur.frames[0].textureKey)) sp.play(key);
    else if (a.isPaused) a.resume();
    a.timeScale = timeScale;
  }

  /** Where the pet's shadow falls: the highest ledge under it, or the ground. */
  shadowFloor(): number {
    let y = this.groundAt(this.pet.x);
    const bottom = this.pet.y + this.pet.height / 2;
    for (const l of this.ledges) {
      if (this.pet.x >= l.img.x && this.pet.x <= l.img.x + l.w && l.top >= bottom - 2 && l.top < y) y = l.top;
    }
    return y;
  }

  // ---------- Obstacles, treats and the ball ----------

  pickObstacle(): ObstacleKind {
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

  spawnNext(): void {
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
  placeObstacle(x: number, kind: ObstacleKind): void {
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
  overheadDrop(): number {
    return Math.max(0, (PET.height - this.petH) * 0.8);
  }

  addDecor(img: Img): void {
    this.decor.add(img);
    (img.body as Body).setVelocityX(-this.speed);
  }

  /** `slide` says how to beat a picture that isn't a trail obstacle (things in the water, roots). */
  addObstacle(x: number, y: number, key: string, slide?: boolean): Img {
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
  spawnTreats(x: number, kind: ObstacleKind): void {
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
  spawnOverTreats(x: number): void {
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
  jumpOver(x: number): { air: number; carry: number; landX: number } {
    const g = this.physics.world.gravity.y;
    const lift = this.level.gravity ? 1.2 * Math.sqrt(this.level.gravity) : 1;
    const air = (2 * -PET.jumpVelocity * lift) / g;
    const carry = Math.max(150, this.speed) * air;
    return { air, carry, landX: x + carry * LAND_AFTER.share + LAND_AFTER.px };
  }

  /** Nothing new on the trail until the pet has had room to land after `endX` (px from the screen's left) and react. */
  keepClearTo(endX: number): void {
    const { air } = this.jumpOver(endX);
    this.lastObstacleEnd = Math.max(this.lastObstacleEnd, this.distancePx + endX + Math.max(150, this.speed) * air * 0.6 - this.baseSpeed * (air + LAND_REACT_S));
  }

  /**
   * A power bone after the obstacle at x. It used to sit on the ground 240 px
   * past it, where the pet was still in the air from jumping it (on the Moon
   * always, and on fast levels too: Don, 8 Dec). Now it's either up along the
   * jump over the obstacle, or on the ground past where that jump comes down.
   */
  spawnPowerAfter(x: number, kind: ObstacleKind): void {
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
  arcY(x: number, tx: number, top: number): number {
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
  spawnFloatTreats(x: number, kind: ObstacleKind): void {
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
  finishClearPx(): number {
    const g = this.physics.world.gravity.y;
    const lift = this.level.gravity ? 1.2 * Math.sqrt(this.level.gravity) : 1;
    const v = -PET.jumpVelocity * lift;
    const treatTail = Math.max(150, this.speed) * ((2 * v) / g) + 60 + 70;
    const farthest = GAME_WIDTH + 60 + TREE_LEAD - (PET.homeX + this.petW / 2);
    return farthest + Math.max(treatTail, 220 + 3 * 45) + FINISH_CLEAR_PX;
  }

  /** A treat counts as caught a little outside its picture, so a near miss still gets it. */
  roomyTreat(t: Img): void {
    const b = t.body as Body;
    b.setSize(Math.max(t.width, TREAT_HIT / t.scaleX), Math.max(t.height, TREAT_HIT / t.scaleY), true);
  }

  /** What's thrown for the pet: the level's own ball (the Moon's), a ball of yarn for a cat, or the tennis ball. */
  ballKey(): string {
    if (this.level.ball) return this.level.ball;
    return this.choice.species === 'cat' && this.textures.exists('toss-yarn') ? 'toss-yarn' : 'ball';
  }

  /** The thrown ball waits on the trail; reaching it finishes the level. */
  spawnBall(remainingPx: number): void {
    this.ballSpawned = true;
    const x = PET.homeX + this.petW / 2 + remainingPx;
    this.ball = this.art(this.add.image(x, this.groundAt(x) - 14, this.ballKey()).setDepth(1));
    this.addDecor(this.ball);
    this.toast('There’s the ball!', '#1f6f2a');
  }

  collectTreat(t: Img): void {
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

  startSlide(): void {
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
  underSomething(): boolean {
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

  stopSlide(): void {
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
  reachTreatsWhileSliding(): void {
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

  setPetHeight(h: number): void {
    const bottom = this.petBody.bottom;
    this.pet.setSize(this.petW, h);
    this.petBody.setSize(this.petW, h);
    this.pet.y = bottom - h / 2;
    this.petBody.updateFromGameObject();
  }

  // ---------- Distractions ----------

  scheduleDistraction(delayMs: number): void {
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

  pickGawk(): GawkKind {
    const cat = this.choice.species === 'cat';
    // Dogs stare into den holes; cats stare at butterflies. Neighbors have treats for both.
    const options = this.level.gawk.filter((g) => (cat ? g !== 'den' : g !== 'butterfly'));
    return Phaser.Utils.Array.GetRandom(options.length ? options : ['bird']);
  }

  obstacleAhead(chase = false): boolean {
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
  startChase(): void {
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
  startGawk(what: GawkKind): void {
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
  stare(msg: string): void {
    this.warn('gawk', '?', DISTRACTION.gawkWarnMs, () => {
      this.setSpeedFactor(DISTRACTION.gawkSpeedFactor, 500);
      this.toast(this.say(msg, msg.replace('Swipe up!', 'Press \u2191!')), '#d6402b');
      this.petSound(1);
      // Eventually the pet loses interest by itself, but you lose the time
      this.distractionTimer = this.time.delayedCall(DISTRACTION.gawkMaxMs, () => this.clearDistraction());
    });
  }

  // ---------- Runs into the screen ----------

  /** The trail is about to turn toward the horizon: a clear stretch first, then the turn. */
  turnToHorizon(): void {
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

  updateHorizon(dt: number): void {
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

  enterHorizon(bossChase = false): void {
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
        eventItem: () => this.eventItemDue(),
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
    if (!lessMotion()) cam.flash(250, 255, 255, 255);
    if (hz.dark) this.setHudDark(true);
    this.hint('horizon', this.sys.game.device.input.touch ? 'Swipe left and right to change lanes, tap to jump' : '\u2190 \u2192 change lanes, Space jumps');
  }

  exitHorizon(): void {
    const h = this.horizon!;
    this.horizon = undefined;
    this.horizonLenPx = undefined;
    h.destroy();
    const hz = this.level.horizon!;
    this.nextHorizonAt = this.distancePx + Phaser.Math.Between(hz.gapM[0], hz.gapM[1]) * SCORE.pixelsPerMeter;
    this.nextSpawnIn = 500;
    if (!lessMotion()) this.cameras.main.flash(250, 255, 255, 255);
    this.backLook = undefined;
    this.applyPet();
    this.updatePetSprite();
    if (hz.dark) this.setHudDark(!!this.tunnel || this.skyIsDark);
    this.calmUntil = this.time.now + CALM_AFTER_MS;
    this.toast('Back on the trail!', this.darkSky ? '#fff8e8' : '#1d2b1f');
  }

  // ---------- Near things ----------

  /** Now and then something right in front of the camera whips past (a side-on trail only). */
  updateNear(dx: number, deltaMs: number): void {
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
  nearClearPx(): number {
    return (GAME_WIDTH + 70 + NEAR_W * 1.35 * 0.5 + 80) / NEAR.speed + 120;
  }

  /** The win: a near thing still on the screen slips away, so nothing stands in front of the pet with the ball. */
  clearNears(now = false): void {
    for (const n of this.nears) {
      if (now) n.destroy();
      else this.tweens.add({ targets: n, alpha: 0, duration: 220, onComplete: () => n.destroy() });
    }
    this.nears = [];
  }

  // ---------- Score and HUD ----------

  meters(): number {
    return Math.floor(this.distancePx / SCORE.pixelsPerMeter);
  }

  score(): number {
    return this.meters() + (this.treatCount + this.extraTreats) * SCORE.treat + this.bonus;
  }

  hudAt = 0;

  /** Redrawing the score text sends a new picture to the graphics chip, so
   * during a run it's redrawn about 8 times a second, not every frame (a
   * budget phone stutters otherwise). Other changes show at once. */
  updateHud(now = true): void {
    if (!now && this.time.now - this.hudAt < 120) return;
    this.hudAt = this.time.now;
    const z = this.endless;
    if (z) this.scoreText.setText(`\u26A1 ${this.endlessMeters().toLocaleString()} m   Treats ${z.treatsBefore + this.treatCount + this.extraTreats}${this.best ? `   Best ${this.best.toLocaleString()} m` : ''}`);
    else this.scoreText.setText(`Score ${this.score()}   Treats ${this.treatCount + this.extraTreats}${this.boss || this.daily ? '' : `   Best ${this.best}`}`);
    this.progressFill.width = 200 * (this.boss ? this.boss.tags / BOSS_TAGS : Math.min(1, this.meters() / this.level.goalMeters));
  }

  /** Shows a one-time tip the first time each thing appears in a run. */
  hint(key: string, text: string): void {
    if (this.tut || this.shownHints.has(key)) return;
    this.shownHints.add(key);
    this.toast(text, this.darkSky ? '#fff8e8' : '#1d2b1f');
  }

  toast(text: string, color: string): void {
    this.toastText
      .setText(text)
      .setColor(color)
      .setShadow(0, 2, color === '#fff8e8' ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.7)', 0)
      .setAlpha(1);
    this.tweens.killTweensOf(this.toastText);
    this.tweens.add({ targets: this.toastText, alpha: 0, delay: 900, duration: 500 });
  }

  // ---------- Sound and effects ----------

  petSound(times: number): void {
    if (this.choice.species === 'cat') sfx.meow();
    else sfx.bark(times);
  }

  /** Little dust puffs kicked up behind the pet's feet. */
  dust(count: number): void {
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
  warmPops(): void {
    while (this.popPool.length < 4) this.popPool.push(this.newPop().setVisible(false));
  }

  newPop(): Phaser.GameObjects.Text {
    return this.add
      .text(0, 0, `+${SCORE.treat}`, { fontFamily: 'Arial, sans-serif', fontSize: '20px', fontStyle: 'bold', color: '#b8860b', resolution: RENDER_SCALE })
      .setOrigin(0.5)
      .setDepth(5);
  }

  /** A sparkle and a floating "+10" where a treat was grabbed. */
  treatPop(x: number, y: number): void {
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
  confetti(stay = true): void {
    const colors = [0xd6402b, 0xf2c14e, 0x3f7d3a, 0x5aa7e6, 0xe07ab8];
    // (Less motion, access.ts: a few pieces instead of a shower)
    const n = lessMotion() ? 16 : 70;
    for (let i = 0; i < n; i++) {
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
  hits(o: Img): boolean {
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
  shake(ms: number, px: number): void {
    // (Less motion, access.ts: no screen shake)
    if (lessMotion()) return;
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
  say(touch: string, keys: string): string {
    return this.sys.game.device.input.touch ? touch : keys;
  }

  /** Hit an obstacle: stumble while paws are left, otherwise the run ends. (Zoomies knocks it away; the bubble takes the bump.) */
  bump(o?: Img): boolean {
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
  chaseLost(): void {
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
  makeSwipeArrow(): Phaser.GameObjects.Container {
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
        fontSize: fontPx(15),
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

  updatePaws(): void {
    this.pawIcons.forEach((icon, i) => icon.setAlpha(i < this.paws ? 1 : 0.22));
  }

  addPauseAndPaws(): void {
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

  togglePause(): void {
    if (this.paused) this.resume();
    else this.pause();
  }

  pause(auto = false): void {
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
  showPausePanel(auto: boolean): void {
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
    const lines = this.add.text(cx, cy + 72, why ? `${why}\n${how}` : how, { ...font, fontSize: fontPx(19), lineSpacing: 6 }).setOrigin(0.5);
    this.pausePanel = this.add.container(0, 0, [shade, card, title, play, tri, lines]).setDepth(25);
    this.tweens.add({ targets: play, scale: { from: 1, to: 1.12 }, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  resume(): void {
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
  addMuteButton(): void {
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
  applyPet(): void {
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
  standStill(): void {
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
  petLook(): PetLook {
    return petLookFor(this, this.choice);
  }

  /** Fetches the chosen pet's painted sprites if they aren't here yet, then switches to them. */
  loadLook(): void {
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
  syncMarks(): void {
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
  wantsSloth(): boolean {
    return slothRides(this.choice);
  }

  setupSloth(): void {
    this.sloth?.destroy();
    this.sloth = undefined;
    if (!this.wantsSloth() || !this.textures.exists(SLOTH.side)) return;
    const stand = headTop(this, this.look.idle, this.look.stand ?? '__BASE', false);
    if (!stand) return;
    this.slothBaseH = stand.h;
    this.sloth = this.add.image(0, 0, SLOTH.side).setDepth(2.05);
  }

  /** The sloth stays on top of the pet's head, whatever picture the pet shows. */
  syncSloth(): void {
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
    // side-on he rides astride like a horse rider, one leg showing (Don, 14 Dec): sitting up,
    // leaning into a jump, or ducked flat along the back for a slide; he holds his breath in the dive
    const astride: Partial<Record<SlothPose, SlothPose>> = { side: 'ride', jump: 'rideJump', flat: 'rideSlide' };
    const sitting = astride[pose];
    if (sitting && this.textures.exists(SLOTH[sitting])) pose = sitting;
    if (pose !== 'side' && !this.textures.exists(SLOTH[pose])) pose = 'side'; // not loaded: fall back
    const seat = SLOTH.seat[pose];
    if (s.texture.key !== SLOTH[pose]) s.setTexture(SLOTH[pose]);
    // Side-on he lies on the pet's back behind the neck, tipped with its slope
    // (Don, 14 Dec: on the back, not the head). From behind he stays up top,
    // where the back shows.
    const size = slothFit(this.choice).size * (back ? 1 : SLOTH_RIDE.size);
    const slothW = size * (SLOTH.poseScale[pose] ?? 1) * this.slothBaseH;
    const ride = back ? undefined : backSeat(this, key, sp.frame.name, slothW);
    const hm = this.helmet?.visible ? this.helmet : undefined;
    let sx = o.x;
    let sy = o.y + slothFit(this.choice).sink * this.slothBaseH;
    let tilt = 0;
    if (ride) {
      sx = ride.x;
      sy = ride.y;
      tilt = sp.flipX ? ride.tilt : -ride.tilt;
    } else if (hm) {
      // (from behind, with a space helmet on, he sits up on top of the helmet)
      sy -= (HELMET.slothLift * hm.displayHeight) / Math.abs(sp.scaleY);
    }
    const dx = ((sp.flipX ? sp.frame.realWidth - sx : sx) - sp.originX * sp.frame.realWidth) * sp.scaleX;
    const dy = (sy - sp.originY * sp.frame.realHeight) * sp.scaleY;
    const c = Math.cos(sp.rotation);
    const n = Math.sin(sp.rotation);
    s.setOrigin(sp.flipX ? 1 - seat.x : seat.x, seat.y)
      .setPosition(sp.x + dx * c - dy * n, sp.y + dx * n + dy * c)
      .setRotation(sp.rotation + tilt)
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
      const fx = (sp.flipX ? -1 : 1) * (face.x - seat.x) * s.displayWidth;
      const fy = (face.y - seat.y) * s.displayHeight;
      const hx = s.x + fx * Math.cos(s.rotation) - fy * Math.sin(s.rotation);
      const hy = s.y + fx * Math.sin(s.rotation) + fy * Math.cos(s.rotation);
      bb.setPosition(hx, hy)
        .setScale((0.5 * s.displayHeight) / bb.height)
        .setDepth(s.depth + 0.01)
        .setVisible(!!hm && s.visible);
    }
  }

  /** The wardrobe topper the player put on, once its side picture is loaded. */
  setupTopper(): void {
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
  syncTopper(): void {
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
      // (turned with him: he tips with the slope of the pet's back)
      const sc = Math.cos(s.rotation);
      const sn = Math.sin(s.rotation);
      x = s.x + ox * sc - oy * sn;
      y = s.y + ox * sn + oy * sc;
      lean = s.rotation - sp.rotation;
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

  drawBackground(): void {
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
  drawSky(): void {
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
  addStars(): void {
    const rand = new Phaser.Math.RandomDataGenerator(['stars']);
    for (let i = 0; i < 70; i++) {
      const star = this.add.circle(rand.between(0, GAME_WIDTH), rand.between(0, 300), rand.realInRange(0.7, 1.8), 0xffffff, rand.realInRange(0.4, 0.95));
      if (i % 4 === 0) this.tweens.add({ targets: star, alpha: 0.15, duration: rand.between(700, 1800), yoyo: true, repeat: -1, delay: rand.between(0, 1500) });
    }
  }

  /** Rain, snow, falling leaves or petals, or fireworks over the pier. */
  startWeather(): void {
    // (a seasonal event dresses its worlds that have no weather of their own)
    const w = this.level.theme.weather ?? eventWeather(this.level.world);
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

}

Object.assign(GameScene.prototype, swim, tunnels, powers, secrets, rides, rocket, bossChase, tutorial, ghostRun, extras, endless, season);

/**
 * The stock 3D model for a pet (models site, <name>.glb): Chewy, ten popular breeds and the ginger cat.
 * Pet maker bodies without their own model take the nearest look; any other look goes by size.
 */
const BREED_3D: Record<string, string> = {
  lab: 'lab', golden: 'golden', setter: 'golden', spaniel: 'golden', athletic: 'lab',
  gsd: 'gsd', collie: 'gsd', spitz: 'gsd', tibetan: 'doodle', lhasa: 'doodle',
  frenchie: 'frenchie', pug: 'frenchie', bulldog: 'bulldog', bully: 'bulldog', mastiff: 'bulldog', dane: 'lab',
  doodle: 'doodle', fluffy: 'doodle', doxie: 'doxie', beagle: 'beagle', walker: 'beagle', jrt: 'beagle',
  terrier: 'beagle', bullterrier: 'bulldog', sighthound: 'gsd', afghan: 'golden',
  corgi: 'corgi', smallsmooth: 'chihuahua', papillon: 'chihuahua',
};
function pet3d(c: PetChoice): string | undefined {
  if (c.species === 'cat') return 'cat_ginger';
  if (c.species !== 'dog') return undefined;
  if (isChewy(c)) return 'chewy';
  const b = c.dog?.breed ? BREED_3D[c.dog.breed] : undefined;
  return b ?? (c.size === 'small' ? 'chihuahua' : c.size === 'large' ? 'lab' : 'beagle');
}
let webgl2: boolean | undefined;
/**
 * Whether the 3D levels are on. Phone builds have them (mobile/scripts/bundle-game.mjs sets VITE_3D) unless
 * Remote Config three_d_on is false. On the web they're off until the game is opened once with ?3d=1
 * (?3d=0 turns them off again); that choice wins on its device.
 */
function on3d(): boolean {
  try {
    const q = new URLSearchParams(location.search).get('3d');
    if (q === '1' || q === '0') localStorage.setItem('fetch-dash-3d', q);
    const saved = localStorage.getItem('fetch-dash-3d');
    return saved ? saved === '1' : import.meta.env.VITE_3D === '1' && remoteBool('three_d_on');
  } catch {
    return false;
  }
}
/** Whether a level can be played in 3D on this device for this pet (World 1, for now), or a boss chased. */
function has3d(level: number | string, c: PetChoice): boolean {
  if (!on3d()) return false;
  if (webgl2 === undefined) {
    try {
      webgl2 = !!document.createElement('canvas').getContext('webgl2');
    } catch {
      webgl2 = false;
    }
  }
  return webgl2 && !!pet3d(c) && (typeof level === 'string' ? BOSS_LEVEL3D[level] !== undefined : !!level3d(levelById(level).art));
}
