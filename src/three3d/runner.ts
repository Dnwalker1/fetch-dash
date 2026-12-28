// Fetch Dash 3D: the World 1 levels in three.js (how each one looks and plays: levels3d.ts). The game
// opens a level from the trail map (GameScene.run3d) and the test page (3d.html, main.ts) plays them on
// their own. It draws on its own canvas over the game, made here; nothing loads until the first run.
// The pet is a rigged GLB from Meshy (public/art/3d/<name>.glb, kept out of git).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PetMotion, PetPose, groundLift, lowestPaw, pawPoints, smoothClip, strideScale } from './petMotion';
import { CatMotion } from './catMotion';
import { paintCoat, type Coat3d } from './coat';
import { LEVELS3D, level3d, type Feature3d, type Kind3d, type Level3d, type View3d } from './levels3d';
import { LETTER_AT, POWERS, POWER_EVERY_M, POWER_FIRST_M, POWER_GRACE_MS, POWER_KINDS, STREAK_STEPS, ZOOMIES_SPEED, type PowerKind } from '../powerBonuses';

export type { View3d } from './levels3d';

// ---------- tuning ----------
const T = {
  goal: 600, // trail length (m), as Level 1
  speedStart: 9,
  speedMax: 15,
  speedGain: 0.1, // m/s per second
  laneW: 1.6,
  laneSwitchS: 0.16,
  gravity: 30,
  jumpV: 8.4,
  fastFall: 40,
  slideM: 5.5, // a slide covers this much trail
  petH: 0.95, // the pet's height on screen (m)
  stumbleS: 1.0,
  safeS: 1.5,
  firstSquirrelS: 9,
  squirrelEvery: [11, 15],
  squirrelWarnS: 1.8, // this long to press Call before the pet is distracted
  callLateS: 0.6, // (and Call still works this long after)
  spawnAhead: 90,
  springV: 12.5, // a springboard's launch (a normal jump is jumpV)
  jumpBufferS: 0.15, // a jump pressed this soon before landing still happens, on landing
};
/**
 * The side view (2.5D) plays closer to the 2D levels (Dec 20, from Don's test clip: obstacles came too
 * fast to dodge). In the 2D game the pet sees about 13 pet lengths (2.5 s) of trail ahead, starts at about
 * 5 pet lengths a second and a jump lasts 0.85 s; the first side view showed only 6 m ahead at 9 m/s with
 * a 0.56 s jump. Now the camera stands back so the pet is about as big on screen as in 2D, near the left
 * edge (`petAt` of the screen's width), the run starts slower, and the jump is floatier.
 */
const SIDE = {
  speedStart: 7,
  speedMax: 12,
  speedGain: 0.07,
  // Dec 25 (Don's 3D list): 1.2 m up, and a higher camera, so a jump stays over the dirt on screen (from
  // 2.6 m up, anything over 0.75 m high was drawn over the grass behind it). Later that day: 0.6 s in the
  // air, not 0.75 (the jumps looked "weirdly elongated" and were hard to time)
  gravity: 26.7,
  jumpV: 8.0,
  springV: 11.4, // as high, for its gravity, as the behind view's springboard
  camDist: 7.6, // m from the trail
  camH: 4.3,
  lookY: 1.9,
  petAt: 0.2,
};

type BossThing = 'roll' | 'drop' | 'fly';
/** Things to run onto, not to dodge: a springboard, a speed strip, the board at the bus stop. */
type Pad = 'spring' | 'strip' | 'hop';
interface Obstacle { kind: Kind3d | Pad | BossThing; lane: number; z: number; obj: THREE.Object3D; hit: boolean; len: number; /** how the pet is getting past it: over or under; 'no': not clean */ how?: 'jump' | 'duck' | 'no'; passed?: boolean; /** seconds left of the flash after a bump */ flash?: number; /** its own speed toward the pet (m/s), on top of the trail's */ v?: number; /** walking across the trail (m/s, + is right) */ vx?: number; /** the gold springboard */ gold?: boolean; /** seconds since the Zoomies sent it flying */ fly?: number }
interface Treat { lane: number; z: number; y: number; x: number; obj: THREE.Object3D; got: boolean; /** the golden treat: this many points */ gold?: number; /** let past */ missed?: boolean; power?: PowerKind; letter?: string }

/**
 * Hold to stop (as in the 2D game): with a sniff spot or a neighbor ahead, a held finger glides the pet to a
 * stop right at it. A finger put down close to one brakes at once; a quick tap still jumps.
 */
const STOP = {
  holdS: 0.32, // a finger held this long is a hold, not a tap
  gap: 0.9, // the pet stops this far short of the spot (m), nose to it
  past: 2.5, // a stop this far past still counts (m)
  sniffS: 1.3, greetS: 1.0, // how long the pet stands there
  greetBonus: 75, goldBonus: 100, // points, as in the 2D game (GREET.bonus, CLIMB.goldenBonus)
};
/** Where the two sniff spots and the neighbors come (shares of the trail). */
const SNIFF_AT = [0.3, 0.62], GREET_AT = [0.14, 0.46, 0.78];
const LETTERS = 'FETCH';
/** The bonuses, as in the 2D game (its px as m: about 40 to the meter). */
const BONUS = {
  magnetM: { side: 7.5, behind: 15 }, // how far ahead the Magnet Bone pulls treats from
  knockPoints: 5, // for each thing the Zoomies knock flying
  treatChance: 0.6, // a gap has treats this often, unless the level says otherwise (Level3d.treats)
  saveSafeS: 2.5, saveClearM: 13, // Save me: safe for this long, with this much trail cleared (SAVE_ME)
};

let view: View3d = 'side';
const side = () => view === 'side';
/** The run's speeds, gravity and jumps for the view being played. */
const tune = () => (side() ? SIDE : T);
/** The level being played (levels3d.ts). */
let L: Level3d = LEVELS3D[0];

// ---------- its own layer over the page ----------
const root = document.createElement('div');
root.id = 'fd3d';
root.innerHTML = `<style>
  #fd3d { position: fixed; inset: 0; z-index: 50; display: none; background: #9fd6ff; touch-action: none;
    font-family: 'Trebuchet MS', Arial, sans-serif; user-select: none; -webkit-user-select: none; }
  /* a canvas does not stretch to inset: 0 on its own; without a size it shows its full pixel size (2x on phones) */
  #fd3d canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  #fd3d.loading canvas, #fd3d.loading .hud, #fd3d.loading .bar, #fd3d.loading .quit, #fd3d.loading .pause, #fd3d.loading .call { visibility: hidden; }
  /* Call: only while a critter is out, in the corner by the right thumb */
  #fd3d .call { position: absolute; right: calc(20px + var(--fd-safe-x, 0px)); bottom: 20px; width: 104px; height: 104px; display: none; padding: 0;
    border: 5px solid #fff; border-radius: 50%; background: #ff8a3d; color: #fff; font: bold 19px inherit; font-family: inherit; line-height: 1.1;
    box-shadow: 0 5px 14px rgba(0,0,0,.4); touch-action: none; animation: fd3dcall .5s ease-in-out infinite alternate; }
  #fd3d .call.on { display: block; }
  #fd3d .call b { display: block; font-size: 40px; font-weight: normal; }
  @keyframes fd3dcall { to { transform: scale(1.08); } }
  #fd3d.loading { background: linear-gradient(#8fd0ff, #dff3ff 62%, #a9d67c 62%, #7fb654); }
  #fd3d .hud { position: absolute; top: 10px; left: calc(14px + var(--fd-safe-x, 0px)); right: calc(14px + var(--fd-safe-x, 0px)); display: flex; justify-content: space-between;
    align-items: center; color: #fff; font-weight: bold; font-size: 22px; text-shadow: 0 2px 3px rgba(0,0,0,.45); pointer-events: none; }
  #fd3d .bar { position: absolute; top: 46px; left: 50%; width: 40%; height: 8px; transform: translateX(-50%);
    background: rgba(255,255,255,.35); border-radius: 4px; overflow: hidden; pointer-events: none; }
  #fd3d .bar i { display: block; height: 100%; width: 0; background: #ffd34d; }
  #fd3d .msg { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; }
  #fd3d .card3 { pointer-events: auto; background: rgba(255,250,240,.96); color: #3a2a1a; border-radius: 22px; padding: 22px 30px;
    text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,.25); max-width: 80vw; max-height: 92vh; overflow-y: auto; box-sizing: border-box; }
  #fd3d .card3 h1 { margin: 0 0 6px; font-size: 30px; }
  #fd3d .card3 p { margin: 6px 0; font-size: 17px; }
  #fd3d .card3 button { margin-top: 12px; font: bold 20px inherit; font-family: inherit; padding: 10px 28px; border: 0; border-radius: 30px;
    background: #ff8a3d; color: #fff; box-shadow: 0 4px 0 #c45f1d; }
  #fd3d .pop { position: absolute; left: 50%; top: 30%; transform: translateX(-50%); width: max-content; max-width: 84vw; text-align: center; color: #fff; font-weight: bold; font-size: 26px;
    text-shadow: 0 2px 4px rgba(0,0,0,.5); pointer-events: none; opacity: 0; transition: opacity .2s; }
  #fd3d .pause { position: absolute; top: 58px; right: calc(14px + var(--fd-safe-x, 0px)); width: 44px; height: 44px; display: none; padding: 0; border: 0;
    border-radius: 50%; background: rgba(0,0,0,.35); touch-action: none; }
  #fd3d.running .pause { display: block; }
  #fd3d .pause::before { content: ''; display: block; width: 12px; height: 16px; margin: 0 auto; box-sizing: border-box; border: solid #fff; border-width: 0 4px; }
  #fd3d.paused .msg { background: rgba(14,26,18,.5); pointer-events: auto; }
  #fd3d.paused .quit { z-index: 1; }
  /* the level's mini-challenges: at the start of a run, then a moment each time one moves on */
  #fd3d .goals3 { position: absolute; top: 58px; right: calc(68px + var(--fd-safe-x, 0px)); text-align: right; pointer-events: none; opacity: 0; transition: opacity .3s; }
  #fd3d .goals3.on { opacity: 1; }
  #fd3d .goals3 span { display: table; margin: 0 0 4px auto; padding: 3px 10px; border-radius: 11px; background: rgba(22,32,42,.6); color: #fff8e8; font-weight: bold; font-size: 14px; }
  #fd3d .goals3 span.done { background: rgba(47,125,50,.9); }
  /* a judge's score card (Dog Show) */
  #fd3d .judge { position: absolute; left: 62%; top: 24%; width: 87px; height: 66px; display: none; background: url(art/props/judge-card.webp) center / contain no-repeat;
    color: #1d2b1f; font-weight: bold; font-size: 24px; line-height: 56px; text-align: center; pointer-events: none; }
  #fd3d .judge.on { display: block; animation: fd3djudge 1.4s ease-out both; }
  @keyframes fd3djudge { 0% { opacity: 0; transform: translateY(30px); } 18%, 70% { opacity: 1; transform: none; } 100% { opacity: 0; transform: translateY(-20px); } }
  /* the first run with lanes: how to change them */
  #fd3d .lesson { position: absolute; left: 50%; top: 33%; transform: translateX(-50%); display: none; padding: 6px 22px; border-radius: 22px; background: rgba(22,32,42,.85);
    color: #fff8e8; font-weight: bold; font-size: 20px; text-align: center; white-space: nowrap; pointer-events: none; }
  #fd3d .lesson.on { display: block; }
  #fd3d .lesson i { display: block; font-style: normal; font-size: 26px; line-height: 1.1; animation: fd3dswipe 1.1s ease-in-out infinite alternate; }
  @keyframes fd3dswipe { from { transform: translateX(-70px); } to { transform: translateX(70px); } }
  #fd3d.loading .goals3, #fd3d.loading .judge { visibility: hidden; }
  /* the F-E-T-C-H letters under the bar, gold once found */
  #fd3d .fetch { position: absolute; top: 60px; left: 50%; transform: translateX(-50%); display: none; gap: 4px; pointer-events: none; }
  #fd3d.running .fetch { display: flex; }
  #fd3d .fetch i { width: 18px; height: 18px; border-radius: 5px; background: rgba(22,32,42,.35); color: rgba(255,255,255,.8); font: bold 12px/18px Arial, sans-serif; text-align: center; }
  #fd3d .fetch i.got { background: #b8860b; color: #fffbe8; }
  #fd3d .fetch i.pale { background: rgba(184,134,11,.45); color: #fffbe8; }
  /* the bonuses that are on: a small badge each, under Quit */
  #fd3d .powers { position: absolute; top: 96px; left: calc(14px + var(--fd-safe-x, 0px)); pointer-events: none; }
  #fd3d .powers div { display: none; align-items: center; gap: 6px; width: 136px; height: 32px; margin-bottom: 5px; padding: 0 9px 0 3px; border-radius: 16px; box-sizing: border-box;
    background: rgba(22,32,42,.55); color: #fff8e8; font-weight: bold; font-size: 12px; line-height: 1.15; }
  #fd3d.running .powers div.on { display: flex; }
  #fd3d .powers img { width: 28px; height: 28px; flex: none; }
  #fd3d .powers span { flex: 1; white-space: nowrap; }
  #fd3d .powers u { display: block; height: 5px; margin-top: 2px; border-radius: 3px; background: rgba(255,255,255,.3); overflow: hidden; }
  #fd3d .powers u b { display: block; height: 100%; }
  #fd3d .quit { position: absolute; top: 58px; left: calc(14px + var(--fd-safe-x, 0px)); pointer-events: auto; border: 0; border-radius: 18px;
    padding: 6px 14px; font: bold 15px inherit; font-family: inherit; background: rgba(0,0,0,.35); color: #fff; }
</style><canvas></canvas><div class="hud"><span class="paws"></span><span class="score">0</span><span class="treats"></span></div>
<div class="bar"><i></i></div><div class="fetch">${[...LETTERS].map((c) => `<i>${c}</i>`).join('')}</div>
<div class="powers"><div class="timed"><img alt=""><span></span></div><div class="shield"><img alt="" src="art/props/pw-shield.webp"><span>${POWERS.shield.name}</span></div></div><div class="goals3"></div><div class="judge"></div><div class="lesson"></div><div class="pop"></div><button class="quit">✕ Quit</button><button class="pause" aria-label="Pause"></button><button class="call"><b>🐾</b>Call!</button><div class="msg"></div>`;
document.body.appendChild(root);
const canvas = root.querySelector('canvas')!;

// ---------- renderer and scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc9dca6, 50, 170);
const camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.1, 400);

const tex = new THREE.TextureLoader();
const texCache: Record<string, THREE.Texture> = {};
const load = (src: string) => {
  if (texCache[src]) return texCache[src];
  const t = tex.load(src);
  t.colorSpace = THREE.SRGBColorSpace;
  return (texCache[src] = t);
};

const hemi = new THREE.HemisphereLight(0xeaf6ff, 0x6f8f36, 1.5);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
sun.position.set(-6, 14, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
const sc = sun.shadow.camera;
sc.left = -10; sc.right = 10; sc.top = 14; sc.bottom = -14; sc.near = 1; sc.far = 50;
sun.shadow.bias = -0.0008;
scene.add(sun, sun.target);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', () => active && resize());

// ---------- the shape of the land: hills and bends ----------
// Hills are real (the pet runs up and down them); bends are only a look (the far end of the trail
// swings left and right, lanes and hits stay straight). Both are worked out for a point `z` m down the
// trail from the pet (ahead is -z), from the pet's spot, so the pet itself is always at 0, 0.
let bend = 0, bendTo = 0, bendIn = 3;
function hillAt(d: number): number {
  const h = L.hills;
  if (!h) return 0;
  // flat at the start and for the last stretch to the ball
  const ramp = THREE.MathUtils.smoothstep(d, 20, 60) * (1 - THREE.MathUtils.smoothstep(d, T.goal - 70, T.goal - 30));
  return h.height * ramp * (Math.sin((d / h.length) * Math.PI * 2 - Math.PI / 2) + 1) * 0.5 + h.height * ramp * 0.25 * Math.sin((d / h.length) * Math.PI * 5.3);
}
/** How far up (y) and across (x) the land is at z, from the pet's spot. */
const SH = { x: 0, y: 0 };
function shapeAt(z: number) {
  SH.y = L.hills ? hillAt(S.dist - z) - hillAt(S.dist) : 0;
  SH.x = !side() && L.bends ? bend * z * z : 0;
  return SH;
}
/** The slope under the pet (rise per m). */
function slope(): number {
  return L.hills ? (hillAt(S.dist + 0.5) - hillAt(S.dist - 0.5)) : 0;
}

// ---------- ground ----------
// Elon's painted ground for the runs into the screen (the 2D levels' land and trail), tiled. Both are
// strips of quads laid down the trail, so the hills and bends can lift and swing them row by row.
function tiled(t: THREE.Texture, repeat: [number, number]) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
const PATH_W = T.laneW * 3 + 1.6;
function groundGeo(w: number, len: number, rows: number, z0: number) {
  const g = new THREE.PlaneGeometry(w, len, 1, rows);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, z0);
  g.userData.base = Float32Array.from(g.attributes.position.array as Float32Array);
  return g;
}
const grassMat = new THREE.MeshStandardMaterial({ roughness: 1 });
// (rows 2 m apart, lined up with the trail's, so the land never pokes through the trail on a hill)
const grass = new THREE.Mesh(groundGeo(600, 600, 300, -150), grassMat);
grass.position.y = -0.01;
grass.receiveShadow = true;
scene.add(grass);
// (the painted trail has grass tufts down both edges, fading into the meadow)
// (drawn a little toward the camera in depth too: from the side view's camera, 8 m back, the land's long
// rows showed through the trail in bands on a hill)
const pathMat = new THREE.MeshStandardMaterial({ roughness: 0.95, transparent: true, alphaTest: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
const path = new THREE.Mesh(groundGeo(PATH_W, 360, 180, -150), pathMat);
path.position.y = 0.005;
path.receiveShadow = true;
scene.add(path);
/** Lifts and swings the ground's rows to the hills and bends (flat when the level has neither). */
function shapeGround(force = false) {
  if (!force && !L.hills && !(L.bends && !side())) return;
  for (const m of [grass, path]) {
    const pos = m.geometry.attributes.position as THREE.BufferAttribute;
    const base = m.geometry.userData.base as Float32Array;
    for (let i = 0; i < pos.count; i++) {
      const z = base[i * 3 + 2];
      shapeAt(z);
      pos.setXYZ(i, base[i * 3] + SH.x, SH.y, z);
    }
    pos.needsUpdate = true;
    m.geometry.computeVertexNormals();
    m.geometry.computeBoundingSphere();
  }
}
/** The show ring's mown grass for the agility course: light and dark stripes and white chalk edges. */
let mownTex: THREE.Texture | null = null;
function mown(): THREE.Texture {
  if (mownTex) return mownTex;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? '#7cbc4c' : '#8fcb5a';
    g.fillRect(0, i * 128, 256, 128);
  }
  for (let i = 0; i < 3000; i++) {
    g.fillStyle = ['#6aa83e', '#a2d86c', '#78b648'][i % 3];
    g.globalAlpha = 0.4;
    g.fillRect(Math.random() * 256, Math.random() * 512, 2, 4);
  }
  g.globalAlpha = 1;
  g.fillStyle = '#fbfbf2';
  g.fillRect(6, 0, 7, 512);
  g.fillRect(243, 0, 7, 512);
  mownTex = new THREE.CanvasTexture(c);
  mownTex.colorSpace = THREE.SRGBColorSpace;
  return mownTex;
}

// painted hills far away (the 2D level's strips)
function strip(w: number, h: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ transparent: true, fog: false, depthWrite: false }));
  scene.add(m);
  return m;
}
// (wide enough that a bend never swings an end into view)
const far = strip(620, 42);
const mid = strip(500, 56);
/** The painted hills sit ahead of the camera: down the trail, or across it in side view. */
function placeStrips() {
  if (side()) {
    far.position.set(-200, 14, -30); far.rotation.y = Math.PI / 2; far.scale.setScalar(1.3);
    mid.position.set(-165, 9, -30); mid.rotation.y = Math.PI / 2; mid.scale.setScalar(1.3);
  } else {
    far.position.set(0, 12, -200); far.rotation.y = 0; far.scale.setScalar(1);
    mid.position.set(0, 8, -170); mid.rotation.y = 0; mid.scale.setScalar(1);
  }
}
/** A painted strip on a hill strip: the picture repeated across at its own shape (the 2D layers tile). */
function fitStrip(m: THREE.Mesh, src: string) {
  const t = load(src).clone();
  t.wrapS = THREE.RepeatWrapping;
  const mat = m.material as THREE.MeshBasicMaterial;
  mat.map = t;
  mat.needsUpdate = true;
  const p = (m.geometry as THREE.PlaneGeometry).parameters;
  const fit = () => {
    const img = t.image as { width: number; height: number } | undefined;
    if (!img?.width) return false;
    t.repeat.x = p.width / ((p.height * img.width) / img.height);
    t.offset.x = (1 - (t.repeat.x % 1)) / 2;
    return true;
  };
  if (!fit()) { const id = setInterval(() => { if (fit() || !active) clearInterval(id); }, 200); }
}

/** Dresses the scene for a level: its sky, light, haze, ground and faraway hills. */
function dress() {
  let sky = load(L.sky);
  if (L.skyCrop) {
    // (only the lower part of a tall painted sky, as the 2D level shows it: the sunset, not the stars)
    sky = sky.clone();
    sky.repeat.y = L.skyCrop;
  }
  scene.background = sky;
  (scene.fog as THREE.Fog).color.setHex(L.haze);
  (scene.fog as THREE.Fog).near = L.fog[0];
  (scene.fog as THREE.Fog).far = L.fog[1];
  hemi.color.setHex(L.light.sky); hemi.groundColor.setHex(L.light.ground); hemi.intensity = L.light.hemi;
  sun.color.setHex(L.light.sun); sun.intensity = L.light.sunI;
  renderer.toneMappingExposure = L.light.exposure;
  grassMat.map = tiled(load(L.ground), [120, 120]);
  grassMat.needsUpdate = true;
  pathMat.map = L.road === 'mown' ? tiled(mown(), [1, 360 / (PATH_W * 2)]) : tiled(load(L.road), [1, 360 / PATH_W]);
  pathMat.needsUpdate = true;
  fitStrip(far, L.far);
  mid.visible = !!L.mid;
  if (L.mid) fitStrip(mid, L.mid);
}

// ---------- scenery ----------
const mat = (color: number, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough });
const M = {
  bark: mat(0x7a5236), leaf: mat(0x5f9a3a), leaf2: mat(0x79b04a), leaf3: mat(0x4c8530),
  wood: mat(0xf2e6cf, 0.7), woodDark: mat(0x9b6b45), stone: mat(0xb9b2a4), metal: mat(0x3f4a46, 0.5),
  bush: mat(0x5c9238), flower: [mat(0xff7aa8), mat(0xffd54d), mat(0xffffff), mat(0xb48cff)],
};
const shadowAll = (o: THREE.Object3D) => o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } });

// ---------- painted cards ----------
// Elon's 2D painting of a thing, stood up on a card facing the camera: the stand-in for a thing that has
// no Meshy model yet. Cards are turned to the camera in placeCard (they face +Z when made).
const cardMats: Record<string, THREE.MeshStandardMaterial> = {};
function paintedCard(src: string, h: number, w: number): THREE.Object3D {
  const m = (cardMats[src] ??= new THREE.MeshStandardMaterial({ map: load(src), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 }));
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  mesh.position.y = h / 2;
  const g = new THREE.Group();
  g.add(mesh);
  g.userData.card = true;
  return g;
}
/** Turns a card to face the camera: toward it down the trail, or across from the side. */
function faceCamera(o: THREE.Object3D) {
  if (o.userData.card) o.rotation.y = side() ? Math.PI / 2 : 0;
}

// ---------- Meshy props (public/art/3d/props/fdp_<name>.glb, made from the painted 2D props) ----------
// Each is wrapped so its feet are at y = 0 and it is centred; size is set where it is used.
const PROPS: Record<string, THREE.Object3D> = {};
const PROP_NAMES = ['fence', 'branch', 'tree', 'parktree', 'bush', 'lamp', 'rock', 'bench', 'bone', 'bird', 'gopher', 'den', 'pine', 'birch', 'oak', 'willow',
  // World 1 (Dec 19): obstacles, the street lamp, Bandit's cart and what he throws
  'agility', 'tyre', 'cone', 'log', 'stump', 'trashcan', 'hydrant', 'sign', 'mailbox', 'streetlamp', 'cart', 'lid', 'peel'];
/** Turn (radians) that brings a model's front round to face the camera in the behind view. */
const PROP_YAW: Record<string, number> = {};
/**
 * Where the models come from. Run locally: public/art/3d/ (copied in from the private notes).
 * Built game and app: downloaded from the 3D models site (Firebase Hosting, deployed from the
 * private notes repo, so the models stay out of this public repo), then kept in the browser's cache.
 * VITE_MODELS_BASE overrides it.
 */
export const MODELS_BASE = (import.meta.env.VITE_MODELS_BASE as string | undefined)
  ?? (import.meta.env.DEV ? 'art/3d/' : 'https://fetch-dash-3d.web.app/v1/');
/** The pets moved to v2/ on Dec 20, 2026 (Wolf run and jump): the site's files are cached for a year, so a
 * changed model gets a new folder. Props and critters stay in v1/. */
export const PETS_BASE = MODELS_BASE.replace(/v1\/$/, 'v2/');
type GlbStore = { __fdGlb?: Record<string, string> };
function loadGlb(path: string, key: string) {
  const b64 = (window as unknown as GlbStore).__fdGlb?.[key];
  if (!b64) return new GLTFLoader().loadAsync(path);
  return new GLTFLoader().parseAsync(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer, '');
}
let propsDone = 0;
const propsLoaded = Promise.all(PROP_NAMES.map((n) =>
  loadGlb(`${MODELS_BASE}props/fdp_${n}.glb`, `fdp_${n}`).then((g) => {
    const box = new THREE.Box3().setFromObject(g.scene);
    const c = box.getCenter(new THREE.Vector3());
    g.scene.position.set(-c.x, -box.min.y, -c.z);
    const w = new THREE.Group();
    w.add(g.scene);
    w.userData.size = box.getSize(new THREE.Vector3());
    shadowAll(w);
    PROPS[n] = w;
  }).catch(() => { /* missing: the drawn stand-in is used */ }).then(() => {
    propsDone++;
    const bar = root.querySelector<HTMLElement>('.getting');
    if (bar) bar.textContent = gettingText();
  }),
));
/** A copy of a prop, scaled so its height is h (and its width w, if given, stretching it). */
function prop(name: string, h: number, w?: number): THREE.Object3D | null {
  const src = PROPS[name];
  if (!src) return null;
  const size = src.userData.size as THREE.Vector3;
  const o = src.clone();
  const k = h / size.y;
  o.scale.set(w ? w / size.x : k, k, k);
  return o;
}

// Background trees: the round tree in several shades, sizes and shapes. (The park tree with the long
// low branch is kept for the branch obstacle, so it never stands in the background.)
const TREE_TINTS = [0xffffff, 0xd8f0c8, 0xfff0c8, 0xc8e0b8, 0xe8ffd8];
const treeTinted: THREE.Object3D[] = [];
function tintedTree(i: number): THREE.Object3D | null {
  if (!PROPS.tree) return null;
  if (!treeTinted[i]) {
    const t = PROPS.tree.clone();
    t.userData.size = PROPS.tree.userData.size;
    if (i > 0) t.traverse((c) => {
      const mesh = c as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      mat.color.multiply(new THREE.Color(TREE_TINTS[i]));
      mesh.material = mat;
    });
    treeTinted[i] = t;
  }
  return treeTinted[i];
}
// The other park trees, with how tall each stands (m) and how often it turns up.
const TREE_KINDS: [string, number, number, number][] = [['pine', 5, 7.5, 3], ['birch', 4.5, 6.5, 3], ['oak', 4.5, 6, 3], ['willow', 4, 5.5, 2]];
function tree(): THREE.Object3D {
  const kinds = TREE_KINDS.filter(([n]) => PROPS[n]);
  const total = 5 + kinds.reduce((a, k) => a + k[3], 0);
  let r = Math.random() * total - 5; // (the round tree keeps 5 shares)
  for (const [n, lo, hi, w] of kinds) {
    if (r < 0 || (r -= w) >= 0) continue;
    const o = prop(n, lo + Math.random() * (hi - lo))!;
    const size = PROPS[n].userData.size as THREE.Vector3;
    o.scale.x *= 0.9 + Math.random() * 0.2;
    // (made from one painting, these trees are thinner front to back: fill them out a little and
    // keep their broad side to the camera)
    o.scale.z = o.scale.x * Math.min(1.8, size.x / size.z);
    o.userData.flat = true;
    return o;
  }
  const src = tintedTree(Math.floor(Math.random() * TREE_TINTS.length));
  if (src) {
    const size = src.userData.size as THREE.Vector3;
    const o = src.clone();
    const k = (3.2 + Math.random() * 2.8) / size.y; // 3.2 to 6 m tall
    const wide = 0.8 + Math.random() * 0.45; // narrow and upright to broad and spreading
    o.scale.set(k * wide, k, k * wide);
    return o;
  }
  const g = new THREE.Group();
  const h = 2.2 + Math.random() * 1.6;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, h, 8), M.bark);
  trunk.position.y = h / 2;
  g.add(trunk);
  const leaves = [M.leaf, M.leaf2, M.leaf3];
  for (let i = 0; i < 5; i++) {
    const r = 1 + Math.random() * 0.7;
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), leaves[i % 3]);
    b.position.set((Math.random() - 0.5) * 1.6, h + 0.4 + Math.random() * 1.2, (Math.random() - 0.5) * 1.6);
    b.scale.y = 0.85;
    g.add(b);
  }
  shadowAll(g);
  return g;
}
function bush(): THREE.Object3D {
  const m = Math.random() < 0.8 ? prop('bush', 0.7 + Math.random() * 0.5) : prop('rock', 0.45 + Math.random() * 0.4);
  if (m) return m;
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45 + Math.random() * 0.25, 1), M.bush);
    b.position.set(i * 0.5 - 0.5, 0.35, Math.random() * 0.3);
    g.add(b);
  }
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), M.flower[i % 4]);
    f.position.set(Math.random() * 1.4 - 0.7, 0.55 + Math.random() * 0.3, 0.35);
    g.add(f);
  }
  shadowAll(g);
  return g;
}
function lamp(): THREE.Object3D {
  const m = prop('lamp', 2.9);
  if (m) return m;
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.6, 8), M.metal);
  pole.position.y = 1.3;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffe9a0, emissiveIntensity: 0.4 }));
  head.position.y = 2.7;
  g.add(pole, head);
  shadowAll(g);
  return g;
}
/** Main Street's iron lamp post (Meshy), or Elon's painting on a card. */
function streetLamp(): THREE.Object3D {
  return prop('streetlamp', 3.2) ?? paintedCard('art/props/hz-lamp.webp', 3.2, 3.2 * 80 / 300);
}
function bench(): THREE.Object3D {
  const m = prop('bench', 0.95);
  if (m) return m;
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.4), M.woodDark);
  seat.position.y = 0.45;
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 0.06), M.woodDark);
  back.position.set(0, 0.75, -0.18);
  g.add(seat, back);
  for (const x of [-0.6, 0.6]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.38), M.metal);
    leg.position.set(x, 0.22, 0);
    g.add(leg);
  }
  shadowAll(g);
  return g;
}

/** The round park tree alone, in its shades (for places with only a few trees). */
function roundTree(): THREE.Object3D {
  const src = tintedTree(Math.floor(Math.random() * TREE_TINTS.length));
  if (!src) return tree();
  const size = src.userData.size as THREE.Vector3;
  const o = src.clone();
  const k = (3 + Math.random() * 2) / size.y;
  o.scale.set(k, k, k);
  return o;
}
function boulder(): THREE.Object3D | null {
  const o = prop('rock', 0.6 + Math.random() * 0.9);
  if (o) o.scale.x *= 1 + Math.random() * 0.6;
  return o;
}

interface Deco { obj: THREE.Object3D; z: number; x: number; y: number }
const decos: Deco[] = [];
function placeDeco(d: Deco, z: number) {
  const near = d.obj.userData.near as boolean;
  const low = d.obj.userData.low as boolean;
  // side view: everything behind the trail, except low bushes in front of it
  const side = view === 'side' ? (low && Math.random() < 0.4 ? 1 : -1) : Math.random() < 0.5 ? -1 : 1;
  // (where the level has painted rows along the trail, the far scenery stands beyond them)
  const beyond = Math.max(0, ...(L.rows ?? []).map((r) => r.x - PATH_W / 2 + 1.5));
  const x = side > 0 && view === 'side'
    ? PATH_W / 2 + 0.2 + Math.random() * 0.6
    : side * (PATH_W / 2 + (near ? 0.9 + Math.random() * 0.6 : 3 + beyond + Math.random() * 14));
  d.z = z;
  d.x = x;
  d.y = (d.obj.userData.float as number | undefined) ?? 0;
  d.obj.position.set(x, d.y, z);
  // (the gopher's hole turns up only now and then, close to the trail so the gopher is easy to see)
  if (d.obj.userData.rare) {
    d.obj.visible = Math.random() < 0.35;
    d.obj.position.x = d.x = Math.sign(x) * (PATH_W / 2 + 1.1);
  }
  // (low bushes in front of the trail in the side view stay small, so they never fill the screen)
  const base = (d.obj.userData.scale0 ??= d.obj.scale.clone()) as THREE.Vector3;
  d.obj.scale.copy(base).multiplyScalar(side > 0 && view === 'side' ? 0.55 : 1);
  d.obj.rotation.y = near ? (side > 0 ? -Math.PI / 2 : Math.PI / 2)
    : d.obj.userData.flat ? (view === 'side' ? Math.PI / 2 : 0) + (Math.random() - 0.5) * 0.7 + (Math.random() < 0.5 ? Math.PI : 0)
    : Math.random() * 6.28;
  faceCamera(d.obj);
}
const MAKERS: Record<string, () => THREE.Object3D | null> = { tree, bush, rock: boulder, lamp, streetlamp: streetLamp, bench, butterfly, gopher: gopherHole, roundtree: roundTree };
/** The level's scenery (the last level's is taken away). */
function buildDecos() {
  for (const d of decos) scene.remove(d.obj);
  decos.length = 0;
  for (const spec of L.decos) {
    for (let i = 0; i < spec.n; i++) {
      const o = 'make' in spec ? MAKERS[spec.make]() : paintedCard(spec.card, spec.h, spec.h * spec.aspect);
      if (!o) break;
      o.userData.near = !!spec.near;
      o.userData.low = 'make' in spec && spec.make === 'bush';
      if ('card' in spec && spec.float) o.userData.float = spec.float + Math.random() * 0.6;
      scene.add(o);
      const d = { obj: o, z: 0, x: 0, y: 0 };
      placeDeco(d, 8 - Math.random() * 130);
      decos.push(d);
    }
  }
}

// ---------- painted rows along the trail (grandstands, shop fronts) ----------
interface RowTile { obj: THREE.Object3D; z: number; x: number; w: number; n: number }
const rowTiles: RowTile[] = [];
function buildRows() {
  for (const t of rowTiles) scene.remove(t.obj);
  rowTiles.length = 0;
  for (const r of L.rows ?? []) {
    const n = Math.ceil(150 / r.w) + 1;
    for (const s of side() ? [-1] : r.both ? [-1, 1] : [-1]) {
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.h),
          new THREE.MeshStandardMaterial({ map: load(r.src), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 }));
        m.position.y = r.h / 2;
        const g = new THREE.Group();
        g.add(m);
        // facing the trail: from the left side its face looks along +X, from the right along -X
        g.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2;
        const t = { obj: g, z: 10 - i * r.w, x: s * (side() ? r.x + 1 : r.x), w: r.w, n };
        g.position.set(t.x, 0, t.z);
        scene.add(g);
        rowTiles.push(t);
      }
    }
  }
}

// ---------- obstacles ----------
function fence(lanes: number): THREE.Object3D {
  if (side()) {
    // side view: a short panel turned to face the camera (across the trail it showed only its edge, a thin
    // post that was hard to spot), about as long as what a bump counts
    const inner = fenceAcross(1, 1.1);
    inner.rotation.y = Math.PI / 2;
    const g = new THREE.Group();
    g.add(inner);
    return g;
  }
  return fenceAcross(lanes, T.laneW - 0.05);
}
function fenceAcross(lanes: number, pieceW: number): THREE.Object3D {
  const g = new THREE.Group();
  if (PROPS.fence) {
    // one painted fence piece per lane, squashed to a jumpable height
    for (let i = 0; i < lanes; i++) {
      const f = prop('fence', 0.72, pieceW)!;
      f.position.x = (i - (lanes - 1) / 2) * T.laneW;
      g.add(f);
    }
    return g;
  }
  const w = lanes > 1 ? lanes * T.laneW - 0.15 : pieceW - 0.1;
  const posts = Math.max(2, lanes + 1);
  for (let i = 0; i < posts; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.1), M.wood);
    p.position.set(-w / 2 + (w * i) / (posts - 1), 0.31, 0);
    g.add(p);
  }
  for (const y of [0.24, 0.48]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, 0.05), M.wood);
    r.position.set(0, y, 0.02);
    g.add(r);
  }
  shadowAll(g);
  return g;
}
// A muddy puddle, painted on a canvas in the look of the 2D art: a soft rim of wet mud, then water
// that darkens toward its edge and picks up the sky, with a few bright glints.
function puddleTex(seed: number) {
  const W = 512, H = 256, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const blob = (k: number, wob: number) => {
    g.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const r = 1 + wob * (Math.sin(a * 3 + seed) * 0.6 + Math.sin(a * 5 + seed * 2.3) * 0.4);
      const x = W / 2 + Math.cos(a) * (W / 2 - 14) * k * r, y = H / 2 + Math.sin(a) * (H / 2 - 14) * k * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
  };
  // wet mud, soft at the edge
  g.filter = 'blur(6px)';
  g.fillStyle = 'rgba(92,62,36,0.85)';
  blob(0.97, 0.06);
  g.fill();
  g.filter = 'none';
  // the water: dark near the rim, sky blue in the middle (the far side is the top of the texture)
  blob(0.84, 0.07);
  g.save();
  g.clip();
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#d7ecf7');
  sky.addColorStop(0.55, '#8dbbd8');
  sky.addColorStop(1, '#4f7d9c');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  const rim = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.55);
  rim.addColorStop(0.55, 'rgba(40,60,70,0)');
  rim.addColorStop(1, 'rgba(40,60,70,0.55)');
  g.fillStyle = rim;
  g.fillRect(0, 0, W, H);
  // a cloud's reflection and glints
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.beginPath(); g.ellipse(W * 0.38, H * 0.32, W * 0.16, H * 0.07, -0.1, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 5; i++) {
    g.beginPath(); g.ellipse(W * (0.25 + i * 0.12), H * (0.45 + (i % 2) * 0.15), 14 + (i % 3) * 8, 3, 0, 0, 7); g.fill();
  }
  g.restore();
  // a thin dark edge where the water meets the mud
  g.strokeStyle = 'rgba(60,40,24,0.6)';
  g.lineWidth = 4;
  blob(0.84, 0.07);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
function puddle(lanes: number): THREE.Object3D {
  const g = new THREE.Group();
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(lanes * T.laneW * 1.05, 2.2),
    new THREE.MeshStandardMaterial({ map: puddleTex(Math.random() * 6), roughness: 0.2, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  m.receiveShadow = true;
  // (drawn after the trail and nearer in depth than it, or the trail's own depth offset hides the puddle)
  m.renderOrder = 1;
  g.add(m);
  return g;
}
function branch(): THREE.Object3D {
  const g = new THREE.Group();
  const w = PATH_W + 3;
  // (from the side the camera stands just off the near edge of the trail, so the branch stops at
  // that edge and only the far tree holds it up)
  const side = view === 'side';
  if (PROPS.branch && PROPS.parktree) {
    // the painted branch across the trail, held up by a park tree on each side
    const near = side ? PATH_W / 2 + 0.3 : w / 2;
    // (low, so the pet slides under it or jumps over it, and thick enough to read as a bough: Meshy's
    // leafy branch round a bark limb, with clumps of leaves along it)
    const b = prop('branch', 0.6, near + w / 2)!;
    b.position.set((near - w / 2) / 2, 0.55, 0);
    g.add(b, bough(-w / 2, near));
    g.add(slideCue());
    for (const s of side ? [-1] : [-1, 1]) {
      const t = prop('tree', 4.2)!;
      t.position.x = (s * (w + 0.6)) / 2;
      g.add(t);
    }
    return g;
  }
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, w, 10), M.bark);
  log.rotation.z = Math.PI / 2;
  log.position.y = 0.7;
  g.add(log);
  g.add(slideCue());
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35 + Math.random() * 0.2, 1), [M.leaf, M.leaf2][i % 2]);
    b.position.set(-w / 2 + 0.6 + (i * (w - 1.2)) / 6, 1.02 + Math.random() * 0.15, (Math.random() - 0.5) * 0.3);
    g.add(b);
  }
  for (const s of side ? [-1] : [-1, 1]) {
    const t = tree();
    t.position.x = (s * (w + 0.4)) / 2;
    g.add(t);
  }
  shadowAll(g);
  return g;
}

/** The limb and leaf clumps of a branch across the trail, from x0 (its tree) to x1. */
function bough(x0: number, x1: number): THREE.Object3D {
  const g = new THREE.Group();
  const len = x1 - x0;
  const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.17, len, 10), M.bark);
  limb.rotation.z = -Math.PI / 2; // (its thick end at the tree)
  limb.position.set((x0 + x1) / 2, 0.82, 0);
  g.add(limb);
  // sprays of small pointed leaves, thicker toward the tree, standing off the limb at all angles
  const n = Math.round(len * 26);
  const leaf = new THREE.ConeGeometry(0.055, 0.24, 4);
  for (let k = 0; k < 3; k++) {
    const leaves = new THREE.InstancedMesh(leaf, [M.leaf, M.leaf2, M.leaf3][k], Math.ceil(n / 3));
    const o = new THREE.Object3D();
    for (let i = 0; i < leaves.count; i++) {
      const t = Math.random() ** 1.25;
      const spray = 0.07 + 0.13 * (0.5 + 0.5 * Math.sin(t * len * 5)); // (in clumps along the limb)
      const a = Math.random() * 6.28;
      o.position.set(x0 + t * len, 0.86 + Math.cos(a) * spray, Math.sin(a) * spray * 1.3);
      o.rotation.set(a + (Math.random() - 0.5), Math.random() * 6.28, -0.9 + (Math.random() - 0.5) * 1.4);
      o.scale.set(1, 0.8 + Math.random() * 0.7, 0.4);
      o.updateMatrix();
      leaves.setMatrixAt(i, o.matrix);
    }
    leaves.computeBoundingSphere();
    g.add(leaves);
  }
  shadowAll(g);
  return g;
}
let cueGround: THREE.MeshBasicMaterial | null = null;
/** "Slide here": yellow arrows on the ground (the sign over it is showSign's). */
function slideCue(): THREE.Object3D {
  if (!cueGround) {
    const d = document.createElement('canvas');
    d.width = d.height = 128;
    const k = d.getContext('2d')!;
    k.strokeStyle = '#ffd34d'; k.lineWidth = 16; k.lineCap = k.lineJoin = 'round';
    for (const x of [32, 96]) for (const y0 of [78, 38]) { k.beginPath(); k.moveTo(x - 20, y0 + 20); k.lineTo(x, y0); k.lineTo(x + 20, y0 + 20); k.stroke(); }
    const u = new THREE.CanvasTexture(d);
    u.colorSpace = THREE.SRGBColorSpace;
    cueGround = new THREE.MeshBasicMaterial({ map: u, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 });
  }
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), cueGround);
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, 0.02, 1.6);
  m.renderOrder = 1;
  g.add(m);
  return g;
}

// Stripes painted on a canvas, for agility poles and shop awnings.
function stripes(colors: string[], across: boolean, n = 8): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const w = 128 / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[i % colors.length];
    if (across) g.fillRect(0, i * w, 128, w); else g.fillRect(i * w, 0, w, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let poleMat: THREE.MeshStandardMaterial | null = null;
/** The agility course's weave poles: a line of striped poles down one lane (change lanes to pass). */
function weavePoles(len: number): THREE.Object3D {
  poleMat ??= new THREE.MeshStandardMaterial({ map: stripes(['#ffffff', '#e8423a', '#ffffff', '#2f6fd6'], true, 8), roughness: 0.6 });
  const g = new THREE.Group();
  const n = 6;
  for (let i = 0; i < n; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 10), poleMat);
    p.position.set((i % 2 ? 0.14 : -0.14), 0.575, -(i * len) / (n - 1));
    g.add(p);
  }
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, len + 0.3), mat(0xdedad0));
  base.position.set(0, 0.025, -len / 2);
  g.add(base);
  shadowAll(g);
  return g;
}
let tunnelMat: THREE.MeshStandardMaterial | null = null;
/** The agility tunnel: a blue fabric tube across the course (slide through it). */
function tunnel(len: number): THREE.Object3D {
  tunnelMat ??= new THREE.MeshStandardMaterial({ map: stripes(['#2f6fd6', '#2a63c2'], false, 12), roughness: 0.75, side: THREE.DoubleSide });
  const g = new THREE.Group();
  const r = 0.78;
  // the top half of a tube lying along the trail, its far end at -len
  const geo = new THREE.CylinderGeometry(r, r, len, 28, 1, true, Math.PI / 2, Math.PI);
  geo.rotateX(Math.PI / 2);
  const tube = new THREE.Mesh(geo, tunnelMat);
  tube.position.set(0, 0, -len / 2);
  // as wide as the trail (from the side, just round the pet's line, or it would fill the screen)
  tube.scale.x = side() ? 1.15 : (PATH_W * 0.5) / r;
  g.add(tube);
  // dark hoops at both ends
  for (const z of [0, -len]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 8, 28, Math.PI), mat(0x1d3f7a));
    hoop.position.z = z;
    hoop.scale.x = tube.scale.x;
    g.add(hoop);
  }
  shadowAll(g);
  g.add(slideCue());
  return g;
}
let awningMat: THREE.MeshStandardMaterial | null = null;
const awningGreen = new THREE.MeshStandardMaterial({ color: 0x3f8f4a, roughness: 0.8, side: THREE.DoubleSide });
const awningCream = new THREE.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.8, side: THREE.DoubleSide });
/** A shop awning out over the sidewalk on two posts (slide under it). */
function awning(): THREE.Object3D {
  awningMat ??= new THREE.MeshStandardMaterial({ map: stripes(['#3f8f4a', '#f4ead2'], false, 10), roughness: 0.8, side: THREE.DoubleSide });
  const g = new THREE.Group();
  // across the sidewalk (from the side, only out to just past the pet's line, or it would fill the screen)
  const x0 = -PATH_W / 2 - 0.2, x1 = side() ? 1.1 : PATH_W / 2 + 0.2;
  const w = x1 - x0, cx = (x0 + x1) / 2;
  // (a slim roof and a short scalloped flap: a deep one looked like a solid striped wall from behind)
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.6), awningMat);
  top.position.set(cx, 1.16, 0.32);
  top.rotation.x = 0.3;
  g.add(top);
  const n = Math.round(w / 0.42);
  for (let i = 0; i < n; i++) {
    const half = new THREE.Mesh(new THREE.CircleGeometry(w / n / 2, 14, Math.PI, Math.PI), i % 2 ? awningGreen : awningCream);
    half.position.set(x0 + ((i + 0.5) * w) / n, 1.07, 0.62);
    g.add(half);
  }
  g.add(slideCue());
  for (const x of side() ? [x0] : [x0, x1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.25, 8), M.metal);
    post.position.set(x, 0.62, 0.6);
    g.add(post);
  }
  shadowAll(g);
  return g;
}
/** A springboard in one lane: run up it for a big jump. The gold one leads to the secret sky run. */
function springboard(gold = false): THREE.Object3D {
  if (side()) {
    const c = paintedCard(gold ? 'art/props/springboard-gold.webp' : 'art/props/springboard.webp', 0.45, 1.15);
    faceCamera(c);
    return c;
  }
  const g = new THREE.Group();
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 1.6), new THREE.MeshStandardMaterial({ map: stripes(gold ? ['#ffe58a', '#f0a800'] : ['#f2b632', '#e0582c'], true, 6), roughness: gold ? 0.3 : 0.6, emissive: gold ? 0x6a4300 : 0 }));
  ramp.position.set(0, 0.22, -0.8);
  ramp.rotation.x = 0.28;
  const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.38, 12), mat(gold ? 0xffc21a : 0xd43c3c, 0.4));
  spring.position.set(0, 0.19, -1.35);
  g.add(ramp, spring);
  shadowAll(g);
  return g;
}
/** A duck and her three ducklings, waddling across the trail to the right (turned round when they go left). */
function ducks(): THREE.Object3D {
  const g = new THREE.Group();
  const family = [[0.7, 0.72, 80 / 68], [-0.05, 0.4, 44 / 36], [-0.55, 0.38, 44 / 36], [-1.0, 0.36, 44 / 36]];
  for (const [x, h, aspect] of family) {
    const c = paintedCard(h > 0.5 ? 'art/props/hz-duck.webp' : 'art/props/hz-duckling.webp', h, h * aspect);
    c.position.x = x;
    g.add(c);
  }
  shadowAll(g);
  return g;
}
/** A painted obstacle on a card in each lane it covers (its Meshy model takes over once made). */
function cards(src: string, h: number, aspect: number, lanes: number): THREE.Object3D {
  const g = new THREE.Group();
  const w = Math.min(h * aspect, T.laneW - 0.1);
  for (let i = 0; i < lanes; i++) {
    const c = paintedCard(src, h * (w / (h * aspect)), w);
    c.position.x = (i - (lanes - 1) / 2) * T.laneW;
    faceCamera(c);
    g.add(c);
  }
  return g;
}
/**
 * A Meshy prop in each lane it covers, or the painting on cards. turn: true keeps its front to the camera
 * (things with a face, like the agility jump), otherwise it stands at any angle. w: its width (m), stretched.
 */
function models(name: string, h: number, lanes: number, card: () => THREE.Object3D, turn = false, w?: number): THREE.Object3D {
  if (!PROPS[name]) return card();
  const g = new THREE.Group();
  for (let i = 0; i < lanes; i++) {
    const o = prop(name, h, w)!;
    o.position.x = (i - (lanes - 1) / 2) * T.laneW;
    o.rotation.y = turn ? (PROP_YAW[name] ?? 0) + (side() ? Math.PI / 2 : 0) + (Math.random() - 0.5) * 0.3 : Math.random() * 6.28;
    g.add(o);
  }
  return g;
}

/**
 * Every obstacle: how it's drawn and cleared. clear: 'jump' (bumps while lower than h m), 'slide' (only
 * a slide gets under it), 'either' (jump or slide), 'flat' (jump a puddle), 'lane' (a line of poles down a
 * lane: change lanes). span 'path': across the whole trail; wide / two: the chance it covers all three
 * lanes or two (behind view); len: how far it runs down the trail (m).
 */
interface KindDef { clear: 'jump' | 'slide' | 'either' | 'flat' | 'lane'; h?: number; span?: 'path'; wide?: number; two?: number; len?: number; make: (lanes: number) => THREE.Object3D }
const KINDS: Record<Kind3d, KindDef> = {
  fence: { clear: 'jump', h: 0.5, wide: 0.4, make: (n) => fence(n) },
  puddle: { clear: 'flat', two: 0.5, make: (n) => puddle(n) },
  branch: { clear: 'either', span: 'path', make: () => branch() },
  rock: { clear: 'jump', h: 0.45, make: (n) => models('rock', 0.55, n, () => cards('art/props/rock.webp', 0.55, 1.4, n)) },
  log: { clear: 'jump', h: 0.4, two: 0.4, make: (n) => models('log', 0.45, n, () => cards('art/props/log.webp', 0.5, 128 / 68, n), true, 1.0) },
  stump: { clear: 'jump', h: 0.4, make: (n) => models('stump', 0.5, n, () => cards('art/props/stump.webp', 0.55, 84 / 72, n)) },
  'agility-bar': { clear: 'jump', h: 0.5, wide: 0.35, make: (n) => models('agility', 0.75, n, () => cards('art/props/agility-bar.webp', 0.75, 148 / 92, n), true, 1.2) },
  tyre: { clear: 'jump', h: 0.3, make: (n) => models('tyre', 1.3, n, () => cards('art/props/tyre.webp', 1.3, 132 / 152, n), true) },
  weave: { clear: 'lane', two: 0.45, len: 4.2, make: (n) => {
    if (side()) return cards('art/props/weave.webp', 0.8, 192 / 84, 1);
    const g = new THREE.Group();
    for (let i = 0; i < n; i++) { const w = weavePoles(4.2); w.position.x = (i - (n - 1) / 2) * T.laneW; g.add(w); }
    return g;
  } },
  'agility-tunnel': { clear: 'slide', span: 'path', len: 2.4, make: () => tunnel(2.4) },
  cone: { clear: 'jump', h: 0.45, two: 0.3, make: (n) => models('cone', 0.6, n, () => cards('art/props/cone.webp', 0.62, 68 / 88, n)) },
  trashcan: { clear: 'jump', h: 0.55, make: (n) => models('trashcan', 0.75, n, () => cards('art/props/trashcan.webp', 0.8, 68 / 92, n)) },
  hydrant: { clear: 'jump', h: 0.45, make: (n) => models('hydrant', 0.62, n, () => cards('art/props/hydrant.webp', 0.66, 56 / 76, n), true) },
  sign: { clear: 'jump', h: 0.55, make: (n) => models('sign', 0.9, n, () => cards('art/props/sign.webp', 0.95, 72 / 88, n), true) },
  mailbox: { clear: 'jump', h: 0.6, make: (n) => models('mailbox', 0.9, n, () => cards('art/props/mailbox.webp', 0.95, 76 / 104, n), true) },
  awning: { clear: 'slide', span: 'path', make: () => awning() },
  ducks: { clear: 'jump', h: 0.45, two: 1, make: () => ducks() },
};

const obstacles: Obstacle[] = [];
const treats: Treat[] = [];
const boneTex = load('art/props/bone.webp');
const boneMat = new THREE.SpriteMaterial({ map: boneTex });

/** How long a treat is (m). */
const TREAT_W = 0.42;
function laneX(l: number) { return (l - 1) * T.laneW; }

/** The dark line round a treat (m). */
const OUTLINE_M = 0.024;
const boneLook: { plain?: THREE.Object3D; gold?: THREE.Object3D } = {};
/** The bone in a deeper toasted color (or gold) with a dark line round it, so it stands out on dirt and grass. */
function outlinedBone(gold: boolean): THREE.Object3D {
  const key = gold ? 'gold' : 'plain';
  if (boneLook[key]) return boneLook[key];
  const o = PROPS.bone.clone();
  const size = PROPS.bone.userData.size as THREE.Vector3;
  o.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  o.traverse((c) => { if ((c as THREE.Mesh).isMesh) meshes.push(c as THREE.Mesh); });
  for (const mesh of meshes) {
    const m = (mesh.material as THREE.MeshStandardMaterial).clone();
    m.color.multiply(new THREE.Color(gold ? 0xffc21a : 0xffc07a));
    if (gold) { m.emissiveMap = null; m.emissive.setHex(0x7a4a00); }
    mesh.material = m;
    // (the same shape in dark brown, a little fatter and inside out: only its rim shows)
    const w = (OUTLINE_M * Math.max(size.x, size.y, size.z)) / TREAT_W / mesh.getWorldScale(new THREE.Vector3()).x;
    const line = new THREE.MeshBasicMaterial({ color: 0x3a1d08, side: THREE.BackSide });
    line.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${w.toFixed(5)};`);
    };
    line.customProgramCacheKey = () => `outline${w.toFixed(5)}`;
    mesh.add(new THREE.Mesh(mesh.geometry, line));
  }
  return (boneLook[key] = o);
}
/** The Meshy biscuit bone as a treat: lying across, about as long as the painted one, centred so it turns in place. */
function boneTreat(gold = false): THREE.Object3D | null {
  const src = PROPS.bone;
  if (!src) return null;
  const size = src.userData.size as THREE.Vector3;
  const inner = outlinedBone(gold).clone();
  inner.position.y = -size.y / 2;
  const mid = new THREE.Group();
  mid.add(inner);
  mid.scale.setScalar(TREAT_W / Math.max(size.x, size.y, size.z));
  // (Meshy stood it on one end: lay it down)
  if (size.y > size.x && size.y > size.z) mid.rotation.z = Math.PI / 2;
  const g = new THREE.Group();
  g.add(mid);
  g.rotation.x = 0.35;
  return g;
}
function addTreats(lane: number, z: number, n: number, arc = false, rise = 1.2, gap = 1.3, low = 0.45, gold = 0) {
  for (let i = 0; i < n; i++) {
    // the Meshy biscuit bone, turning slowly (the painted bone on a card until it has loaded)
    const bone = boneTreat(!!gold);
    const s: THREE.Object3D = bone ?? new THREE.Sprite(boneMat);
    if (bone) bone.rotation.y = Math.random() * 6;
    else s.scale.set(TREAT_W, TREAT_W * 0.58, 1);
    if (gold) s.scale.multiplyScalar(1.5);
    const tz = z - i * gap;
    const y = arc ? low + Math.sin((i / (n - 1)) * Math.PI) * rise : low;
    s.position.set(laneX(lane), y, tz);
    scene.add(s);
    treats.push({ lane, z: tz, y, x: laneX(lane), obj: s, got: false, gold });
  }
  // (the golden one is a bonus: it doesn't count for the treat star, as in 2D)
  if (gold) return;
  S.treatsAll += n;
  // a letter that's due takes the place of one of them (not over a springboard, on a ledge or on the bus, where it's easily missed)
  if (rise < 2 && low < 1.6) letterInto(treats[treats.length - (arc ? Math.ceil(n / 2) : 1)]);
}

function pickKind(): Kind3d {
  const all = Object.entries(L.obstacles) as [Kind3d, number][];
  let r = Math.random() * all.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of all) if ((r -= w) < 0) return k;
  return all[0][0];
}
/** Stands an obstacle on the trail; returns how far it runs down it (m). */
function addObstacle(kind: Kind3d, lane: number, lanes: number, z: number): number {
  const K = KINDS[kind];
  const obj = K.make(lanes);
  obj.position.set(laneX(lane), 0, z);
  obj.userData.lanes = lanes;
  obj.userData.x = laneX(lane);
  scene.add(obj);
  const len = K.len && !(kind === 'weave' && side()) ? K.len : 0;
  const o: Obstacle = { kind, lane, z, obj, hit: false, len };
  if (kind === 'ducks') {
    o.vx = lane > 1 ? -DUCK_V : DUCK_V;
    obj.scale.x = Math.sign(o.vx);
    obj.userData.lanes = 1.7; // (the family is a little narrower than two lanes)
  }
  obstacles.push(o);
  S.lastEnd = S.dist - z + len;
  signFor(kind, obj);
  return len;
}
function spawn(z: number) {
  if (L.springs && Math.random() < L.springs) { spawnSpring(z); return; }
  const kind = pickKind();
  const K = KINDS[kind];
  let lanes = 1, lane = Math.floor(Math.random() * 3);
  if (side()) {
    // one line, as in the 2D levels
    lane = 1;
    lanes = K.span === 'path' ? 3 : 1;
  } else if (K.span === 'path' || (K.wide && Math.random() < K.wide)) { lanes = 3; lane = 1; }
  else if (K.two && Math.random() < K.two) { lanes = 2; lane = Math.random() < 0.5 ? 0.5 : 1.5; }
  const len = addObstacle(kind, lane, lanes, z);
  if (kind === 'ducks') return;
  const power = powerDue(z);
  // treats: over a jump in an arc, or a line in a free lane
  if (power || Math.random() < (L.treats ?? BONUS.treatChance)) {
    const covered = (l: number) => Math.abs(l - lane) < lanes / 2;
    const free = side() ? 1 : [0, 1, 2].filter((l) => !covered(l))[0] ?? Math.floor(Math.random() * 3);
    // (three over a jump, all higher than the obstacle, and a line that ends well before the next one: from
    // behind, a low treat in front of an obstacle hid it)
    const row = L.treatRow ?? 4;
    const over = (l: number) => addTreats(l, z + 1.2, side() ? row - 1 : 3, true, 0.25, side() ? 3.6 / (row - 1) : 1.2, kind === 'tyre' ? 1.5 : side() ? 1 : 1.15);
    // (a power bone takes the place of all the treats there, so there's never more on the trail)
    if (power) {
      if (K.clear === 'jump' && lanes === 1 && Math.random() < 0.5) addPower(lane, z, 1.45);
      else addPower(free, z - 4 - len, 0.65);
    } else if (K.clear === 'jump' && lanes === 1) over(lane);
    else if (K.clear === 'jump' && Math.random() < 0.5) over(side() ? 1 : Math.floor(Math.random() * 3));
    else addTreats(free, z - 4 - len, row, false, 0, 1.1);
  }
}
// ---------- the bonuses on the trail: power bones, letters ----------
const pics: Record<string, THREE.SpriteMaterial> = {};
/** One of the 2D game's pictures, h m tall, always facing the camera. */
function pic(name: string, h: number, faint = false): THREE.Sprite {
  const m = (pics[name + faint] ??= new THREE.SpriteMaterial({ map: load(`art/props/${name}.webp`), fog: false, toneMapped: false, transparent: true, depthWrite: false, opacity: faint ? 0.55 : 1 }));
  const s = new THREE.Sprite(m);
  s.scale.setScalar(h);
  return s;
}
/** Whether a power bone is due at z. */
const powerDue = (z: number) => S.dist - z >= P.nextAt;
/** Which bonus comes next: any but the last one, and not a bubble while one is on. */
function nextPower(at: number): PowerKind {
  P.nextAt = at + POWER_EVERY_M[0] + Math.random() * (POWER_EVERY_M[1] - POWER_EVERY_M[0]);
  const can = POWER_KINDS.filter((k) => k !== P.last && k !== P.kind && !(k === 'shield' && P.shield));
  return (P.last = can[Math.floor(Math.random() * can.length)]);
}
/** A glowing power bone with its bonus's badge: run through it. */
function addPower(lane: number, z: number, y: number) {
  const power = nextPower(S.dist - z);
  const g = new THREE.Group();
  const badge = pic(`pw-${power}`, 0.42);
  // (up at its corner, and a little nearer the camera)
  badge.position.set(side() ? 0.05 : 0.3, 0.3, side() ? -0.3 : 0.05);
  badge.renderOrder = 1;
  g.add(pic('power-bone', 0.95), badge);
  g.position.set(laneX(lane), y, z);
  scene.add(g);
  treats.push({ lane, z, y, x: laneX(lane), obj: g, got: false, power });
}
/** Turns a treat into the next letter that's due there. It no longer counts as a treat. */
function letterInto(t: Treat) {
  const due = P.letters[0];
  if (!due || S.dist - t.z < due.at) return;
  P.letters.shift();
  scene.remove(t.obj);
  t.letter = due.ch;
  // (one found on an earlier run shows faintly, unless today's replay chest is still to win)
  t.obj = pic(`letter-${due.ch}`, 0.62, letters.found.includes(due.ch) && letters.again === undefined);
  t.y = Math.max(t.y, 0.6);
  t.obj.position.set(t.x, t.y, t.z);
  scene.add(t.obj);
  S.treatsAll--;
}
function addPad(kind: Pad, obj: THREE.Object3D, lane: number, z: number, len = 0): Obstacle {
  obj.position.set(laneX(lane), 0, z);
  obj.userData.lanes = 1;
  obj.userData.x = laneX(lane);
  scene.add(obj);
  const o: Obstacle = { kind, lane, z, obj, hit: false, len };
  obstacles.push(o);
  return o;
}
/** A springboard: run up it for a big jump, with treats along the jump. */
function spawnSpring(z: number) {
  const lane = side() ? 1 : Math.floor(Math.random() * 3);
  // (the second one of the run is gold, in a level that has one)
  const gold = !!L.gold && ++S.springs === 2;
  addPad('spring', springboard(gold), lane, z).gold = gold;
  addTreats(lane, z - 1.5, 7, true, 2.3, 1.35, 0.5);
  S.lastEnd = S.dist - z + S.cruise * 0.9;
}

// ---------- the levels' big features: climbing ledges, the bus, speed strips, the gold springboard ----------
// As in the 2D levels (src/scenes/game/rides.ts and extras.ts). A deck is something the pet can run on top of, a
// ledge or the bus: it lands on one from above and jumps up through it from below, so a missed jump is never a bump.
interface Deck { z: number; len: number; h: number; lane: number; obj: THREE.Object3D }
const decks: Deck[] = [];
const isPad = (k: Obstacle['kind']): k is Pad => k === 'spring' || k === 'strip' || k === 'hop';
/** A foot that comes down this little below a ledge's top still gets up on it (m). */
const STEP_UP = 0.28;
const DUCK_V = 0.55;
/** The height of what's under the pet, with its feet at y: the highest deck it is over, or the trail (0). */
function floorAt(y: number): number {
  let f = 0;
  for (const d of decks) {
    if (d.z < -0.3 || d.z - d.len > 0.3 || d.h > y + STEP_UP) continue;
    if (side() || Math.abs(S.x - laneX(d.lane)) < 0.75) f = Math.max(f, d.h);
  }
  return f;
}
function dropDeck(d: Deck) { scene.remove(d.obj); }
function clearDecks() {
  decks.forEach(dropDeck);
  decks.length = 0;
  bus = null;
}

/** Ledges (side view): how high, how long and how far to the next one, in seconds of running. The low road runs in front of them. */
const LEDGES = [{ h: 0.95, s: 1.0 }, { h: 1.6, s: 1.0 }, { h: 2.2, s: 1.5 }, { h: 2.2, s: 1.2 }];
const LEDGE = { gapS: 0.22, x: -0.95, w: 1.2, face: 0.6, golden: 100 };
const ledgeLane = () => 1 + LEDGE.x / T.laneW;
let ledgeTop: THREE.MeshStandardMaterial | null = null;
let pillarMat: THREE.MeshStandardMaterial | null = null;
/** A stone ledge on pillars, `len` m long, its top h m over the trail. It follows the hill under it (at: m from the start). */
function ledge(at: number, len: number, h: number): THREE.Object3D {
  const g = new THREE.Group();
  const bent = (geo: THREE.BufferGeometry, m: THREE.Material) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + hillAt(at - pos.getZ(i)) - hillAt(at));
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, m));
  };
  // (with a little light of its own: the ends and pillars face away from the sun)
  pillarMat ??= new THREE.MeshStandardMaterial({ map: load('art/props/ledge-pillar-rock.webp'), emissiveMap: load('art/props/ledge-pillar-rock.webp'), emissive: 0x6a6a6a, roughness: 1 });
  // the grass on top, the rock under it, and Elon's painted ledge along the front in pieces: its left end, middles, its right end
  if (!ledgeTop) {
    const t = load('art/horizon/hz-ground-meadow.webp').clone();
    ledgeTop = new THREE.MeshStandardMaterial({ map: tiled(t, [0.5, 2.5]), roughness: 1 });
  }
  const segs = Math.ceil(len);
  const top = new THREE.PlaneGeometry(LEDGE.w, len, 1, segs);
  top.rotateX(-Math.PI / 2);
  top.translate(LEDGE.x, h, -len / 2);
  bent(top, ledgeTop);
  const rock = new THREE.BoxGeometry(LEDGE.w - 0.1, LEDGE.face * 0.7, len - 0.3, 1, 1, segs);
  rock.translate(LEDGE.x - 0.05, h - 0.02 - LEDGE.face * 0.35, -len / 2);
  bent(rock, pillarMat);
  const px = LEDGE.face / 80; // (m per px of the pictures, 80 px high)
  const n = Math.max(1, Math.round((len - 128 * px) / (160 * px)));
  const mid = (len - 128 * px) / n;
  let z = 0;
  const face = (name: string, w: number) => {
    const p = new THREE.PlaneGeometry(w, LEDGE.face, 3, 1);
    p.rotateY(Math.PI / 2);
    // (the painted grass tips stand a little over the edge)
    p.translate(LEDGE.x + LEDGE.w / 2, h + 0.07 - LEDGE.face / 2, z - w / 2);
    bent(p, (cardMats[name] ??= new THREE.MeshStandardMaterial({ map: load(`art/props/ledge-rock-${name}.webp`), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 })));
    z -= w;
  };
  face('l', 64 * px);
  for (let i = 0; i < n; i++) face(`m${i % 3}`, mid);
  face('r', 64 * px);
  for (const k of len > 9 ? [0.22, 0.78] : [0.5]) {
    const tall = h - LEDGE.face * 0.6 + 0.6;
    const p = new THREE.BoxGeometry(0.5, tall, 0.5);
    // (the picture is 88 x 600: only as much of its height as keeps its stones in shape)
    const uv = p.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (1 - uv.getY(i)) * Math.min(1, tall / 3.4));
    p.translate(LEDGE.x - 0.1, tall / 2 - 0.6, -len * k);
    bent(p, pillarMat);
  }
  shadowAll(g);
  return g;
}
/** Ledges in steps up to a high road with treats and a golden one at its end; the low road has things to jump. */
function putClimb(at: number, v: number): number {
  let d = at;
  const lows: number[] = [];
  LEDGES.forEach((st, i) => {
    const len = st.s * v;
    const z = S.dist - d;
    const obj = ledge(d, len, st.h);
    obj.position.set(0, shapeAt(z).y, z);
    scene.add(obj);
    decks.push({ z, len, h: st.h, lane: ledgeLane(), obj });
    if (i > 0) {
      const last = i === LEDGES.length - 1;
      const n = Math.floor(len / 2.2);
      addTreats(ledgeLane(), z - len * 0.4, Math.max(2, n - 2), false, 0, (len * 0.5) / Math.max(2, n - 2), st.h + 0.45);
      if (last) addTreats(ledgeLane(), z - len + 0.6, 1, false, 0, 1, st.h + 0.5, LEDGE.golden);
    }
    if (i === 1 || i === 2) lows.push(d + len * 0.5);
    d += len + LEDGE.gapS * v;
  });
  const jumps = (Object.keys(L.obstacles) as Kind3d[]).filter((k) => KINDS[k].clear === 'jump');
  for (const low of lows) addObstacle(jumps[Math.floor(Math.random() * jumps.length)], 1, 1, S.dist - low);
  return d + v * 0.5;
}
/** Where the pet runs across the trail in the side view: back onto the line of the ledges while it's up there. */
function shelf(dt: number): number {
  const up = floorAt(S.y) > 0 || (S.air && S.floor > 0);
  return THREE.MathUtils.clamp((up ? LEDGE.x : 0), S.x - dt * 7, S.x + dt * 7);
}
/** Whether to jump now for the next ledge (the checks' bot). */
function climbNext(): boolean {
  return side() && decks.some((d) => d.z < -0.3 && d.h - S.y < 1.1 && -d.z / S.speed < 0.3);
}

// The bus waits at its stop in the right lane, with a springboard behind it. On the roof the pet rides over whatever
// is on the street, then hops off as the bus drives on. A pet that stays in the other lanes runs past it.
const BUS = { len: 5.6, w: 1.45, roof: 1.85, board: 1.9, rideM: 75, k: 1.3, lane: 2, treats: 12, at: 2.1 };
let bus: { deck: Deck; phase: 'stop' | 'ride' | 'off'; left: number; v: number; told: boolean } | null = null;
let busModel: THREE.Object3D | null = null;
/** A teal bus with its windows lit, a cream band, and a wooden roof rack (the 2D level's bus, all round). Its back at z = 0. */
function makeBus(): THREE.Object3D {
  if (busModel) return busModel;
  const g = new THREE.Group();
  const teal = mat(0x2f86a6, 0.45), cream = mat(0xf0d7a4, 0.6), dark = mat(0x23282c, 0.7), wood = mat(0xa5642f, 0.7);
  const glass = new THREE.MeshStandardMaterial({ color: 0xffc766, emissive: 0xffa02e, emissiveIntensity: 0.55, roughness: 0.25 });
  const red = new THREE.MeshStandardMaterial({ color: 0xd62d20, emissive: 0x9a1008, roughness: 0.4 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff0b8, emissive: 0xffd870, roughness: 0.3 });
  const { w, len, roof } = BUS;
  const y0 = 0.32, h = roof - y0, r = 0.2;
  const sh = new THREE.Shape();
  sh.moveTo(-w / 2, y0); sh.lineTo(w / 2, y0); sh.lineTo(w / 2, y0 + h - r);
  sh.absarc(w / 2 - r, y0 + h - r, r, 0, Math.PI / 2, false);
  sh.absarc(-w / 2 + r, y0 + h - r, r, Math.PI / 2, Math.PI, false);
  const body = new THREE.ExtrudeGeometry(sh, { depth: len - 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelOffset: -0.05, bevelSegments: 4, curveSegments: 10 });
  body.translate(0, 0, -len + 0.06);
  g.add(new THREE.Mesh(body, teal));
  const box = (bw: number, bh: number, bl: number, m: THREE.Material, x: number, y: number, z: number) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bl), m);
    b.position.set(x, y, z);
    g.add(b);
    return b;
  };
  box(w + 0.02, 0.12, len + 0.01, cream, 0, 0.86, -len / 2);
  // the back: a wide window, lights, a bumper
  box(w * 0.74, 0.5, 0.03, dark, 0, 1.3, 0.0); box(w * 0.68, 0.43, 0.04, glass, 0, 1.3, 0.005);
  for (const s of [-1, 1]) { box(0.16, 0.13, 0.04, red, s * (w / 2 - 0.16), 0.66, 0.005); box(0.18, 0.14, 0.04, lamp, s * (w / 2 - 0.2), 0.62, -len - 0.005); }
  box(w + 0.04, 0.14, 0.12, dark, 0, 0.4, 0.02); box(w + 0.04, 0.14, 0.12, dark, 0, 0.4, -len - 0.02);
  box(w * 0.8, 0.55, 0.03, glass, 0, 1.3, -len);
  // the sides: a row of windows, and wheels
  const wn = 6, ww = (len - 0.7) / wn;
  for (const s of [-1, 1]) {
    for (let i = 0; i < wn; i++) {
      const z = -0.35 - ww * (i + 0.5);
      box(0.02, 0.5, ww - 0.08, dark, s * (w / 2 + 0.002), 1.28, z); box(0.03, 0.43, ww - 0.15, glass, s * (w / 2 + 0.003), 1.28, z);
    }
    for (const z of [-1.1, -len + 1.1]) {
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 28), dark);
      tyre.rotation.z = Math.PI / 2; tyre.position.set(s * (w / 2 - 0.08), 0.34, z);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.24, 20), M.stone);
      hub.rotation.z = Math.PI / 2; hub.position.copy(tyre.position);
      g.add(tyre, hub);
    }
    // the roof rack's rails
    box(0.05, 0.05, len - 0.7, wood, s * (w / 2 - 0.12), roof + 0.13, -len / 2);
    for (let i = 0; i < 5; i++) box(0.05, 0.12, 0.05, wood, s * (w / 2 - 0.12), roof + 0.06, -0.4 - (i * (len - 0.8)) / 4);
  }
  for (let i = 0; i < 9; i++) box(w - 0.3, 0.03, 0.12, wood, 0, roof - 0.005, -0.5 - (i * (len - 1)) / 8);
  shadowAll(g);
  return (busModel = g);
}
function putBus(at: number, v: number): number {
  const z = S.dist - at;
  addPad('hop', springboard(), BUS.lane, z);
  const obj = makeBus();
  scene.add(obj);
  const deck: Deck = { z: z - BUS.board, len: BUS.len, h: BUS.roof, lane: BUS.lane, obj };
  decks.push(deck);
  bus = { deck, phase: 'stop', left: BUS.rideM, v: 0, told: false };
  obj.visible = true;
  // the other lanes go on as usual for a pet that runs past it
  const end = at + BUS.rideM + 12;
  fillLanes(at + 16, end - v, [0, 1]);
  return end;
}
/** Puts things to jump, one lane wide, in some of the lanes of a stretch of the trail. */
function fillLanes(from: number, to: number, lanes: number[]) {
  const kinds = (Object.keys(L.obstacles) as Kind3d[]).filter((k) => KINDS[k].clear === 'jump' && !KINDS[k].span);
  for (let d = from; d < to; d += gap() + 4) {
    const l = lanes[Math.floor(Math.random() * lanes.length)];
    addObstacle(kinds[Math.floor(Math.random() * kinds.length)], l, 1, S.dist - d);
    if (Math.random() < 0.5) addTreats(lanes.find((q) => q !== l) ?? l, S.dist - d - (lanes.length > 1 ? 0 : 5), 3);
  }
}
/** The bus fills its lane: no stepping into it from beside it, or off it during the ride. */
function busInWay(l: number): boolean {
  if (!bus || bus.phase === 'off') return false;
  if (bus.phase === 'ride') return true;
  return l === BUS.lane && bus.deck.z > -BUS.board - 0.6 && bus.deck.z - BUS.len < 0.8;
}
function boardBus() {
  if (!bus || bus.phase !== 'stop') return;
  bus.phase = 'ride';
  S.vy = Math.sqrt(2 * tune().gravity * (BUS.roof + 0.75 - S.y)); S.air = true; S.slideLeft = 0; S.floor = BUS.roof;
  startJump(0.8);
  pop('All aboard the bus!');
  sound('spring');
  event('ride');
  addTreats(BUS.lane, -12, BUS.treats, false, 0, (BUS.rideM - 20) / BUS.treats, BUS.roof + 0.45);
}
function updateDecks(step: number, dt: number) {
  if (bus) {
    const d = bus.deck;
    if (bus.phase === 'stop') {
      d.z += step;
      if (!bus.told && d.z > -38) { bus.told = true; pop(S.lane === BUS.lane ? 'Bus stop! Hop on!' : 'Bus stop on the right! ➜'); popTimer = 1.8; }
    } else if (bus.phase === 'ride') {
      // it pulls away with the pet over its roof
      d.z += Math.min(step, (BUS.at - d.z) * Math.min(1, dt * 6));
      if ((bus.left -= step) <= 0) {
        bus.phase = 'off';
        pop('Our stop! Hop off!');
        sound('jump');
        if (!S.air) startJump(1);
        S.air = true; S.vy = Math.max(S.vy, 5.5); S.slideLeft = 0;
      }
    } else {
      bus.v = Math.min(16, bus.v + 34 * dt);
      d.z -= bus.v * dt;
      if (d.z < -120) { dropDeck(d); decks.splice(decks.indexOf(d), 1); bus = null; }
    }
  }
  for (let i = decks.length - 1; i >= 0; i--) {
    const d = decks[i];
    if (d !== bus?.deck) d.z += step;
    shapeAt(d.z);
    const rock = d === bus?.deck && bus.phase !== 'stop' ? Math.sin(S.time * 9) * 0.012 : 0;
    d.obj.position.set((d === bus?.deck ? laneX(d.lane) : 0) + SH.x, SH.y + rock, d.z);
    if (d.z - d.len > 8) { dropDeck(d); decks.splice(i, 1); if (d === bus?.deck) bus = null; }
  }
}

/** A speed strip in one lane: a burst of speed with a line of treats after it. */
const STRIP = { len: 6.6, s: 2.6, k: ZOOMIES_SPEED, treats: 10 };
let stripMat: THREE.MeshBasicMaterial | null = null;
function putStrip(at: number, v: number): number {
  stripMat ??= new THREE.MeshBasicMaterial({ map: load('art/props/speed-strip.webp'), transparent: true, alphaTest: 0.3, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -8 });
  const lane = Math.floor(Math.random() * 3);
  const geo = new THREE.PlaneGeometry(STRIP.len, 1.05);
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(Math.PI / 2); // (its arrows point down the trail)
  geo.translate(0, 0.02, -STRIP.len / 2);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, stripMat));
  addPad('strip', g, lane, S.dist - at, STRIP.len);
  addTreats(lane, S.dist - at - STRIP.len - 3, STRIP.treats, false, 0, 2.4);
  const end = at + STRIP.len + STRIP.s * STRIP.k * v;
  fillLanes(at + 10, end - v * 0.5, [0, 1, 2].filter((l) => l !== lane));
  return end;
}
/** A strip runs under the pet, or it reaches the board at the bus stop. */
function runOnto(o: Obstacle) {
  if (o.hit) return;
  if (o.kind === 'hop') {
    if (o.z > -0.5 && o.z < 1.2 && S.lane === o.lane) { o.hit = true; boardBus(); }
  } else if (o.z > 0 && o.z - o.len < 0 && !S.air && Math.abs(S.x - laneX(o.lane)) < 0.7) {
    o.hit = true;
    startPower('zoomies', STRIP.s * 1000, 'Speed strip! Zoom!'); // (a short burst of them, as in 2D)
    sound('spring');
  }
}
/** How much faster the pet runs now, eased: with the Zoomies (a strip's too), or on the bus. */
function rushing(dt: number): number {
  const want = bus?.phase === 'ride' ? BUS.k : 1;
  S.rushK += (want - S.rushK) * Math.min(1, dt * 5);
  // (the view opens up a little at speed)
  const k = Math.max(S.rushK, P.factor), fov = 52 + (k - 1) * 26;
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
  return k;
}

const FEATURES: Record<Feature3d['kind'], (at: number, v: number) => number> = { climb: putClimb, bus: putBus, strip: putStrip };
const FEATURE_M = { climb: 80, bus: BUS.rideM + 30, strip: 60 };
/** Puts the next feature on the trail once it's due, with a clear stretch before and after it. */
function putFeature(at: number, v: number): boolean {
  const f = S.feats.find((q) => at >= q.at);
  if (!f) return false;
  const start = Math.max(at, S.lastEnd + v * 1.4);
  // (never into the last stretch to the ball)
  if (start + FEATURE_M[f.kind] > T.goal - 30) { S.feats.splice(S.feats.indexOf(f), 1); return false; }
  const end = FEATURES[f.kind](start, v);
  const [a, b] = L.features!.find((q) => q.kind === f.kind)!.every;
  f.at = end + a + Math.random() * (b - a);
  S.lastEnd = end;
  S.nextSpawn = end - S.dist + v * 0.9;
  return true;
}

/** The ducks cross at a waddle once they're near, and stop at the far side. */
function waddle(o: Obstacle, dt: number) {
  if (o.z < -26) return;
  if (!S.signed.includes('ducks')) { S.signed.push('ducks'); pop('Ducks crossing! Jump or steer around'); popTimer = 1.6; }
  const x = THREE.MathUtils.clamp((o.obj.userData.x as number) + o.vx! * dt, -T.laneW / 2, T.laneW / 2);
  o.obj.userData.x = x;
  o.lane = x / T.laneW + 1;
  o.obj.children.forEach((c, i) => {
    c.position.y = Math.abs(Math.sin(S.time * 9 + i)) * 0.04;
    c.rotation.z = Math.sin(S.time * 9 + i) * 0.07;
  });
}

// A jump that comes down right on a springboard is a super bounce, and the gold one throws the pet off the top of the
// screen to the 2D game's secret sky run (SkyScene). The run waits meanwhile, then the pet drops back in.
const SKY_Y = 9;
let goToSky: (() => Promise<number>) | null = null;
let onSuperBounce: () => string = () => 'Super bounce!';
function superBounce(o: Obstacle): boolean {
  if (o.gold && o.z > -34 && !S.signed.includes('gold')) { S.signed.push('gold'); pop('A gold springboard! Land a jump right on it'); popTimer = 2; }
  if (!S.air || S.vy >= 0 || S.y > 0.5 || Math.abs(o.z) > 0.9 || Math.abs(S.x - laneX(o.lane)) > 0.7) return false;
  o.hit = true;
  S.sky = !!o.gold && !!goToSky;
  S.vy = S.sky ? 26 : tune().springV * 1.2;
  S.slideLeft = 0; S.safe = 0; S.floor = 0;
  startJump(0.6);
  pop(S.sky ? 'Super bounce! Up, up and away…' : onSuperBounce());
  popTimer = 1.8;
  sound('spring'); sound('ding');
  event('spring');
  return true;
}
async function skyRun() {
  S.sky = false;
  S.paused = true;
  active = false;
  cancelAnimationFrame(raf);
  root.style.display = 'none';
  const n = await goToSky!().catch(() => 0);
  root.style.display = 'block';
  S.paused = false;
  active = true;
  // back in from the top of the screen, with nothing to bump into on the way down
  S.y = 5; S.vy = 0; S.air = true;
  for (let i = obstacles.length - 1; i >= 0; i--) if (obstacles[i].z > -S.speed * 2) { scene.remove(obstacles[i].obj); obstacles.splice(i, 1); }
  event('sky');
  pop(n ? `Secret sky run! +${n} treats` : 'Back down!');
  popTimer = 2;
  clock.getDelta();
  raf = requestAnimationFrame(frame);
  if (document.hidden) pause3d(true);
}

// ---------- warning signs ----------
// The 2D game's painted signs. So they never clutter the trail (Don, Dec 25): one on screen at a time, the
// jump sign only for the first of each kind of obstacle in a run, the slide sign every time, and each one
// fades away as the pet gets close.
const SIGN_ART = { jump: 'art/props/warn-jump.webp', duck: 'art/props/warn-duck.webp' };
const warnSign = new THREE.Sprite(new THREE.SpriteMaterial({ map: load(SIGN_ART.jump), fog: false, toneMapped: false, transparent: true, depthWrite: false }));
load(SIGN_ART.duck);
warnSign.visible = false;
warnSign.renderOrder = 6;
scene.add(warnSign);
let signOn: THREE.Object3D | null = null;
/** Gives a new obstacle its sign, if it gets one. */
function signFor(kind: Kind3d, obj: THREE.Object3D) {
  const clear = kind === 'weave' && side() ? 'jump' : KINDS[kind].clear;
  if (clear === 'lane') return;
  if (clear === 'slide' || clear === 'either') { obj.userData.sign = 'duck'; obj.userData.signY = kind === 'branch' ? 1.75 : 1.65; return; }
  if (S.signed.includes(kind)) return;
  S.signed.push(kind);
  obj.userData.sign = 'jump';
  obj.userData.signY = Math.max(0.95, new THREE.Box3().setFromObject(obj).max.y - obj.position.y + 0.5);
}
/** Bigger the further off it is (from behind), so it can be read, and never huge up close. */
const signSize = (z: number) => (side() ? 1 : 0.8 * THREE.MathUtils.clamp((4 - z) / 10, 0.8, 2.6));
/** Shows the sign of the next thing on the trail: an obstacle's, or the "Hold" label of a place to stop. */
function showSign(dt: number) {
  const m = warnSign.material;
  let next: Obstacle | null = null;
  if (S.playing && !calling()) for (const o of obstacles) {
    if (o.hit || !o.obj.userData.sign || -o.z / (S.cruise + (o.v ?? 0)) < 0.3 || o.z < -45) continue;
    if (!next || o.z > next.z) next = o;
  }
  const sp = nextSpot();
  const spotOn = !!sp && S.playing && !calling() && sp.z > -45 && (!next || sp.z > next.z);
  for (const s of spots) s.label.visible = s === sp && spotOn;
  if (spotOn) next = null;
  if ((next?.obj ?? null) !== signOn) {
    signOn = next?.obj ?? null;
    m.opacity = 0;
    if (next) { m.map = load(SIGN_ART[next.obj.userData.sign as 'jump' | 'duck']); m.needsUpdate = true; }
  }
  warnSign.visible = !!next;
  if (!next) return;
  const k = signSize(next.z);
  warnSign.scale.set(k, (k * 104) / 88, 1);
  warnSign.position.copy(next.obj.position);
  warnSign.position.y += (next.obj.userData.signY as number) + (k - 0.6) * 0.55;
  m.opacity = Math.min(m.opacity + dt / 0.15, THREE.MathUtils.smoothstep(-next.z / (S.cruise + (next.v ?? 0)), 0.3, 0.65));
}

// ---------- places to stop: sniff spots and neighbors with treats ----------
interface Spot { kind: 'sniff' | 'greet'; /** the letter buried here */ letter: string; lane: number; z: number; x: number; obj: THREE.Object3D; ring: THREE.Mesh; label: THREE.Sprite; cue: boolean; done: boolean; t: number; frames: THREE.Object3D[]; sparks: THREE.Object3D[]; prize: THREE.Object3D | null; from: THREE.Vector3 }
const spots: Spot[] = [];
/** The place to stop the pet is coming to (or has only just passed). */
const nextSpot = () => spots.find((s) => !s.done && s.z + STOP.gap < STOP.past) ?? null;
const HOLD_TEXT = { sniff: 'Hold to sniff!', greet: 'Hold to stop!' };
const HOLD_BACK = '#8a5f12';
const words: Record<string, THREE.CanvasTexture> = {};
/** A word on a rounded label. */
function wordTex(text: string, back: string): THREE.CanvasTexture {
  const key = text + back;
  if (words[key]) return words[key];
  const c = document.createElement('canvas');
  c.width = 384; c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = back; g.strokeStyle = '#ffffff'; g.lineWidth = 6;
  // (a pill shape: arcs, not roundRect, which older phones don't have)
  g.beginPath(); g.arc(48, 48, 43, Math.PI / 2, Math.PI * 1.5); g.arc(336, 48, 43, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#ffffff'; g.font = 'bold 48px "Trebuchet MS", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 192, 51, 330);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return (words[key] = t);
}
const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd64a, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 });
let sparkle: THREE.SpriteMaterial | null = null;
/** A four-pointed gold star. */
function sparkMat(): THREE.SpriteMaterial {
  if (sparkle) return sparkle;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 9 : 29; g.lineTo(32 + Math.sin(a) * r, 32 - Math.cos(a) * r); }
  g.closePath();
  g.fillStyle = '#ffe45c'; g.strokeStyle = '#a35f00'; g.lineWidth = 4; g.lineJoin = 'round';
  g.fill(); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return (sparkle = new THREE.SpriteMaterial({ map: t, fog: false, toneMapped: false }));
}
function spawnSpot(kind: 'sniff' | 'greet', z: number) {
  const obj = new THREE.Group();
  const right = Math.random() < 0.5;
  const lane = side() ? 1 : kind === 'greet' ? (right ? 2 : 0) : Math.floor(Math.random() * 3);
  const frames: THREE.Object3D[] = [], sparks: THREE.Object3D[] = [];
  let x = laneX(lane), prize: THREE.Object3D | null = null;
  if (kind === 'sniff') {
    const c = paintedCard('art/props/sniff-spot.webp', 0.7, (0.7 * 152) / 60);
    faceCamera(c);
    obj.add(c);
    // (big gold sparkles over it: brown earth on a brown trail is hard to spot)
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Sprite(sparkMat());
      g.position.set(side() ? 0.1 : (i - 1.5) * 0.38, 0.4 + (i % 2) * 0.32, side() ? (i - 1.5) * 0.38 : 0.1);
      sparks.push(g);
      obj.add(g);
    }
  } else {
    // (at the edge of the sidewalk, his waving hand toward the trail, holding out a treat)
    x = (right ? 1 : -1) * (PATH_W / 2 + 0.05);
    for (const n of [0, 1]) {
      const c = paintedCard(`art/critters/person-${n}.webp`, 1.7, (1.7 * 70) / 128);
      c.scale.x = right ? 1 : -1;
      frames.push(c);
      obj.add(c);
    }
    prize = boneTreat() ?? new THREE.Sprite(boneMat);
    prize.scale.multiplyScalar(1.2);
    scene.add(prize);
  }
  // the glow on the trail where the pet stops
  const ring = new THREE.Mesh(new THREE.CircleGeometry(0.75, 28), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.scale.y = 1.5;
  ring.position.set(laneX(lane) - x, 0.025, STOP.gap * 0.6);
  ring.renderOrder = 1;
  obj.add(ring);
  obj.position.set(x, 0, z);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: wordTex(HOLD_TEXT[kind], HOLD_BACK), fog: false, toneMapped: false, transparent: true, depthWrite: false }));
  label.visible = false;
  label.renderOrder = 6;
  scene.add(obj, label);
  // (one letter a run is buried, under the first sniff spot)
  const letter = kind === 'sniff' ? P.buried : '';
  if (letter) P.buried = '';
  spots.push({ kind, letter, lane, z, x, obj, ring, label, cue: false, done: false, t: 0, frames, sparks, prize, from: new THREE.Vector3() });
}
function dropSpot(s: Spot) {
  scene.remove(s.obj, s.label);
  if (s.prize) scene.remove(s.prize);
}
function clearSpots() { for (const s of spots) dropSpot(s); spots.length = 0; }
type Letters = { found: string; again?: string; got: (ch: string) => string };
const noLetters = (): Letters => ({ found: '', got: (ch) => `You found the letter ${ch}!` });
/** The F-E-T-C-H letters found on this level, and what to say when one is picked up (the game saves it). again: those
 * picked up again this run, while today's replay chest can still be won. */
let letters = noLetters();
/** A letter picked up on the trail or dug up. */
function gotLetter(ch: string) {
  const had = letters.found.includes(ch);
  if (had) {
    points(10);
    // (nothing more to win with it)
    if (letters.again === undefined || letters.again.includes(ch)) { sound('treat'); return; }
    letters.again += ch;
  } else letters.found += ch;
  sound('letter');
  pop(letters.got(ch), 1.8);
  if (had && [...LETTERS].every((c) => letters.again!.includes(c))) letters.again = undefined;
  showLetters();
}
function showLetters() {
  root.querySelectorAll('.fetch i').forEach((el, i) => {
    const got = letters.found.includes(LETTERS[i]);
    const pale = got && letters.again !== undefined && !letters.again.includes(LETTERS[i]);
    el.className = pale ? 'pale' : got ? 'got' : '';
  });
}
/** The pet has stopped at the spot: it digs up what's buried, or the neighbor gives it the treat. */
function arrive(s: Spot) {
  s.done = true; s.t = 0;
  if (down) down.done = true; // (the hold has done its job: lifting the finger isn't a tap)
  if (s.kind === 'greet') {
    S.stand = STOP.greetS;
    sound('greet');
    points(STOP.greetBonus); S.treatsAll++; gotTreat();
    s.from.copy(s.prize!.position);
    pop(`${isCat ? 'Good kitty!' : 'Good pup!'} +${STOP.greetBonus}`);
    return;
  }
  S.stand = STOP.sniffS;
  sound('sniff');
  // the buried letter, or, as in 2D, gold treats or a power bone
  if (s.letter) {
    s.prize = pic(`letter-${s.letter}`, 0.62);
    gotLetter(s.letter);
  } else if (Math.random() < 0.5) {
    s.prize = boneTreat(true) ?? new THREE.Sprite(boneMat);
    s.prize.scale.multiplyScalar(1.7);
    points(STOP.goldBonus);
    pop(`Buried treasure! +${STOP.goldBonus}`);
  } else {
    s.prize = pic('power-bone', 0.95);
    pop('A buried power bone!');
    // (it comes on as the pet sets off again)
    P.soon = { kind: nextPower(S.dist), in: STOP.sniffS };
  }
  popTimer = STOP.sniffS + 0.6;
  s.prize.visible = false;
  scene.add(s.prize);
}
function updateSpots(step: number, dt: number) {
  ringMat.opacity = 0.55 + Math.sin(S.time * 8) * 0.2;
  for (const s of spots) {
    s.z += step; s.t += dt;
    // a buried letter that was run past isn't lost: it turns up on the trail later
    if (!s.done && s.letter && s.z + STOP.gap >= STOP.past) { P.letters.unshift({ ch: s.letter, at: 0 }); s.letter = ''; }
    // (the glow lies along the hill)
    if (L.hills) s.ring.rotation.x = -Math.PI / 2 + Math.atan(shapeAt(s.z - 0.5).y - shapeAt(s.z + 0.5).y);
    shapeAt(s.z);
    s.obj.position.set(s.x + SH.x, SH.y, s.z);
    s.ring.visible = !s.done;
    s.sparks.forEach((g, i) => { g.visible = !s.done; g.scale.setScalar(0.3 + 0.1 * Math.sin(S.time * 7 + i * 2)); });
    s.frames.forEach((f, i) => { f.visible = Math.floor(S.time * 3) % 2 === i; });
    if (!s.done) {
      const near = (-s.z - STOP.gap) / S.cruise < 1.2;
      if (near !== s.cue) {
        s.cue = near;
        s.label.material.map = wordTex(near ? 'Hold now!' : HOLD_TEXT[s.kind], near ? '#c83c1e' : HOLD_BACK);
      }
      const k = signSize(s.z) * 2.5;
      s.label.scale.set(k, k / 4, 1);
      s.label.position.set(s.x * (s.kind === 'greet' ? 0.85 : 1) + SH.x, SH.y + (s.kind === 'greet' ? 2.05 : 1.15) + k * 0.12, s.z);
    }
    if (s.prize && s.kind === 'greet') {
      if (!s.done) { s.prize.position.set(s.x * 0.88 + SH.x, 1.0 + SH.y, s.z + 0.15); s.prize.rotation.y += dt * 2.2; } else {
        // it hops from his hand to the pet's mouth
        const k = Math.min(1, s.t / 0.4);
        s.prize.position.lerpVectors(s.from, mouth.set(S.x, T.petH * 0.75, -bodyHalf), k);
        s.prize.position.y += Math.sin(k * Math.PI) * 0.5;
        s.prize.visible = k < 1;
      }
    } else if (s.prize) {
      // sniff, sniff, then it pops up out of the ground
      const k = THREE.MathUtils.clamp((s.t - 0.55) / 0.35, 0, 1);
      s.prize.visible = s.t > 0.55 && s.t < 1.9;
      s.prize.position.set(s.x + SH.x, SH.y + 0.2 + 1.35 * k * (2 - k), s.z);
      s.prize.rotation.y += dt * 3;
    }
  }
  while (spots.length && spots[0].z > 7) dropSpot(spots.shift()!);
}

// ---------- cleared obstacles: the mini-challenges and the dog show's judges ----------
/** One of the level's mini-challenges (src/challenges.ts), as the run shows it. */
export interface Goal3d { text: string; n: number; count: number; done: boolean }
let goals: () => Goal3d[] = () => [];
/** Tells the game what happened (the events of challenges.ts); returns what to say when it finishes a challenge. */
let onEvent: (ev: string) => string | undefined = () => undefined;
let goalsT = 0;
let goalsWas = '';
function showGoals(seconds: number) {
  const list = goals();
  const html = list.map((g) => `<span${g.done ? ' class="done"' : ''}>${g.done ? '✔' : '🎯'} ${g.text} ${Math.min(g.n, g.count)}/${g.count}</span>`).join('');
  if (html === goalsWas) return;
  goalsWas = html;
  $('goals3').innerHTML = html;
  $('goals3').classList.toggle('on', !!html);
  goalsT = seconds;
}
function event(ev: string) {
  const say = onEvent(ev);
  if (say) { pop(say); popTimer = 1.8; }
  showGoals(2.5);
}
/** Watches how the pet gets past an obstacle, and counts it once it's behind: jumped over or slid under, without a bump. */
function watchClear(o: Obstacle) {
  if (o.passed || !(o.kind in KINDS)) return;
  const kind = o.kind as Kind3d;
  if (o.hit) { o.passed = true; return; }
  if (o.z < HIT_FROM) return;
  if (o.z - o.len <= HIT_TO) {
    if (!inLane(o)) return;
    if (S.floor > 0) o.how = 'no'; // (went by overhead, on a ledge or the bus)
    else if (hitTest(o)) o.how = 'no'; // (ran through it while still blinking from a bump)
    else if (o.how !== 'no') o.how = S.slideLeft > 0 && S.y < 0.3 ? 'duck' : 'jump';
    return;
  }
  o.passed = true;
  const poles = KINDS[kind].clear === 'lane' && !o.how; // (weave poles are cleared by running round them)
  if (o.how === 'jump' || o.how === 'duck') event(`${o.how}:${kind}`);
  if (L.judges && kind !== 'cone' && (poles || o.how === 'jump' || o.how === 'duck')) judge();
}
const SCORES = ['9.0', '9.5', '9.5', '10', '10'];
/** The judges hold up a score, as in the 2D dog show: 10 points for a 10, else 5. */
function judge() {
  const score = SCORES[Math.floor(Math.random() * SCORES.length)];
  points(score === '10' ? 10 : 5);
  if (score === '10') sound('ding');
  const j = $('judge');
  j.textContent = score;
  j.style.color = score === '10' ? '#d6402b' : '';
  j.classList.remove('on');
  void j.offsetWidth; // (starts the animation over)
  j.classList.add('on');
}

// ---------- the lane lesson ----------
// The 2D game's tutorial doesn't teach lanes. The first run in the behind view starts with a clear stretch and
// shows how to change lanes until the player has done it.
const LANES_KEY = 'fetch-dash-3d-lanes';
const LESSON_M = 40; // the clear stretch (m) before the first obstacle, on top of the usual one
let lesson = false;
function lanesKnown(): boolean {
  try { return localStorage.getItem(LANES_KEY) === '1'; } catch { return true; }
}
function startLesson() {
  lesson = !side() && !B.on && !lanesKnown();
  if (lesson) {
    const touch = window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    $('lesson').innerHTML = touch ? '<i>👆</i>Swipe left or right to change lanes' : '<i>◀ ▶</i>Press ← or → to change lanes';
  }
  $('lesson').classList.toggle('on', lesson);
}
function endLesson() {
  if (!lesson) return;
  lesson = false;
  $('lesson').classList.remove('on');
}
function laneLearned() {
  if (!lesson) return;
  endLesson();
  pop('That\'s it!');
  try { localStorage.setItem(LANES_KEY, '1'); } catch { /* (asked again next time) */ }
}

// ---------- the boss steals the ball at the end of a level ----------
// As in the 2D game (updateThief in bossChase.ts): before a boss that isn't beaten yet, it rolls in once the ball is
// in sight, grabs it and is off with it. The pet still finishes the level, and the chase comes next.
let thief: Boss3d | null = null;
const TH = { phase: 'wait' as 'wait' | 'in' | 'grab' | 'out' | 'gone', t: 0, x: 0, z: 0 };
const THIEF = { aheadS: 2.1, inS: 1.0, grabS: 0.65, outV: 11 };
function updateThief(step: number, dt: number) {
  if (!thief || B.on || TH.phase === 'gone') return;
  const left = T.goal - S.dist;
  if (TH.phase === 'wait') {
    if (!S.playing || !ball.visible || left > S.cruise * THIEF.aheadS) return;
    Object.assign(TH, { phase: 'in', t: 0, x: side() ? 0 : -6 });
    setBossCart(thief);
    bossArt(thief.art.ride);
    bossCard.rotation.z = 0;
    faceCamera(bossObj);
    bossObj.visible = true;
    pop(`Hey! It's ${thief.short}!`);
    sound('throw');
  }
  TH.t += dt;
  if (TH.phase === 'in') {
    // from the side of the street to the ball (in the side view, from ahead)
    const k = Math.min(1, TH.t / THIEF.inS), e = k * (2 - k);
    TH.x = side() ? 0 : -6 + (ball.userData.x + 6) * e;
    TH.z = side() ? -left - 14 * (1 - e) : -left;
    if (k === 1) {
      Object.assign(TH, { phase: 'grab', t: 0 });
      S.stolen = true;
      bossArt(thief.art.throw);
      pop(`${thief.short} stole the ball!`);
      popTimer = 1.8;
      sound('dizzy');
    }
  } else {
    TH.z += step;
    if (TH.phase === 'grab' && TH.t > THIEF.grabS) { TH.phase = 'out'; bossArt(thief.art.ride); }
    if (TH.phase === 'out') TH.z -= (S.speed + THIEF.outV) * dt;
  }
  shapeAt(TH.z);
  bossObj.position.set(TH.x + SH.x, SH.y + Math.abs(Math.sin(TH.t * 6)) * 0.06, TH.z);
  if (S.stolen) { ball.scale.setScalar(0.5); ball.position.set(TH.x + SH.x + 0.35, bossObj.position.y + 1.1, TH.z + 0.25); }
  if (TH.z < -90) { bossObj.visible = ball.visible = false; TH.phase = 'gone'; }
}

/** Every run starts these afresh. */
function resetExtras() {
  goalsT = 0; goalsWas = '';
  $('goals3').classList.remove('on');
  $('judge').classList.remove('on');
  endLesson();
  TH.phase = 'wait';
}

// ---------- the ball at the end ----------
const ball = new THREE.Group();
{
  // a tennis ball: fuzzy yellow-green felt with the white seam curving round it, painted on a canvas
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d4ec3a';
  g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = ['#c3dc2c', '#e2f55a', '#b9d12a'][i % 3];
    g.globalAlpha = 0.35;
    g.fillRect(Math.random() * 512, Math.random() * 256, 2, 2);
  }
  g.globalAlpha = 1;
  g.strokeStyle = '#fbfbf2';
  g.lineWidth = 9;
  g.beginPath();
  for (let x = 0; x <= 512; x += 4) {
    const y = 128 + Math.sin((x / 512) * Math.PI * 4) * 62;
    if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.4, 32, 20), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }));
  ball.add(b);
  ball.position.y = 0.3;
  ball.visible = false;
  shadowAll(ball);
  scene.add(ball);
}

// ---------- the critter that dashes across: squirrel, rabbit or cat ----------
// The Meshy squirrel (rigged, running), or the critter's painting on a card (rabbit and cat until their
// models are made, and the squirrel until it has loaded).
const squirrel = new THREE.Group();
const CRITTER_ART = { squirrel: 'art/critters/squirrel.webp', rabbit: 'art/critters/rabbit.webp', cat: 'art/critters/streetcat.webp' };
const CRITTER_NAME = { squirrel: 'Squirrel', rabbit: 'Rabbit', cat: 'Cat' };
const squirrelCard = new THREE.Sprite(new THREE.SpriteMaterial({ map: load(CRITTER_ART.squirrel) }));
squirrelCard.scale.set(0.9, 0.65, 1);
squirrelCard.position.y = 0.0;
squirrel.add(squirrelCard);
squirrel.visible = false;
scene.add(squirrel);
type Critter = keyof typeof CRITTER_ART;
const critterModel: Partial<Record<Critter, THREE.Object3D>> = {};
const critterMixer: Partial<Record<Critter, THREE.AnimationMixer>> = {};
/** Puts the level's critter in the group: its Meshy model, or its painting on a card. */
function setCritter() {
  const model = critterModel[L.critter];
  squirrel.clear();
  if (model) { squirrel.add(model); return; }
  squirrelCard.material.map = load(CRITTER_ART[L.critter]);
  squirrelCard.material.needsUpdate = true;
  squirrelCard.scale.set(L.critter === 'rabbit' ? 0.75 : 0.9, L.critter === 'rabbit' ? 0.68 : 0.65, 1);
  squirrel.add(squirrelCard);
}
// The rigged Meshy critters, each with a run clip. (Game sizes: easy to spot, like the painted ones.)
const CRITTER_GLB: Record<Critter, { file: string; key: string; h: number; speed: number }> = {
  squirrel: { file: 'squirrel.glb', key: 'fd_squirrel', h: 0.8, speed: 1.6 },
  rabbit: { file: 'rabbit.glb', key: 'fd_rabbit', h: 0.7, speed: 1.5 },
  cat: { file: 'cat.glb', key: 'fd_cat', h: 0.75, speed: 1.4 },
};
for (const [name, c] of Object.entries(CRITTER_GLB) as [Critter, typeof CRITTER_GLB[Critter]][]) {
  loadGlb(`${MODELS_BASE}${c.file}`, c.key).then((g) => {
    const m = g.scene;
    const box = new THREE.Box3().setFromObject(m);
    const k = c.h / (box.max.y - box.min.y);
    m.scale.setScalar(k);
    m.position.y = -box.min.y * k - 0.35; // (the group rides 0.35 up for the card's hop)
    m.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    critterModel[name] = m;
    if (L?.critter === name) setCritter();
    const mixer = new THREE.AnimationMixer(m);
    critterMixer[name] = mixer;
    const run = g.animations.find((a) => /run/i.test(a.name)) ?? g.animations[0];
    if (run) mixer.clipAction(run).setEffectiveTimeScale(c.speed).play();
  }).catch(() => { /* the painted card stays */ });
}

// ---------- life in the park: butterflies, a gopher at its hole, a bird gliding over ----------
const butterflyTex = load('art/critters/butterfly-top.webp');
function butterfly(): THREE.Object3D {
  const g = new THREE.Group();
  const body = new THREE.Group();
  const wing = (s: number) => {
    // each wing is half the painting, hinged on the body
    const t = butterflyTex.clone();
    t.repeat.set(0.5, 1);
    t.offset.set(s < 0 ? 0 : 0.5, 0);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.38), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, alphaTest: 0.1 }));
    m.position.x = s * 0.13;
    const hinge = new THREE.Group();
    hinge.add(m);
    hinge.rotation.x = -Math.PI / 2;
    return hinge;
  };
  const L = wing(-1), R = wing(1);
  body.add(L, R);
  g.add(body);
  const seed = Math.random() * 10;
  g.userData.live = (t: number) => {
    const f = Math.sin(t * 22 + seed) * 1.1;
    L.rotation.y = f; R.rotation.y = -f;
    body.position.set(Math.sin(t * 1.3 + seed) * 0.7, 0.9 + Math.sin(t * 2.1 + seed) * 0.35, Math.cos(t * 0.9 + seed) * 0.6);
    body.rotation.y = Math.sin(t * 0.7 + seed) * 1.5;
  };
  return g;
}
function gopherHole(): THREE.Object3D | null {
  // (the hole keeps its own shape: sized by its width, never stretched)
  const ds = PROPS.den?.userData.size as THREE.Vector3 | undefined;
  const den = ds ? prop('den', (1.7 * ds.y) / ds.x) : null, gopher = prop('gopher', 0.9);
  if (!den || !gopher) return null;
  const g = new THREE.Group();
  g.add(den, gopher);
  g.userData.rare = true;
  const seed = Math.random() * 10;
  g.userData.live = (t: number) => {
    // pops up as the pet comes along (its hole only turns up now and then), looks round, and
    // ducks back down just before the pet goes by
    const z = g.position.z;
    const up = THREE.MathUtils.clamp((z + 38) / 4, 0, 1) * THREE.MathUtils.clamp(-z / 2, 0, 1);
    gopher.position.y = -0.9 + up * 0.95;
    gopher.visible = up > 0.02;
    gopher.rotation.y = Math.sin(t * 1.5 + seed) * 0.6;
  };
  return g;
}
const bird = new THREE.Group();
bird.visible = false;
scene.add(bird);
let birdT = 6;
function flyBird(dt: number) {
  if (!bird.children.length && PROPS.bird) bird.add(prop('bird', 0.55)!);
  if (!bird.children.length) return;
  birdT -= dt;
  if (birdT > 0) { bird.visible = false; return; }
  // glides across the trail ahead, from one side to the other, in about 4 seconds
  const p = -birdT / 4;
  if (p > 1) { birdT = 7 + Math.random() * 8; return; }
  const dir = bird.userData.dir ?? 1;
  if (p < dt / 4 + 0.001) bird.userData.dir = Math.random() < 0.5 ? -1 : 1;
  bird.visible = true;
  const side = view === 'side';
  bird.position.set(side ? -4 + p * 2 : dir * (-8 + p * 16), 2.3 + Math.sin(p * Math.PI) * 0.9, side ? -4 - dir * (-8 + p * 16) : -10 - p * 3);
  // (head first: the Meshy bird faces -Z)
  bird.rotation.set(Math.sin(p * 12) * 0.12, side ? (dir > 0 ? Math.PI : 0) : dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
}

// ---------- the pet ----------
const pet = new THREE.Group();
scene.add(pet);
let mixer: THREE.AnimationMixer | null = null;
let runAct: THREE.AnimationAction | null = null;
let jumpAct: THREE.AnimationAction | null = null;
// A jump in three parts (Meshy's wolf jump: start, loop, end): takeoff, held in the air, landing.
let jumpLoopAct: THREE.AnimationAction | null = null;
let jumpEndAct: THREE.AnimationAction | null = null;
let landT = 0; // seconds of the landing clip left before the run takes over again
let jumpPhase = 0;
// Two tails on one run (Don, Dec 20): a pet with a second run clip for speed (Meshy's wolf run) keeps the
// dog run's tail, held up, at a steady pace, and takes the wolf's trailing tail as it gets fast.
let tailUpAct: THREE.AnimationAction | null = null;
let tailFastAct: THREE.AnimationAction | null = null;
/** Trail speeds (m/s) where the tail starts to drop and where it's fully the fast run's. */
const TAIL_SPEEDS = [10, 13.5];
const onlyTracks = (clip: THREE.AnimationClip, keep: (name: string) => boolean, name: string) =>
  new THREE.AnimationClip(name, clip.duration, clip.tracks.filter((t) => keep(t.name)));
const isTail = (track: string) => /^tail/.test(track);
// Short-necked breeds keep the dog run's head and neck (Don, Dec 21: the wolf run drops the head below
// the shoulders, which stretched the bulldog's neck into folds of extra skin).
const DOG_HEAD = new Set(['bulldog', 'frenchie', 'mastiff', 'pug', 'bully']);
const isHead = (track: string) => /^(neck|head|jaw|ear)/.test(track);
let headAct: THREE.AnimationAction | null = null;
/**
 * The fastest the legs cycle (strides a second). Past it a short-legged pet takes longer strides instead
 * of faster ones, as real dogs do at a gallop; matching the ground exactly made the dachshund and corgi
 * scurry (Don, Dec 21: "the Dachshund looks to be running a bit too fast").
 */
const MAX_STRIDE_HZ = 4;
// Dec 24 (Don's list of fixes from the 12-pet video):
/** Pets jump compact: the run stays mixed into the air pose (the wolf's leap reared the corgi and Chewy
 * nearly upright at takeoff and stretched them long and flat). Share of the run kept. */
const JUMP_RUN_MIX = 0.8;
/** How much of a hill's slope tilts the body (the rest is taken up by the legs, so a long pet isn't a board). */
const SLOPE_TILT = 0.7;
/** A bump's flinch (s): head and shoulders dip, the body rocks back, then the run takes over again. */
const FLINCH_S = 0.35;
let pose: PetPose | null = null;
let isCat = false;
/** A cat's own run, jump and landing, made in code; it plays no clips (null: every other pet). */
let cat: CatMotion | null = null;
let bodyHalf = 0.4; // half the pet's length (m)
let lookNow = 0, bodyLook = 0, flinchT = 0, tailLiftNow = 0, slopePitch = 0, leapPitch = 0;
/** Each clip's lift (m) that keeps its paws out of the ground (groundLift); mixed by the clips' weights. */
const lifts = new Map<THREE.AnimationAction, number>();
function liftNow(): number {
  let y = 0;
  // (only clips that are playing: an action that hasn't played yet still says weight 1)
  // (weights over 1 in all are shared out by the mixer, so the lifts are too)
  let w = 0;
  for (const [a, l] of lifts) if (a.isScheduled() && a.enabled) { y += a.getEffectiveWeight() * l; w += a.getEffectiveWeight(); }
  return y / Math.max(1, w);
} // 0 running, 1 takeoff, 2 in the air (loop), 3 landing
/** Root motion forwards or sideways would drag the pet off its spot: keep only the bounce. */
function inPlace(clip: THREE.AnimationClip): THREE.AnimationClip {
  for (const t of clip.tracks) {
    if (!/^root\.position$/.test(t.name)) continue;
    const v = t.values;
    for (let i = 0; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; }
  }
  return clip;
}
function startJump(scale: number) {
  cat?.jump(S.vy, tune().jumpV);
  if (!jumpAct || !runAct) return;
  landT = 0;
  jumpPhase = 1;
  jumpLoopAct?.stop(); jumpEndAct?.stop();
  if (jumpLoopAct) {
    // every pet since Dec 25 (Don: Chewy stood bolt upright, then stretched long and flat); it skips the wolf's takeoff (it rears up nearly upright) and goes straight into the air pose
    jumpLoopAct.reset().fadeIn(0.1).play();
    jumpPhase = 2;
    return;
  }
  jumpAct.reset().setEffectiveTimeScale(scale).fadeIn(0.08).play();
  // a long takeoff (the leopard's crouches first) starts near its end: the leap comes at once
  const d = jumpAct.getClip().duration;
  if (jumpLoopAct && d > 0.4) jumpAct.time = d - 0.4;
  runAct.fadeOut(0.08);
}
function land() {
  cat?.land();
  if (!jumpAct || !runAct) return;
  if (jumpEndAct) {
    // the landing plays briefly (its first part: paws down, body absorbs), then the run picks up
    jumpEndAct.reset().setEffectiveTimeScale(1.4).fadeIn(0.06).play();
    (jumpPhase === 2 ? jumpLoopAct! : jumpAct).fadeOut(0.06);
    runAct.fadeOut(0.06);
    landT = 0.2;
    jumpPhase = 3;
  } else { runAct.reset().fadeIn(0.1).play(); jumpAct.fadeOut(0.1); jumpPhase = 0; }
}
/** The parts of a three-part jump take over from each other. */
function jumpParts(dt: number) {
  if (!runAct) return;
  if (jumpPhase === 1 && jumpLoopAct && jumpAct && jumpAct.time >= jumpAct.getClip().duration - 0.02) {
    jumpLoopAct.reset().fadeIn(0.08).play(); jumpAct.fadeOut(0.08);
    jumpPhase = 2;
  }
  if (jumpPhase === 3 && (landT -= dt) <= 0) { runAct.reset().fadeIn(0.15).play(); jumpEndAct?.fadeOut(0.15); jumpPhase = 0; }
}
// Natural motion (petMotion.ts): smoothed clips, paws that plant, steady head, trailing ears and tail.
// The test page can turn it off (?motion=off) to compare with Meshy's clips as they come.
const petMotionOn = { on: new URLSearchParams(location.search).get('motion') !== 'off' };
/** Natural motion on or off (the test page's switch); the pet reloads on its next preview or run. */
export function setPetMotion(on: boolean): void {
  if (petMotionOn.on !== on) { petMotionOn.on = on; petLoaded = ''; }
}
export const petMotion = () => petMotionOn.on;
let motion: PetMotion | null = null;
let stride = 0; // run clip time scale per m/s that keeps the paws planted (0: use the old formula)
// The slide is a pose made in code on the Meshy quadruped rig: a belly slide with the front legs
// stretched forward, back legs out behind and the tail flat. Meshy has no dog slide clip, and its
// leopard clips pull a small dog out of shape. SLIDE_POSE values are turns (radians) on each bone's own
// axes, after its rest pose; drop is how far the body sinks, as a share of the pet's height.
const SLIDE_POSE: Record<string, [number, number, number]> = { neck_01: [0.35, 0, 0], tail1: [-0.8, 0, 0] };
/** How far the head turns to its rest pose in the slide (0 to 1). */
const SLIDE_HEAD = 0.7;
// The legs are aimed instead (Dec 21): Meshy's rigs differ from breed to breed (no upper front leg bone
// on the Lab, no upper legs at all on the Dachshund), so fixed turns stood some pets' legs straight down
// and pushed them into the ground. Each leg turns at the shoulder or hip until it points this way
// (pet's own space, +z ahead), the directions the first pose gave the Chihuahua and Chewy.
const SLIDE_LEGS: [string, number, number][] = [
  ['frontToeL', -0.42, 0.9], ['frontToeR', -0.42, 0.9], ['rearToeL', -0.08, -1], ['rearToeR', -0.08, -1],
];
/** Each leg's turn (bone -> local quaternion) that aims it as SLIDE_LEGS says, from the pose it's in now. */
function aimLegs(model: THREE.Object3D): Map<THREE.Object3D, THREE.Quaternion> {
  const out = new Map<THREE.Object3D, THREE.Quaternion>();
  model.updateMatrixWorld(true);
  const mq = model.getWorldQuaternion(new THREE.Quaternion());
  for (const [name, y, z] of SLIDE_LEGS) {
    const toe = model.getObjectByName(name);
    if (!toe) continue;
    const chain: THREE.Object3D[] = [];
    for (let b = toe.parent; b && b !== model && !/^(chest|spine|hips|root)/.test(b.name); b = b.parent) chain.unshift(b);
    // a front leg turns below its shoulder blade, when the rig has one more bone there
    const pivot = /^front/.test(name) && chain.length > 2 ? chain[1] : chain[0];
    if (!pivot?.parent) continue;
    const cur = toe.getWorldPosition(new THREE.Vector3()).sub(pivot.getWorldPosition(new THREE.Vector3())).normalize();
    const own = cur.clone().applyQuaternion(mq.clone().invert()); // in the pet's space; keeps its spread
    const want = new THREE.Vector3(own.x, y, z).normalize().applyQuaternion(mq);
    const world = new THREE.Quaternion().setFromUnitVectors(cur, want).multiply(pivot.getWorldQuaternion(new THREE.Quaternion()));
    out.set(pivot, pivot.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
  }
  return out;
}
const SLIDE_DROP = 0.38;
/** How far (m) this pet drops into its slide: SLIDE_DROP at most, less if that would put it in the ground. */
let slideDrop = 0;
const slideBones: { bone: THREE.Object3D; target: THREE.Quaternion; pos: THREE.Vector3; share?: number }[] = [];
/** The model's standing pose (as it was made), for when it stops; its front legs dig at a sniff spot. */
const restBones: { bone: THREE.Object3D; rest: THREE.Quaternion; pos: THREE.Vector3 }[] = [];
let digLegs: THREE.Object3D[] = [];
let neckN = 1;
let standW = 0; // 0 = running, 1 = standing
let slideW = 0; // 0 = running, 1 = full slide pose
let modelY = 0;
let model: THREE.Object3D | null = null;
/** What the Loading card says while the models download (about 25 MB the first time, then kept on the phone). */
const gettingText = () => `Getting the 3D trail ready: ${Math.round((propsDone / PROP_NAMES.length) * 100)}%`;
let baseScale = 1;
const blob = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 }));
blob.renderOrder = 2; // (over the trail and puddles, as the puddle's)
blob.rotation.x = -Math.PI / 2;
blob.position.y = 0.02;
scene.add(blob);

// A page that can't serve .glb files (the shared test link) sets window.__fdPetGlb
// to the model as base64 in a script instead.
// (only the chihuahua: the stock breeds come from the models site, or __fdGlb on the test link)
function loadPet(name: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
  const b64 = name === 'chihuahua' ? (window as unknown as { __fdPetGlb?: string }).__fdPetGlb : undefined;
  if (!b64) return loadGlb(`${PETS_BASE}${name}.glb`, `fd_${name}`);
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new GLTFLoader().parseAsync(bin.buffer, '');
}
let petLoaded = '';
/** A pet longer than 1 / PET_LONG times its height is sized by its length instead. */
const PET_LONG = 0.6;
const petKey = (name: string, coat?: Coat3d) => (coat ? name + JSON.stringify(coat) : name);
/** Paints the pet's coat again: phones can drop the graphics card's memory while the app is in the background. */
let repaint: (() => void) | undefined;
let freeCoat: (() => void) | undefined;
canvas.addEventListener('webglcontextrestored', () => repaint?.());
const setPet = (name: string, coat?: Coat3d) => loadPet(name).then((g) => {
  if (model) pet.remove(model);
  pet.clear();
  slideBones.length = restBones.length = 0;
  digLegs = [];
  runAct = jumpAct = jumpLoopAct = jumpEndAct = tailUpAct = tailFastAct = headAct = null;
  pose = null;
  cat = null;
  isCat = /^cat/.test(name);
  lookNow = bodyLook = flinchT = tailLiftNow = 0;
  landT = 0;
  jumpPhase = 0;
  petLoaded = petKey(name, coat);
  model = g.scene;
  freeCoat?.();
  freeCoat = undefined;
  repaint = coat && (() => { freeCoat = paintCoat(renderer, g.scene, name, coat); });
  repaint?.();
  const box = new THREE.Box3().setFromObject(model);
  // Sized by height, but a long, low pet (a dachshund) by its length, so it isn't huge from nose to tail
  baseScale = T.petH / Math.max(box.max.y - box.min.y, (box.max.z - box.min.z) * PET_LONG);
  model.scale.setScalar(baseScale);
  model.rotation.y = Math.PI; // Meshy faces +Z; the trail runs to -Z
  model.position.y = modelY = -box.min.y * baseScale;
  bodyHalf = ((box.max.z - box.min.z) * baseScale) / 2;
  model.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.frustumCulled = false; } });
  pet.add(model);
  mixer = new THREE.AnimationMixer(model);
  const clips = g.animations.map(inPlace);
  lifts.clear();
  const paws = pawPoints(model);
  const restLow = paws ? lowestPaw(model, paws) : 0; // before any clip moves the bones
  // a newer run (the wolf's) wins over the dog run, whose tail is kept for steady speeds
  const runs = clips.filter((a) => /run/i.test(a.name) && !/02|jump/i.test(a.name));
  let run: THREE.AnimationClip | undefined = runs.find((a) => !/^dog_run/i.test(a.name)) ?? runs[0] ?? clips[0];
  // (a cat keeps its own run's tail, trailing, not the dog run's tail held up over the back)
  let tailUp = run && !isCat && !/^dog_run/i.test(run.name) ? runs.find((a) => /^dog_run/i.test(a.name)) : undefined;
  let jump = clips.find((a) => /jump_start/i.test(a.name)) ?? clips.find((a) => /02|jump/i.test(a.name));
  let jumpLoop = /jump_start/i.test(jump?.name ?? '') ? clips.find((a) => /jump_loop/i.test(a.name)) : undefined;
  let jumpEnd = jumpLoop ? clips.find((a) => /jump_end/i.test(a.name)) : undefined;
  motion = null;
  stride = 0;
  if (petMotionOn.on && isCat) cat = CatMotion.for(model);
  if (cat) {
    run = tailUp = jump = jumpLoop = jumpEnd = undefined;
    motion = new PetMotion(model);
    pose = new PetPose(model);
  }
  if (petMotionOn.on && run) {
    run = smoothClip(run, true);
    if (jump) jump = smoothClip(jump, false);
    if (jumpLoop) jumpLoop = smoothClip(jumpLoop, true);
    if (tailUp) tailUp = smoothClip(tailUp, true);
    if (jumpEnd) jumpEnd = smoothClip(jumpEnd, false);
    model.updateMatrixWorld(true);
    stride = strideScale(model, run);
    motion = new PetMotion(model);
    pose = new PetPose(model);
  }
  const sl = null;
  void sl;
  // Every leg, spine, neck and tail bone takes the slide pose (its rest pose, the legs aimed, plus SLIDE_POSE), so the
  // run clip can't fold the lower legs under the body; the ears and jaw keep animating.
  const legs = aimLegs(model);
  digLegs = [...legs.keys()].filter((o) => { let front = false; o.traverse((c) => { front ||= /^frontToe/.test(c.name); }); return front; });
  model.traverse((o) => { if ((o as THREE.Bone).isBone) restBones.push({ bone: o, rest: o.quaternion.clone(), pos: o.position.clone() }); });
  neckN = Math.max(1, restBones.filter((b) => /^neck/.test(b.bone.name)).length);
  model.traverse((o) => {
    if (!(o as THREE.Bone).isBone || /^(head|ear|jaw)/.test(o.name)) return;
    const e = SLIDE_POSE[o.name] ?? [0, 0, 0];
    const target = legs.get(o) ?? o.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)));
    slideBones.push({ bone: o, target, pos: o.position.clone() });
  });
  // the head keeps part of its own movement, but looks ahead: the wolf run holds it high over a low neck, so on the
  // slide's raised neck some breeds (mastiff, foxhound, Jack Russell) slid along looking at the sky
  const head = model.getObjectByName('head');
  if (head) slideBones.push({ bone: head, target: head.quaternion.clone(), pos: head.position.clone(), share: SLIDE_HEAD });
  // the slide drops the body to the ground, but no further than its lowest point (legs, belly) allows
  slideDrop = SLIDE_DROP * T.petH;
  const body = pawPoints(model, 1, 3);
  if (body) {
    const restBody = lowestPaw(model, body);
    const keep = slideBones.map((b) => [b.bone.quaternion.clone(), b.bone.position.clone()] as const);
    for (const b of slideBones) { b.bone.quaternion.copy(b.target); b.bone.position.copy(b.pos); }
    slideDrop = THREE.MathUtils.clamp(lowestPaw(model, body) - restBody, 0, SLIDE_DROP * T.petH);
    slideBones.forEach((b, i) => { b.bone.quaternion.copy(keep[i][0]); b.bone.position.copy(keep[i][1]); });
    model.updateMatrixWorld(true);
  }
  if (run && tailUp) {
    // the run without its tail; the two tails as their own actions, weighed by speed in place()
    const dogHead = DOG_HEAD.has(name);
    runAct = mixer.clipAction(onlyTracks(run, (t) => !isTail(t) && !(dogHead && isHead(t)), `${run.name}_body`)).play();
    if (dogHead) headAct = mixer.clipAction(onlyTracks(tailUp, isHead, `${tailUp.name}_head`)).play();
    tailFastAct = mixer.clipAction(onlyTracks(run, isTail, `${run.name}_tail`)).play();
    tailUpAct = mixer.clipAction(onlyTracks(tailUp, isTail, `${tailUp.name}_tail`)).play();
  } else if (run) { runAct = mixer.clipAction(run); runAct.play(); }
  if (jump) { jumpAct = mixer.clipAction(jump); jumpAct.setLoop(THREE.LoopOnce, 1); jumpAct.clampWhenFinished = true; }
  if (jumpLoop) jumpLoopAct = mixer.clipAction(jumpLoop);
  if (jumpEnd) { jumpEndAct = mixer.clipAction(jumpEnd); jumpEndAct.setLoop(THREE.LoopOnce, 1); jumpEndAct.clampWhenFinished = true; }
  if (paws) {
    const m = model;
    const add = (a: THREE.AnimationAction | null, c: THREE.AnimationClip | undefined) => { if (a && c) lifts.set(a, groundLift(m, c, paws, restLow)); };
    add(runAct, run); add(jumpAct, jump); add(jumpLoopAct, jumpLoop); add(jumpEndAct, jumpEnd);
  }
}).catch((e) => {
  // no model: a stand-in box so the test page still plays (the game itself gives up instead: play3d)
  console.error(e);
  petLoaded = petKey(name, coat);
  pet.clear();
  model = null;
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.9), mat(0xc58a4a));
  m.position.y = 0.25;
  m.castShadow = true;
  pet.add(m);
});

// ---------- game state ----------
const S = {
  playing: false, over: false, paused: false,
  dist: 0, speed: T.speedStart, time: 0, jumpBuf: 0,
  lane: 1, x: 0, laneFrom: 0, laneT: 1,
  y: 0, vy: 0, air: false, slideLeft: 0,
  paws: 3, bumps: 0, safe: 0, stumble: 0,
  score: 0, run: 0, bonus: 0, calls: 0, treatsGot: 0, treatsAll: 0,
  nextSpawn: 30, ballSpawned: false,
  squirrelIn: T.firstSquirrelS, squirrelT: -1, squirrelSide: 1, called: false, distracted: 0,
  shake: 0,
  cruise: T.speedStart, // the run's own speed now, before stumbles, stops and hills
  lastEnd: 0, // where the last obstacle put on the trail ends (m from the start)
  critterAt: 0, critterMark: Infinity, // the next critter: due from here, and the clear stretch made for it
  plan: [] as { kind: 'sniff' | 'greet'; at: number }[], // the places to stop still to come
  signed: [] as string[], // the kinds of obstacle that have had their jump sign this run
  stand: 0, // seconds left standing at a sniff spot or a neighbor
  easing: false, // picking up speed again after a stop
  extra: 0, // points from everything but the distance, plain treats and calls
  stolen: false, // the boss got to the ball first
  floor: 0, // the height (m) of the ledge or roof the pet runs on, or jumped from; 0: the trail
  rushK: 1, // how much faster the pet runs now on the bus
  springs: 0, // springboards put on the trail so far
  feats: [] as { kind: Feature3d['kind']; at: number }[], // the level's big features still to come
  sky: false, // thrown up by the gold springboard, on the way to the sky run
};
/** The bonuses of this run. */
const P = {
  kind: null as PowerKind | null, left: 0, total: 1, // the one with a clock that's on
  shield: false,
  factor: 1, // the Zoomies' speed, eased in and out
  grace: 0, // seconds left when nothing can bump the pet, though it doesn't blink
  soon: null as { kind: PowerKind; in: number } | null, // one about to come on (bought before the run, or dug up)
  last: null as PowerKind | null, nextAt: POWER_FIRST_M,
  letters: [] as { ch: string; at: number }[], buried: '',
  streak: 0, count: 0, extraTreats: 0, saved: false,
};
function resetBonuses() {
  Object.assign(P, {
    kind: null, left: 0, shield: false, factor: 1, grace: 0, soon: null, last: null, nextAt: POWER_FIRST_M,
    streak: 0, count: 0, extraTreats: 0, saved: false,
  });
  P.letters = [...LETTERS].map((ch, i) => ({ ch, at: LETTER_AT[i] * T.goal }));
  // one of the middle three is buried instead (one still to find, when there is one)
  const mid = [1, 2, 3].filter((i) => !letters.found.includes(LETTERS[i]));
  const from = mid.length ? mid : [1, 2, 3];
  P.buried = P.letters.splice(from[Math.floor(Math.random() * from.length)], 1)[0].ch;
  showLetters();
  showPowers();
}
function points(n: number) { S.bonus += n; S.extra += n; }
const streakMult = () => 1 + STREAK_STEPS.filter((n) => P.streak >= n).length;
/** A treat caught: counted (twice with Double Treats), and the streak grows: from x2 up each scores extra points. */
function gotTreat() {
  S.treatsGot++;
  if (P.kind === 'double') P.extraTreats++;
  const before = streakMult();
  P.streak++;
  const m = streakMult();
  if (m > 1) points((m - 1) * 10);
  if (m > before) { pop(`Treat streak! Treats score x${m}`); sound('streak'); }
}
/** ms, tip: a speed strip's short burst, with its own line. */
function startPower(kind: PowerKind, ms = POWERS[kind].ms, tip = POWERS[kind].tip) {
  P.count++;
  sound('power');
  pop(tip, 1.6);
  if (kind === 'shield') P.shield = true;
  else {
    endPower(true);
    P.kind = kind; P.left = P.total = ms / 1000;
    if (kind === 'zoomies') noCritter(); // (nothing distracts a pet with the Zoomies)
  }
  showPowers();
}
function endPower(replaced = false) {
  if (!P.kind) return;
  if (P.kind === 'zoomies') P.grace = Math.max(P.grace, POWER_GRACE_MS / 1000);
  if (!replaced) pop(`${POWERS[P.kind].name} ${P.kind === 'zoomies' ? 'are' : 'is'} over`);
  P.kind = null;
  showPowers();
}
function showPowers() {
  const timed = root.querySelector<HTMLElement>('.powers .timed')!;
  timed.classList.toggle('on', !!P.kind);
  root.querySelector('.powers .shield')!.classList.toggle('on', P.shield);
  if (!P.kind) return;
  timed.querySelector('img')!.src = `art/props/pw-${P.kind}.webp`;
  timed.querySelector('span')!.innerHTML = `${POWERS[P.kind].name}<u><b style="background:#${POWERS[P.kind].color.toString(16).padStart(6, '0')}"></b></u>`;
}
/** When the next critter comes. */
function critterLater() { S.critterAt = S.dist + (T.squirrelEvery[0] + Math.random() * (T.squirrelEvery[1] - T.squirrelEvery[0])) * S.cruise; }
/** Sends off a critter that's out. */
function noCritter() {
  if (S.squirrelT < 0) return;
  squirrel.visible = false; S.squirrelT = -1; S.squirrelIn = Infinity; S.distracted = 0;
  critterLater();
  showCall();
}
/** Each frame: the bonuses' clocks, and the magnet's pull. */
function updateBonuses(dt: number) {
  if (P.grace > 0) P.grace -= dt;
  if (P.soon && (P.soon.in -= dt) <= 0) { const k = P.soon.kind; P.soon = null; startPower(k); }
  if (P.kind) {
    if ((P.left -= dt) <= 0) endPower();
    else root.querySelector<HTMLElement>('.powers u b')!.style.width = `${(P.left / P.total) * 100}%`;
  }
  const to = P.kind === 'zoomies' ? ZOOMIES_SPEED : 1, by = (ZOOMIES_SPEED - 1) * dt;
  P.factor = to > P.factor ? Math.min(to, P.factor + by / 0.3) : Math.max(to, P.factor - by / 0.5);
  if (P.kind === 'magnet') {
    // (it leaves the letters alone, as in 2D)
    const k = Math.min(1, dt * 7), reach = side() ? BONUS.magnetM.side : BONUS.magnetM.behind;
    for (const t of treats) {
      if (t.got || t.letter || t.z > 0.7 || -t.z > reach) continue;
      t.x += (S.x - t.x) * k; t.y += (S.y + 0.4 - t.y) * k; t.z -= t.z * k;
    }
  }
}
/** The Zoomies: a thing in the way goes flying instead of bumping the pet. */
function knockAway(o: Obstacle) {
  o.hit = true; o.fly = 0;
  points(BONUS.knockPoints);
  sound('knock');
}
const FLY_S = 0.65;
function flyAway(o: Obstacle, dt: number) {
  const k = Math.min(1, (o.fly! += dt) / FLY_S);
  o.obj.visible = k < 1;
  if (k >= 1) return;
  o.obj.position.x += (o.lane < 1 || side() ? -1 : 1) * k * 2.5;
  o.obj.position.y += 3.5 * k * (2 - k);
  o.obj.position.z = -6 * k;
  o.obj.rotation.x -= dt * 9;
  for (const l of looks(o)) { l.m.opacity = l.opacity * (1 - k); if (l.cut) l.m.alphaTest = Math.max(0.01, l.cut * (1 - k)); }
}
let saveMe: (() => Promise<boolean> | null) | undefined;
/** The Save me card is up: only its own buttons carry on. */
let saving = false;
/** The last paw is gone: once a run the game may offer to keep going from here. False when it doesn't. */
function askSave(): boolean {
  const ask = !P.saved && !B.on ? saveMe?.() : null;
  if (!ask) return false;
  P.saved = true;
  S.paused = saving = true;
  down = null; heldKey = false;
  root.classList.remove('running');
  void ask.then((yes) => {
    saving = S.paused = false;
    if (!yes) { end(false); return; }
    root.classList.add('running');
    clock.getDelta();
    // all paws back, the trail just ahead cleared, a moment of blinking, and off again
    S.paws = 3; S.safe = BONUS.saveSafeS; S.stumble = 0; flinchT = 0;
    for (let i = obstacles.length - 1; i >= 0; i--) if (obstacles[i].z > -BONUS.saveClearM) { scene.remove(obstacles[i].obj); obstacles.splice(i, 1); }
    noCritter();
    pop('Saved! Keep going!', 1.6);
    sound('greet');
    hud();
    if (document.hidden) pause3d(true);
  });
  return true;
}
// the pet's bubble, and the streaks behind it with the Zoomies
const bubble = pic('shield-bubble', 1);
bubble.renderOrder = 5;
bubble.material.depthTest = false; // (whole, with the ground and the pet inside it)
bubble.visible = false;
scene.add(bubble);
const zoomLines = Array.from({ length: 6 }, () => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 1), new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.8, fog: false }));
  m.visible = false;
  scene.add(m);
  return m;
});
const BUBBLE_POP_S = 0.26;
let zoomT = 0, bubblePop = 0;
function placeBonuses(dt: number) {
  bubblePop = Math.max(0, bubblePop - dt);
  bubble.visible = !S.over && (P.shield || bubblePop > 0);
  if (bubble.visible) {
    const burst = bubblePop > 0 ? 1 - bubblePop / BUBBLE_POP_S : 0;
    bubble.scale.setScalar(Math.max(T.petH * 1.45, side() ? bodyHalf * 2.3 : 0) * (1 + burst * 0.5 + Math.sin(S.time * 5) * 0.02));
    bubble.material.opacity = (0.85 + Math.sin(S.time * 6) * 0.1) * (1 - burst);
    bubble.position.set(S.x, S.y + T.petH * 0.5, 0);
  }
  const on = P.kind === 'zoomies' && S.playing;
  if (on && (zoomT -= dt) <= 0) {
    zoomT = 0.05;
    for (const m of zoomLines) {
      m.position.set(S.x + (Math.random() - 0.5) * 1.1, S.y + 0.15 + Math.random() * 0.85, bodyHalf + 0.4 + Math.random() * 0.8);
      m.scale.z = 0.4 + Math.random() * 0.8;
    }
  }
  for (const m of zoomLines) m.visible = on;
}

const $ = (cls: string) => root.querySelector<HTMLElement>(`.${cls}`)!;
let popTimer = 0;
function pop(text: string, s = 1.1) {
  const p = $('pop');
  p.textContent = text;
  p.style.opacity = '1';
  popTimer = s;
}
function hud() {
  $('paws').textContent = '🐾'.repeat(S.paws) + '·'.repeat(3 - S.paws);
  $('score').textContent = String(S.score);
  const m = streakMult();
  $('treats').textContent = `${m > 1 ? `x${m}  ` : ''}🦴 ${S.treatsGot + P.extraTreats}`;
  // (a boss chase fills the bar by tags)
  ($('bar').firstElementChild as HTMLElement).style.width = `${B.on ? (B.tags / BOSS_TAGS) * 100 : Math.min(100, (S.dist / T.goal) * 100)}%`;
}
export function card(html: string, button: string, onClick: () => void) {
  $('msg').innerHTML = `<div class="card3">${html}${button ? `<br><button class="go">${button}</button>` : ''}</div>`;
  $('msg').querySelector('button.go')?.addEventListener('click', (e) => { e.stopPropagation(); $('msg').innerHTML = ''; onClick(); });
}

function reset() {
  stopBoss();
  popTimer = 0;
  $('pop').style.opacity = '0';
  for (const o of obstacles) scene.remove(o.obj);
  for (const t of treats) scene.remove(t.obj);
  obstacles.length = 0;
  treats.length = 0;
  clearSpots();
  standW = 0; down = null; heldKey = false;
  const plan: typeof S.plan = [...SNIFF_AT.map((k) => ({ kind: 'sniff' as const, at: k * T.goal })),
    ...(L.neighbors && !side() ? GREET_AT.map((k) => ({ kind: 'greet' as const, at: k * T.goal })) : [])].sort((a, b) => a.at - b.at);
  Object.assign(S, {
    playing: true, over: false, paused: false, dist: 0, speed: tune().speedStart, time: 0, jumpBuf: 0, lane: 1, x: 0, laneFrom: 0, laneT: 1,
    y: 0, vy: 0, air: false, slideLeft: 0, paws: 3, bumps: 0, safe: 0, stumble: 0, score: 0, run: 0, bonus: 0, calls: 0, treatsGot: 0, treatsAll: 0,
    nextSpawn: 30, ballSpawned: false, squirrelIn: Infinity, squirrelT: -1, called: false, distracted: 0, shake: 0,
    cruise: tune().speedStart, lastEnd: 0, critterAt: T.firstSquirrelS * tune().speedStart, critterMark: Infinity,
    plan, signed: [], stand: 0, easing: false, extra: 0, stolen: false,
    floor: 0, rushK: 1, springs: 0, sky: false,
    feats: B.on ? [] : (L.features ?? []).map((f) => ({ kind: f.kind, at: f.first })),
  });
  clearDecks();
  resetExtras();
  resetBonuses();
  bubblePop = 0; saving = false;
  ball.visible = false; caught = false; ball.scale.setScalar(1); ball.userData.x = 0;
  squirrel.visible = false;
  showCall();
  if (!side() && !lanesKnown()) S.nextSpawn += LESSON_M;
  while (S.nextSpawn < T.spawnAhead) putNext();
  hud();
}
// (T.speedStart in both views: the gaps keep the same time between obstacles at the side view's slower speed)
function gap() { return (14 + Math.random() * 14) * (S.cruise / T.speedStart); }
/**
 * Puts the next thing on the trail: an obstacle, or, when one is due, a place to stop or a critter. Those
 * two get a clear stretch, so stopping or calling the pet back never costs a dodge.
 */
function putNext() {
  const at = S.dist + S.nextSpawn;
  // (how fast the pet will be going there, downhill too)
  const v = Math.min(tune().speedMax, S.cruise + (S.nextSpawn / S.cruise) * tune().speedGain) * (L.hills ? 1.12 : 1);
  if (S.plan.length && at >= S.plan[0].at) {
    const spot = Math.max(at, S.lastEnd + v * 1.5);
    spawnSpot(S.plan.shift()!.kind, S.dist - spot);
    S.lastEnd = spot;
    S.nextSpawn = spot - S.dist + v * 1.3;
    return;
  }
  if (putFeature(at, v)) return;
  if (at >= S.critterAt) {
    S.critterAt = Infinity;
    if (T.goal - at > 60) {
      S.critterMark = S.lastEnd + v * 0.35;
      S.lastEnd = S.critterMark + v * (T.squirrelWarnS + T.callLateS + 0.3);
      S.nextSpawn = Math.max(S.nextSpawn, S.lastEnd - S.dist);
      return;
    }
  }
  spawn(-S.nextSpawn);
  S.nextSpawn += gap();
}

// ---------- input ----------
function jump() {
  if (!S.playing || S.paused) return;
  if (S.air) { S.jumpBuf = T.jumpBufferS; return; } // (jumps the moment it lands)
  S.vy = tune().jumpV; S.air = true; S.slideLeft = 0;
  sound('jump');
  startJump(1.1);
}
function slide() {
  if (!S.playing || S.paused) return;
  if (S.slideLeft <= 0) sound('slide');
  if (S.air) S.vy = Math.min(S.vy, -T.fastFall * 0.3);
  S.slideLeft = T.slideM;
}
function lane(d: number) {
  if (!S.playing || S.paused || side()) return;
  const n = Math.max(0, Math.min(2, S.lane + d));
  if (n === S.lane || busInWay(n)) return;
  S.laneFrom = S.x; S.lane = n; S.laneT = 0;
  laneLearned();
}
/** A critter is out and the pet can still be called back: the Call button shows. */
const calling = () => S.playing && S.squirrelT >= 0 && !S.called && S.squirrelT < T.squirrelWarnS + T.callLateS;
/**
 * Calls the pet back from a critter: its own button, up only while one is out (Don, Dec 25: a swipe up for
 * it was confusing, as it also jumps). A tap or a swipe up always jumps.
 */
function callBack() {
  if (!calling() || S.paused) return;
  sound('call');
  S.called = true; S.distracted = 0; S.bonus += 50; S.calls++; pop(`${isCat ? 'Good kitty!' : 'Good pup!'} +50`);
  showCall();
}
let callShown = false;
function showCall() {
  if (calling() !== callShown) $('call').classList.toggle('on', (callShown = !callShown));
}
$('call').addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); callBack(); });
/** ← (or A) is held down */
let heldKey = false;
/** Whether a finger is down that may be a hold: `long` once it's too long for a tap. */
function pressed(): { long: boolean } | null {
  if (heldKey) return { long: true };
  return down && !down.done ? { long: performance.now() - down.t > STOP.holdS * 1000 } : null;
}
window.addEventListener('keyup', (e) => { if (e.code === 'ArrowLeft' || e.code === 'KeyA') heldKey = false; });
window.addEventListener('keydown', (e) => {
  if (e.repeat || !active) return;
  if (e.code === 'KeyP' || e.code === 'Escape') { if (S.paused) resume3d(); else pause3d(); return; }
  if (S.paused) { if (e.code === 'Space') { e.preventDefault(); resume3d(); } return; }
  if (e.code === 'Space') jump();
  else if (e.code === 'ArrowDown' || e.code === 'KeyS') slide();
  else if (e.code === 'ArrowUp' || e.code === 'KeyW') jump();
  else if (e.code === 'KeyC') callBack();
  else if (e.code === 'ArrowLeft' || e.code === 'KeyA') { lane(-1); heldKey = true; }
  else if (e.code === 'ArrowRight' || e.code === 'KeyD') lane(1);
});
/** The finger down now. done: it has swiped (or its hold is over); held: it is braking for a place to stop, so lifting it isn't a tap. */
let down: { x: number; y: number; t: number; done: boolean; held?: boolean } | null = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), done: false }; });
canvas.addEventListener('pointermove', (e) => {
  if (!down || down.done) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  const min = Math.min(window.innerWidth, window.innerHeight) * 0.06;
  if (Math.hypot(dx, dy) < min) return;
  down.done = true;
  if (Math.abs(dx) > Math.abs(dy)) lane(dx > 0 ? 1 : -1);
  else if (dy > 0) slide();
  else jump();
});
canvas.addEventListener('pointercancel', () => { down = null; });
canvas.addEventListener('pointerup', () => { if (down && !down.done && !down.held) jump(); down = null; });

// ---------- a boss chase (Bandit first): the boss rides ahead with the ball ----------
// As in the 2D chase (src/scenes/game/bossChase.ts): the boss throws its things back down the trail in
// rounds (jump what rolls or lies on the ground, slide under what flies), then gets dizzy and drifts
// back to the pet: jump into it to tag it. Three tags and it drops the ball. The boss is its painting
// on a card until its Meshy model is made.
/** What the game tells the chase about its boss (from bosses.ts, so this file needs none of the game). */
export interface Boss3d {
  short: string;
  he: string;
  art: { ride: string; ride2?: string; windup?: string; throw: string; dizzy: string; ouch?: string; beaten?: string };
  things: Record<BossThing, string>;
  phases: { throws: BossThing[]; gapMs: [number, number] }[];
  lines: { dizzy: string; ouch: string; missed: string; bye: string };
}
const BOSS_TAGS = 3;
const BOSS_DIZZY_S = 1.7;
const bossCard = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 }));
const bossObj = new THREE.Group();
bossObj.add(bossCard);
bossObj.userData.card = true;
bossObj.visible = false;
scene.add(bossObj);
const B = {
  on: false, def: null as Boss3d | null, mode: 'wait' as 'wait' | 'throwing' | 'dizzy' | 'back' | 'away',
  tags: 0, plan: [] as BossThing[], t: 0, nextAt: 0, lastArrive: 0, until: 0, threwAt: -9, hitAt: -9, z: -6, x: 0, from: -6, to: -6, moveT: 1,
};
// Dec 28 (Don's clip: "Bandit is too close, and it's very hard to avoid his obstacles"): he rode 6 m ahead and his
// things came in 0.5 s. Now he rides near the right edge of the screen, and each thing takes as long as in 2D.
const BOSS = {
  at: 0.84, // where he rides, from the left edge of the screen (side view)
  windupS: 0.35, // he winds up this long before a throw
  arriveS: { roll: 1.3, fly: 1.25 }, // how long a throw takes to reach the pet (what he drops just lies there)
};
const bossHome = () => (side() ? Math.max(-13, sideLookZ() * ((BOSS.at - SIDE.petAt) / (0.5 - SIDE.petAt))) : -13);
/** How fast a throw comes at the pet, on top of the run's own speed, from this far off (m). */
const throwV = (kind: BossThing, far: number) => (kind === 'drop' ? 0 : THREE.MathUtils.clamp(far / BOSS.arriveS[kind] - S.cruise, -1.5, 4));
// With the Meshy cart, the painting shows only the boss down to the basket floor (the top CROP of it),
// sitting in the 3D cart; without it, the whole painting, cart and all.
// (cropX: the left part of the painting, the boss and tail, leaving out the painted cart's front end)
const CART = { h: 1.05, crop: 0.62, cropX: 0.8, seat: 0.48, z: 0.1 };
const cropped: Record<string, THREE.Texture> = {};
let bossCart: THREE.Object3D | null = null;
function bossArt(key: string) {
  const m = bossCard.material as THREE.MeshStandardMaterial;
  let t = load(`art/boss/${key}.webp`);
  if (bossCart?.visible) {
    if (!cropped[key]) {
      const c = cropped[key] = t.clone();
      c.repeat.set(CART.cropX, CART.crop);
      c.offset.set(0, 1 - CART.crop);
      c.needsUpdate = true;
    }
    t = cropped[key];
  }
  if (m.map !== t) { m.map = t; m.needsUpdate = true; }
}
/** Puts the cart model under the boss when it is a cart rider (Bandit) and the model has loaded. */
function setBossCart(def: Boss3d) {
  if (!bossCart && PROPS.cart) {
    bossCart = prop('cart', CART.h);
    if (bossCart) bossObj.add(bossCart);
  }
  const on = !!bossCart && def.art.ride.startsWith('bandit');
  if (bossCart) {
    bossCart.visible = on;
    bossCart.rotation.y = side() ? -Math.PI / 2 : 0;
  }
  const H = 1.6;
  if (on) {
    const W = H * (347 / 374);
    bossCard.scale.set(W * CART.cropX, H * CART.crop, 1);
    bossCard.position.set(-W * (1 - CART.cropX) / 2, CART.seat + (H * CART.crop) / 2, CART.z);
  } else {
    bossCard.scale.set(H * (347 / 374), H, 1);
    bossCard.position.set(0, H / 2, 0);
  }
}
function startBoss(def: Boss3d) {
  Object.assign(B, { on: true, def, mode: 'wait', tags: 0, plan: [], t: 0, threwAt: -9, hitAt: -9, z: bossHome(), x: 0, from: bossHome(), to: bossHome(), moveT: 1 });
  // a painting 347 x 374: the cart and Bandit, about 1.6 m tall
  setBossCart(def);
  bossArt(def.art.ride);
  faceCamera(bossObj);
  bossObj.position.set(0, 0, B.z);
  bossObj.visible = true;
  // just the boss and what it throws: the trail is cleared
  for (const o of obstacles) scene.remove(o.obj);
  for (const t of treats) scene.remove(t.obj);
  obstacles.length = treats.length = 0;
  clearSpots();
  S.plan = []; S.critterAt = S.critterMark = Infinity;
  S.treatsAll = 0;
  P.letters = []; P.buried = ''; P.nextAt = Infinity;
  T.goal = 1e6;
  bossRound(1.7);
}
function stopBoss() {
  B.on = false;
  bossObj.visible = false;
}
function bossRound(delay: number, short = false) {
  const d = B.def!;
  const ph = d.phases[Math.min(B.tags, d.phases.length - 1)];
  B.plan = short ? ph.throws.slice(0, 2) : [...ph.throws];
  B.mode = 'throwing';
  B.nextAt = B.t + delay;
  B.lastArrive = 0;
}
function bossMove(to: number) { B.from = B.z; B.to = to; B.moveT = 0; }
function bossThrow(kind: BossThing) {
  const d = B.def!;
  const lane = side() ? 1 : S.lane;
  const h = kind === 'fly' ? 0.34 : kind === 'roll' ? 0.5 : 0.3;
  const aspect = kind === 'fly' ? 96 / 61 : kind === 'roll' ? 81 / 96 : 104 / 68;
  const c = thingModel(d.things[kind], kind) ?? paintedCard(`art/boss/${d.things[kind]}.webp`, h, h * aspect);
  if (!c.userData.model) {
    const inner = c.children[0];
    // (it spins about its middle as it rolls or flies)
    const spin = new THREE.Group();
    spin.position.y = (kind === 'fly' ? 0.85 : 0) + h / 2;
    inner.position.y = 0;
    spin.add(inner);
    c.add(spin);
  }
  faceCamera(c);
  const z = B.z + 0.4;
  c.position.set(laneX(lane), 0, z);
  c.userData.lanes = 1;
  c.userData.x = laneX(lane);
  scene.add(c);
  const v = throwV(kind, -z);
  // (what to do about it: the slide sign for each thing that flies, the jump sign for the first of the others)
  if (kind === 'fly' || !S.signed.includes(kind)) {
    if (kind !== 'fly') S.signed.push(kind);
    c.userData.sign = kind === 'fly' ? 'duck' : 'jump';
    c.userData.signY = kind === 'fly' ? 1.75 : 1.1;
  }
  obstacles.push({ kind, lane, z, obj: c, hit: false, len: 0, v });
  B.threwAt = B.t;
  sound('throw');
  B.lastArrive = B.t + -z / (S.cruise + v);
  const [a, b] = d.phases[Math.min(B.tags, d.phases.length - 1)].gapMs;
  // (the gap is between one reaching the pet and the next, as in 2D, whatever their speeds)
  const next = B.plan[0];
  if (next) B.nextAt = Math.max(B.t + 0.45, B.lastArrive + (a + Math.random() * (b - a)) / 1000 - -z / (S.cruise + throwV(next, -z)));
}
/** Bandit's Meshy lid and banana peel (other bosses' things stay painted until they have models). */
const THING_MODEL: Record<string, string> = { 'boss-lid': 'lid', 'boss-lid-fly': 'lid', 'boss-peel': 'peel' };
function thingModel(art: string, kind: BossThing): THREE.Object3D | null {
  const name = THING_MODEL[art];
  if (!name || !PROPS[name]) return null;
  const size = PROPS[name].userData.size as THREE.Vector3;
  const m = PROPS[name].clone();
  const across = kind === 'drop' ? 0.62 : 0.55; // (m across)
  m.scale.setScalar(across / Math.max(size.x, size.z));
  // (lit a little from within: the dark lid was hard to see on the dusky street)
  m.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const lit = (mesh.material as THREE.MeshStandardMaterial).clone();
    lit.emissiveMap = lit.map; lit.emissive.setHex(0xffffff); lit.emissiveIntensity = 0.55;
    mesh.material = lit;
  });
  const c = new THREE.Group();
  c.userData.model = true;
  const spin = new THREE.Group();
  if (kind === 'roll') {
    // stood on its edge, rolling: its middle at its radius
    const tip = new THREE.Group();
    m.position.y = -size.y * (m.scale.y) / 2;
    tip.add(m);
    tip.rotation.z = Math.PI / 2;
    spin.add(tip);
    spin.position.y = across / 2;
    spin.userData.axis = 'x';
  } else if (kind === 'fly') {
    spin.add(m);
    spin.position.y = 0.95;
    spin.rotation.x = 0.25;
    spin.userData.axis = 'y';
  } else {
    m.rotation.y = Math.random() * 6.28;
    spin.add(m);
  }
  c.add(spin);
  return c;
}
function bossDizzy() {
  const d = B.def!;
  sound('dizzy');
  B.mode = 'dizzy';
  pop(d.lines.dizzy);
  bossMove(-1.2);
  B.x = side() ? 0 : laneX(1);
  B.until = B.t + 0.25 + 1.5 + BOSS_DIZZY_S;
}
function bossTagged() {
  const d = B.def!;
  sound('tag');
  B.tags++;
  B.hitAt = B.t;
  S.bonus += 100;
  S.vy = tune().jumpV * 0.95; S.air = true;
  S.shake = 0.2;
  // a few treats down the trail
  addTreats(side() ? 1 : S.lane, -5, 5);
  if (B.tags >= BOSS_TAGS) {
    // the last tag: the ball pops out onto the trail ahead and the boss rolls off
    B.mode = 'away';
    pop(`${d.short} dropped the ball! Go get it!`);
    T.goal = S.dist + 16;
    return;
  }
  pop(`Tag! ${B.tags} of ${BOSS_TAGS} · ${d.lines.ouch}`);
  B.mode = 'back';
  bossMove(bossHome());
  bossRound(2.0);
}
function bossRecover() {
  const d = B.def!;
  pop(`${d.short} shook it off! Jump into ${d.he === 'it' ? 'it' : 'him'}`);
  bossMove(bossHome());
  bossRound(1.4, true);
}
function updateBoss(dt: number) {
  const d = B.def!;
  B.t += dt;
  // its painted poses: ouch after a tag, beaten once it has dropped the ball, dizzy, the throw as it lets go, else the ride
  const a = d.art;
  bossArt(B.mode === 'away' ? a.beaten ?? a.dizzy : B.t - B.hitAt < 0.6 ? a.ouch ?? a.dizzy : B.mode === 'dizzy' ? a.dizzy
    : B.t - B.threwAt < 0.35 ? a.throw : B.mode === 'throwing' && B.plan.length && B.nextAt - B.t < BOSS.windupS ? a.windup ?? a.ride : a.ride2 && Math.floor(B.t * 4) % 2 ? a.ride2 : a.ride);
  if (B.moveT < 1) {
    B.moveT = Math.min(1, B.moveT + dt / (B.mode === 'dizzy' ? 1.5 : 1.1));
    const k = B.moveT * B.moveT * (3 - 2 * B.moveT);
    B.z = B.from + (B.to - B.from) * k;
  }
  if (B.mode === 'away') B.z -= dt * 9;
  // in the behind view it steers between the lanes while it throws
  if (!side() && B.mode === 'throwing') B.x += (laneX(Math.round(1 + Math.sin(B.t * 0.7))) - B.x) * Math.min(1, dt * 1.5);
  shapeAt(B.z);
  const bob = B.mode === 'dizzy' ? Math.sin(B.t * 9) * 0.05 : Math.abs(Math.sin(B.t * 6)) * 0.06;
  bossObj.position.set(B.x + SH.x, SH.y + bob, B.z);
  bossCard.rotation.z = B.mode === 'dizzy' ? Math.sin(B.t * 5) * 0.12 : B.t - B.hitAt < 0.5 ? Math.sin(B.t * 30) * 0.2 : 0;
  bossObj.visible = B.z > -60;
  if (B.mode === 'throwing') {
    if (B.plan.length && B.t >= B.nextAt) bossThrow(B.plan.shift()!);
    // the last throw has gone by: time for the dizzy spell
    else if (!B.plan.length && B.t >= B.lastArrive + 0.65) bossDizzy();
  } else if (B.mode === 'dizzy') {
    const near = Math.abs(B.z) < 1.5 && (side() || Math.abs(S.x - B.x) < 1);
    if (S.air && S.y > 0.3 && near) bossTagged();
    else if (B.t >= B.until) bossRecover();
  }
}

// ---------- loop ----------
const clock = new THREE.Clock();
const camPos = new THREE.Vector3(0, 2.0, 3.9);
const camLook = new THREE.Vector3(0, 0.7, -6);

/** The pet is in a lane this obstacle covers (well in: a pet changing lanes past its edge is let by). */
function inLane(o: Obstacle): boolean {
  return Math.abs(S.x - laneX(o.lane)) <= ((o.obj.userData.lanes as number) * T.laneW) / 2 - 0.25;
}
/** A near miss is let go: a jump this share of an obstacle's height clears it. */
const EASY = 0.8;
/** An obstacle counts only from just before the pet to just past its middle (m). */
const HIT_FROM = -0.35, HIT_TO = 0.15;
function hitTest(o: Obstacle): boolean {
  if (!inLane(o)) return false;
  if (isPad(o.kind)) return false;
  if (S.floor > 0) return false; // (up on a ledge or the bus, or jumping down from one)
  const sliding = S.slideLeft > 0 && S.y < 0.3;
  // what a boss throws: a rolling lid and a peel to jump, a flying lid to slide under
  if (o.kind === 'roll') return S.y < 0.45 * EASY;
  if (o.kind === 'drop') return S.y < 0.3 * EASY;
  if (o.kind === 'fly') return !sliding && S.y < 1.2;
  const K = KINDS[o.kind];
  switch (o.kind === 'weave' && side() ? 'jump' : K.clear) {
    case 'flat': return S.y < 0.12 * EASY;
    case 'either': return !sliding && S.y < 0.75 * EASY; // (slide under it, or jump over it)
    case 'slide': return !sliding;
    case 'lane': return S.y < 0.95;
    default: return S.y < (o.kind === 'weave' ? 0.55 : K.h ?? 0.5) * EASY;
  }
}
/** An obstacle's own copies of its materials, made the first time it flashes or fades (props share theirs). */
type Look = { m: THREE.Material & { emissive?: THREE.Color; color?: THREE.Color }; opacity: number; cut: number };
function looks(o: Obstacle): Look[] {
  if (o.obj.userData.looks) return o.obj.userData.looks as Look[];
  const out: Look[] = [];
  const own = (m: THREE.Material) => {
    const c = m.clone() as Look['m'];
    c.transparent = true;
    // (Meshy's glow picture is black, which would black out the flash as well)
    const std = c as unknown as THREE.MeshStandardMaterial;
    if (std.emissiveMap) std.emissiveMap = null;
    out.push({ m: c, opacity: m.opacity, cut: m.alphaTest });
    return c;
  };
  o.obj.traverse((c) => {
    const mesh = c as THREE.Mesh;
    if (!mesh.material) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(own) : own(mesh.material);
  });
  return (o.obj.userData.looks = out);
}
const FLASH_S = 0.7;
/** Flashes the obstacle that caused a bump, and (from behind) fades each one as it passes the pet, so it never hides it. */
function showObstacle(o: Obstacle, dt: number) {
  const flash = (o.flash ?? 0) > 0;
  if (flash) o.flash! -= dt;
  let a = 1;
  if (!side() && !isPad(o.kind)) {
    // (a tunnel turns see-through as the pet goes in; a line of poles goes once it's all past)
    const k = o.kind === 'agility-tunnel' ? 0 : o.len;
    a = 1 - THREE.MathUtils.smoothstep(o.z - k, 0.1, 0.9);
    if (o.len && o.z - o.len < 0.2) a = Math.max(a, 0.35);
    if (flash) a = Math.max(a, 0.5);
  }
  if (a >= 1 && !flash && !o.obj.userData.looks) return;
  const on = flash && Math.floor(o.flash! * 12) % 2 === 0;
  for (const l of looks(o)) {
    l.m.opacity = l.opacity * a;
    if (l.cut) l.m.alphaTest = Math.max(0.01, l.cut * a);
    if (l.m.emissive) l.m.emissive.setHex(on ? 0xff1a08 : 0x000000);
  }
  o.obj.visible = a > 0.02;
}

/** How a 3D run went, for the game's end card. */
export interface Result3d {
  won: boolean;
  quit: boolean;
  reason: string;
  meters: number;
  treats: number;
  treatsTotal: number;
  bumps: number;
  /** points from calling the pet back from critters (50 a call) */
  calls: number;
  /** points from the bonuses: sniff spots, neighbors, letters, the streak, the Zoomies, the judges */
  extra: number;
  /** treats added by Double Treats: they go in the jar, but don't count for the treats star */
  extraTreats: number;
  /** how many bonuses came on */
  powers: number;
  /** a boss chase: how many times the boss was tagged */
  tags: number;
  /** the boss ran off with the ball at the end of the level */
  stolen: boolean;
}
let finished: ((r: Result3d) => void) | null = null;

function end(win: boolean, quit = false) {
  if (S.over) return;
  unpause();
  S.playing = false; S.over = true;
  root.classList.remove('running', 'start');
  endLesson();
  if (!quit) sound(win ? 'win' : 'lose');
  if (model) model.visible = true; // (never left blinking after a late bump)
  showCall();
  const r: Result3d = {
    won: win, quit, reason: win ? 'Caught the ball' : quit ? 'Quit' : 'Three bumps', meters: Math.min(T.goal, Math.round(S.dist)),
    treats: S.treatsGot, treatsTotal: S.treatsAll, bumps: S.bumps, calls: S.calls * 50, extra: S.extra, extraTreats: P.extraTreats, powers: P.count, tags: B.tags, stolen: S.stolen,
  };
  const done = finished;
  finished = null;
  // a moment to see the catch or the last bump
  setTimeout(() => done?.(r), quit ? 0 : win ? 900 : 600);
}

/** The caught ball in the pet's mouth: at the jaw, a little in front of it. */
const BALL_HELD = 0.32;
const mouth = new THREE.Vector3();
function holdBall() {
  const jaw = model?.getObjectByName('jaw') ?? model?.getObjectByName('jaw_01') ?? model?.getObjectByName('head');
  if (jaw) jaw.getWorldPosition(mouth);
  else mouth.set(S.x, T.petH * 0.75, -0.35);
  ball.scale.setScalar(BALL_HELD);
  ball.position.set(mouth.x, Math.max(0.12, mouth.y - 0.04), mouth.z - 0.1);
}
let caught = false;

function update(dt: number) {
  if (mixer) { mixer.update(dt); jumpParts(dt); }
  critterMixer[L.critter]?.update(dt);
  if (popTimer > 0 && (popTimer -= dt) <= 0) $('pop').style.opacity = '0';
  if (caught && ball.visible) holdBall();
  if (!S.playing) { if (S.stolen) updateThief(0, dt); return; }
  if (lesson && S.time > 8) endLesson(); // (shown again next run)
  if (goalsT > 0 && (goalsT -= dt) <= 0) $('goals3').classList.remove('on');
  S.time += dt;
  const tn = tune();
  // (a boss chase keeps one speed, as in 2D: its rounds get busier instead)
  const target = S.cruise = B.on ? tn.speedStart : Math.min(tn.speedMax, tn.speedStart + S.time * tn.speedGain);
  let v = target;
  if (S.stumble > 0) { S.stumble -= dt; v *= 0.45 + 0.55 * (1 - S.stumble / T.stumbleS); }
  if (S.distracted > 0) { S.distracted -= dt; v *= 0.6; }
  // slower up a hill, faster down
  if (L.hills) v *= THREE.MathUtils.clamp(1 - slope() * 1.6, 0.75, 1.2);
  updateBonuses(dt);
  v *= rushing(dt);
  v = stopping(v, dt);
  S.speed = v;
  const step = v * dt;
  S.dist += step;
  S.run += step;
  S.score = Math.floor(S.run) + S.bonus;
  if (S.safe > 0) S.safe -= dt;

  // lanes
  if (S.laneT < 1) { S.laneT = Math.min(1, S.laneT + dt / T.laneSwitchS); }
  const k = S.laneT * S.laneT * (3 - 2 * S.laneT);
  S.x = side() ? shelf(dt) : S.laneFrom + (laneX(S.lane) - S.laneFrom) * k;

  // jump and slide
  if (S.air) {
    S.vy -= (S.slideLeft > 0 ? T.fastFall : tn.gravity) * dt;
    const was = S.y;
    S.y += S.vy * dt;
    if (S.jumpBuf > 0) S.jumpBuf -= dt;
    const floor = S.vy <= 0 ? floorAt(Math.max(was, S.y)) : 0;
    if (S.y <= floor) {
      S.y = S.floor = floor; S.vy = 0; S.air = false;
      land();
      if (S.jumpBuf > 0) { S.jumpBuf = 0; jump(); }
    }
  } else {
    if (S.slideLeft > 0) S.slideLeft -= step;
    const floor = floorAt(S.y);
    if (floor < S.y - 0.05) { S.air = true; S.vy = 0; startJump(1); } // (off the end of a ledge)
    else S.y = S.floor = floor;
  }
  if (S.sky && S.y > SKY_Y) { void skyRun(); return; }

  // the far end of the trail swings left and right now and then (behind view)
  if (L.bends && !side()) {
    if ((bendIn -= dt) <= 0) { bendIn = 2.5 + Math.random() * 2.5; bendTo = T.goal - S.dist < 60 ? 0 : (Math.random() * 2 - 1) * 0.0022; }
    bend += (bendTo - bend) * Math.min(1, dt * 0.8);
  }
  // move the world toward the pet, over the hills and round the bends
  for (const o of obstacles) {
    o.z += step + (o.v ?? 0) * dt;
    if (o.v) {
      const sp = o.obj.children[0];
      if (sp.userData.axis === 'x') sp.rotation.x -= dt * 8; // (a lid rolling on its edge towards the pet)
      else if (sp.userData.axis === 'y') sp.rotation.y += dt * 14; // (a lid sailing flat)
      else sp.rotation.z -= dt * (o.kind === 'fly' ? 14 : 8);
    }
    if (o.kind === 'ducks') waddle(o, dt);
    shapeAt(o.z);
    o.obj.position.set((o.obj.userData.x as number) + SH.x, SH.y, o.z);
    if (o.fly !== undefined) flyAway(o, dt);
    else showObstacle(o, dt);
  }
  for (const t of treats) {
    t.z += step;
    shapeAt(t.z);
    t.obj.position.set(t.x + SH.x, t.y + SH.y + Math.sin(S.time * 4 + t.z) * 0.06, t.z);
    t.obj.rotation.y += dt * 2.2;
    // (gone as soon as it's past the pet: carried on toward the camera it grew huge and hid the trail)
    if (!t.got) {
      const k = 1 - THREE.MathUtils.smoothstep(t.z, 0.15, 0.6);
      const s0 = (t.obj.userData.s0 ??= t.obj.scale.clone()) as THREE.Vector3;
      t.obj.visible = k > 0.02;
      t.obj.scale.copy(s0).multiplyScalar(Math.max(0.02, k));
    }
  }
  for (const d of decos) {
    d.z += step;
    if (d.z > 12) placeDeco(d, d.z - 140);
    shapeAt(d.z);
    d.obj.position.set(d.x + SH.x, d.y + SH.y, d.z);
    d.obj.userData.live?.(S.time);
  }
  for (const r of rowTiles) {
    r.z += step;
    if (r.z > 12 + r.w / 2) r.z -= r.n * r.w;
    shapeAt(r.z);
    r.obj.position.set(r.x + SH.x, SH.y, r.z);
  }
  updateDecks(step, dt);
  updateSpots(step, dt);
  flyBird(dt);
  const pm = pathMat.map, gm = grassMat.map;
  if (pm) pm.offset.y += (step / 360) * pm.repeat.y;
  if (gm) gm.offset.y += step / (600 / 120);
  shapeGround();
  // (the faraway hills slide the other way on a bend)
  if (!side()) { far.position.x = -bend * 9000; mid.position.x = -bend * 6000; }
  S.nextSpawn -= step;

  // spawn ahead, and the ball at the end
  const left = T.goal - S.dist;
  while (!B.on && S.nextSpawn < T.spawnAhead && left > S.nextSpawn + 25) putNext();
  if (!S.ballSpawned && left < T.spawnAhead) { S.ballSpawned = true; ball.visible = true; }
  if (ball.visible && !S.stolen) {
    // (big enough to spot far down the trail, tennis-ball size by the time the pet reaches it)
    const near = THREE.MathUtils.clamp(left / 10, 0, 1);
    ball.scale.setScalar(BALL_HELD + (1 - BALL_HELD) * near);
    shapeAt(-left);
    ball.userData.x = THREE.MathUtils.lerp((ball.userData.x as number | undefined) ?? 0, S.x, 0.08);
    ball.position.set(ball.userData.x + SH.x, SH.y + 0.15 + near * 0.25 + Math.abs(Math.sin(S.time * 5)) * 0.35 * near, -left);
    ball.rotation.x -= dt * 6;
  }

  updateThief(step, dt);

  // collisions
  for (const o of obstacles) {
    watchClear(o);
    if (o.kind === 'strip' || o.kind === 'hop') { runOnto(o); continue; }
    const spring = o.kind === 'spring';
    if (spring && !o.hit && superBounce(o)) continue;
    // (where it was a frame ago counts too, so a slow phone never skips past one)
    const was = o.z - step - (o.v ?? 0) * dt;
    if (o.hit || o.z < (spring ? -0.5 : HIT_FROM) || (spring ? o.z > 0.6 : was - o.len > HIT_TO)) continue;
    if (spring) {
      // up the springboard: a big jump
      if (!S.air && Math.abs(S.x - laneX(o.lane)) < 0.6) {
        o.hit = true; S.vy = tune().springV; S.air = true; S.slideLeft = 0; pop('Boing!'); sound('spring'); event('spring');
        startJump(0.8);
      }
      continue;
    }
    if (!hitTest(o)) continue;
    if (P.kind === 'zoomies') { knockAway(o); continue; }
    if (S.safe > 0 || P.grace > 0) continue;
    if (P.shield) {
      // the bubble takes the bump: no paw lost, and still a clean run
      P.shield = false; o.hit = true; S.safe = T.safeS; bubblePop = BUBBLE_POP_S;
      showPowers();
      pop('Pop! The bubble took the bump', 1.6); sound('shield');
    } else {
      P.streak = 0;
      o.hit = true; o.flash = FLASH_S;
      S.paws--; S.bumps++; S.safe = T.safeS; S.stumble = T.stumbleS; S.shake = 0.25; flinchT = FLINCH_S;
      pop(S.paws <= 0 ? 'Oof!' : o.kind === 'ducks' ? 'Quack!' : 'Bump!');
      if (S.paws > 0) sound('bump'); // (the last one sounds in end())
      if (S.paws <= 0) { hud(); if (!askSave()) end(false); return; }
    }
  }
  for (const t of treats) {
    if (!t.got && !t.missed && t.z > 0.6) {
      // a treat let past in the pet's own lane ends the streak (not one on another road, up or down)
      t.missed = true;
      if (!t.power && !t.letter && !t.gold && S.floor === 0 && t.y < 1.9 && Math.abs(t.x - S.x) < 0.45 * T.laneW) P.streak = 0;
    }
    if (t.got || Math.abs(t.z) > 0.6) continue;
    if (Math.abs(t.obj.position.x - S.x) < 0.7 && Math.abs(t.y - (S.y + 0.4)) < 0.75) {
      t.got = true; t.obj.visible = false;
      if (t.power) { startPower(t.power); continue; }
      if (t.letter) { gotLetter(t.letter); continue; }
      if (t.gold) { points(t.gold); pop(`Golden treat! +${t.gold}`); sound('ding'); continue; }
      S.bonus += 10; sound('treat'); gotTreat();
      event('treat');
      if (S.air && S.y > S.floor + 0.3) event('air-treat');
    }
  }
  // tidy up what's behind the camera
  for (let i = obstacles.length - 1; i >= 0; i--) if (obstacles[i].z - obstacles[i].len > 10) { scene.remove(obstacles[i].obj); obstacles.splice(i, 1); }
  for (let i = treats.length - 1; i >= 0; i--) if (treats[i].z > 6) { scene.remove(treats[i].obj); treats.splice(i, 1); }

  if (B.on) updateBoss(dt);

  // squirrel: dashes onto the trail; the Call button calls your pet back
  if (S.squirrelT < 0) {
    S.squirrelIn -= dt;
    if (S.dist >= S.critterMark) {
      S.critterMark = Infinity;
      if (P.kind === 'zoomies') critterLater(); else S.squirrelIn = 0;
    }
    if (S.squirrelIn <= 0 && left > 60 && !B.on) {
      // it comes out of the park on the left (behind the trail from the side) and runs across the trail
      // ahead of the pet, off the bottom right of the screen
      S.squirrelT = 0; S.called = false; S.squirrelSide = -1; squirrel.visible = true;
      squirrel.position.set(-(PATH_W / 2 + 2.5), 0.35, side() ? -5 : -11);
      pop(`${CRITTER_NAME[L.critter]}! Call your pet!`);
    }
  } else {
    S.squirrelT += dt;
    // It runs on the ground, so the trail carries it toward the camera like everything else (step), while
    // it dashes across (vx) and keeps running ahead (vz): from behind it drifts slowly back past the pet;
    // from the side it keeps just ahead of the pet and runs out of the screen toward the camera.
    const vx = side() ? 4.6 : 3.6, vz = side() ? -(S.speed + 0.3) : -(S.speed - 3.2);
    squirrel.position.x += vx * dt;
    squirrel.position.z += step + vz * dt;
    squirrel.position.y = shapeAt(squirrel.position.z).y + 0.35 + (squirrel.children[0] !== squirrelCard ? 0 : Math.abs(Math.sin(S.squirrelT * 12)) * 0.15);
    // (faces the way it runs over the ground; Meshy models face +Z)
    squirrel.rotation.y = Math.atan2(vx, vz);
    if (S.squirrelT >= T.squirrelWarnS && !S.called && S.distracted <= 0 && squirrel.visible) {
      S.distracted = 1.8; pop('Distracted!'); sound('distracted');
    }
    if (squirrel.position.x > PATH_W / 2 + 5 || squirrel.position.z > 4) {
      squirrel.visible = false; S.squirrelT = -1;
      S.squirrelIn = Infinity;
      critterLater();
    }
  }
  showCall();

  if (left <= 0) { S.bonus += 100; S.score += 100; hud(); if (!S.stolen) { caught = true; holdBall(); } end(true); return; }
  hud();
}

/** The pet's speed (v), or, with a finger held near a place to stop, a glide to a stand right at it. */
function stopping(v: number, dt: number): number {
  if (S.stand > 0) {
    S.stand -= dt; S.easing = true;
    return 0;
  }
  const sp = nextSpot(), p = pressed();
  if (sp && p && !S.air) {
    const to = -sp.z - STOP.gap;
    if (to < S.cruise * (p.long ? 1 : 0.45)) {
      // (it steps over to the spot's lane by itself)
      if (S.lane !== sp.lane) { S.laneFrom = S.x; S.lane = sp.lane; S.laneT = 0; }
      if (down && p.long) down.held = true;
      S.slideLeft = 0;
      S.easing = true;
      const want = to > 0.12 ? Math.min(v, Math.max(1.2, to / 0.28)) : 0;
      const now = Math.max(want, S.speed - 45 * dt);
      if (now < 0.05) { arrive(sp); return 0; }
      return now;
    }
  }
  if (S.easing) {
    const now = Math.min(v, S.speed + 26 * dt);
    if (now >= v) S.easing = false;
    return now;
  }
  return v;
}
/** Turns a bone about the world's x (nods) or y (wags), whatever way its own axes point. */
const turnQ = new THREE.Quaternion(), turnP = new THREE.Quaternion();
const AXIS_X = new THREE.Vector3(1, 0, 0), AXIS_Y = new THREE.Vector3(0, 1, 0);
function turnBone(b: THREE.Object3D, axis: THREE.Vector3, a: number) {
  b.parent!.updateWorldMatrix(true, false);
  b.parent!.getWorldQuaternion(turnP);
  turnQ.setFromAxisAngle(axis, a);
  b.quaternion.premultiply(turnP.clone().invert().multiply(turnQ).multiply(turnP));
}
/** Stopped: the model's own standing pose, tail wagging, nose down and front paws digging at a sniff spot. */
function standPose(dt: number) {
  standW = THREE.MathUtils.clamp(standW + (S.stand > 0 ? dt / 0.12 : -dt / 0.2), 0, 1);
  if (standW <= 0) return;
  for (const b of restBones) { b.bone.quaternion.slerp(b.rest, standW); b.bone.position.lerp(b.pos, standW); }
  const s = spots.find((q) => q.done && q.t < 2.5);
  const digging = s?.kind === 'sniff';
  const nod = (digging ? -0.75 + Math.sin(S.time * 16) * 0.08 : 0.15) * standW;
  for (const { bone } of restBones) {
    if (/^neck/.test(bone.name)) turnBone(bone, AXIS_X, nod / neckN);
    else if (/^tail_?0?1$/.test(bone.name)) turnBone(bone, AXIS_Y, Math.sin(S.time * 20) * 0.45 * standW);
  }
  if (digging && s!.t > 0.3) digLegs.forEach((b, i) => turnBone(b, AXIS_X, Math.max(0, Math.sin(S.time * 24 + i * Math.PI)) * 0.55 * standW));
}

function place(dt: number) {
  cat?.update(dt, S.stand > 0 ? 0 : S.speed, S.air, S.vy, S.y - floorAt(S.y));
  pet.position.set(S.x, S.y, 0);
  placeBonuses(dt);
  // nose up a hill, down the other side: the body takes part of the slope, the legs the rest
  const hill = S.air ? 0 : Math.atan(slope());
  slopePitch = THREE.MathUtils.lerp(slopePitch, hill * SLOPE_TILT, Math.min(1, dt * 10));
  // a bump: the body rocks back (nose up) and settles
  flinchT = Math.max(0, flinchT - dt);
  const flinch = flinchT > 0 ? Math.sin(Math.PI * (1 - flinchT / FLINCH_S)) : 0;
  // (a leap: nose a little up on the way up, a little down on the way down)
  const leap = S.air && !cat ? THREE.MathUtils.clamp(S.vy / tune().jumpV, -1, 1) * 0.14 : 0;
  leapPitch += (leap - leapPitch) * Math.min(1, dt * 14);
  pet.rotation.x = slopePitch + flinch * 0.12 + leapPitch;
  // (the paws at the uphill end would dip into the slope the body no longer follows, and those at the
  // other end lift off it: rising by half the gap leaves each end within about 3 cm on the steepest hill)
  const hillLift = Math.abs(Math.tan(hill - slopePitch)) * bodyHalf * 0.5;
  const under = floorAt(S.y);
  blob.position.set(S.x, under + 0.02, 0);
  blob.scale.setScalar(Math.max(0.4, 1 - (S.y - under) * 0.35));
  if (model) {
    const sliding = S.slideLeft > 0 && !S.air;
    const posed = slideBones.length > 0;
    // ease into the pose fast, out a little slower; the run clip keeps playing underneath
    slideW = THREE.MathUtils.clamp(slideW + (sliding ? dt / 0.08 : -dt / 0.14), 0, 1);
    // (and each bone back at its rest position: a run clip that carries the body low, like the wolf's,
    // would otherwise sink the slide into the ground)
    if (posed && slideW > 0) for (const b of slideBones) { b.bone.quaternion.slerp(b.target, slideW * (b.share ?? 1)); b.bone.position.lerp(b.pos, slideW); }
    // (the run's lift holds, and the drop waits, through the first part of the blend, while the legs swing past the ground)
    const drop = THREE.MathUtils.smoothstep(slideW, 0.45, 1);
    standPose(dt);
    model.position.y = modelY + hillLift + liftNow() * (1 - THREE.MathUtils.smoothstep(slideW, 0.4, 1)) * (1 - standW) - (posed ? slideDrop * drop : 0);
    // a pet without the rig is squashed instead
    const sy = sliding && !posed ? 0.6 : 1, sz = sliding && !posed ? 1.15 : 1;
    model.scale.set(baseScale, baseScale * THREE.MathUtils.lerp(model.scale.y / baseScale, sy, Math.min(1, dt * 18)), baseScale * sz);
    model.rotation.z = (S.laneT < 1 ? (laneX(S.lane) - S.laneFrom) * -0.05 * Math.sin(Math.PI * S.laneT) : 0);
    // distracted: the head glances at the squirrel (about 30 degrees) and the body turns only a little,
    // easing in as well as out, so the legs keep running straight
    // (or up at the neighbor handing it a treat)
    const giver = S.stand > 0 ? spots.find((s) => s.done && s.kind === 'greet') : undefined;
    const lookTo = giver ? -Math.sign(giver.x) * 0.55 : S.distracted > 0 ? S.squirrelSide * -(pose ? 0.55 : 0.5) : 0;
    const ease = Math.min(1, dt / 0.06);
    lookNow += (lookTo - lookNow) * ease;
    bodyLook += ((pose ? lookTo * 0.08 : lookTo) - bodyLook) * ease;
    model.rotation.y = Math.PI + bodyLook;
    // blink while safe after a bump, once the flinch has shown the hit
    model.visible = S.safe <= 0 || flinchT > 0 || Math.floor(S.safe * 10) % 2 === 0;
  }
  // paws planted: the clip runs as fast as the ground goes by (within limits, for odd rigs)
  const runDur = runAct?.getClip().duration ?? 0.5;
  const runRate = stride > 0 ? THREE.MathUtils.clamp(stride * S.speed, 0.6, Math.min(2.4, MAX_STRIDE_HZ * runDur)) : 0.55 + S.speed / 16;
  if (runAct) runAct.setEffectiveTimeScale(runRate * (1 - 0.85 * slideW) * Math.min(1, S.speed / 3));
  if (runAct && tailUpAct && tailFastAct) {
    // the tails follow the run's own weight (0 in a jump), shared out by speed
    const w = runAct.getEffectiveWeight();
    const f = THREE.MathUtils.smoothstep(S.speed, TAIL_SPEEDS[0], TAIL_SPEEDS[1]);
    tailFastAct.setEffectiveWeight(w * f).setEffectiveTimeScale(runAct.getEffectiveTimeScale());
    tailUpAct.setEffectiveWeight(w * (1 - f)).setEffectiveTimeScale(runAct.getEffectiveTimeScale());
    // (kept in step with the run, so the tail swings with the stride)
    tailFastAct.time = runAct.time;
  }
  if (runAct && headAct) {
    const w = runAct.getEffectiveWeight();
    headAct.setEffectiveWeight(w).setEffectiveTimeScale(0);
    // in step with the run: the same point of the stride, on the dog run's own length
    headAct.time = (runAct.time / runDur) * headAct.getClip().duration;
  }
  if (jumpLoopAct && runAct && jumpPhase > 0 && jumpPhase < 3) {
    // a compact jump: the run (slowed) stays in the mix with the jump
    runAct.enabled = true;
    if (!runAct.isScheduled()) runAct.play();
    runAct.stopFading().setEffectiveWeight(JUMP_RUN_MIX).setEffectiveTimeScale(0.25);
  }
  if (pose && cat) {
    pose.apply({ phase: cat.phase, sway: S.air ? 0 : 0.5 * (1 - slideW) * (1 - standW), tailLift: 0, look: lookNow * 0.78, flinch });
  }
  if (pose && model && runAct) {
    // the tail lifts on takeoff and drops a little on landing, eased
    const liftTo = jumpPhase === 1 || jumpPhase === 2 ? 0.3 : jumpPhase === 3 ? -0.15 : 0;
    tailLiftNow += (liftTo - tailLiftNow) * Math.min(1, dt / 0.08);
    const running = jumpPhase === 0 ? runAct.getEffectiveWeight() * (1 - slideW) * (1 - standW) : 0;
    pose.apply({
      phase: (runAct.time / runDur) % 1,
      sway: running,
      tailLift: tailLiftNow,
      look: lookNow * 0.78,
      flinch,
    });
  }
  if (motion && model) { model.updateMatrixWorld(true); motion.apply(dt, (1 - slideW) * (1 - standW)); }
  // camera: behind and above, easing after the lane
  const sh = S.shake > 0 ? (S.shake -= dt) * 0.4 : 0;
  if (side()) {
    // from the side, standing back, the pet near the left edge so the trail ahead fills the screen
    // (a wide phone sees further ahead); on a hill it rises and falls with the land on screen, so what's
    // on a slope ahead stays in view
    const c = sideLookZ();
    // (and never closer than 1.8 m above the land it looks at, or a crest would hide the trail)
    const land = L.hills ? shapeAt(c).y : 0;
    camPos.set(SIDE.camDist, SIDE.camH + S.y * 0.1 + S.floor * 0.35 + Math.max(land * 0.5, land - 0.8), c + 1.2 + (Math.random() - 0.5) * sh);
    camLook.set(0, SIDE.lookY + S.y * 0.1 + S.floor * 0.35 + land * 0.5, c);
  } else {
    // (nearly square behind the pet in every lane: from halfway over, a pet in a side lane showed its flank
    // and looked twisted and off the edge of the trail)
    camPos.set(S.x * 0.9 + (Math.random() - 0.5) * sh, 2.0 + S.y * 0.3 + S.floor * 0.75, 3.9);
    camLook.set(S.x * 0.86, 0.7 + S.y * 0.2 + S.floor * 0.7, -6);
  }
  camera.position.lerp(camPos, Math.min(1, dt * 6));
  camera.lookAt(camLook);
  const sz = side() ? sideLookZ() : -4;
  if (side()) sun.position.set(S.x + 7, 14, sz + 8);
  else sun.position.set(S.x - 6, 14, 6);
  sun.target.position.set(S.x, 0, sz);
}

/** Side view: the spot on the trail (z) the camera looks at, which puts the pet SIDE.petAt from the left edge. */
function sideLookZ(): number {
  // (how deep into the picture the pet stands: the camera looks down at it from camH)
  const down = Math.atan2(SIDE.camH - SIDE.lookY, SIDE.camDist);
  const deep = SIDE.camDist * Math.cos(down) + SIDE.camH * Math.sin(down);
  const halfW = deep * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
  return -(0.5 - SIDE.petAt) * 2 * halfW;
}

let active = false;
let raf = 0;

// ---------- pause ----------
// As in the 2D game: the pause button (or P, Esc, or Android's Back button: src/back.ts), and by itself when the
// phone rings or the game is no longer in front.
function pause3d(auto = false): void {
  if (!active || !S.playing || S.paused) return;
  S.paused = true;
  down = null; heldKey = false;
  root.classList.remove('running');
  root.classList.add('paused');
  onPause(true);
  card(`<h1>Paused</h1>${auto ? '<p>The game paused while you were away.</p>' : ''}`, 'Keep going ▶', resume3d);
}
function resume3d(): void {
  if (!S.paused || saving) return;
  unpause();
  root.classList.add('running');
  $('msg').innerHTML = '';
  clock.getDelta(); // (the time spent paused doesn't count)
}
/** Lets go of the pause without running on (Quit on the pause card). */
function unpause(): void {
  if (!S.paused) return;
  S.paused = false;
  root.classList.remove('paused');
  onPause(false);
}
const autoPause = () => { if (document.hidden || !document.hasFocus()) pause3d(true); };
document.addEventListener('visibilitychange', autoPause);
window.addEventListener('blur', autoPause);
$('pause').addEventListener('click', (e) => { e.stopPropagation(); pause3d(); });

function frame() {
  if (!active) return;
  const dt = Math.min(0.05, clock.getDelta());
  if (!S.paused) {
    update(dt);
    place(dt);
    showSign(dt);
  }
  renderer.render(scene, camera);
  raf = requestAnimationFrame(frame);
}

function setView(v: View3d) {
  view = v;
  placeStrips();
  buildDecos();
  buildRows();
  bend = bendTo = 0;
  camera.position.copy(v === 'side' ? new THREE.Vector3(SIDE.camDist, SIDE.camH, sideLookZ() + 1.2) : new THREE.Vector3(0, 2, 3.9));
  // (the side camera stands 8 m back: a near plane of 1 m keeps the depth fine enough that the land never
  // shows through the trail laid 1.5 cm above it, which it did in bands on some phones' GPUs)
  camera.near = v === 'side' ? 1 : 0.1;
  camera.updateProjectionMatrix();
  reset();
  shapeGround(true);
  S.playing = false;
}

let built: Promise<void> | null = null;
/** Loads the props (once) and the pet (when it changes). */
export function prepare3d(petName: string, coat?: Coat3d): Promise<void> {
  built ??= propsLoaded.then(() => undefined);
  return Promise.all([built, petLoaded === petKey(petName, coat) ? null : setPet(petName, coat)]).then(() => undefined);
}

/** What a 3D run can sound like. The game plays them (GameScene SOUNDS_3D), so the speaker button and the mute setting count. */
export type Sound3d = 'jump' | 'slide' | 'spring' | 'treat' | 'bump' | 'call' | 'distracted' | 'greet' | 'sniff' | 'throw' | 'dizzy' | 'tag' | 'ding' | 'win' | 'lose'
  | 'power' | 'letter' | 'streak' | 'shield' | 'knock';
let sound: (s: Sound3d) => void = () => undefined;
let onPause: (paused: boolean) => void = () => undefined;

export interface Play3d {
  /** the level, by its art number (levels3d.ts); left out: Park Trail */
  level?: number;
  /** the camera; left out: the level's own */
  view?: View3d;
  /** play with a stand-in box if the pet's model can't be loaded (the test page); otherwise play3d throws */
  standIn?: boolean;
  pet: string;
  /** the coat painted onto the pet's model (coat.ts); left out: the one it was made in */
  coat?: Coat3d;
  /** the trail's length (m) */
  goal?: number;
  /** what the start card says (left out: no start card, the run starts at once) */
  intro?: string;
  /** a boss chase instead of the level's run */
  boss?: Boss3d;
  /** the F-E-T-C-H letters found on this level so far; again: '' while today's replay chest can still be won; got() saves one picked up and returns what to say */
  letters?: Letters;
  /** a bonus that comes on as the run starts (bought from the treat jar, or free for a video) */
  boost?: PowerKind;
  /** out of paws: offers to keep going (once a run) and says whether to; null when it can't be offered */
  saveMe?: () => Promise<boolean> | null;
  /**
   * Plays a sound. The runner never imports src/audio itself: on phones it is a script of its own
   * (vite.config.ts), and would get a second copy that knows nothing of the mute setting.
   */
  sound?: (s: Sound3d) => void;
  /** the run was paused, or goes on (the game holds the music) */
  onPause?: (paused: boolean) => void;
  /** the level's mini-challenges as they stand, and what happened in the run (challenges.ts events) */
  goals?: () => Goal3d[];
  onEvent?: (ev: string) => string | undefined;
  /** the boss who steals the ball at the end of this level */
  thief?: Boss3d;
  /** the gold springboard: plays the secret sky run and says how many treats it brought (left out: a plain super bounce) */
  sky?: () => Promise<number>;
  /** a jump that came down right on a springboard: gives the prize and returns what to say */
  onSuperBounce?: () => string;
  /** the run has begun: after the loading, and after the start card if there is one */
  onStart?: () => void;
}

/**
 * Shows the 3D layer and plays one run. Resolves when the run ends (or Quit is pressed);
 * the layer stays up until hide3d(), so the caller can put its own card over it.
 */
export async function play3d(o: Play3d): Promise<Result3d> {
  root.style.display = 'block';
  active = true;
  resize();
  $('msg').innerHTML = `<div class="card3"><h1>Loading…</h1>${propsDone < PROP_NAMES.length ? `<p class="getting">${gettingText()}</p><p>The first time takes a little longer.</p>` : ''}</div>`;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
  // (a plain sky and grass behind the Loading card: the scene behind it was half drawn)
  root.classList.add('loading');
  await prepare3d(o.pet, o.coat);
  if (!model && !o.standIn) {
    // the first 3D run downloads the models: tell the player, then the caller goes back to 2D
    petLoaded = '';
    await new Promise<void>((ok) => card('<h1>3D didn\'t load</h1><p class="failed">The 3D trail downloads the first time you play it. Check your connection and try again.</p>', 'OK', ok));
    hide3d();
    throw new Error(`3D model for ${o.pet} not loaded`);
  }
  T.goal = o.goal ?? 600;
  sound = o.sound ?? (() => undefined);
  onPause = o.onPause ?? (() => undefined);
  goals = o.goals ?? (() => []);
  onEvent = o.onEvent ?? (() => undefined);
  thief = o.thief ?? null;
  goToSky = o.sky ?? null;
  onSuperBounce = o.onSuperBounce ?? (() => 'Super bounce!');
  saveMe = o.saveMe;
  letters = o.letters ? { ...o.letters } : noLetters();
  useLevel(o.level);
  setView(o.view ?? L.view);
  if (o.boss) startBoss(o.boss);
  $('fetch').style.visibility = o.boss ? 'hidden' : '';
  if (o.boost) P.soon = { kind: o.boost, in: 0.7 };
  await picturesReady();
  root.classList.remove('loading');
  return new Promise<Result3d>((res) => {
    finished = res;
    const go = () => {
      $('msg').innerHTML = '';
      S.playing = true;
      root.classList.remove('start');
      root.classList.add('running');
      clock.getDelta();
      o.onStart?.();
      showGoals(5);
      startLesson();
      if (document.hidden) pause3d(true); // (the player left while it was loading)
    };
    if (o.intro) { root.classList.add('start'); card(o.intro, 'Run ▶', go); }
    else go();
  });
}
/** Waits (4 s at most) for the level's sky, ground and hills to arrive. */
async function picturesReady(): Promise<void> {
  const srcs = [L.sky, L.ground, L.far, L.mid, L.road === 'mown' ? undefined : L.road].filter((s): s is string => !!s);
  const t0 = performance.now();
  while (performance.now() - t0 < 4000 && srcs.some((s) => !(texCache[s]?.image as { width?: number } | undefined)?.width)) {
    await new Promise((ok) => setTimeout(ok, 50));
  }
}
/** Shows the 3D layer with the trail standing still (for a card over it). */
export async function preview3d(o: Pick<Play3d, 'view' | 'pet' | 'coat' | 'level'>): Promise<void> {
  root.style.display = 'block';
  active = true;
  resize();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
  await prepare3d(o.pet, o.coat);
  useLevel(o.level);
  setView(o.view ?? L.view);
}
/** Switches to a level's look and its scenery (scenery is built in setView, for the camera). */
function useLevel(art?: number) {
  L = (art !== undefined && level3d(art)) || LEVELS3D[0];
  dress();
  setCritter();
}

export function hide3d(): void {
  active = false;
  cancelAnimationFrame(raf);
  root.style.display = 'none';
  root.classList.remove('loading', 'running', 'paused', 'start');
  $('msg').innerHTML = '';
}
/** Whether this device can draw the 3D levels (WebGL 2). */
export function can3d(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}
$('quit').addEventListener('click', (e) => { e.stopPropagation(); if (S.playing || finished) end(false, true); }); // (on a start card too)
(window as unknown as { __fd3d: typeof S }).__fd3d = S;
// (for the screenshot checks: put treats or the bird in view)
/** A bot for the checks (tools/shots3d): what to press now (jump, slide or nothing), or a lane to move to. */
(window as unknown as { __fd3dBot: () => string | number | null }).__fd3dBot = () => {
  if (!S.playing || S.air) return null;
  if (B.on && B.mode === 'dizzy' && B.z > -2.4 && (side() || Math.abs(S.x - B.x) < 0.5)) return 'jump';
  if (climbNext()) return 'jump';
  if (S.lane !== BUS.lane && obstacles.some((o) => o.kind === 'hop' && !o.hit && o.z < -3 && o.z > -14)) return BUS.lane;
  for (const o of obstacles) {
    if (o.hit || isPad(o.kind)) continue;
    const lanes = o.obj.userData.lanes as number;
    const mine = side() || Math.abs(S.x - laneX(o.lane)) < (lanes * T.laneW) / 2;
    const ttc = (-0.5 - o.z) / (S.speed + (o.v ?? 0));
    if (!mine || ttc > (o.kind === 'weave' ? 0.6 : 0.13) || o.z - o.len > 0.6) continue;
    const clear = o.kind === 'fly' ? 'slide' : o.kind === 'roll' || o.kind === 'drop' ? 'jump' : o.kind === 'weave' && side() ? 'jump' : KINDS[o.kind].clear;
    if (clear === 'lane') return [0, 1, 2].find((l) => Math.abs(laneX(l) - laneX(o.lane)) >= (lanes * T.laneW) / 2) ?? null;
    if (ttc < 0) continue;
    return clear === 'slide' ? 'slide' : 'jump';
  }
  // in a boss chase, from behind: line up with the boss
  if (B.on && !side() && B.mode === 'dizzy') return Math.round(B.x / T.laneW) + 1;
  return null;
};
(window as unknown as { __fd3dTest: object }).__fd3dTest = {
  /** plays on for that many seconds of the run at once, without drawing, the bot at the controls; true once the run is over */
  play: (seconds: number, stopAt = Infinity): boolean => {
    const bot = (window as unknown as { __fd3dBot: () => string | number | null }).__fd3dBot;
    for (let t = 0; t < seconds && S.playing && !S.paused && S.dist < stopAt; t += 1 / 30) {
      const b = bot();
      if (b === 'jump') jump();
      else if (b === 'slide') slide();
      else if (typeof b === 'number' && b !== S.lane) lane(b > S.lane ? 1 : -1);
      callBack();
      update(1 / 30);
      place(1 / 30);
    }
    return S.over;
  },
  /** the last thing put on the trail */
  last: () => obstacles[obstacles.length - 1],
  /** plays a whole run at once, a perfect player's (the bot, never out of paws), and says what it offered and earned: for measuring treats */
  measure: (art: number, goal: number) => {
    useLevel(art);
    T.goal = goal;
    setView(L.view);
    S.playing = true;
    const bot = (window as unknown as { __fd3dBot: () => string | number | null }).__fd3dBot;
    for (let i = 0; i < 60 * 240 && S.playing; i++) {
      let b = bot();
      // from behind: over to the next treats, when nothing stands in that lane before them
      if (b === null && !side() && !S.air) {
        const t = treats.filter((q) => !q.got && q.z < -0.5 && q.z > -14).sort((p, q) => q.z - p.z)[0];
        if (t && t.lane !== S.lane && !obstacles.some((o) => !o.hit && o.z < 1 && o.z - o.len > t.z - 1 && Math.abs(laneX(o.lane) - laneX(t.lane)) < ((o.obj.userData.lanes as number) * T.laneW) / 2)) b = t.lane;
      }
      if (b === 'jump') jump(); else if (b === 'slide') slide(); else if (typeof b === 'number') lane(b - S.lane);
      S.paws = 3;
      update(1 / 60);
    }
    return { offered: S.treatsAll, got: S.treatsGot, extra: P.extraTreats, powers: P.count, secs: S.time, bumps: S.bumps, lettersOut: LETTERS.length - P.letters.length - (P.buried ? 1 : 0) };
  },
  /** sets how many tags the boss has taken (to check the end of a chase) */
  bossTags: (n: number) => { B.tags = n; },
  /** puts one obstacle (or 'spring') at z in the level, the rest of the trail cleared */
  spawn: (kind: Kind3d | 'spring', z: number) => {
    for (const o of obstacles) scene.remove(o.obj);
    for (const t of treats) scene.remove(t.obj);
    obstacles.length = treats.length = 0;
    const keep = L.obstacles, sp = L.springs;
    if (kind === 'spring') spawnSpring(z);
    else { L.obstacles = { [kind]: 1 }; L.springs = 0; spawn(z); }
    L.obstacles = keep; L.springs = sp;
    shapeAt(z);
    const o = obstacles[obstacles.length - 1];
    o.obj.position.set((o.obj.userData.x as number) + SH.x, SH.y, z);
  },
  /** puts one of the level's big features at z, the rest of the trail cleared */
  feature: (kind: Feature3d['kind'], z: number) => {
    for (const o of obstacles) scene.remove(o.obj);
    for (const t of treats) scene.remove(t.obj);
    obstacles.length = treats.length = 0;
    clearDecks();
    FEATURES[kind](S.dist - z, S.cruise);
  },
  /** puts a sniff spot or a neighbor at z */
  spot: (kind: 'sniff' | 'greet', z: number) => spawnSpot(kind, z),
  /** a bonus comes on now; a power bone, or a letter (in a row of treats) on the trail at z */
  power: (kind: PowerKind) => startPower(kind),
  powerBone: (lane: number, z: number) => addPower(lane, z, 0.65),
  letter: (lane: number, z: number) => { if (P.letters[0]) P.letters[0].at = 0; addTreats(lane, z, 3); },
  treats: (lane: number, z: number) => addTreats(lane, z, 5), bird: () => { birdT = 0; },
  branch: (z: number) => { const r = Math.random; Math.random = () => 0.9; spawn(z); Math.random = r; return obstacles[obstacles.length - 1]; },
  gopher: (z: number) => { const d = decos.find((e) => e.obj.userData.rare); if (d) { d.z = z; d.obj.position.z = z; d.obj.visible = true; } } };
