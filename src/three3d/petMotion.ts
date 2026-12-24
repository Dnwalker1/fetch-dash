// Natural motion for the 3D pets, layered in code on top of Meshy's clips (Dec 20, 2026).
// Meshy's dog run is a short loop with few keys, played as-is it looks stiff. Here:
// - smoothClip: the clip's keys are resampled on a curve, so the legs swing instead of snapping
//   from key to key;
// - strideScale: the clip's speed follows the ground speed, so the paws plant instead of skating;
// - PetMotion.apply: the head stays steady while the body bounces, and the ears and tail trail
//   behind the body's movement (follow-through) instead of being bolted on.
// Works on every Meshy quadruped rig (bone names after GLTFLoader: head, earL, tail1 ...).
import * as THREE from 'three';

/** Resample a clip on Catmull-Rom curves at `per` steps between keys (quaternions renormalised). */
export function smoothClip(clip: THREE.AnimationClip, loop: boolean, per = 4): THREE.AnimationClip {
  const tracks = clip.tracks.map((tr) => {
    const n = tr.times.length;
    const size = tr.getValueSize();
    if (n < 3) return tr;
    const quat = tr instanceof THREE.QuaternionKeyframeTrack;
    const v = tr.values;
    // a loop whose last key repeats the first: wrap past the repeat
    let same = loop;
    for (let k = 0; same && k < size; k++) if (Math.abs(v[k] - v[(n - 1) * size + k]) > 1e-3) same = false;
    const m = same ? n - 1 : n; // keys in the cycle
    const idx = (i: number) => (same ? ((i % m) + m) % m : Math.min(n - 1, Math.max(0, i)));
    const times: number[] = [];
    const out: number[] = [];
    const p = [0, 0, 0, 0].map(() => new Array<number>(size).fill(0));
    for (let i = 0; i < n - 1; i++) {
      const ids = [idx(i - 1), i, i + 1 === n - 1 && same ? 0 : i + 1, idx(i + 2)];
      for (let j = 0; j < 4; j++) for (let k = 0; k < size; k++) p[j][k] = v[ids[j] * size + k];
      if (quat) for (const j of [0, 2, 3]) { // same hemisphere as the key we start from
        let d = 0;
        for (let k = 0; k < 4; k++) d += p[j][k] * p[1][k];
        if (d < 0) for (let k = 0; k < 4; k++) p[j][k] = -p[j][k];
      }
      for (let s = 0; s < per; s++) {
        const u = s / per, u2 = u * u, u3 = u2 * u;
        times.push(tr.times[i] + (tr.times[i + 1] - tr.times[i]) * u);
        const o: number[] = [];
        for (let k = 0; k < size; k++) {
          o.push(0.5 * (2 * p[1][k] + (-p[0][k] + p[2][k]) * u + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * u2
            + (-p[0][k] + 3 * p[1][k] - 3 * p[2][k] + p[3][k]) * u3));
        }
        if (quat) { const l = Math.hypot(o[0], o[1], o[2], o[3]) || 1; for (let k = 0; k < 4; k++) o[k] /= l; }
        out.push(...o);
      }
    }
    times.push(tr.times[n - 1]);
    for (let k = 0; k < size; k++) out.push(v[(n - 1) * size + k]);
    const Ctor = tr.constructor as new (name: string, times: number[], values: number[]) => THREE.KeyframeTrack;
    return new Ctor(tr.name, times, out);
  });
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

const TOES = ['frontToeL', 'frontToeR', 'rearToeL', 'rearToeR'];

/**
 * How fast the clip must play (as a time scale per m/s of ground speed) for the paws to stay put
 * while they're on the ground: it samples the clip and measures how fast a paw sweeps backwards
 * while it's at its lowest. 0 if the rig has no toes.
 */
export function strideScale(model: THREE.Object3D, clip: THREE.AnimationClip): number {
  const toes = TOES.map((n) => model.getObjectByName(n)).filter((o): o is THREE.Object3D => !!o);
  if (!toes.length) return 0;
  const mixer = new THREE.AnimationMixer(model);
  const act = mixer.clipAction(clip).play();
  const N = 48, dt = clip.duration / N;
  const inv = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const samples = toes.map(() => [] as THREE.Vector3[]);
  for (let i = 0; i <= N; i++) {
    mixer.setTime(i * dt);
    model.updateMatrixWorld(true);
    inv.copy(model.matrixWorld).invert();
    toes.forEach((t, j) => samples[j].push(t.getWorldPosition(p).applyMatrix4(inv).clone()));
  }
  act.stop();
  mixer.uncacheRoot(model);
  // model units: the pet faces +Z, so a planted paw moves towards -Z
  const speeds: number[] = [];
  for (const s of samples) {
    const ys = s.map((q) => q.y);
    const lo = Math.min(...ys), hi = Math.max(...ys);
    for (let i = 0; i < N; i++) {
      if (s[i].y > lo + (hi - lo) * 0.2) continue; // paw in the air
      speeds.push(-(s[i + 1].z - s[i].z) / dt);
    }
  }
  const back = speeds.filter((x) => x > 0).sort((a, b) => a - b);
  if (back.length < 4) return 0;
  const med = back[Math.floor(back.length / 2)];
  // world speed of a planted paw = med * modelScale * timeScale; returns timeScale for 1 m/s
  const s = new THREE.Vector3();
  model.getWorldScale(s);
  return 1 / (med * s.z);
}

type Lag = { bone: THREE.Object3D; rate: number; keep: number; q: THREE.Quaternion; ready: boolean };

/** Steady head, trailing ears and tail. Call apply() after the mixer (and any pose) each frame. */
export class PetMotion {
  private head: Lag[] = [];
  private loose: Lag[] = [];
  private tq = new THREE.Quaternion();
  private pq = new THREE.Quaternion();
  constructor(model: THREE.Object3D) {
    const lag = (name: string, rate: number, keep: number): Lag | null => {
      const bone = model.getObjectByName(name);
      return bone ? { bone, rate, keep, q: new THREE.Quaternion(), ready: false } : null;
    };
    const ok = (l: Lag | null): l is Lag => !!l;
    // the head keeps 65% of a slow-moving average of where it points: the gallop's nod mostly goes away
    this.head = [lag('neck_05', 7, 0.35), lag('head', 7, 0.65)].filter(ok);
    // tail and ears: parent to child, each lagging a little more (slower rate) than the last
    this.loose = [
      lag('tail_01', 22, 0.3), lag('tail1', 18, 0.4), lag('tail2', 15, 0.5), lag('tail3', 12, 0.55), lag('tail_05', 10, 0.6), lag('tail4', 9, 0.6),
      lag('earL_01', 12, 0.6), lag('earL', 9, 0.65), lag('earR_01', 12, 0.6), lag('earR', 9, 0.65),
    ].filter(ok);
  }
  /** Forget the trailing state (after a teleport or a new pet). */
  reset(): void { for (const l of [...this.head, ...this.loose]) l.ready = false; }
  /** headW 0..1: how much to steady the head (0 in the slide pose). */
  apply(dt: number, headW = 1): void {
    for (const l of this.head) this.lag(l, dt, headW);
    for (const l of this.loose) this.lag(l, dt, 1);
  }
  private lag(l: Lag, dt: number, w: number): void {
    const b = l.bone;
    if (!b.parent) return;
    b.updateWorldMatrix(true, false);
    b.getWorldQuaternion(this.tq);
    if (!l.ready) { l.q.copy(this.tq); l.ready = true; }
    l.q.slerp(this.tq, 1 - Math.exp(-l.rate * Math.min(dt, 0.1)));
    if (w <= 0) return;
    // the bone's world turn: part animated, part lagging; back into its parent's space
    this.tq.slerp(l.q, l.keep * w);
    b.parent.getWorldQuaternion(this.pq);
    b.quaternion.copy(this.pq.invert().multiply(this.tq));
    b.updateMatrixWorld(true);
  }
}

/**
 * The pet's paws as skinned vertices: every vertex of the skinned meshes in the lowest quarter of
 * the model in its rest pose (every other one, plenty to find the lowest point; `part` 1 for the whole
 * body). Measuring the skin
 * rather than the toe bones matters: the paw pad sits 3 to 7% of the pet's height below the toe
 * bone, and more when the clip curls the paw, so a lift worked out from the bones left the pads in
 * the ground (Don's videos, Dec 21).
 */
export interface PawPoints { meshes: THREE.SkinnedMesh[]; ids: number[][] }

export function pawPoints(model: THREE.Object3D, part = 0.25, every = 2): PawPoints | null {
  const meshes: THREE.SkinnedMesh[] = [];
  model.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
  if (!meshes.length) return null;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const cut = box.min.y + (box.max.y - box.min.y) * part;
  const v = new THREE.Vector3();
  const ids = meshes.map((sm) => {
    sm.skeleton.update();
    const out: number[] = [];
    const n = sm.geometry.attributes.position.count;
    for (let i = 0; i < n; i += every) {
      sm.getVertexPosition(i, v).applyMatrix4(sm.matrixWorld);
      if (v.y < cut) out.push(i);
    }
    return out;
  });
  return { meshes, ids };
}

/** Height (world, m) of the lowest paw vertex in the model's current pose. */
export function lowestPaw(model: THREE.Object3D, paws: PawPoints): number {
  model.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let lo = Infinity;
  paws.meshes.forEach((sm, j) => {
    sm.skeleton.update();
    for (const i of paws.ids[j]) {
      sm.getVertexPosition(i, v).applyMatrix4(sm.matrixWorld);
      if (v.y < lo) lo = v.y;
    }
  });
  return lo;
}

/**
 * How far (world, m) to lift the model while this clip plays so its paws don't sink into the ground:
 * the clip's lowest paw pad is brought up to where the pads stand in the rest pose (restLow, from
 * lowestPaw before any clip plays). Meshy's wolf clips sit 10 to 20% of the pet's height low on our
 * pets. 0 if the clip is fine.
 */
export function groundLift(model: THREE.Object3D, clip: THREE.AnimationClip, paws: PawPoints, restLow: number): number {
  const mixer = new THREE.AnimationMixer(model);
  const act = mixer.clipAction(clip).play();
  let lo = Infinity;
  for (let i = 0; i <= 30; i++) {
    mixer.setTime((clip.duration * i) / 30);
    lo = Math.min(lo, lowestPaw(model, paws));
  }
  act.stop();
  mixer.uncacheRoot(model);
  model.updateMatrixWorld(true);
  return Number.isFinite(lo) ? Math.max(0, restLow - lo) : 0;
}

/**
 * When in the clip (0..1) the legs are most gathered under the body: the front and back paws closest
 * together front to back. The cat's back rounds there and stretches half a stride later. 0 if no toes.
 */
export function gatherPhase(model: THREE.Object3D, clip: THREE.AnimationClip): number {
  const toes = TOES.map((n) => model.getObjectByName(n));
  if (toes.some((t) => !t)) return 0;
  const mixer = new THREE.AnimationMixer(model);
  const act = mixer.clipAction(clip).play();
  const inv = new THREE.Matrix4();
  const p = new THREE.Vector3();
  let best = 0, bestGap = Infinity;
  for (let i = 0; i < 32; i++) {
    mixer.setTime((clip.duration * i) / 32);
    model.updateMatrixWorld(true);
    inv.copy(model.matrixWorld).invert();
    const z = toes.map((t) => t!.getWorldPosition(p).applyMatrix4(inv).z);
    const gap = (z[0] + z[1]) / 2 - (z[2] + z[3]) / 2;
    if (gap < bestGap) { bestGap = gap; best = i / 32; }
  }
  act.stop();
  mixer.uncacheRoot(model);
  return best;
}

/** What PetPose adds this frame (angles in radians). */
export interface PoseInput {
  /** 0..1 through the stride */
  phase: number;
  /** how much of the stride sway the tail takes (0 in a jump or slide) */
  sway: number;
  /** tail lifted (+) or dropped (-), on top of the clip */
  tailLift: number;
  /** head and neck turned to the pet's left (+) or right (-) */
  look: number;
  /** 0..1: a bump's flinch (head and shoulders dip) */
  flinch: number;
  /** back flex amount (the cat's bound): + rounds the back at the gather */
  flex: number;
}

/**
 * Small turns made in code on top of the clips (Dec 24, from Don's list): the tail swaying with the
 * stride and lifting at takeoff, the head turning to look at a squirrel, a flinch after a bump, and
 * the cat's back rounding and stretching. Run it after the mixer and before PetMotion.apply, so the
 * follow-through smooths it. Works on every Meshy quadruped rig: any bone named tail*, neck*, head,
 * spine* or chest.
 */
export class PetPose {
  private tail: THREE.Object3D[] = [];
  private neck: THREE.Object3D[] = [];
  private spine: THREE.Object3D[] = [];
  private q = new THREE.Quaternion();
  private wq = new THREE.Quaternion();
  private pq = new THREE.Quaternion();
  private mq = new THREE.Quaternion();
  private ax = new THREE.Vector3();
  private gather: number;
  constructor(private model: THREE.Object3D, gather = 0) {
    this.gather = gather;
    const depth = (o: THREE.Object3D) => { let d = 0; for (let b = o.parent; b; b = b.parent) d++; return d; };
    const pick = (re: RegExp) => {
      const out: THREE.Object3D[] = [];
      model.traverse((o) => { if ((o as THREE.Bone).isBone && re.test(o.name)) out.push(o); });
      return out.sort((a, b) => depth(a) - depth(b));
    };
    this.tail = pick(/^tail/);
    this.neck = pick(/^(neck|head$)/);
    this.spine = pick(/^(spine|chest)/);
  }
  /** Turns a bone by `angle` about an axis of the pet's own space (+y up, +x its left, +z ahead). */
  private turn(b: THREE.Object3D, x: number, y: number, z: number, angle: number) {
    if (!b.parent || angle === 0) return;
    b.updateWorldMatrix(true, false);
    this.ax.set(x, y, z).applyQuaternion(this.mq);
    this.q.setFromAxisAngle(this.ax, angle);
    b.getWorldQuaternion(this.wq);
    b.parent.getWorldQuaternion(this.pq);
    b.quaternion.copy(this.pq.invert().multiply(this.q.multiply(this.wq)));
  }
  apply(p: PoseInput): void {
    this.model.updateMatrixWorld(true);
    this.model.getWorldQuaternion(this.mq);
    const TAU = Math.PI * 2;
    // tail: side to side once a stride and up and down twice, each bone a little later than the last
    // (a wave down the tail); the lift goes mostly into the root
    const n = this.tail.length;
    this.tail.forEach((b, i) => {
      const lag = i * 0.6;
      const side = Math.sin(p.phase * TAU - lag) * 0.12 * p.sway;
      const bob = Math.sin(p.phase * TAU * 2 - lag) * 0.05 * p.sway;
      this.turn(b, 0, 1, 0, side);
      // (+x turns a tail, which points back, upward)
      this.turn(b, 1, 0, 0, bob + p.tailLift * (i === 0 ? 0.6 : 0.4 / Math.max(1, n - 1)));
    });
    // head and neck share the look and the flinch's dip
    const k = this.neck.length;
    for (const b of this.neck) {
      this.turn(b, 0, 1, 0, p.look / k);
      this.turn(b, 1, 0, 0, (p.flinch * 0.45) / k);
    }
    // the back: rounds (spine pitched nose-down along its length) at the gather, stretches half a stride on
    if (p.flex) {
      const f = Math.cos((p.phase - this.gather) * TAU) * p.flex;
      for (const b of this.spine) this.turn(b, 1, 0, 0, f / Math.max(1, this.spine.length));
    }
    this.model.updateMatrixWorld(true);
  }
}
