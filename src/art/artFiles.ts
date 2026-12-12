import Phaser from 'phaser';

/**
 * Painted pictures that replace code-painted textures, one file per texture
 * key: props (treats and the things on the trail) in public/art/props/ and
 * critters (and the dens) in public/art/critters/. Each is painted at twice
 * the size the code paints that key (a 24x14 bone is 48x28), centered, with
 * things that stand on the ground sitting on the bottom edge.
 *
 * A key listed here is loaded from its file, and the code-painted version is
 * made only if the file fails to load. A key not listed is painted in code.
 */
/** Pictures every level can show (the power-ups, letters, dig spots and warning signs), so they always load. */
export const ALWAYS_ART = [
  'power-bone', 'pw-zoomies', 'pw-magnet', 'pw-shield', 'pw-double', 'shield-bubble',
  'letter-F', 'letter-E', 'letter-T', 'letter-C', 'letter-H', 'sniff-spot', 'warn-jump', 'warn-duck',
  'glowworm', 'crystal-0', 'crystal-1', 'crystal-2', 'mole-hole', 'deep-hole',
];
const PROPS = [
  'arch', 'arch-leg', 'autumnbranch', 'awning', 'ball', 'banner', 'barrel', 'blossombranch',
  'bone', 'branch', 'cactus', 'canopy', 'canopy-autumn', 'canopy-blossom', 'canopy-jungle',
  'clothesline', 'crate', 'creek', 'driftwood', 'fence', 'fence-rail', 'fish', 'haybale', 'hydrant', 'lantern',
  'log', 'pier-pole', 'pond', 'puddle', 'pumpkin', 'rock', 'sandcastle', 'sign', 'sled',
  'snowbranch', 'snowcanopy', 'snowman', 'stump', 'trashcan', 'trough', 'trunk', 'tumbleweed',
  'tree-park', 'tree-snow', 'tree-autumn', 'tree-blossom', 'tree-jungle',
  'umbrella', 'umbrella-pole', 'vines', 'wood-post',
  // round 2 (Elon, 26 November): water, horizon scenery, Night Woods, Moon Run
  'water', 'water-cap', 'lily', 'footbridge',
  'hz-bush', 'hz-flowers', 'hz-tree', 'hz-sunflower', 'hz-post', 'firefly',
  'moon-rock', 'crater', 'moon-flag', 'space-arch', 'space-pole', 'moon-ball', 'helmet',
  // playtest fixes (Elon, 26 November): the lake's far side, the dock, floating things, splashes
  'water-far', 'water-far-cap', 'water-cap-blend', 'footbridge-post', 'footbridge-gap', 'post-ripple',
  'log-float', 'crate-float', 'ripple-ring', 'splash-burst', 'bubbles',
  // round 3b (30 November): Mars and Ring Planet rocks (the Moon's, recolored) and the rocket pack (OpenAI)
  'mars-rock', 'mars-crater', 'ice-rock', 'ice-crater', 'rocket-pack',
  // the worlds update (Elon, batch 3, 3 December): the new levels' obstacles and props, the rides, the runs' things
  'agility-bar', 'tyre', 'weave', 'agility-tunnel', 'tunnel-hoop', 'judge-card', 'jelly', 'puffer',
  'jack-o', 'lantern-glow', 'scarecrow', 'ice-hole', 'ice-fish', 'press', 'press-leg', 'paper-roll',
  'shirt-cart', 'print-shirt', 'chimney', 'ac-unit', 'roof-gap', 'popcorn', 'asteroid', 'fuel-cell',
  'ride-bus', 'ride-boat', 'ride-zip', 'ride-wagon', 'ride-sled', 'ride-lift', 'ride-coaster',
  'springboard', 'springboard-gold', 'speed-strip', 'hz-lamp', 'hz-shop', 'cone', 'mailbox', 'hz-pond', 'hz-duck', 'hz-duckling',
  'hz-flag', 'mine-beam', 'mine-post', 'crystal', 'hz-cart', 'hz-ramp', 'hz-gap', 'hz-arch',
  // (batch 5) power-ups, the FETCH letters, dig spots, warning signs, the tunnels' glow-worms, crystals and holes
  ...ALWAYS_ART,
];
/** Props painted as a strip of frames (2x frame size), loaded as spritesheets. */
const STRIPS: Record<string, { frameWidth: number; frameHeight: number }> = {
  'splash-burst': { frameWidth: 128, frameHeight: 96 },
  bubbles: { frameWidth: 64, frameHeight: 96 },
};
/** Two-frame critters: -0 is wings up (or the arm up), -1 is down. */
const FLAPPERS = ['balloon', 'bird', 'butterfly', 'cardinal', 'crow', 'duck', 'gull', 'hawk', 'owl', 'parrot', 'person', 'pigeon', 'ufo'];
const CRITTERS = [
  ...FLAPPERS.flatMap((k) => [`${k}-0`, `${k}-1`]),
  'chicken', 'chipmunk', 'crab', 'fox', 'frog', 'gopher', 'lizard', 'monkey', 'mouse', 'rabbit',
  'squirrel', 'streetcat', 'streetdog', 'moonbug',
  ...['dirt', 'sand', 'snow'].flatMap((e) => [`den-${e}`, `den-${e}-lip`]),
  'tufts-den',
];
/**
 * Backyard Toss pictures in public/art/bonus/ (the keys are listed at the top
 * of src/scenes/BonusScene.ts): Elon's painted set, v1.
 */
const BONUS_ART = [
  'toss-sky', 'toss-lawn', 'toss-hedge', 'toss-ring',
  'toss-pile', 'toss-pile-cat', 'toss-yarn', 'toss-sprinkler', 'toss-drop', 'toss-shadow',
  // the six new bonus games (Elon, batch 4, 3 December)
  'beach-sky', 'beach-lawn', 'beach-hedge', 'frisbee', 'moon-sky', 'moon-lawn', 'moon-hedge',
  'mini-rain-bg', 'broccoli', 'sponge', 'mini-firefly-bg', 'mini-glow', 'mini-snow-bg', 'snow-mound',
  'toy-duck', 'toy-ring', 'toy-rope', 'mini-flirt-bg', 'lure-pom', 'lure-feather', 'mini-star',
  // the secret sky run (Elon, batch 6, 3 December)
  'sky-bg', 'sky-cloud', 'sky-puff', 'sky-star',
];
/** Boss chases (bosses.ts), in public/art/boss/: the first four painted with OpenAI (29 November), the rest by Elon (3 December). */
const BOSS_ART = [
  'bandit-ride', 'bandit-throw', 'bandit-dizzy', 'bandit-run', 'boss-lid', 'boss-lid-fly', 'boss-peel',
  'honk-ride', 'honk-throw', 'honk-dizzy', 'honk-run', 'boss-melon', 'boss-duckie', 'boss-bread',
  'billy-ride', 'billy-throw', 'billy-dizzy', 'billy-run', 'boss-can', 'boss-hay', 'boss-boot',
  'vroom-ride', 'vroom-throw', 'vroom-dizzy', 'vroom-run', 'boss-fluff', 'boss-sock', 'boss-slipper',
  // the worlds update (Elon, batch 1, 3 December): the three new bosses and Vroom-9000 from behind
  'otter-ride', 'otter-throw', 'otter-dizzy', 'otter-run', 'boss-driftwood', 'boss-pail', 'boss-fish',
  'owl-ride', 'owl-throw', 'owl-dizzy', 'owl-run', 'owl-eyes', 'boss-pinecone', 'boss-acorns', 'boss-twig',
  'saucer-ride', 'saucer-throw', 'saucer-dizzy', 'saucer-run', 'boss-meteor', 'boss-junk', 'boss-zap',
  'vroom-ride-back', 'vroom-throw-back', 'vroom-dizzy-back',
  // extra frames for the boss animation (OpenAI, 5 December): a second ride frame, wind-up, ouch and beaten
  ...['bandit', 'honk', 'billy', 'vroom', 'otter', 'owl', 'saucer'].flatMap((b) => ['ride2', 'windup', 'ouch', 'beaten'].map((p) => `${b}-${p}`)),
  // (and Vroom-9000's from behind, for its chase into the screen)
  'vroom-ride2-back', 'vroom-windup-back', 'vroom-ouch-back', 'vroom-beaten-back',
];
/**
 * Runs into the screen with depth (src/art/horizon3d.ts), in public/art/horizon/
 * (see docs/horizon-3d.md): Elon's batch 2, 3 December. The land and trail
 * tiles are the one exception to the 2x rule: 512x512 files, tiled texel for
 * texel (horizon3d.ts TILE), so they're marked 1x.
 */
const LOOKS = ['meadow', 'sunflowers', 'canyon', 'street', 'burrow', 'snow', 'mine', 'comet'];
const TILES = [
  ...LOOKS.flatMap((l) => [`hz-ground-${l}`, `hz-road-${l}`]),
  'hz-ground-forest', 'hz-ground-marsh', 'hz-road-boards',
];
const HORIZON_ART: string[] = [...TILES, ...[...LOOKS.filter((l) => l !== 'burrow'), 'woods'].map((l) => `hz-near-${l}`)];
/**
 * Each level's own pieces (art-still-in-code list, 7 Dec 2026), in
 * public/art/props/ like the other props; a key not listed stays painted in
 * code:
 *
 *   near-<level art>           the close-up verge piece, 110 x 200 (220 x 400 file)
 *   ledge-<style>-l / -m0.. / -r   a climbing ledge's ends and middles, 40 game px
 *                              tall, the top you stand on 4 px down (ledges.ts)
 *   ledge-pillar-<style>       the pillar under a ledge, 44 x 300, tiling top to bottom
 *   ground-<level art>         the trail strip, 1024 x 216 (2048 x 432), repeating
 *                              left to right, ground line 36 px down
 *
 * (<style> is rock, sandstone or brick.) Batch 7 (Elon, 7 Dec 2026): the ledges
 * and 26 verge pieces. Ground strips (Elon, 8 Dec 2026): all 35 levels.
 */
const LEVEL_ART: string[] = [
  'ledge-rock-l', 'ledge-rock-m0', 'ledge-rock-m1', 'ledge-rock-m2', 'ledge-rock-r', 'ledge-pillar-rock',
  'ledge-sandstone-l', 'ledge-sandstone-m0', 'ledge-sandstone-m1', 'ledge-sandstone-m2', 'ledge-sandstone-r', 'ledge-pillar-sandstone',
  'ledge-brick-l', 'ledge-brick-m0', 'ledge-brick-r', 'ledge-pillar-brick',
  ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 20, 21, 24, 25, 26, 28, 29, 30, 31, 35].map((n) => `near-${n}`),
  ...Array.from({ length: 35 }, (_, i) => `ground-${i + 1}`),
];
/** A climbing style's pieces and pillar (the ones in the art list). */
export const ledgeArtKeys = (style: string): string[] =>
  ['l', 'm0', 'm1', 'm2', 'r', 'pillar'].map((p) => (p === 'pillar' ? `ledge-pillar-${style}` : `ledge-${style}-${p}`)).filter((k) => LEVEL_ART.includes(k));
/**
 * The Boss Tower's painted pictures, in public/art/tower/ (tower.ts TOWER_ART
 * names them all, sizes in src/art/towerArt.ts and docs/painting-list.md).
 * All 21 painted by Elon (11 Dec 2026).
 */
const TOWER_FILES: string[] = [
  ...[1, 2, 3, 4, 5, 6, 7].flatMap((n) => [`tower-ramp-${n}`, `tower-balcony-${n}`]),
  'tower-spring', 'tower-flag-0', 'tower-flag-1', 'tower-pedestal', 'tower-ball', 'tower-top', 'tower-wall',
];
const FILES = new Map<string, string>([
  ...TOWER_FILES.map((k): [string, string] => [k, 'tower']),
  ...LEVEL_ART.map((k): [string, string] => [k, 'props']),
  ...PROPS.map((k): [string, string] => [k, 'props']),
  ...HORIZON_ART.map((k): [string, string] => [k, 'horizon']),
  ...CRITTERS.map((k): [string, string] => [k, 'critters']),
  ...BONUS_ART.map((k): [string, string] => [k, 'bonus']),
  ...BOSS_ART.map((k): [string, string] => [k, 'boss']),
]);

/** Picture pixels per game pixel in a painted file. */
const FILE_RES = 2;

const failed = new Set<string>();
/**
 * The keys queued for loading so far. A listed key that was never queued is
 * painted in code, so a picture some code path forgot to queue still shows
 * (as its stand-in) instead of going missing.
 */
const queued = new Set<string>();
const onError = (file: Phaser.Loader.File): void => {
  if (FILES.has(file.key)) failed.add(file.key);
};

/** True when a key's picture comes from its file, so the code shouldn't paint it. */
export function artFromFile(key: string): boolean {
  return FILES.has(key) && !failed.has(key) && queued.has(key);
}

/** Queues the files for these keys (the ones not loaded yet). Call from preload. */
export function queueArt(scene: Phaser.Scene, keys: Iterable<string>): void {
  scene.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
  scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
  for (const key of new Set(keys)) {
    if (!FILES.has(key) || failed.has(key)) continue;
    if (scene.textures.exists(key)) {
      // (loaded already, or painted in code by an earlier level that didn't need it:
      // that stand-in makes way for the file, as this scene hasn't drawn anything yet)
      if (queued.has(key) || scene.textures.get(key).getSourceImage() instanceof HTMLImageElement) continue;
      if (scene.sys.settings.status >= Phaser.Scenes.CREATING) continue;
      // (and the animations made from it, so they're made again from the file)
      for (const anim of scene.anims.toJSON().anims) {
        if (anim.frames.some((f) => f.key === key)) scene.anims.remove(anim.key);
      }
      scene.textures.remove(key);
    }
    queued.add(key);
    const url = `art/${FILES.get(key)}/${key}.webp`;
    if (STRIPS[key]) scene.load.spritesheet(key, url, STRIPS[key]);
    else scene.load.image(key, url);
  }
}

/**
 * Marks the loaded pictures as 2x, so art() and artScale() show them at
 * their size in the game. Call from create, before anything uses them.
 */
export function markArt(scene: Phaser.Scene): void {
  // a flap is painted in code as a pair if either picture failed, so both frames match
  for (const k of FLAPPERS) {
    const pair = [`${k}-0`, `${k}-1`];
    if (!pair.some((p) => failed.has(p))) continue;
    for (const p of pair) {
      failed.add(p);
      if (scene.textures.exists(p) && scene.textures.get(p).getSourceImage() instanceof HTMLImageElement) scene.textures.remove(p);
    }
  }
  for (const key of FILES.keys()) {
    if (!artFromFile(key) || !scene.textures.exists(key)) continue;
    (scene.textures.get(key).customData as { res?: number }).res = TILES.includes(key) ? 1 : FILE_RES;
  }
}

export interface ArtBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The part of a texture that's actually painted, in texture pixels. A painted
 * prop can sit in clear space (the fence fills only the lower part of its
 * picture), so hit areas and shadows are measured from this. Code-painted
 * textures fill their picture, so for them it's the whole texture.
 */
export function artBox(scene: Phaser.Scene, key: string): ArtBox {
  const tex = scene.textures.get(key);
  const data = tex.customData as { res?: number; box?: ArtBox };
  if (data.box) return data.box;
  const src = tex.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  let box: ArtBox = { x: 0, y: 0, w: src.width, h: src.height };
  if (artFromFile(key) && src instanceof HTMLImageElement) box = measure(src) ?? box;
  data.box = box;
  return box;
}

/** The bounds of the pixels that are at least a quarter opaque. */
function measure(img: HTMLImageElement): ArtBox | undefined {
  const cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return undefined;
  g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, cv.width, cv.height).data;
  let x0 = cv.width;
  let y0 = cv.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < cv.height; y++) {
    for (let x = 0; x < cv.width; x++) {
      if (px[(y * cv.width + x) * 4 + 3] < 64) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? undefined : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
