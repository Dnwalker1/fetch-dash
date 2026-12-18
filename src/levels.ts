import { EASY_START, GROUND_Y } from './config';
import type { LedgeStyle } from './art/ledges';
import type { TowerSave } from './tower';
import { BOSSES } from './bosses';
import type { RideKind } from './rides';
import type { HorizonZone } from './art/horizon3d';

/**
 * The levels. Each one is a trail with its own look, obstacles and critters,
 * and some have their own way to play (climbing, tunnels, swimming, a run
 * into the screen, a dark wood, low gravity).
 *
 * A level has two numbers: `art`, which never changes and names its pictures
 * (public/art/l<art>) and anything painted for it, and `id`, its place on the
 * trail map (Level 1, Level 2...). The play order comes from WORLDS below,
 * picked so the same way of playing never comes twice in a row; a level's
 * length and speed come from its place in that order, so the game still gets
 * steadily harder. To add a level, add a spec to SPECS and put its art number
 * in its world in WORLDS. Saved progress remembers the order it was saved in
 * and is moved over when the order changes (see loadProgress).
 */

export type ObstacleKind =
  | 'fence' | 'fence-rail' | 'puddle' | 'branch' | 'log' | 'rock' | 'sandcastle' | 'driftwood' | 'umbrella'
  | 'trashcan' | 'hydrant' | 'sign' | 'awning' | 'stump' | 'creek' | 'snowman' | 'sled' | 'snowbranch'
  | 'haybale' | 'pumpkin' | 'autumnbranch' | 'cactus' | 'tumbleweed' | 'arch' | 'trough' | 'clothesline'
  | 'lantern' | 'pond' | 'blossombranch' | 'vines' | 'crate' | 'barrel' | 'banner' | 'cone' | 'mailbox'
  | 'moon-rock' | 'crater' | 'moon-flag' | 'space-arch'
  | 'mars-rock' | 'mars-crater' | 'ice-rock' | 'ice-crater'
  // the worlds' new levels (3 December)
  | 'agility-bar' | 'tyre' | 'weave' | 'agility-tunnel' | 'ice-hole' | 'chimney' | 'ac-unit' | 'roof-gap'
  | 'jack-o' | 'scarecrow' | 'press' | 'paper-roll' | 'shirt-cart' | 'popcorn'
  | 'jelly' | 'puffer' | 'asteroid';

export type ChaserKind =
  | 'squirrel' | 'rabbit' | 'crab' | 'bird' | 'cat' | 'dog' | 'frog' | 'fox' | 'cardinal'
  | 'chipmunk' | 'mouse' | 'lizard' | 'chicken' | 'monkey' | 'parrot' | 'seagull' | 'moonbug';
export type GawkKind =
  | 'bird' | 'den' | 'butterfly' | 'gull' | 'pigeon' | 'person' | 'duck' | 'owl'
  | 'crow' | 'hawk' | 'parrot' | 'balloon' | 'ufo';

/** One scrolling background layer: texture, height in px, scroll speed vs. the trail. */
export interface Layer {
  key: string;
  /** Height in px. Painted layers (with `src`) work it out from the picture. */
  h?: number;
  /** A painted picture for this layer (in public/), instead of drawn-in-code art. */
  src?: string;
  /** How much to shrink or grow the painted picture. */
  scale?: number;
  factor: number;
  tint?: number;
  /** Raise the layer this many px above the usual horizon (for hilly levels). */
  lift?: number;
}

export interface Theme {
  skyTop: number;
  skyBottom: number;
  /** The sun (or the moon on a night level). Leave out for an overcast sky. */
  sun?: { x: number; y: number; r: number; color: number; glow: number };
  /** A painted sky picture (in public/) that fills the screen, sun and clouds included. */
  skyImage?: string;
  /**
   * Where the painted sky sits, when it shouldn't just fill the screen: its scale
   * (from the 1280 px wide picture) and top-left corner. Used to set a low sun
   * right on the horizon. It only has to reach down to the ground line.
   */
  skyFit?: { scale: number; x: number; y: number };
  /** Background layers, far to near. A haze goes between the first and the rest. */
  layers: Layer[];
  /** Sun reflection on the water (the beach). */
  sunGlint?: boolean;
  /** How strong the slow-turning sun rays are (0 = none). */
  raysAlpha: number;
  cloudsAlpha: number;
  cloudTint?: number;
  /** Stars twinkle in the sky. */
  night?: boolean;
  weather?: 'rain' | 'snow' | 'leaves' | 'petals' | 'fireworks' | 'fireflies';
  /** Lightning now and then (with rain). */
  storm?: boolean;
  /** Little colored bits scattered on the grass (fallen leaves, petals). */
  speckle?: number;
  grass: number;
  grassDark: number;
  dirt: number;
  dirtDark: number;
  /** Tint used for the pale "sky haze" over the farthest layer. */
  haze: number;
  /** Little marks drawn along the ground. 'street' draws a sidewalk and road instead of a dirt path. */
  tufts: 'grass' | 'sand' | 'street' | 'snow' | 'boards' | 'moon' | 'ice' | 'roof' | 'floor';
}

/** The ways a level can play, shown on the trail map. */
export type PlayStyle = 'run' | 'climb' | 'dig' | 'swim' | 'horizon' | 'dark' | 'space' | 'rocket';

export interface LevelDef {
  /** Its place on the trail map (1 = first). Worked out from ORDER. */
  id: number;
  /** The world it's in (WorldDef.id). Worked out from WORLDS. */
  world: string;
  /** Names its pictures and painted bits; never changes when levels are reordered. */
  art: number;
  name: string;
  tagline: string;
  /** Little landmark shown next to the level's stop on the trail map. */
  icon: string;
  goalMeters: number;
  speed: { start: number; max: number; gainPerSecond: number };
  /** Obstacles and how often each one shows up (weights). */
  obstacles: Partial<Record<ObstacleKind, number>>;
  /** Height of the hills in px (0 = flat) and how long one hill is. */
  hills: { height: number; length: number };
  /** What dashes past on the trail: dogs chase this... */
  dogChaser: ChaserKind;
  /** ...and cats chase this. */
  catChaser: ChaserKind;
  /** Out-of-reach distractions. */
  gawk: GawkKind[];
  /**
   * Climbing sections: stone ledges in steps up to a high ridge with treats on
   * top, while the trail below keeps its obstacles. The first comes after
   * `firstM` meters, then one every `everyM` meters.
   */
  climb?: { style: LedgeStyle; firstM: number; everyM: [number, number]; tall?: boolean };
  /**
   * Dig spots that lead into a tunnel: the first after `firstM` meters, then one every `everyM`.
   * `burrow`: a whole level underground (Burrow Run). Once dug in, the tunnel runs to the ball,
   * with deeper holes to dig down into (dark glow-worm caves with more bones), pebbles dropping
   * from the ceiling, moles popping up, and a crystal cave at the end.
   */
  dig?: { firstM: number; everyM: [number, number]; burrow?: boolean };
  /**
   * Swimming: stretches where the trail turns into water. The first starts
   * after `firstM` meters; each is `lengthM` long, with `gapM` of dry trail
   * before the next.
   */
  swim?: { firstM: number; lengthM: [number, number]; gapM: [number, number]; obstacles: SwimObstacle[]; extras?: SwimExtra[] };
  /**
   * Runs into the screen: the trail turns toward the horizon for `lengthM`
   * meters, with `gapM` of side-on trail between. Obstacles come in three
   * lanes; `scenery` is what grows along the sides. (8 December, Don: the
   * levels flipped between the two too quickly. Side-on stretches between
   * runs are now at least 180 m (about 12-20 s; 300 m or more on the fast late levels), and the long horizon levels
   * have two long runs with one real side-on stretch between, sized to the
   * level's length: a run only starts if all of it fits before the finish.)
   */
  horizon?: {
    firstM: number;
    lengthM: number;
    gapM: [number, number];
    obstacles: ObstacleKind[];
    scenery: 'meadow' | 'sunflowers' | 'canyon' | 'street' | 'woods' | 'burrow' | 'snow' | 'mine' | 'comet';
    /** In the dark (Night Woods, Burrow Run): only the pet's cone of light shows the trail ahead. */
    dark?: boolean;
    /**
     * More to do on a long run into the screen (Canyon Highway): rock arches to
     * duck under (swipe down), tumbleweeds rolling across the lanes, and treats
     * that step from lane to lane. It also gets busier the farther you go.
     */
    extras?: HorizonExtra[];
    /**
     * Stretches with their own look (1 December), from and to a share of the
     * run (0 to 1): into the woods, or up onto a raised boardwalk over a marsh
     * with gaps in it to jump.
     */
    zones?: { from: number; to?: number; kind: HorizonZone }[];
  };
  /** A dark level: the pet carries a little light, and the trail ahead is lit by it. */
  dark?: boolean;
  /** Low gravity (the Moon): this share of the usual pull, so jumps float. */
  gravity?: number;
  /** What the thrown ball is here (a moon-cheese ball on the Moon). */
  ball?: string;
  /** Said as the run starts on a low-gravity level (the Moon's line if not given). */
  arrive?: string;
  /**
   * Rocket pack stretches (Mars Dash, Ring Planet): a rocket pack waits on the
   * trail after `firstM` meters; run into it and hold to fly up, let go to come
   * down, for `lengthM` meters, past floating `rock`s and treat trails. The next
   * pack comes `everyM` after landing.
   */
  rocket?: {
    firstM: number;
    everyM: [number, number];
    lengthM: number;
    rock: ObstacleKind;
    /** Other things floating in the way, picked at random with `rock` (the reef's jellyfish and pufferfish). */
    rocks?: ObstacleKind[];
    /**
     * The whole level is a flight (Asteroid Belt, Coral Reef): the pack goes on
     * as the run starts, fuel cells along the way top it up, and it lands
     * itself before the ball. Run out and the pet lands, and another pack
     * waits on the trail `everyM` later.
     */
    whole?: boolean;
  };
  /**
   * Under the sea the whole way (Coral Reef): the rocket pack's flying, as
   * swimming. Hold to swim up, let go to sink slowly; no pack, a trail of
   * bubbles, and the boost rings are bubble rings.
   */
  underwater?: boolean;
  /**
   * Springboards and speed strips on the side-on trail (see BOOST in config.ts):
   * which ones this level has, and one every `everyM` meters.
   */
  boost?: {
    springs?: boolean;
    strips?: boolean;
    everyM: [number, number];
    /** one gold springboard per run: a super bounce on it opens the secret sky run (SkyScene). One level per world (Don, 3 Dec). */
    gold?: boolean;
  };
  /** A ride (see src/rides.ts): which one, and one every `everyM` meters after the first. */
  ride?: { kind: RideKind; everyM: [number, number] };
  /** Ice (Frozen Pond): the pet skids on after every landing, so it comes up on things faster. */
  ice?: boolean;
  /** A dog show (Dog Show Agility): judges hold up score cards for each course piece cleared clean. */
  judges?: boolean;
  theme: Theme;
}

/** See LevelDef.horizon.extras. */
/** `ducks`: a mother duck and her ducklings waddle across the lanes from a pond beside the trail. */
export type HorizonExtra = 'arch' | 'roll' | 'weave' | 'ducks';

/**
 * More in the water (1 December): `chain`, a row of big lily pads to hop
 * along, pad to pad, faster than swimming; `ducks`, a duck family paddling
 * ahead and leaving a trail of treats to follow, until the pet catches up.
 */
export type SwimExtra = 'chain' | 'ducks';

/** What floats in the water or hangs over it: hop over logs, crates and lily pads, dive under the footbridge. */
export type SwimObstacle = 'float-log' | 'float-crate' | 'lily' | 'footbridge';

/** A level as written in SPECS: its place, length and speed are filled in from ORDER. */
type LevelSpec = Omit<LevelDef, 'id' | 'world' | 'goalMeters' | 'speed'>;

const SPECS: LevelSpec[] = [
  {
    art: 1,
    name: 'Park Trail',
    tagline: 'A sunny run through the park',
    icon: '🌳',
    obstacles: { fence: 4, puddle: 3, branch: 3 },
    hills: { height: 0, length: 1 },
    dogChaser: 'squirrel',
    catChaser: 'bird',
    gawk: ['bird', 'den', 'butterfly'],
    theme: {
      skyTop: 0x8fd3ff,
      skyBottom: 0xdff3ff,
      sun: { x: 820, y: 90, r: 44, color: 0xffe08a, glow: 0xffe08a },
      // Painted art, made in Grok from the art prompt sheet
      skyImage: 'art/l1/sky.webp',
      layers: [
        { key: 'l1-far', src: 'art/l1/far.webp', scale: 1.5, factor: 0.2 },
        { key: 'l1-mid', src: 'art/l1/mid.webp', scale: 0.8, factor: 0.45 },
      ],
      raysAlpha: 0.4,
      cloudsAlpha: 1,
      // matched to the painted grass
      grass: 0x8fb04a,
      grassDark: 0x6f8f36,
      dirt: 0xbf9f6e,
      dirtDark: 0xa3855a,
      haze: 0xdff3ff,
      tufts: 'grass',
    },
  },
  {
    art: 2,
    name: 'Hilltop Trail',
    tagline: 'Up and down the rolling hills',
    icon: '⛰️',
    obstacles: { log: 3, rock: 3, branch: 3, fence: 1 },
    hills: { height: 70, length: 1500 },
    dogChaser: 'rabbit',
    catChaser: 'bird',
    gawk: ['bird', 'den', 'butterfly'],
    climb: { style: 'rock', firstM: 140, everyM: [230, 300] },
    theme: {
      skyTop: 0x6fb8f0,
      skyBottom: 0xfbe9c8,
      sun: { x: 760, y: 120, r: 46, color: 0xffd36b, glow: 0xffc14d },
      // Painted art, made in Grok from the art prompt sheet
      skyImage: 'art/l2/sky.webp',
      layers: [
        { key: 'l2-far', src: 'art/l2/far.webp', scale: 1, factor: 0.2 },
        { key: 'l2-mid', src: 'art/l2/mid.webp', scale: 0.7, factor: 0.45 },
      ],
      raysAlpha: 0.4,
      cloudsAlpha: 1,
      // matched to the painted grass
      grass: 0x8cb83f,
      grassDark: 0x6a9230,
      dirt: 0xb08a5c,
      dirtDark: 0x92704a,
      haze: 0xf5e2c0,
      tufts: 'grass',
    },
  },
  {
    art: 3,
    name: 'Sunset Beach',
    tagline: 'Race the sunset along the sand',
    icon: '🌴',
    obstacles: { sandcastle: 3, driftwood: 3, umbrella: 3, puddle: 1 },
    hills: { height: 34, length: 1100 },
    dogChaser: 'crab',
    catChaser: 'crab',
    gawk: ['gull', 'butterfly'],
    boost: { springs: true, everyM: [150, 210], gold: true },
    theme: {
      skyTop: 0x5a4a9c,
      skyBottom: 0xffb36b,
      sun: { x: 700, y: 230, r: 62, color: 0xffd27a, glow: 0xff8a5c },
      // Painted art, made in Grok from the art prompt sheet. The sky is moved up
      // so the sun sits half set on the sea.
      skyImage: 'art/l3/sky.webp',
      skyFit: { scale: 0.8, x: -32, y: -120 },
      layers: [
        { key: 'l3-far', src: 'art/l3/far.webp', scale: 0.75, factor: 0.05 },
        { key: 'l3-mid', src: 'art/l3/mid.webp', scale: 0.55, factor: 0.45 },
      ],
      raysAlpha: 0.7,
      cloudsAlpha: 0.55,
      // matched to the painted sand
      grass: 0xe2a65a,
      grassDark: 0xc98c47,
      dirt: 0xcf9550,
      dirtDark: 0xb07a3e,
      haze: 0xffc89a,
      tufts: 'sand',
    },
  },
  {
    art: 4,
    name: 'Main Street',
    tagline: 'Downtown at dusk, lights coming on',
    icon: '🏙️',
    obstacles: { trashcan: 3, hydrant: 3, sign: 2, awning: 3 },
    hills: { height: 0, length: 1 },
    dogChaser: 'cat',
    catChaser: 'dog',
    gawk: ['pigeon', 'person'],
    boost: { strips: true, everyM: [150, 210] },
    ride: { kind: 'bus', everyM: [230, 300] },
    horizon: { firstM: 150, lengthM: 150, gapM: [160, 210], obstacles: ['trashcan', 'hydrant', 'cone', 'mailbox'], scenery: 'street' },
    theme: {
      skyTop: 0x3d3f7a,
      skyBottom: 0xf2a07a,
      sun: { x: 300, y: 300, r: 50, color: 0xffc27a, glow: 0xff8a5c },
      // Painted art, made in Grok from the art prompt sheet
      skyImage: 'art/l4/sky.webp',
      skyFit: { scale: 0.85, x: -64, y: -172 },
      layers: [
        { key: 'l4-far', src: 'art/l4/far.webp', scale: 0.75, factor: 0.15 },
        { key: 'l4-mid', src: 'art/l4/mid.webp', scale: 0.55, factor: 0.45 },
      ],
      raysAlpha: 0.25,
      cloudsAlpha: 0.45,
      cloudTint: 0xf3c6c0,
      grass: 0xd8b98a, // sidewalk, matched to the painted one
      grassDark: 0x8f8170, // curb
      dirt: 0x55575d, // road
      dirtDark: 0xe8c547, // lane paint
      haze: 0xf2a07a,
      tufts: 'street',
    },
  },
  {
    art: 5,
    name: 'Rainy Riverside',
    tagline: 'Splash along the river in the rain',
    icon: '🌧️',
    obstacles: { stump: 3, creek: 3, log: 2, rock: 2, branch: 3 },
    hills: { height: 40, length: 1300 },
    dogChaser: 'frog',
    catChaser: 'frog',
    gawk: ['duck', 'den'],
    dig: { firstM: 150, everyM: [380, 460] },
    theme: {
      skyTop: 0x7d8a99,
      skyBottom: 0xc9d3d9,
      // Painted art, made in Grok from the art prompt sheet
      skyImage: 'art/l5/sky.webp',
      layers: [
        { key: 'l5-far', src: 'art/l5/far.webp', scale: 0.75, factor: 0.12, lift: 60 },
        { key: 'l5-mid', src: 'art/l5/mid.webp', scale: 0.65, factor: 0.3, lift: 90 },
        { key: 'l5-river', src: 'art/l5/river.webp', scale: 0.3, factor: 0.45 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0.9,
      cloudTint: 0xaab4bd,
      weather: 'rain',
      // matched to the painted reeds
      grass: 0x6b8a4c,
      grassDark: 0x56733c,
      dirt: 0x6e5a40,
      dirtDark: 0x58472f,
      haze: 0xc9d3d9,
      tufts: 'grass',
    },
  },
  {
    art: 6,
    name: 'Snowy Night',
    tagline: 'A moonlit dash through the snow',
    icon: '❄️',
    obstacles: { snowman: 3, sled: 3, snowbranch: 3, rock: 1 },
    hills: { height: 60, length: 1600 },
    dogChaser: 'fox',
    catChaser: 'cardinal',
    gawk: ['owl', 'den'],
    boost: { springs: true, everyM: [160, 220], gold: true },
    ride: { kind: 'sled', everyM: [230, 300] },
    theme: {
      skyTop: 0x0f1a3a,
      skyBottom: 0x34477a,
      sun: { x: 760, y: 100, r: 38, color: 0xf4f1dc, glow: 0xc9d6ff },
      // Painted art, made in Grok from the art prompt sheet
      skyImage: 'art/l6/sky.webp',
      layers: [
        { key: 'l6-far', src: 'art/l6/far.webp', scale: 0.85, factor: 0.2, lift: 50 },
        // the painting is lit like daytime: a cool tint makes it moonlit
        { key: 'l6-mid', src: 'art/l6/mid.webp', scale: 0.7, factor: 0.45, tint: 0xb4c0e8 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0.25,
      cloudTint: 0x9fb0d6,
      night: true,
      weather: 'snow',
      // matched to the painted snow
      grass: 0xdfe2f4,
      grassDark: 0xbcc2e2,
      dirt: 0xd0d5ee,
      dirtDark: 0xa9b0d6,
      haze: 0x34477a,
      tufts: 'snow',
    },
  },
  {
    art: 7,
    name: 'Autumn Orchard',
    tagline: 'Crunchy leaves and apple trees',
    icon: '🍎',
    obstacles: { haybale: 3, pumpkin: 3, autumnbranch: 3, 'fence-rail': 1 },
    hills: { height: 50, length: 1400 },
    dogChaser: 'chipmunk',
    catChaser: 'mouse',
    gawk: ['crow', 'den'],
    boost: { springs: true, strips: true, everyM: [130, 180] },
    theme: {
      skyTop: 0x7fb6e0,
      skyBottom: 0xffe2b0,
      // Painted art, made in Grok from the art prompt sheet
      skyImage: 'art/l7/sky.webp',
      layers: [
        { key: 'l7-far', src: 'art/l7/far.webp', scale: 0.8, factor: 0.15 },
        { key: 'l7-mid', src: 'art/l7/mid.webp', scale: 0.7, factor: 0.45 },
      ],
      raysAlpha: 0.45,
      cloudsAlpha: 0.9,
      weather: 'leaves',
      speckle: 0xd9692a,
      grass: 0xa9a24a,
      grassDark: 0x8a8536,
      dirt: 0xa8774a,
      dirtDark: 0x8a5f38,
      haze: 0xffe2b0,
      tufts: 'grass',
    },
  },
  {
    art: 8,
    name: 'Desert Canyon',
    tagline: 'Red rocks and rolling tumbleweeds',
    icon: '🌵',
    obstacles: { cactus: 3, tumbleweed: 3, rock: 2, arch: 3 },
    hills: { height: 50, length: 1400 },
    dogChaser: 'lizard',
    catChaser: 'lizard',
    gawk: ['hawk', 'den'],
    climb: { style: 'sandstone', firstM: 180, everyM: [280, 360] },
    boost: { strips: true, everyM: [170, 230] },
    theme: {
      skyTop: 0x4f9ee8,
      skyBottom: 0xffd9a0,
      // Painted art, made in Grok from the art prompt sheet
      skyImage: 'art/l8/sky.webp',
      layers: [
        { key: 'l8-far', src: 'art/l8/far.webp', scale: 0.85, factor: 0.12, lift: 20 },
        { key: 'l8-mid', src: 'art/l8/mid.webp', scale: 0.6, factor: 0.45 },
      ],
      raysAlpha: 0.6,
      cloudsAlpha: 0.35,
      grass: 0xe2b07a,
      grassDark: 0xc98e58,
      dirt: 0xc77b4a,
      dirtDark: 0xa8613a,
      haze: 0xffd9a0,
      tufts: 'sand',
    },
  },
  {
    art: 9,
    name: 'Sunny Farm',
    tagline: 'Barns, hay and a very busy chicken',
    icon: '🐄',
    obstacles: { haybale: 3, trough: 3, 'fence-rail': 2, clothesline: 3 },
    hills: { height: 30, length: 1200 },
    dogChaser: 'chicken',
    catChaser: 'mouse',
    gawk: ['bird', 'person', 'butterfly'],
    dig: { firstM: 200, everyM: [420, 520] },
    boost: { springs: true, everyM: [150, 210], gold: true },
    ride: { kind: 'wagon', everyM: [230, 300] },
    theme: {
      skyTop: 0x6ec4ff,
      skyBottom: 0xe8f6ff,
      // Painted art, made in Grok from the art prompt sheet
      skyImage: 'art/l9/sky.webp',
      layers: [
        { key: 'l9-far', src: 'art/l9/far.webp', scale: 0.8, factor: 0.2 },
        { key: 'l9-mid', src: 'art/l9/mid.webp', scale: 0.5, factor: 0.45 },
      ],
      raysAlpha: 0.4,
      cloudsAlpha: 1,
      grass: 0x7cc055,
      grassDark: 0x5f9e3f,
      dirt: 0xb98b5a,
      dirtDark: 0xa77b4d,
      haze: 0xe8f6ff,
      tufts: 'grass',
    },
  },
  {
    art: 10,
    name: 'Blossom Garden',
    tagline: 'Pink petals and quiet ponds',
    icon: '🌸',
    obstacles: { lantern: 3, pond: 3, blossombranch: 3, rock: 1 },
    hills: { height: 30, length: 1100 },
    dogChaser: 'rabbit',
    catChaser: 'bird',
    gawk: ['butterfly', 'den', 'bird'],
    boost: { springs: true, strips: true, everyM: [130, 180], gold: true },
    theme: {
      skyTop: 0x9fd0f5,
      skyBottom: 0xffe6ef,
      // Painted art, made in Grok from the art prompt sheet
      skyImage: 'art/l10/sky.webp',
      layers: [
        { key: 'l10-far', src: 'art/l10/far.webp', scale: 0.8, factor: 0.12 },
        { key: 'l10-mid', src: 'art/l10/mid.webp', scale: 0.6, factor: 0.45 },
      ],
      raysAlpha: 0.3,
      cloudsAlpha: 0.8,
      cloudTint: 0xffe0ea,
      weather: 'petals',
      speckle: 0xf4b6c8,
      grass: 0x86c46a,
      grassDark: 0x6aa852,
      dirt: 0xd2b48c,
      dirtDark: 0xb89870,
      haze: 0xffe6ef,
      tufts: 'grass',
    },
  },
  {
    art: 11,
    name: 'Jungle Falls',
    tagline: 'Vines, waterfalls and cheeky monkeys',
    icon: '🦜',
    obstacles: { vines: 3, log: 2, stump: 2, creek: 3 },
    hills: { height: 70, length: 1500 },
    dogChaser: 'monkey',
    catChaser: 'parrot',
    gawk: ['parrot', 'den'],
    swim: { firstM: 220, lengthM: [70, 100], gapM: [240, 320], obstacles: ['float-log', 'lily', 'footbridge'], extras: ['chain'] },
    theme: {
      skyTop: 0x5fb8d8,
      skyBottom: 0xdaf2e0,
      // Painted art, made in Grok from the art prompt sheet
      skyImage: 'art/l11/sky.webp',
      layers: [
        { key: 'l11-far', src: 'art/l11/far.webp', scale: 0.55, factor: 0.15 },
        { key: 'l11-mid', src: 'art/l11/mid.webp', scale: 0.55, factor: 0.45 },
      ],
      raysAlpha: 0.35,
      cloudsAlpha: 0.7,
      grass: 0x4f9e3e,
      grassDark: 0x3f8030,
      dirt: 0x7a5232,
      dirtDark: 0x5f3e24,
      haze: 0xdaf2e0,
      tufts: 'grass',
    },
  },
  {
    art: 12,
    name: 'Fireworks Pier',
    tagline: 'The big finale on the boardwalk',
    icon: '🎆',
    obstacles: { crate: 3, barrel: 3, banner: 3, trashcan: 1 },
    hills: { height: 0, length: 1 },
    dogChaser: 'seagull',
    catChaser: 'seagull',
    gawk: ['balloon', 'person'],
    boost: { strips: true, everyM: [140, 200] },
    ride: { kind: 'boat', everyM: [230, 300] },
    theme: {
      skyTop: 0x0d1436,
      skyBottom: 0x3a2d6b,
      // Painted art, made in Grok from the art prompt sheet. The night sea sits
      // low, so its top lines up with the horizon between the tents.
      skyImage: 'art/l12/sky.webp',
      layers: [
        { key: 'l12-far', src: 'art/l12/far.webp', scale: 0.6, factor: 0.05, lift: -46 },
        { key: 'l12-mid', src: 'art/l12/mid.webp', scale: 0.6, factor: 0.45 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0.2,
      cloudTint: 0x6a6aa0,
      night: true,
      weather: 'fireworks',
      grass: 0xb08a5e, // boardwalk planks
      grassDark: 0x7a5a3a,
      dirt: 0x1c2a4a, // the water under the pier
      dirtDark: 0x3a4a7a,
      haze: 0x3a2d6b,
      tufts: 'boards',
    },
  },
  // ---------- Round 2 (25 November): new ways to play ----------
  // Painted by Elon (26 November) from the list in docs/levels-round-2.md.
  {
    art: 13,
    name: 'Open Meadow',
    tagline: 'The trail turns toward the faraway hills',
    icon: '🌼',
    obstacles: { fence: 3, rock: 3, branch: 3, log: 2 },
    hills: { height: 30, length: 1300 },
    dogChaser: 'rabbit',
    catChaser: 'bird',
    gawk: ['butterfly', 'bird', 'den'],
    horizon: { firstM: 70, lengthM: 230, gapM: [180, 210], obstacles: ['rock', 'log', 'stump'], scenery: 'meadow', extras: ['ducks'], zones: [{ from: 0.5, kind: 'forest' }] },
    boost: { springs: true, everyM: [120, 160], gold: true },
    theme: {
      skyTop: 0x8fd3ff,
      skyBottom: 0xe8f6ff,
      skyImage: 'art/l13/sky.webp',
      layers: [
        { key: 'l13-far', src: 'art/l13/far.webp', scale: 0.85, factor: 0.12 },
        { key: 'l13-mid', src: 'art/l13/mid.webp', scale: 0.6, factor: 0.4 },
      ],
      raysAlpha: 0.4,
      cloudsAlpha: 1,
      speckle: 0xf6e27a,
      grass: 0x93be4e,
      grassDark: 0x72a03a,
      dirt: 0xc4a473,
      dirtDark: 0xa8895e,
      haze: 0xe8f6ff,
      tufts: 'grass',
    },
  },
  {
    art: 14,
    name: 'Sunflower Road',
    tagline: 'A country road through the sunflowers',
    icon: '🌻',
    obstacles: { haybale: 3, 'fence-rail': 2, rock: 2, branch: 3 },
    hills: { height: 24, length: 1200 },
    dogChaser: 'chicken',
    catChaser: 'mouse',
    gawk: ['crow', 'bird', 'den'],
    horizon: { firstM: 60, lengthM: 380, gapM: [200, 240], obstacles: ['haybale', 'rock', 'pumpkin'], scenery: 'sunflowers', zones: [{ from: 0.35, to: 0.7, kind: 'boardwalk' }] },
    boost: { strips: true, everyM: [120, 160] },
    theme: {
      skyTop: 0x7fb6e0,
      skyBottom: 0xffe8b8,
      skyImage: 'art/l14/sky.webp',
      layers: [
        { key: 'l14-far', src: 'art/l14/far.webp', scale: 0.75, factor: 0.15 },
        { key: 'l14-mid', src: 'art/l14/mid.webp', scale: 0.6, factor: 0.45 },
      ],
      raysAlpha: 0.5,
      cloudsAlpha: 0.9,
      speckle: 0xf2c84a,
      grass: 0xa6b24a,
      grassDark: 0x86933a,
      dirt: 0xc39a62,
      dirtDark: 0xa57f4e,
      haze: 0xffe8b8,
      tufts: 'grass',
    },
  },
  {
    art: 15,
    name: 'Lake Crossing',
    tagline: 'Paddle across the lake to the far shore',
    icon: '🦆',
    obstacles: { log: 3, rock: 2, branch: 3, stump: 2 },
    hills: { height: 0, length: 1 },
    dogChaser: 'frog',
    catChaser: 'frog',
    gawk: ['duck', 'butterfly'],
    swim: { firstM: 50, lengthM: [170, 230], gapM: [40, 70], obstacles: ['float-log', 'float-crate', 'lily', 'footbridge'], extras: ['chain', 'ducks'] },
    theme: {
      skyTop: 0x8fc8f0,
      skyBottom: 0xfbe6d8,
      skyImage: 'art/l15/sky.webp',
      layers: [
        { key: 'l15-far', src: 'art/l15/far.webp', scale: 0.8, factor: 0.12 },
        { key: 'l15-mid', src: 'art/l15/mid.webp', scale: 0.6, factor: 0.35 },
      ],
      raysAlpha: 0.35,
      cloudsAlpha: 0.8,
      grass: 0x7fae4a,
      grassDark: 0x5f8f36,
      dirt: 0xa88a62,
      dirtDark: 0x8a6f4c,
      haze: 0xf3e6e6,
      tufts: 'grass',
    },
  },
  {
    art: 16,
    name: 'Thunderstorm Trail',
    tagline: 'The storm turns the trail into streams',
    icon: '⛈️',
    obstacles: { stump: 3, log: 2, puddle: 2, branch: 3, rock: 1 },
    hills: { height: 40, length: 1300 },
    dogChaser: 'rabbit',
    catChaser: 'mouse',
    gawk: ['duck', 'den'],
    swim: { firstM: 110, lengthM: [55, 90], gapM: [110, 170], obstacles: ['float-log', 'float-crate', 'footbridge'], extras: ['ducks'] },
    theme: {
      skyTop: 0x4a5462,
      skyBottom: 0x8d97a3,
      skyImage: 'art/l16/sky.webp',
      layers: [
        { key: 'l16-far', src: 'art/l16/far.webp', scale: 0.8, factor: 0.12 },
        { key: 'l16-mid', src: 'art/l16/mid.webp', scale: 0.55, factor: 0.45 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0.9,
      cloudTint: 0x7a8490,
      weather: 'rain',
      storm: true,
      grass: 0x5f7f46,
      grassDark: 0x4a6838,
      dirt: 0x64523c,
      dirtDark: 0x4f402e,
      haze: 0x8d97a3,
      tufts: 'grass',
    },
  },
  {
    art: 17,
    name: 'Mountain Switchbacks',
    tagline: 'Leap up the ledges, high above the valley',
    icon: '🏔️',
    obstacles: { rock: 3, log: 2, branch: 3, stump: 2 },
    hills: { height: 80, length: 1600 },
    dogChaser: 'chipmunk',
    catChaser: 'bird',
    gawk: ['hawk', 'den'],
    climb: { style: 'rock', firstM: 100, everyM: [170, 230], tall: true },
    theme: {
      skyTop: 0x5fa8e8,
      skyBottom: 0xeaf2ff,
      skyImage: 'art/l17/sky.webp',
      layers: [
        { key: 'l17-far', src: 'art/l17/far.webp', scale: 0.85, factor: 0.12 },
        { key: 'l17-mid', src: 'art/l17/mid.webp', scale: 0.6, factor: 0.45 },
      ],
      raysAlpha: 0.45,
      cloudsAlpha: 0.8,
      grass: 0x86b04a,
      grassDark: 0x668e38,
      dirt: 0x9c8466,
      dirtDark: 0x806a50,
      haze: 0xeaf2ff,
      tufts: 'grass',
    },
  },
  {
    art: 18,
    name: 'Night Woods',
    tagline: 'Follow your little light through the dark woods',
    icon: '🦉',
    obstacles: { log: 3, stump: 3, rock: 2, branch: 3 },
    hills: { height: 40, length: 1300 },
    dogChaser: 'fox',
    catChaser: 'mouse',
    gawk: ['owl', 'den'],
    dark: true,
    horizon: { firstM: 130, lengthM: 110, gapM: [220, 300], obstacles: ['log', 'rock', 'stump'], scenery: 'woods', dark: true },
    theme: {
      skyTop: 0x0c1430,
      skyBottom: 0x26335e,
      sun: { x: 760, y: 100, r: 34, color: 0xf4f1dc, glow: 0xc9d6ff },
      skyImage: 'art/l18/sky.webp',
      layers: [
        { key: 'l18-far', src: 'art/l18/far.webp', scale: 0.85, factor: 0.12 },
        { key: 'l18-mid', src: 'art/l18/mid.webp', scale: 0.55, factor: 0.45 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0.2,
      cloudTint: 0x6a78a0,
      night: true,
      weather: 'fireflies',
      grass: 0x3f5a3a,
      grassDark: 0x30482e,
      dirt: 0x4a3e32,
      dirtDark: 0x3a3028,
      haze: 0x26335e,
      tufts: 'grass',
    },
  },
  {
    art: 19,
    name: 'Moon Run',
    tagline: 'One giant leap for dog (and cat) kind',
    icon: '🚀',
    obstacles: { 'moon-rock': 3, crater: 3, 'moon-flag': 1, 'space-arch': 3 },
    hills: { height: 36, length: 1500 },
    dogChaser: 'moonbug',
    catChaser: 'moonbug',
    gawk: ['ufo'],
    gravity: 0.45,
    ball: 'moon-ball',
    boost: { springs: true, everyM: [140, 190], gold: true },
    theme: {
      skyTop: 0x05060f,
      skyBottom: 0x141a33,
      skyImage: 'art/l19/sky.webp',
      layers: [
        { key: 'l19-earth', src: 'art/l19/earth-rise.webp', scale: 0.5, factor: 0.02, lift: 190 },
        { key: 'l19-far', src: 'art/l19/far.webp', scale: 0.8, factor: 0.12 },
        { key: 'l19-mid', src: 'art/l19/mid.webp', scale: 0.6, factor: 0.4 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0,
      night: true,
      grass: 0xb8b8c4,
      grassDark: 0x8e8ea0,
      dirt: 0x9a9aac,
      dirtDark: 0x77778a,
      haze: 0x141a33,
      tufts: 'moon',
    },
  },
  {
    art: 20,
    name: 'Burrow Run',
    tagline: 'Dig in and run the tunnels all the way',
    icon: '🕳️',
    obstacles: { rock: 3, log: 2 },
    hills: { height: 0, length: 1 },
    dogChaser: 'rabbit',
    catChaser: 'mouse',
    gawk: ['den', 'bird'],
    dig: { firstM: 25, everyM: [35, 50], burrow: true },
    horizon: { firstM: 170, lengthM: 100, gapM: [300, 380], obstacles: ['rock', 'log'], scenery: 'burrow', dark: true },
    theme: {
      // up top it's the hills (Hilltop's painted art), for the few steps before digging in
      skyTop: 0x6fb8f0,
      skyBottom: 0xfbe9c8,
      sun: { x: 760, y: 120, r: 46, color: 0xffd36b, glow: 0xffc14d },
      skyImage: 'art/l2/sky.webp',
      layers: [
        { key: 'l2-far', src: 'art/l2/far.webp', scale: 1, factor: 0.2 },
        { key: 'l2-mid', src: 'art/l2/mid.webp', scale: 0.7, factor: 0.45 },
      ],
      raysAlpha: 0.4,
      cloudsAlpha: 1,
      grass: 0x8cb83f,
      grassDark: 0x6a9230,
      dirt: 0xb08a5c,
      dirtDark: 0x92704a,
      haze: 0xf5e2c0,
      tufts: 'grass',
    },
  },
  {
    art: 21,
    name: 'Canyon Highway',
    tagline: 'Straight into the red rocks, three lanes wide',
    icon: '🏜️',
    obstacles: { cactus: 3, rock: 2, tumbleweed: 2 },
    hills: { height: 0, length: 1 },
    dogChaser: 'lizard',
    catChaser: 'lizard',
    gawk: ['hawk'],
    horizon: {
      firstM: 60,
      lengthM: 760,
      gapM: [300, 340],
      obstacles: ['rock', 'cactus', 'tumbleweed'],
      scenery: 'canyon',
      extras: ['arch', 'roll', 'weave'],
    },
    theme: {
      // Desert Canyon's painted art
      skyTop: 0x4f9ee8,
      skyBottom: 0xffd9a0,
      skyImage: 'art/l8/sky.webp',
      layers: [
        { key: 'l8-far', src: 'art/l8/far.webp', scale: 0.85, factor: 0.12, lift: 20 },
        { key: 'l8-mid', src: 'art/l8/mid.webp', scale: 0.6, factor: 0.45 },
      ],
      raysAlpha: 0.6,
      cloudsAlpha: 0.35,
      grass: 0xe2b07a,
      grassDark: 0xc98e58,
      dirt: 0xc77b4a,
      dirtDark: 0xa8613a,
      haze: 0xffd9a0,
      tufts: 'sand',
    },
  },
  {
    art: 22,
    name: 'Mars Dash',
    tagline: 'Red dust, two moons and a rocket pack',
    icon: '\u{1F534}',
    obstacles: { 'mars-rock': 3, 'mars-crater': 3, 'moon-flag': 1, 'space-arch': 2 },
    hills: { height: 30, length: 1600 },
    dogChaser: 'moonbug',
    catChaser: 'moonbug',
    gawk: ['ufo'],
    gravity: 0.6,
    ball: 'moon-ball',
    arrive: 'Welcome to Mars! Find the rocket pack',
    rocket: { firstM: 110, everyM: [260, 340], lengthM: 150, rock: 'mars-rock' },
    theme: {
      skyTop: 0x5d3a62,
      skyBottom: 0xe9a777,
      // painted with OpenAI (30 November); the hills are the Moon's, recolored
      skyImage: 'art/l22/sky.webp',
      layers: [
        { key: 'l22-far', src: 'art/l22/far.webp', scale: 0.8, factor: 0.12 },
        { key: 'l22-mid', src: 'art/l22/mid.webp', scale: 0.6, factor: 0.4 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0,
      grass: 0xc4744a,
      grassDark: 0x94502e,
      dirt: 0xb0613a,
      dirtDark: 0x7e3d22,
      haze: 0xe9a777,
      tufts: 'moon',
    },
  },
  {
    art: 23,
    name: 'Ring Planet',
    tagline: 'Fly over an icy moon under the rings',
    icon: '\u{1FA90}',
    obstacles: { 'ice-rock': 3, 'ice-crater': 3, 'moon-flag': 1, 'space-arch': 2 },
    hills: { height: 34, length: 1400 },
    dogChaser: 'moonbug',
    catChaser: 'moonbug',
    gawk: ['ufo'],
    gravity: 0.5,
    ball: 'moon-ball',
    arrive: 'Ring Planet! Jumps float, and rocket packs are about',
    rocket: { firstM: 90, everyM: [220, 300], lengthM: 180, rock: 'ice-rock' },
    theme: {
      skyTop: 0x0b0d26,
      skyBottom: 0x2a2552,
      skyImage: 'art/l23/sky.webp',
      layers: [
        { key: 'l23-far', src: 'art/l23/far.webp', scale: 0.8, factor: 0.12 },
        { key: 'l23-mid', src: 'art/l23/mid.webp', scale: 0.6, factor: 0.4 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0,
      night: true,
      grass: 0xa9b6e6,
      grassDark: 0x7584c2,
      dirt: 0x8e9bd6,
      dirtDark: 0x5d6aa8,
      haze: 0x2a2552,
      tufts: 'moon',
    },
  },

  // ---------- The worlds' new levels (3 December): scenery painted in code (art/worldArt.ts) until OpenAI paints it ----------
  {
    art: 24,
    name: 'Dog Show Agility',
    tagline: 'Clear the course, the judges are watching',
    icon: '\u{1F3C5}',
    obstacles: { 'agility-bar': 3, tyre: 2, weave: 2, 'agility-tunnel': 2, cone: 1 },
    hills: { height: 0, length: 1 },
    dogChaser: 'squirrel',
    catChaser: 'mouse',
    gawk: ['balloon', 'bird'],
    judges: true,
    theme: {
      skyTop: 0x7fbde8,
      skyBottom: 0xe6f4ff,
      sun: { x: 210, y: 90, r: 40, color: 0xfff3c4, glow: 0xffe27a },
      layers: [
        { key: 'l24-far', src: 'art/l24/far.webp', scale: 0.5, factor: 0.3 },
        { key: 'l24-mid', src: 'art/l24/mid.webp', scale: 0.5, factor: 0.9 },
      ],
      raysAlpha: 0.5,
      cloudsAlpha: 0.8,
      grass: 0x79b84a,
      grassDark: 0x5a9636,
      dirt: 0xcfae74,
      dirtDark: 0xa98c56,
      haze: 0xe6f4ff,
      tufts: 'grass',
    },
  },
  {
    art: 26,
    name: 'Frozen Pond',
    tagline: 'Slippery ice: you skid after every landing',
    icon: '\u{26F8}\u{FE0F}',
    obstacles: { snowman: 2, sled: 2, 'ice-hole': 3, rock: 2, snowbranch: 2 },
    hills: { height: 0, length: 1 },
    dogChaser: 'rabbit',
    catChaser: 'mouse',
    gawk: ['duck', 'owl'],
    ice: true,
    arrive: 'Frozen Pond! It\u2019s slippery: you skid after every landing',
    theme: {
      skyTop: 0x22346e,
      skyBottom: 0xaabce6,
      sun: { x: 820, y: 110, r: 30, color: 0xf4f1dc, glow: 0xc9d6ff },
      layers: [
        { key: 'l26-far', src: 'art/l26/far.webp', scale: 0.5, factor: 0.3 },
        { key: 'l26-mid', src: 'art/l26/mid.webp', scale: 0.5, factor: 0.9 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0.3,
      cloudTint: 0x8a9ac8,
      night: true,
      weather: 'snow',
      grass: 0xbfe0f2,
      grassDark: 0x86b6d6,
      dirt: 0xdaf0fa,
      dirtDark: 0x9ccbe2,
      haze: 0x9fb4e0,
      tufts: 'ice',
    },
  },
  {
    art: 28,
    name: 'City Rooftops',
    tagline: 'Roof to roof at sunset',
    icon: '\u{1F3E2}',
    obstacles: { chimney: 3, 'ac-unit': 3, 'roof-gap': 3, clothesline: 2 },
    hills: { height: 0, length: 1 },
    dogChaser: 'cat',
    catChaser: 'bird',
    gawk: ['pigeon', 'crow'],
    climb: { style: 'brick', firstM: 160, everyM: [270, 340] },
    ride: { kind: 'lift', everyM: [260, 330] },
    theme: {
      skyTop: 0x463c86,
      skyBottom: 0xffb27a,
      sun: { x: 760, y: 300, r: 46, color: 0xffcf7a, glow: 0xff8a5c },
      layers: [
        { key: 'l28-far', src: 'art/l28/far.webp', scale: 0.5, factor: 0.24 },
        { key: 'l28-mid', src: 'art/l28/mid.webp', scale: 0.5, factor: 0.8 },
      ],
      raysAlpha: 0.3,
      cloudsAlpha: 0.45,
      cloudTint: 0xf3c6c0,
      grass: 0x77727c,
      grassDark: 0x55505c,
      dirt: 0xa2604a,
      dirtDark: 0x70402e,
      haze: 0xffc8a0,
      tufts: 'roof',
    },
  },
  {
    art: 29,
    name: 'Carnival Midway',
    tagline: 'Lights, music and a roller coaster ride',
    icon: '\u{1F3A1}',
    obstacles: { cone: 2, barrel: 2, popcorn: 3, banner: 3, crate: 1 },
    hills: { height: 0, length: 1 },
    dogChaser: 'cat',
    catChaser: 'mouse',
    gawk: ['balloon', 'person'],
    ride: { kind: 'coaster', everyM: [240, 320] },
    boost: { springs: true, everyM: [170, 230], gold: true },
    theme: {
      skyTop: 0x170f3c,
      skyBottom: 0x4c2c6c,
      // (no moon drawn in code: the painted sky has its own, and this one sat behind the paw icons)
      layers: [
        { key: 'l29-far', src: 'art/l29/far.webp', scale: 0.5, factor: 0.24 },
        { key: 'l29-mid', src: 'art/l29/mid.webp', scale: 0.5, factor: 0.84 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0.15,
      cloudTint: 0x6a5a9a,
      night: true,
      weather: 'fireworks',
      grass: 0xb48e5e,
      grassDark: 0x8a6a42,
      dirt: 0xd2aa78,
      dirtDark: 0x9a7a50,
      haze: 0x4c2c6c,
      tufts: 'floor',
    },
  },
  {
    art: 31,
    name: 'Rainforest Zip-line',
    tagline: 'Grab the zip-line and fly over the canopy',
    icon: '\u{1F333}',
    obstacles: { vines: 3, log: 2, rock: 2, stump: 2 },
    hills: { height: 36, length: 1200 },
    dogChaser: 'monkey',
    catChaser: 'parrot',
    gawk: ['parrot', 'hawk'],
    ride: { kind: 'zip', everyM: [210, 280] },
    theme: {
      skyTop: 0x6aa89e,
      skyBottom: 0xd6eed2,
      layers: [
        { key: 'l31-far', src: 'art/l31/far.webp', scale: 0.5, factor: 0.28 },
        { key: 'l31-mid', src: 'art/l31/mid.webp', scale: 0.5, factor: 0.84 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0.55,
      cloudTint: 0xe8f4ea,
      grass: 0x4e8a3a,
      grassDark: 0x386a2a,
      dirt: 0x7a5a3a,
      dirtDark: 0x5a4028,
      haze: 0xc8e8d0,
      tufts: 'grass',
    },
  },
  {
    art: 32,
    name: 'Pumpkin Patch Night',
    tagline: 'Jack-o\u2019-lanterns light the way',
    icon: '\u{1F383}',
    obstacles: { pumpkin: 3, 'jack-o': 3, haybale: 2, scarecrow: 2, 'fence-rail': 1 },
    hills: { height: 30, length: 1300 },
    dogChaser: 'fox',
    catChaser: 'mouse',
    gawk: ['owl', 'crow'],
    dark: true,
    ride: { kind: 'wagon', everyM: [250, 320] },
    theme: {
      skyTop: 0x161634,
      skyBottom: 0x5a3858,
      sun: { x: 800, y: 120, r: 40, color: 0xffd9a0, glow: 0xff9a4a },
      layers: [
        { key: 'l32-far', src: 'art/l32/far.webp', scale: 0.5, factor: 0.28 },
        { key: 'l32-mid', src: 'art/l32/mid.webp', scale: 0.5, factor: 0.88 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0.25,
      cloudTint: 0x6a5a7a,
      night: true,
      weather: 'leaves',
      speckle: 0xd9692a,
      grass: 0x58683a,
      grassDark: 0x404e2a,
      dirt: 0x6a4a30,
      dirtDark: 0x4a3220,
      haze: 0x5a3858,
      tufts: 'grass',
    },
  },
  {
    art: 35,
    name: 'Print Shop',
    tagline: 'Goodwookie HQ: watch out for the big press',
    icon: '\u{1F455}',
    obstacles: { press: 3, 'paper-roll': 3, 'shirt-cart': 2, crate: 2, banner: 1 },
    hills: { height: 0, length: 1 },
    dogChaser: 'cat',
    catChaser: 'mouse',
    gawk: ['person', 'balloon'],
    boost: { strips: true, everyM: [150, 210] },
    arrive: 'Welcome to the Print Shop! Run under the big press for a fresh shirt',
    theme: {
      skyTop: 0x58687a,
      skyBottom: 0x98a6b2,
      layers: [
        { key: 'l35-far', src: 'art/l35/far.webp', scale: 0.5, factor: 0.24 },
        { key: 'l35-mid', src: 'art/l35/mid.webp', scale: 0.5, factor: 0.8 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0,
      grass: 0x8c8e90,
      grassDark: 0x6a6c70,
      dirt: 0xe8c547,
      dirtDark: 0x5a5c60,
      haze: 0xb8c4cc,
      tufts: 'floor',
    },
  },
  // ---------- The last five new levels (3 December): runs into the screen, and whole-level swims and flights ----------
  {
    art: 25,
    name: 'Ski Slope',
    tagline: 'Down the mountain, faster and faster',
    icon: '\u{26F7}\u{FE0F}',
    obstacles: { snowman: 2, rock: 2, sled: 2 },
    hills: { height: 0, length: 1 },
    dogChaser: 'rabbit',
    catChaser: 'mouse',
    gawk: ['bird'],
    horizon: { firstM: 60, lengthM: 600, gapM: [300, 340], obstacles: ['snowman', 'rock', 'sled'], scenery: 'snow', extras: ['weave'] },
    theme: {
      skyTop: 0x4a8ad8,
      skyBottom: 0xdcecfa,
      sun: { x: 820, y: 100, r: 40, color: 0xfff6d0, glow: 0xffefb0 },
      layers: [
        { key: 'l25-far', src: 'art/l25/far.webp', scale: 0.5, factor: 0.24 },
        { key: 'l25-mid', src: 'art/l25/mid.webp', scale: 0.5, factor: 0.84 },
      ],
      raysAlpha: 0.4,
      cloudsAlpha: 0.7,
      weather: 'snow',
      grass: 0xeef5fc,
      grassDark: 0xc6d8ec,
      dirt: 0xf6faff,
      dirtDark: 0xb4c8e0,
      haze: 0xdcecfa,
      tufts: 'snow',
    },
  },
  {
    art: 27,
    name: 'Coral Reef',
    tagline: 'Under the sea the whole way: swim up, sink down',
    icon: '\u{1F420}',
    obstacles: { rock: 1 },
    hills: { height: 0, length: 1 },
    dogChaser: 'crab',
    catChaser: 'crab',
    gawk: ['gull'],
    gravity: 0.45,
    underwater: true,
    arrive: 'Dive in! Hold to swim up, let go to sink',
    rocket: { firstM: 0, everyM: [30, 50], lengthM: 4000, rock: 'jelly', rocks: ['jelly', 'puffer'], whole: true },
    theme: {
      skyTop: 0x0a3a6a,
      skyBottom: 0x2a9ac0,
      layers: [
        { key: 'l27-far', src: 'art/l27/far.webp', scale: 0.5, factor: 0.24 },
        { key: 'l27-mid', src: 'art/l27/mid.webp', scale: 0.5, factor: 0.8 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0,
      grass: 0xe8d4a0,
      grassDark: 0xc8b078,
      dirt: 0xf0dcb0,
      dirtDark: 0xc0a470,
      haze: 0x3a9ac0,
      tufts: 'sand',
    },
  },
  {
    art: 30,
    name: 'Mine Cart Caverns',
    tagline: 'Ride the mine cart through the dark',
    icon: '\u{26CF}\u{FE0F}',
    obstacles: { rock: 3, crate: 2, barrel: 2 },
    hills: { height: 0, length: 1 },
    dogChaser: 'mouse',
    catChaser: 'mouse',
    gawk: ['bird'],
    horizon: { firstM: 60, lengthM: 700, gapM: [300, 340], obstacles: ['rock', 'crate', 'barrel'], scenery: 'mine', dark: true, extras: ['arch'] },
    theme: {
      skyTop: 0x6a8ac0,
      skyBottom: 0xe8c8a0,
      sun: { x: 140, y: 110, r: 34, color: 0xffd88a, glow: 0xffc860 },
      layers: [
        { key: 'l30-far', src: 'art/l30/far.webp', scale: 0.5, factor: 0.24 },
        { key: 'l30-mid', src: 'art/l30/mid.webp', scale: 0.5, factor: 0.84 },
      ],
      raysAlpha: 0.3,
      cloudsAlpha: 0.5,
      grass: 0x8a7a6a,
      grassDark: 0x6a5a4c,
      dirt: 0x9a8670,
      dirtDark: 0x6a5a4a,
      haze: 0xe0c8a8,
      tufts: 'sand',
    },
  },
  {
    art: 33,
    name: 'Asteroid Belt',
    tagline: 'Fly the whole way: dodge the rocks, grab the fuel',
    icon: '☄\u{FE0F}',
    obstacles: { 'ice-rock': 3, 'mars-crater': 2 },
    hills: { height: 24, length: 1400 },
    dogChaser: 'moonbug',
    catChaser: 'moonbug',
    gawk: ['ufo'],
    gravity: 0.5,
    ball: 'moon-ball',
    arrive: 'Asteroid Belt! Hold to fly, and grab fuel cells to keep going',
    rocket: { firstM: 0, everyM: [30, 50], lengthM: 200, rock: 'asteroid', rocks: ['asteroid', 'asteroid', 'ice-rock'], whole: true },
    theme: {
      skyTop: 0x080a1e,
      skyBottom: 0x2a1e4a,
      layers: [
        { key: 'l33-far', src: 'art/l33/far.webp', scale: 0.5, factor: 0.2 },
        { key: 'l33-mid', src: 'art/l33/mid.webp', scale: 0.5, factor: 0.7 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0,
      night: true,
      grass: 0x8a7e72,
      grassDark: 0x5e544a,
      dirt: 0x9a8e82,
      dirtDark: 0x6a5e54,
      haze: 0x2a1e4a,
      tufts: 'moon',
    },
  },
  {
    art: 34,
    name: 'Comet Run',
    tagline: 'Three lanes across a comet’s icy back',
    icon: '\u{1F320}',
    obstacles: { 'ice-rock': 3, 'ice-crater': 2 },
    hills: { height: 0, length: 1 },
    dogChaser: 'moonbug',
    catChaser: 'moonbug',
    gawk: ['ufo'],
    gravity: 0.6,
    ball: 'moon-ball',
    arrive: 'Comet Run! Jumps float up here',
    horizon: { firstM: 60, lengthM: 840, gapM: [300, 340], obstacles: ['ice-rock', 'ice-crater'], scenery: 'comet', extras: ['roll'] },
    theme: {
      skyTop: 0x060818,
      skyBottom: 0x1a2a5a,
      layers: [
        { key: 'l34-far', src: 'art/l34/far.webp', scale: 0.5, factor: 0.2 },
        { key: 'l34-mid', src: 'art/l34/mid.webp', scale: 0.5, factor: 0.76 },
      ],
      raysAlpha: 0,
      cloudsAlpha: 0,
      night: true,
      grass: 0xc8dcf4,
      grassDark: 0x8aa4d6,
      dirt: 0xdcecfc,
      dirtDark: 0x8aa0d0,
      haze: 0x1a2a5a,
      tufts: 'moon',
    },
  },
];

/**
 * The worlds (3 December, Don): the trail is split into worlds of 5 levels.
 * Each world ends with its boss, who steals the ball at the end of the
 * world's last level, and beating the boss opens the world's bonus game as a
 * reward. `levels` are art numbers in play order; a level not built yet is
 * simply left out of the trail until its spec is added to SPECS (so a world
 * can be short for a while). Inside a world, and across the joins, the same
 * way of playing never comes twice in a row.
 */
export interface WorldDef {
  id: string;
  name: string;
  icon: string;
  /** Art numbers, in play order */
  levels: number[];
  /** The boss at the end (BossDef.id). Left out: no boss yet, and the bonus game follows the last level. */
  boss?: string;
  /** The bonus game that rewards beating the boss */
  bonus: BonusKind;
}

/**
 * The bonus games. Backyard Toss, Beach Disc Toss and Space Fetch are
 * BonusScene (the same yard game on a lawn, a beach and the Moon); Treat
 * Rain, Firefly Catch, Snow Dig and Flirt Pole (Feather Wand for cats) are
 * side-on, in MiniScene. A world whose game isn't in BONUS_BUILT plays
 * Backyard Toss in its place (see bonusGame).
 */
export type BonusKind = 'toss' | 'frisbee' | 'rain' | 'firefly' | 'snowdig' | 'flirt' | 'spacefetch';
export const BONUS_BUILT: BonusKind[] = ['toss', 'frisbee', 'rain', 'firefly', 'snowdig', 'flirt', 'spacefetch'];
export const BONUS_NAMES: Record<BonusKind, string> = {
  toss: 'Backyard Toss',
  frisbee: 'Beach Disc Toss', // never "Frisbee" on screen: it's a Wham-O trademark
  rain: 'Treat Rain',
  firefly: 'Firefly Catch',
  snowdig: 'Snow Dig',
  flirt: 'Flirt Pole',
  spacefetch: 'Space Fetch',
};

export const WORLDS: WorldDef[] = [
  { id: 'hometown', name: 'Hometown', icon: '\u{1F3E1}', levels: [1, 24, 13, 2, 4], boss: 'bandit', bonus: 'toss' },
  { id: 'seaside', name: 'Seaside', icon: '\u{1F30A}', levels: [3, 15, 12, 27, 5], boss: 'otter', bonus: 'frisbee' },
  { id: 'wild', name: 'Wild Trails', icon: '\u{1F33F}', levels: [8, 11, 31, 16, 10], boss: 'honk', bonus: 'rain' },
  { id: 'farm', name: 'Farm and Mountains', icon: '\u{1F33B}', levels: [14, 9, 7, 32, 17], boss: 'billy', bonus: 'firefly' },
  { id: 'winter', name: 'Winter Nights', icon: '\u{2744}\u{FE0F}', levels: [20, 6, 25, 26, 18], boss: 'owl', bonus: 'snowdig' },
  { id: 'city', name: 'Big City', icon: '\u{1F3D9}\u{FE0F}', levels: [35, 30, 28, 29, 21], boss: 'vroom', bonus: 'flirt' },
  { id: 'space', name: 'Outer Space', icon: '\u{1F680}', levels: [22, 19, 23, 34, 33], boss: 'saucer', bonus: 'spacefetch' },
];

/** The play order, by art number: the worlds' levels that are built, one after another. */
const ORDER = WORLDS.flatMap((w) => w.levels).filter((art) => SPECS.some((s) => s.art === art));

/**
 * The order before the worlds (round 2 and 3, up to 1.1.0). Saves from then
 * have no order of their own; their level numbers are read with this one.
 */
const ORDER_V2 = [1, 2, 3, 13, 4, 15, 5, 8, 6, 11, 14, 9, 7, 17, 16, 10, 18, 12, 19, 20, 21, 22, 23];

/** How long a level is, and how fast it runs, from its place (1 = first) in the order. */
function pace(n: number): Pick<LevelDef, 'goalMeters' | 'speed'> {
  const goal = n <= 3 ? [600, 750, 900][n - 1] : Math.round((900 + (n - 3) * 42) / 25) * 25;
  return {
    goalMeters: goal,
    speed: {
      start: Math.round(300 + (n - 1) * 5),
      max: Math.round(750 + (n - 1) * 7.5),
      gainPerSecond: Math.round((6 + (n - 1) * 0.18) * (EASY_START.speedGain[n - 1] ?? 1) * 10) / 10,
    },
  };
}

export const LEVELS: LevelDef[] = ORDER.map((art, i) => {
  const spec = SPECS.find((s) => s.art === art);
  if (!spec) throw new Error(`No level with art ${art}`);
  const world = WORLDS.find((w) => w.levels.includes(art))!.id;
  return { ...spec, id: i + 1, world, ...pace(i + 1) };
});

/** The worlds with at least one level built, with their levels' ids. */
export const WORLD_LIST = WORLDS.map((w) => ({ ...w, ids: LEVELS.filter((l) => l.world === w.id).map((l) => l.id) })).filter((w) => w.ids.length);

export function worldOf(levelId: number): (typeof WORLD_LIST)[number] | undefined {
  return WORLD_LIST.find((w) => w.ids.includes(levelId));
}

/** The world that ends with this level (its boss and bonus game come next), if it's a world's last level. */
export function worldEndingAt(levelId: number): (typeof WORLD_LIST)[number] | undefined {
  return WORLD_LIST.find((w) => w.ids[w.ids.length - 1] === levelId);
}

/** The level each world ends with: its bonus game sits there on the trail map (after the boss). */
export const BONUS_AFTER = WORLD_LIST.map((w) => w.ids[w.ids.length - 1]);

/** The bonus game played after the world that ends with this level (Backyard Toss until the world's own game is built). */
export function bonusGame(after: number): BonusKind {
  const k = worldEndingAt(after)?.bonus ?? 'toss';
  return BONUS_BUILT.includes(k) ? k : 'toss';
}

// A boss follows the last level of its world (bosses.ts leaves `after` for this to fill in).
// A boss whose world isn't on the trail yet gets 0 and stays off the map.
for (const b of BOSSES) {
  const w = WORLD_LIST.find((x) => x.boss === b.id);
  b.after = w ? w.ids[w.ids.length - 1] : 0;
  if (w) b.world = w.name;
}

/**
 * Whether the bonus game after a world is open: once its boss is beaten (it's
 * the reward), or once the world's last level is won when the world has no boss yet.
 */
export function bonusOpen(p: Progress, after: number): boolean {
  const w = worldEndingAt(after);
  const boss = w?.boss ? BOSSES.find((b) => b.id === w.boss && b.after === after) : undefined;
  return boss ? p.bosses.includes(boss.id) : p.done.includes(after);
}

/** How a level plays, for the map's labels. */
export function playStyle(l: LevelDef): PlayStyle {
  if (l.rocket) return 'rocket';
  if (l.gravity) return 'space';
  if (l.horizon) return 'horizon';
  if (l.swim && !l.climb && !l.dig && l.art !== 11) return 'swim';
  if (l.dark) return 'dark';
  if (l.climb) return 'climb';
  if (l.dig) return 'dig';
  if (l.swim) return 'swim';
  return 'run';
}

export function levelById(id: number): LevelDef {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}

/** Flat ground for the first stretch and the last stretch (where the ball waits). */
const FLAT_START_PX = 700;
const FLAT_END_PX = 1300;

/**
 * Height of the ground (screen y of its top) at a point along the trail.
 * `worldX` is measured from the start of the level.
 */
export function groundYAt(level: LevelDef, worldX: number): number {
  const { height, length } = level.hills;
  if (height <= 0) return GROUND_Y;
  const endPx = level.goalMeters * 40;
  // Ease the hills in after the start and out before the finish
  const inRamp = clamp01((worldX - FLAT_START_PX) / 900);
  const outRamp = clamp01((endPx - FLAT_END_PX - worldX) / 900);
  const ramp = smooth(inRamp) * smooth(outRamp);
  const k = (Math.PI * 2) / length;
  // Two waves of different length so the hills don't repeat exactly
  const wave = 0.65 * (1 - Math.cos(worldX * k)) / 2 + 0.35 * (1 - Math.cos(worldX * k * 0.43 + 1.3)) / 2;
  return GROUND_Y - height * wave * ramp;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

// ---------- Progress: which levels are open, and the best score on each ----------

const PROGRESS_KEY = 'fetch-dash-progress';
const OLD_BEST_KEY = 'fetch-dash-best';
/**
 * Saved progress counts levels by their place on the trail. Version 1 used the
 * first order (1 to 12, the same as the art numbers), version 2 ORDER_V2, and
 * version 3 saves the order it was counted in (`order`, art numbers), so a
 * save is moved over whenever levels are added or reordered.
 */
const PROGRESS_V = 3;

export interface Progress {
  v?: number;
  unlocked: number; // highest level the player can pick
  current: number; // the level to start on
  best: Record<number, number>;
  done: number[]; // levels finished at least once
  stars: Record<number, number>; // most stars earned on each level (0-3)
  bonusTreats: number; // the treat jar: every treat caught, on the trail and in bonus rounds
  /** The F-E-T-C-H letters found on each level (they stay found between runs). */
  letters: Record<number, string>;
  /** The bosses beaten (see bosses.ts) */
  bosses: string[];
  /** Bosses ready to chase: the level before was won since the last lost chase (see bossReady in bosses.ts) */
  bossTry?: string[];
  /** Daily Trail (daily.ts): the last day it was finished, the days in a row, and the longest run of days */
  daily?: { last: string; streak: number; best: number };
  /** Mini-challenges done on each level, a bit for each (see challenges.ts) */
  challenges?: Record<number, number>;
  /** The order the level numbers above count in (art numbers); see PROGRESS_V */
  order?: number[];
  /** Secrets found (each pays its one-time prize once): 'super-bounce' */
  found?: string[];
  /** The Boss Tower (tower.ts): its checkpoint, wins, best time, stars and letters */
  tower?: TowerSave;
  /** Which lap of the game (Start over after the tower begins the next one); left out = 1 */
  lap?: number;
  /** The most stars on each level in earlier laps (the map's stars start fresh on each lap) */
  pastStars?: Record<number, number>;
  /** Zoomies Run, the endless run (endless.ts): the longest run in meters, the day it was run, and runs so far */
  endless?: { best: number; bestDate?: string; runs: number };
}

/** The letters hidden on every level. Find all five for a treat chest. */
export const LETTERS = 'FETCH';
/** Treats put in the jar for finding all five letters on a level. */
export const LETTER_CHEST = 100;

/**
 * Replaying a level whose five letters were all found already: grab all five
 * again in one run for a small chest, once per level per day (Dec 8: the big
 * chest above stays one time only, so it can't be farmed).
 */
export const LETTER_REPLAY_CHEST = 20;
const REPLAY_KEY = 'fetch-dash-letter-replay';
const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function replayDays(): Record<string, string> {
  try {
    const raw = JSON.parse(localStorage.getItem(REPLAY_KEY) ?? 'null');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}
/** Whether the replay chest can still be won on this level today. */
export function replayChestOpen(id: number): boolean {
  return replayDays()[id] !== today();
}
/** The replay chest was won on this level today. */
export function takeReplayChest(id: number): void {
  try {
    localStorage.setItem(REPLAY_KEY, JSON.stringify({ ...replayDays(), [id]: today() }));
  } catch {
    /* ignore */
  }
}

/** Whether all five letters have been found on a level. */
export function allLetters(p: Progress, id: number): boolean {
  const got = p.letters[id] ?? '';
  return [...LETTERS].every((c) => got.includes(c));
}

/** The order a save's level numbers count in. */
function savedOrder(raw: { v?: number; order?: unknown }): number[] {
  if (Array.isArray(raw.order) && raw.order.every((a) => typeof a === 'number')) return raw.order as number[];
  if (raw.v === 2) return ORDER_V2;
  return Array.from({ length: 12 }, (_, i) => i + 1);
}

const sameOrder = (a: number[]) => a.length === ORDER.length && a.every((x, i) => x === ORDER[i]);

export function loadProgress(): Progress {
  const fresh: Progress = { v: PROGRESS_V, unlocked: 1, current: 1, best: {}, done: [], stars: {}, bonusTreats: 0, letters: {}, bosses: [], order: [...ORDER] };
  try {
    const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? 'null');
    if (raw && typeof raw.unlocked === 'number') {
      const p: Progress = {
        v: PROGRESS_V,
        unlocked: Math.min(LEVELS.length, Math.max(1, raw.unlocked)),
        current: Math.min(LEVELS.length, Math.max(1, raw.current ?? 1)),
        best: raw.best ?? {},
        done: Array.isArray(raw.done) ? raw.done : [],
        stars: raw.stars ?? {},
        bonusTreats: Math.max(0, Math.floor(Number(raw.bonusTreats) || 0)),
        letters: raw.letters && typeof raw.letters === 'object' ? raw.letters : {},
        bosses: Array.isArray(raw.bosses) ? raw.bosses.filter((b: unknown) => typeof b === 'string') : [],
        bossTry: Array.isArray(raw.bossTry) ? raw.bossTry.filter((b: unknown) => typeof b === 'string') : undefined,
        daily: raw.daily && typeof raw.daily.last === 'string' ? { last: raw.daily.last, streak: Number(raw.daily.streak) || 0, best: Number(raw.daily.best) || 0 } : undefined,
        challenges: raw.challenges && typeof raw.challenges === 'object' ? raw.challenges : undefined,
        found: Array.isArray(raw.found) ? raw.found.filter((f: unknown) => typeof f === 'string') : undefined,
        tower: raw.tower && typeof raw.tower === 'object' && typeof raw.tower.floor === 'number' ? raw.tower : undefined,
        lap: Number(raw.lap) > 1 ? Math.floor(Number(raw.lap)) : undefined,
        pastStars: raw.pastStars && typeof raw.pastStars === 'object' ? raw.pastStars : undefined,
        endless: raw.endless && typeof raw.endless === 'object' ? { best: Math.max(0, Math.floor(Number(raw.endless.best) || 0)), bestDate: typeof raw.endless.bestDate === 'string' ? raw.endless.bestDate : undefined, runs: Math.max(0, Math.floor(Number(raw.endless.runs) || 0)) } : undefined,
      };
      p.order = [...ORDER];
      const was = savedOrder(raw);
      if (!sameOrder(was)) {
        // Saved in another order: move each level's results to its new place
        // (by its art number), and open every level up to the farthest one
        // finished or opened (plus the next). Levels added since then that come
        // earlier are open too, to play any time.
        const moved = (oldId: number): number | undefined => LEVELS.find((l) => l.art === was[oldId - 1])?.id;
        const remap = <T>(r: Record<number, T>): Record<number, T> =>
          Object.fromEntries(Object.entries(r).flatMap(([k, v]) => { const id = moved(Number(k)); return id ? [[id, v]] : []; }));
        p.best = remap(p.best);
        p.stars = remap(p.stars);
        p.letters = remap(p.letters);
        if (p.challenges) p.challenges = remap(p.challenges);
        if (p.pastStars) p.pastStars = remap(p.pastStars);
        p.done = p.done.map(moved).filter((d): d is number => !!d);
        p.current = moved(p.current) ?? 1;
        const opened = moved(p.unlocked) ?? 1;
        p.unlocked = Math.min(LEVELS.length, Math.max(1, opened, p.current, ...p.done.map((d) => d + 1)));
        // the bosses moved with their worlds: one is ready to chase when its world's last level is done
        p.bossTry = BOSSES.filter((b) => b.after && p.done.includes(b.after) && !p.bosses.includes(b.id)).map((b) => b.id);
      }
      // From before a lost chase sent players back a level: every boss whose level is done is ready to chase
      p.bossTry ??= BOSSES.filter((b) => b.after && p.done.includes(b.after) && !p.bosses.includes(b.id)).map((b) => b.id);
      return p;
    }
    // Carry over the best score from before there were levels
    const old = Number(localStorage.getItem(OLD_BEST_KEY)) || 0;
    if (old) fresh.best[1] = old;
  } catch {
    // Storage blocked: start fresh, nothing remembered
  }
  return fresh;
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
  } catch {
    // Not remembered; fine
  }
}

/** Share of a level's treats needed for the treat star. */
export const TREAT_STAR_SHARE = 0.7;
