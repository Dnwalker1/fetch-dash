// Fetch Dash 3D: Level 1 (Park Trail) in three.js. The game opens it from the trail map
// (GameScene.play3d) and the test page (3d.html, main.ts) plays it on its own. It draws on its own
// canvas over the game, made here; nothing loads until the first run.
// The pet is a rigged GLB from Meshy (public/art/3d/<name>.glb, kept out of git).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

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
  slideM: 4.6, // a slide covers this much trail
  petH: 0.95, // the pet's height on screen (m)
  stumbleS: 1.0,
  safeS: 1.5,
  firstSquirrelS: 9,
  squirrelEvery: [11, 15],
  squirrelWarnS: 1.4,
  spawnAhead: 90,
};

type Kind = 'fence' | 'wide-fence' | 'puddle' | 'branch';
interface Obstacle { kind: Kind; lane: number; z: number; obj: THREE.Object3D; hit: boolean }
interface Treat { lane: number; z: number; y: number; obj: THREE.Object3D; got: boolean }

/** 'behind': the camera follows the pet into the screen, three lanes. 'side': 2.5D, seen from the side on one line, like the 2D levels. */
export type View3d = 'behind' | 'side';
let view: View3d = 'side';
const side = () => view === 'side';

// ---------- its own layer over the page ----------
const root = document.createElement('div');
root.id = 'fd3d';
root.innerHTML = `<style>
  #fd3d { position: fixed; inset: 0; z-index: 50; display: none; background: #9fd6ff; touch-action: none;
    font-family: 'Trebuchet MS', Arial, sans-serif; user-select: none; -webkit-user-select: none; }
  /* a canvas does not stretch to inset: 0 on its own; without a size it shows its full pixel size (2x on phones) */
  #fd3d canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  #fd3d .hud { position: absolute; top: 10px; left: calc(14px + var(--fd-safe-x, 0px)); right: calc(14px + var(--fd-safe-x, 0px)); display: flex; justify-content: space-between;
    align-items: center; color: #fff; font-weight: bold; font-size: 22px; text-shadow: 0 2px 3px rgba(0,0,0,.45); pointer-events: none; }
  #fd3d .bar { position: absolute; top: 46px; left: 50%; width: 40%; height: 8px; transform: translateX(-50%);
    background: rgba(255,255,255,.35); border-radius: 4px; overflow: hidden; pointer-events: none; }
  #fd3d .bar i { display: block; height: 100%; width: 0; background: #ffd34d; }
  #fd3d .msg { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; }
  #fd3d .card3 { pointer-events: auto; background: rgba(255,250,240,.96); color: #3a2a1a; border-radius: 22px; padding: 22px 30px;
    text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,.25); max-width: 80vw; }
  #fd3d .card3 h1 { margin: 0 0 6px; font-size: 30px; }
  #fd3d .card3 p { margin: 6px 0; font-size: 17px; }
  #fd3d .card3 button { margin-top: 12px; font: bold 20px inherit; font-family: inherit; padding: 10px 28px; border: 0; border-radius: 30px;
    background: #ff8a3d; color: #fff; box-shadow: 0 4px 0 #c45f1d; }
  #fd3d .pop { position: absolute; left: 50%; top: 30%; transform: translateX(-50%); color: #fff; font-weight: bold; font-size: 26px;
    text-shadow: 0 2px 4px rgba(0,0,0,.5); pointer-events: none; opacity: 0; transition: opacity .2s; }
  #fd3d .quit { position: absolute; top: 58px; left: calc(14px + var(--fd-safe-x, 0px)); pointer-events: auto; border: 0; border-radius: 18px;
    padding: 6px 14px; font: bold 15px inherit; font-family: inherit; background: rgba(0,0,0,.35); color: #fff; }
</style><canvas></canvas><div class="hud"><span class="paws"></span><span class="score">0</span><span class="treats"></span></div>
<div class="bar"><i></i></div><div class="pop"></div><button class="quit">✕ Quit</button><div class="msg"></div>`;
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
const HAZE = 0xc9dca6; // (the meadow fades toward the painted hills, not into a pale band)
scene.fog = new THREE.Fog(HAZE, 50, 170);
const camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.1, 400);

const tex = new THREE.TextureLoader();
const load = (src: string) => {
  const t = tex.load(src);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
scene.background = load('art/l1/sky.webp');

scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x6f8f36, 1.5));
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

// ---------- ground ----------
// Elon's painted ground for the runs into the screen (the 2D Park Trail's meadow and trail), tiled
function tiled(src: string, repeat: [number, number]) {
  const t = load(src);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
const PATH_W = T.laneW * 3 + 1.6;
const grassTex = tiled('art/horizon/hz-ground-meadow.webp', [120, 120]);
const dirtTex = tiled('art/horizon/hz-road-meadow.webp', [1, 360 / PATH_W]);
const grass = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }));
grass.rotation.x = -Math.PI / 2;
grass.position.set(0, -0.01, -150);
grass.receiveShadow = true;
scene.add(grass);
// (the painted trail has grass tufts down both edges, fading into the meadow)
const path = new THREE.Mesh(
  new THREE.PlaneGeometry(PATH_W, 360),
  new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 0.95, transparent: true, alphaTest: 0.05 }),
);
path.rotation.x = -Math.PI / 2;
path.position.set(0, 0.005, -150);
path.receiveShadow = true;
scene.add(path);

// painted hills far away (the 2D level's strips)
function strip(src: string, w: number, h: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: load(src), transparent: true, fog: false, depthWrite: false }));
  m.position.set(0, y, z);
  scene.add(m);
  return m;
}
const far = strip('art/l1/far.webp', 420, 42, 12, -200);
const mid = strip('art/l1/mid.webp', 300, 56, 8, -170);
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

// ---------- scenery ----------
const mat = (color: number, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough });
const M = {
  bark: mat(0x7a5236), leaf: mat(0x5f9a3a), leaf2: mat(0x79b04a), leaf3: mat(0x4c8530),
  wood: mat(0xf2e6cf, 0.7), woodDark: mat(0x9b6b45), stone: mat(0xb9b2a4), metal: mat(0x3f4a46, 0.5),
  bush: mat(0x5c9238), flower: [mat(0xff7aa8), mat(0xffd54d), mat(0xffffff), mat(0xb48cff)],
};
const shadowAll = (o: THREE.Object3D) => o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } });

// ---------- Meshy props (public/art/3d/props/fdp_<name>.glb, made from the painted 2D props) ----------
// Each is wrapped so its feet are at y = 0 and it is centred; size is set where it is used.
const PROPS: Record<string, THREE.Object3D> = {};
const PROP_NAMES = ['fence', 'branch', 'tree', 'parktree', 'bush', 'lamp', 'rock', 'bench', 'bone', 'bird', 'gopher', 'den', 'pine', 'birch', 'oak', 'willow'];
/**
 * Where the models come from. Run locally: public/art/3d/ (copied in from the private notes).
 * Built game and app: downloaded from the 3D models site (Firebase Hosting, deployed from the
 * private notes repo, so the models stay out of this public repo), then kept in the browser's cache.
 * VITE_MODELS_BASE overrides it.
 */
export const MODELS_BASE = (import.meta.env.VITE_MODELS_BASE as string | undefined)
  ?? (import.meta.env.DEV ? 'art/3d/' : 'https://fetch-dash-3d.web.app/v1/');
type GlbStore = { __fdGlb?: Record<string, string> };
function loadGlb(path: string, key: string) {
  const b64 = (window as unknown as GlbStore).__fdGlb?.[key];
  if (!b64) return new GLTFLoader().loadAsync(path);
  return new GLTFLoader().parseAsync(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer, '');
}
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
  }).catch(() => { /* missing: the drawn stand-in is used */ }),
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

interface Deco { obj: THREE.Object3D; z: number }
const decos: Deco[] = [];
function placeDeco(d: Deco, z: number) {
  const near = d.obj.userData.near as boolean;
  const low = d.obj.userData.low as boolean;
  // side view: everything behind the trail, except low bushes in front of it
  const side = view === 'side' ? (low && Math.random() < 0.4 ? 1 : -1) : Math.random() < 0.5 ? -1 : 1;
  const x = side > 0 && view === 'side'
    ? PATH_W / 2 + 0.2 + Math.random() * 0.6
    : side * (PATH_W / 2 + (near ? 0.9 + Math.random() * 0.6 : 3 + Math.random() * 14));
  d.z = z;
  d.obj.position.set(x, 0, z);
  // (the gopher's hole turns up only now and then, close to the trail so the gopher is easy to see)
  if (d.obj.userData.rare) {
    d.obj.visible = Math.random() < 0.35;
    d.obj.position.x = Math.sign(x) * (PATH_W / 2 + 1.1);
  }
  // (low bushes in front of the trail in the side view stay small, so they never fill the screen)
  const base = (d.obj.userData.scale0 ??= d.obj.scale.clone()) as THREE.Vector3;
  d.obj.scale.copy(base).multiplyScalar(side > 0 && view === 'side' ? 0.55 : 1);
  d.obj.rotation.y = near ? (side > 0 ? -Math.PI / 2 : Math.PI / 2)
    : d.obj.userData.flat ? (view === 'side' ? Math.PI / 2 : 0) + (Math.random() - 0.5) * 0.7 + (Math.random() < 0.5 ? Math.PI : 0)
    : Math.random() * 6.28;
}
function buildDecos() {
  const makers: [() => THREE.Object3D | null, number, boolean][] = [[tree, 34, false], [bush, 14, false], [lamp, 5, true], [bench, 4, true], [butterfly, 4, true], [gopherHole, 1, true]];
  for (const [make, n, near] of makers) {
    for (let i = 0; i < n; i++) {
      const o = make();
      if (!o) break;
      o.userData.near = near;
      o.userData.low = make === bush;
      scene.add(o);
      const d = { obj: o, z: 0 };
      placeDeco(d, 8 - Math.random() * 130);
      decos.push(d);
    }
  }
}

// ---------- obstacles ----------
function fence(lanes: number): THREE.Object3D {
  const g = new THREE.Group();
  if (PROPS.fence) {
    // one painted fence piece per lane, squashed to a jumpable height
    for (let i = 0; i < lanes; i++) {
      const f = prop('fence', 0.72, T.laneW - 0.05)!;
      f.position.x = (i - (lanes - 1) / 2) * T.laneW;
      g.add(f);
    }
    return g;
  }
  const w = lanes * T.laneW - 0.15;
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
    new THREE.MeshStandardMaterial({ map: puddleTex(Math.random() * 6), roughness: 0.2, transparent: true, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  m.receiveShadow = true;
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
    // (low and slim: the pet slides under it or jumps over it)
    const b = prop('branch', 0.55, near + w / 2)!;
    b.position.set((near - w / 2) / 2, 0.5, 0);
    g.add(b);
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

const obstacles: Obstacle[] = [];
const treats: Treat[] = [];
const boneTex = load('art/props/bone.webp');
const boneMat = new THREE.SpriteMaterial({ map: boneTex });

function laneX(l: number) { return (l - 1) * T.laneW; }

/** The Meshy biscuit bone as a treat: lying across, about as long as the painted one, centred so it turns in place. */
function boneTreat(): THREE.Object3D | null {
  const src = PROPS.bone;
  if (!src) return null;
  const size = src.userData.size as THREE.Vector3;
  const inner = src.clone();
  inner.position.y = -size.y / 2;
  const mid = new THREE.Group();
  mid.add(inner);
  mid.scale.setScalar(0.6 / Math.max(size.x, size.y, size.z));
  // (Meshy stood it on one end: lay it down)
  if (size.y > size.x && size.y > size.z) mid.rotation.z = Math.PI / 2;
  const g = new THREE.Group();
  g.add(mid);
  g.rotation.x = 0.35;
  return g;
}
function addTreats(lane: number, z: number, n: number, arc = false) {
  for (let i = 0; i < n; i++) {
    // the Meshy biscuit bone, turning slowly (the painted bone on a card until it has loaded)
    const bone = boneTreat();
    const s: THREE.Object3D = bone ?? new THREE.Sprite(boneMat);
    if (bone) bone.rotation.y = Math.random() * 6;
    else s.scale.set(0.55, 0.32, 1);
    const tz = z - i * 1.3;
    const y = arc ? 0.5 + Math.sin((i / (n - 1)) * Math.PI) * 1.2 : 0.45;
    s.position.set(laneX(lane), y, tz);
    scene.add(s);
    treats.push({ lane, z: tz, y, obj: s, got: false });
  }
  S.treatsAll += n;
}

function spawn(z: number) {
  const r = Math.random();
  let kind: Kind, lanes = 1, lane = Math.floor(Math.random() * 3);
  if (side()) {
    // one line, as in the 2D levels
    lane = 1;
    kind = r < 0.45 ? 'fence' : r < 0.72 ? 'puddle' : 'branch';
    lanes = kind === 'branch' ? 3 : 1;
  } else if (r < 0.3) kind = 'fence';
  else if (r < 0.5) { kind = 'wide-fence'; lanes = 3; lane = 1; }
  else if (r < 0.75) { kind = 'puddle'; lanes = Math.random() < 0.5 ? 1 : 2; if (lanes === 2) lane = Math.random() < 0.5 ? 0.5 : 1.5; }
  else { kind = 'branch'; lanes = 3; lane = 1; }
  const obj = kind === 'branch' ? branch() : kind === 'puddle' ? puddle(lanes) : fence(lanes);
  obj.position.set(laneX(lane), 0, z);
  scene.add(obj);
  obstacles.push({ kind, lane, z, obj, hit: false });
  obj.userData.lanes = lanes;
  // treats: over a fence in an arc, or a line in a free lane
  if (Math.random() < 0.6) {
    const free = side() ? 1 : Math.floor(Math.random() * 3);
    if (kind === 'fence' || kind === 'wide-fence') addTreats(kind === 'fence' ? lane : free, z + 2.6, 5, true);
    else addTreats(free, z - 6, 5);
  }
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

// ---------- squirrel ----------
// The Meshy squirrel (rigged, running), or the painted one on a card until it has loaded.
const squirrel = new THREE.Group();
const squirrelCard = new THREE.Sprite(new THREE.SpriteMaterial({ map: load('art/critters/squirrel.webp') }));
squirrelCard.scale.set(0.9, 0.65, 1);
squirrelCard.position.y = 0.0;
squirrel.add(squirrelCard);
squirrel.visible = false;
scene.add(squirrel);
let squirrelMixer: THREE.AnimationMixer | null = null;
loadGlb(`${MODELS_BASE}squirrel.glb`, 'fd_squirrel').then((g) => {
  const m = g.scene;
  const box = new THREE.Box3().setFromObject(m);
  const k = 0.8 / (box.max.y - box.min.y); // (game size: easy to spot, like the painted one)
  m.scale.setScalar(k);
  m.position.y = -box.min.y * k - 0.35; // (the group rides 0.35 up for the card's hop)
  m.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.frustumCulled = false; } });
  squirrel.remove(squirrelCard);
  squirrel.add(m);
  squirrelMixer = new THREE.AnimationMixer(m);
  const run = g.animations.find((a) => /run/i.test(a.name)) ?? g.animations[0];
  if (run) squirrelMixer.clipAction(run).setEffectiveTimeScale(1.6).play();
}).catch(() => { /* the painted card stays */ });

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
// The slide is a pose made in code on the Meshy quadruped rig: a belly slide with the front legs
// stretched forward, back legs out behind and the tail flat. Meshy has no dog slide clip, and its
// leopard clips pull a small dog out of shape. Values are turns (radians) on each bone's own axes,
// after its rest pose; drop is how far the body sinks, as a share of the pet's height.
const SLIDE_POSE: Record<string, [number, number, number]> = {
  frontUprL: [-1.4, 0, 0], frontUprR: [-1.4, 0, 0], frontLwrL: [0.3, 0, 0], frontLwrR: [0.3, 0, 0],
  rearUprL: [1.4, 0, 0], rearUprR: [1.4, 0, 0], neck_01: [0.35, 0, 0], tail1: [-0.8, 0, 0],
};
const SLIDE_DROP = 0.38;
const slideBones: { bone: THREE.Object3D; target: THREE.Quaternion }[] = [];
let slideW = 0; // 0 = running, 1 = full slide pose
let modelY = 0;
let model: THREE.Object3D | null = null;
let baseScale = 1;
const blob = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false }));
blob.rotation.x = -Math.PI / 2;
blob.position.y = 0.02;
scene.add(blob);

// A page that can't serve .glb files (the shared test link) sets window.__fdPetGlb
// to the model as base64 in a script instead.
function loadPet(name: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
  const b64 = (window as unknown as { __fdPetGlb?: string }).__fdPetGlb;
  if (!b64) return loadGlb(`${MODELS_BASE}${name}.glb`, `fd_${name}`);
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new GLTFLoader().parseAsync(bin.buffer, '');
}
let petLoaded = '';
const setPet = (name: string) => loadPet(name).then((g) => {
  if (model) pet.remove(model);
  pet.clear();
  slideBones.length = 0;
  runAct = jumpAct = null;
  petLoaded = name;
  model = g.scene;
  const box = new THREE.Box3().setFromObject(model);
  baseScale = T.petH / (box.max.y - box.min.y);
  model.scale.setScalar(baseScale);
  model.rotation.y = Math.PI; // Meshy faces +Z; the trail runs to -Z
  model.position.y = modelY = -box.min.y * baseScale;
  model.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.frustumCulled = false; } });
  pet.add(model);
  mixer = new THREE.AnimationMixer(model);
  const run = g.animations.find((a) => /run/i.test(a.name) && !/02/.test(a.name)) ?? g.animations[0];
  const jump = g.animations.find((a) => /02|jump/i.test(a.name));
  const sl = null;
  void sl;
  // Every leg, spine, neck and tail bone takes the slide pose (its rest pose plus SLIDE_POSE), so the
  // run clip can't fold the lower legs under the body; the head, ears and jaw keep animating.
  model.traverse((o) => {
    if (!(o as THREE.Bone).isBone || /^(head|ear|jaw)/.test(o.name)) return;
    const e = SLIDE_POSE[o.name] ?? [0, 0, 0];
    slideBones.push({ bone: o, target: o.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...e))) });
  });
  if (run) { runAct = mixer.clipAction(run); runAct.play(); }
  if (jump) { jumpAct = mixer.clipAction(jump); jumpAct.setLoop(THREE.LoopOnce, 1); jumpAct.clampWhenFinished = true; }
}).catch((e) => {
  // no model: a stand-in box so the test page still plays (the game itself gives up instead: play3d)
  console.error(e);
  petLoaded = name;
  pet.clear();
  model = null;
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.9), mat(0xc58a4a));
  m.position.y = 0.25;
  m.castShadow = true;
  pet.add(m);
});

// ---------- game state ----------
const S = {
  playing: false, over: false,
  dist: 0, speed: T.speedStart, time: 0,
  lane: 1, x: 0, laneFrom: 0, laneT: 1,
  y: 0, vy: 0, air: false, slideLeft: 0,
  paws: 3, bumps: 0, safe: 0, stumble: 0,
  score: 0, run: 0, bonus: 0, calls: 0, treatsGot: 0, treatsAll: 0,
  nextSpawn: 30, ballSpawned: false,
  squirrelIn: T.firstSquirrelS, squirrelT: -1, squirrelSide: 1, called: false, distracted: 0,
  shake: 0,
};

const $ = (cls: string) => root.querySelector<HTMLElement>(`.${cls}`)!;
let popTimer = 0;
function pop(text: string) {
  const p = $('pop');
  p.textContent = text;
  p.style.opacity = '1';
  popTimer = 1.1;
}
function hud() {
  $('paws').textContent = '🐾'.repeat(S.paws) + '·'.repeat(3 - S.paws);
  $('score').textContent = String(S.score);
  $('treats').textContent = `🦴 ${S.treatsGot}`;
  ($('bar').firstElementChild as HTMLElement).style.width = `${Math.min(100, (S.dist / T.goal) * 100)}%`;
}
export function card(html: string, button: string, onClick: () => void) {
  $('msg').innerHTML = `<div class="card3">${html}${button ? `<br><button class="go">${button}</button>` : ''}</div>`;
  $('msg').querySelector('button.go')?.addEventListener('click', (e) => { e.stopPropagation(); $('msg').innerHTML = ''; onClick(); });
}

function reset() {
  for (const o of obstacles) scene.remove(o.obj);
  for (const t of treats) scene.remove(t.obj);
  obstacles.length = 0;
  treats.length = 0;
  Object.assign(S, {
    playing: true, over: false, dist: 0, speed: T.speedStart, time: 0, lane: 1, x: 0, laneFrom: 0, laneT: 1,
    y: 0, vy: 0, air: false, slideLeft: 0, paws: 3, bumps: 0, safe: 0, stumble: 0, score: 0, run: 0, bonus: 0, calls: 0, treatsGot: 0, treatsAll: 0,
    nextSpawn: 30, ballSpawned: false, squirrelIn: T.firstSquirrelS, squirrelT: -1, called: false, distracted: 0, shake: 0,
  });
  ball.visible = false; caught = false; ball.scale.setScalar(1);
  squirrel.visible = false;
  while (S.nextSpawn < T.spawnAhead) { spawn(-S.nextSpawn); S.nextSpawn += gap(); }
  hud();
}
function gap() { return (14 + Math.random() * 14) * (S.speed / T.speedStart); }

// ---------- input ----------
function jump() {
  if (!S.playing) return;
  if (!S.air) {
    S.vy = T.jumpV; S.air = true; S.slideLeft = 0;
    if (jumpAct && runAct) { jumpAct.reset().setEffectiveTimeScale(1.1).fadeIn(0.08).play(); runAct.fadeOut(0.08); }
  }
}
function slide() {
  if (!S.playing) return;
  if (S.air) S.vy = Math.min(S.vy, -T.fastFall * 0.3);
  S.slideLeft = T.slideM;
}
function lane(d: number) {
  if (!S.playing || side()) return;
  const n = Math.max(0, Math.min(2, S.lane + d));
  if (n === S.lane) return;
  S.laneFrom = S.x; S.lane = n; S.laneT = 0;
}
function callBack() {
  if (!S.playing) return;
  if (S.squirrelT >= 0 && !S.called && S.squirrelT < T.squirrelWarnS + 0.6) {
    S.called = true; S.bonus += 50; S.calls++; pop('Good pup! +50');
  }
}
window.addEventListener('keydown', (e) => {
  if (e.repeat || !active) return;
  if (e.code === 'Space') jump();
  else if (e.code === 'ArrowDown' || e.code === 'KeyS') slide();
  else if (e.code === 'ArrowUp' || e.code === 'KeyW') callBack();
  else if (e.code === 'ArrowLeft' || e.code === 'KeyA') lane(-1);
  else if (e.code === 'ArrowRight' || e.code === 'KeyD') lane(1);
});
let down: { x: number; y: number; t: number; done: boolean } | null = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), done: false }; });
canvas.addEventListener('pointermove', (e) => {
  if (!down || down.done) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  const min = Math.min(window.innerWidth, window.innerHeight) * 0.06;
  if (Math.hypot(dx, dy) < min) return;
  down.done = true;
  if (Math.abs(dx) > Math.abs(dy)) lane(dx > 0 ? 1 : -1);
  else if (dy > 0) slide();
  else callBack();
});
canvas.addEventListener('pointerup', () => { if (down && !down.done) jump(); down = null; });

// ---------- loop ----------
const clock = new THREE.Clock();
const camPos = new THREE.Vector3(0, 2.0, 3.9);
const camLook = new THREE.Vector3(0, 0.7, -6);

function hitTest(o: Obstacle): boolean {
  const lanes = o.obj.userData.lanes as number;
  const half = (lanes * T.laneW) / 2 - 0.25;
  if (Math.abs(S.x - laneX(o.lane)) > half + 0.2) return false;
  if (o.kind === 'puddle') return S.y < 0.12;
  if (o.kind === 'branch') return S.slideLeft <= 0 && S.y < 0.75; // (slide under it, or jump over it)
  return S.y < 0.5; // fences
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
  /** points from calling the pet back from squirrels */
  calls: number;
}
let finished: ((r: Result3d) => void) | null = null;

function end(win: boolean, quit = false) {
  if (S.over) return;
  S.playing = false; S.over = true;
  if (model) model.visible = true; // (never left blinking after a late bump)
  const r: Result3d = {
    won: win, quit, reason: win ? 'Caught the ball' : quit ? 'Quit' : 'Three bumps', meters: Math.min(T.goal, Math.round(S.dist)),
    treats: S.treatsGot, treatsTotal: S.treatsAll, bumps: S.bumps, calls: S.calls,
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
  if (mixer) mixer.update(dt);
  squirrelMixer?.update(dt);
  if (popTimer > 0 && (popTimer -= dt) <= 0) $('pop').style.opacity = '0';
  if (caught && ball.visible) holdBall();
  if (!S.playing) return;
  S.time += dt;
  const target = Math.min(T.speedMax, T.speedStart + S.time * T.speedGain);
  let v = target;
  if (S.stumble > 0) { S.stumble -= dt; v *= 0.45 + 0.55 * (1 - S.stumble / T.stumbleS); }
  if (S.distracted > 0) { S.distracted -= dt; v *= 0.6; }
  S.speed = v;
  const step = v * dt;
  S.dist += step;
  S.run += step;
  S.score = Math.floor(S.run) + S.bonus;
  if (S.safe > 0) S.safe -= dt;

  // lanes
  if (S.laneT < 1) { S.laneT = Math.min(1, S.laneT + dt / T.laneSwitchS); }
  const k = S.laneT * S.laneT * (3 - 2 * S.laneT);
  S.x = S.laneFrom + (laneX(S.lane) - S.laneFrom) * k;

  // jump and slide
  if (S.air) {
    S.vy -= (S.slideLeft > 0 ? T.fastFall : T.gravity) * dt;
    S.y += S.vy * dt;
    if (S.y <= 0) {
      S.y = 0; S.vy = 0; S.air = false;
      if (jumpAct && runAct) { runAct.reset().fadeIn(0.1).play(); jumpAct.fadeOut(0.1); }
    }
  } else if (S.slideLeft > 0) S.slideLeft -= step;

  // move the world toward the pet
  for (const o of obstacles) { o.z += step; o.obj.position.z = o.z; }
  for (const t of treats) { t.z += step; t.obj.position.z = t.z; t.obj.position.y = t.y + Math.sin(S.time * 4 + t.z) * 0.06; t.obj.rotation.y += dt * 2.2; }
  for (const d of decos) { d.z += step; d.obj.position.z = d.z; if (d.z > 12) placeDeco(d, d.z - 140); d.obj.userData.live?.(S.time); }
  flyBird(dt);
  dirtTex.offset.y += step / PATH_W;
  grassTex.offset.y += step / (600 / 120);
  S.nextSpawn -= step;

  // spawn ahead, and the ball at the end
  const left = T.goal - S.dist;
  while (S.nextSpawn < T.spawnAhead && left > S.nextSpawn + 25) {
    spawn(-S.nextSpawn);
    S.nextSpawn += gap();
  }
  if (!S.ballSpawned && left < T.spawnAhead) { S.ballSpawned = true; ball.visible = true; }
  if (ball.visible) {
    // (big enough to spot far down the trail, tennis-ball size by the time the pet reaches it)
    const near = THREE.MathUtils.clamp(left / 10, 0, 1);
    ball.scale.setScalar(BALL_HELD + (1 - BALL_HELD) * near);
    ball.position.set(THREE.MathUtils.lerp(ball.position.x, S.x, 0.08), 0.15 + near * 0.25 + Math.abs(Math.sin(S.time * 5)) * 0.35 * near, -left);
    ball.rotation.x -= dt * 6;
  }

  // collisions
  for (const o of obstacles) {
    if (o.hit || o.z < -0.5 || o.z > 0.6) continue;
    if (hitTest(o) && S.safe <= 0) {
      o.hit = true;
      S.paws--; S.bumps++; S.safe = T.safeS; S.stumble = T.stumbleS; S.shake = 0.25;
      pop(S.paws > 0 ? 'Bump!' : 'Oof!');
      if (S.paws <= 0) { hud(); end(false); return; }
    }
  }
  for (const t of treats) {
    if (t.got || Math.abs(t.z) > 0.6) continue;
    if (Math.abs(t.obj.position.x - S.x) < 0.7 && Math.abs(t.y - (S.y + 0.4)) < 0.75) {
      t.got = true; t.obj.visible = false; S.treatsGot++; S.bonus += 10;
    }
  }
  // tidy up what's behind the camera
  for (let i = obstacles.length - 1; i >= 0; i--) if (obstacles[i].z > 10) { scene.remove(obstacles[i].obj); obstacles.splice(i, 1); }
  for (let i = treats.length - 1; i >= 0; i--) if (treats[i].z > 6) { scene.remove(treats[i].obj); treats.splice(i, 1); }

  // squirrel: dashes onto the trail; swipe up to call your pet back
  if (S.squirrelT < 0) {
    S.squirrelIn -= dt;
    if (S.squirrelIn <= 0 && left > 60) {
      // it comes out of the park on the left (behind the trail from the side) and runs across the trail
      // ahead of the pet, off the bottom right of the screen
      S.squirrelT = 0; S.called = false; S.squirrelSide = -1; squirrel.visible = true;
      squirrel.position.set(-(PATH_W / 2 + 2.5), 0.35, side() ? -5 : -11);
      pop('Squirrel! Swipe up ↑');
    }
  } else {
    S.squirrelT += dt;
    // It runs on the ground, so the trail carries it toward the camera like everything else (step), while
    // it dashes across (vx) and keeps running ahead (vz): from behind it drifts slowly back past the pet;
    // from the side it keeps just ahead of the pet and runs out of the screen toward the camera.
    const vx = side() ? 4.6 : 3.6, vz = side() ? -(S.speed + 0.3) : -(S.speed - 3.2);
    squirrel.position.x += vx * dt;
    squirrel.position.z += step + vz * dt;
    squirrel.position.y = 0.35 + (squirrelMixer ? 0 : Math.abs(Math.sin(S.squirrelT * 12)) * 0.15);
    // (faces the way it runs over the ground; Meshy models face +Z)
    squirrel.rotation.y = Math.atan2(vx, vz);
    if (S.squirrelT >= T.squirrelWarnS && !S.called && S.distracted <= 0 && squirrel.visible) {
      S.distracted = 1.8; pop('Distracted!');
    }
    if (squirrel.position.x > PATH_W / 2 + 5 || squirrel.position.z > 4) {
      squirrel.visible = false; S.squirrelT = -1;
      S.squirrelIn = T.squirrelEvery[0] + Math.random() * (T.squirrelEvery[1] - T.squirrelEvery[0]);
    }
  }

  if (left <= 0) { S.bonus += 100; S.score += 100; hud(); caught = true; holdBall(); end(true); return; }
  hud();
}

function place(dt: number) {
  pet.position.set(S.x, S.y, 0);
  blob.position.x = S.x;
  blob.scale.setScalar(Math.max(0.4, 1 - S.y * 0.35));
  if (model) {
    const sliding = S.slideLeft > 0 && !S.air;
    const posed = slideBones.length > 0;
    // ease into the pose fast, out a little slower; the run clip keeps playing underneath
    slideW = THREE.MathUtils.clamp(slideW + (sliding ? dt / 0.08 : -dt / 0.14), 0, 1);
    if (posed && slideW > 0) for (const b of slideBones) b.bone.quaternion.slerp(b.target, slideW);
    model.position.y = modelY - (posed ? SLIDE_DROP * T.petH * slideW * slideW * (3 - 2 * slideW) : 0);
    // a pet without the rig is squashed instead
    const sy = sliding && !posed ? 0.6 : 1, sz = sliding && !posed ? 1.15 : 1;
    model.scale.set(baseScale, baseScale * THREE.MathUtils.lerp(model.scale.y / baseScale, sy, Math.min(1, dt * 18)), baseScale * sz);
    model.rotation.z = (S.laneT < 1 ? (laneX(S.lane) - S.laneFrom) * -0.12 : 0);
    if (S.distracted > 0) model.rotation.y = Math.PI + S.squirrelSide * -0.5;
    else model.rotation.y = THREE.MathUtils.lerp(model.rotation.y, Math.PI, Math.min(1, dt * 8));
    // blink while safe after a bump
    model.visible = S.safe <= 0 || Math.floor(S.safe * 10) % 2 === 0;
  }
  if (runAct) runAct.setEffectiveTimeScale((0.55 + S.speed / 16) * (1 - 0.85 * slideW));
  // camera: behind and above, easing after the lane
  const sh = S.shake > 0 ? (S.shake -= dt) * 0.4 : 0;
  if (side()) {
    // from the side and a little ahead, so the trail ahead fills the right of the screen
    camPos.set(5.4, 1.35 + S.y * 0.25, -2.4 + (Math.random() - 0.5) * sh);
    camLook.set(0, 1.05 + S.y * 0.25, -3.3);
  } else {
    camPos.set(S.x * 0.55 + (Math.random() - 0.5) * sh, 2.0 + S.y * 0.3, 3.9);
    camLook.set(S.x * 0.4, 0.7 + S.y * 0.2, -6);
  }
  camera.position.lerp(camPos, Math.min(1, dt * 6));
  camera.lookAt(camLook);
  if (side()) sun.position.set(S.x + 7, 14, 4);
  else sun.position.set(S.x - 6, 14, 6);
  sun.target.position.set(S.x, 0, -4);
}

let active = false;
let raf = 0;
function frame() {
  if (!active) return;
  const dt = Math.min(0.05, clock.getDelta());
  update(dt);
  place(dt);
  renderer.render(scene, camera);
  raf = requestAnimationFrame(frame);
}

function setView(v: View3d) {
  view = v;
  placeStrips();
  for (const d of decos) placeDeco(d, d.z);
  camera.position.copy(v === 'side' ? new THREE.Vector3(5.4, 1.35, -2.4) : new THREE.Vector3(0, 2, 3.9));
  reset();
  S.playing = false;
}

let built: Promise<void> | null = null;
/** Loads the props (once) and the pet (when it changes). */
export function prepare3d(petName: string): Promise<void> {
  built ??= propsLoaded.then(() => buildDecos());
  return Promise.all([built, petLoaded === petName ? null : setPet(petName)]).then(() => undefined);
}

export interface Play3d {
  view: View3d;
  /** play with a stand-in box if the pet's model can't be loaded (the test page); otherwise play3d throws */
  standIn?: boolean;
  pet: string;
  /** the trail's length (m) */
  goal?: number;
  /** what the start card says (left out: no start card, the run starts at once) */
  intro?: string;
}

/**
 * Shows the 3D layer and plays one run. Resolves when the run ends (or Quit is pressed);
 * the layer stays up until hide3d(), so the caller can put its own card over it.
 */
export async function play3d(o: Play3d): Promise<Result3d> {
  root.style.display = 'block';
  active = true;
  resize();
  $('msg').innerHTML = '<div class="card3"><h1>Loading…</h1></div>';
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
  await prepare3d(o.pet);
  if (!model && !o.standIn) {
    // the first 3D run downloads the models: tell the player, then the caller goes back to 2D
    petLoaded = '';
    await new Promise<void>((ok) => card('<h1>3D didn\'t load</h1><p>The 3D trail downloads the first time you play it. Check your connection and try again.</p>', 'OK', ok));
    hide3d();
    throw new Error(`3D model for ${o.pet} not loaded`);
  }
  T.goal = o.goal ?? 600;
  setView(o.view);
  return new Promise<Result3d>((res) => {
    finished = res;
    const go = () => { $('msg').innerHTML = ''; S.playing = true; clock.getDelta(); };
    if (o.intro) card(o.intro, 'Run ▶', go);
    else go();
  });
}
/** Shows the 3D layer with the trail standing still (for a card over it). */
export async function preview3d(o: Pick<Play3d, 'view' | 'pet'>): Promise<void> {
  root.style.display = 'block';
  active = true;
  resize();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
  await prepare3d(o.pet);
  setView(o.view);
}
export function hide3d(): void {
  active = false;
  cancelAnimationFrame(raf);
  root.style.display = 'none';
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
$('quit').addEventListener('click', (e) => { e.stopPropagation(); if (S.playing) end(false, true); });
(window as unknown as { __fd3d: typeof S }).__fd3d = S;
// (for the screenshot checks: put treats or the bird in view)
(window as unknown as { __fd3dTest: object }).__fd3dTest = { treats: (lane: number, z: number) => addTreats(lane, z, 5), bird: () => { birdT = 0; },
  branch: (z: number) => { const r = Math.random; Math.random = () => 0.9; spawn(z); Math.random = r; return obstacles[obstacles.length - 1]; },
  gopher: (z: number) => { const d = decos.find((e) => e.obj.userData.rare); if (d) { d.z = z; d.obj.position.z = z; d.obj.visible = true; } } };
