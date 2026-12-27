// How the cats move (Dec 27, 2026). Meshy's library has no cat: its leopard clips on our cats ran stiff-backed
// with the tail up, and jumped and landed level like a dog (Don: "the cats simply do not run, jump and land like
// a cat"). So a cat's run, jump and landing are worked out here, from how real cats do it:
// - run: a gallop driven by the back. It rounds as the hind feet swing through and land ahead of where the front
//   feet were, then stretches long as they push off. Paws land one after another, and stay put on the ground.
//   Head low and level, tail trailing behind.
// - jump: the hind legs push out straight behind while the front end rises; everything tucks in at the top; the
//   front legs reach down on the way down.
// - landing: front paws first, the elbows and shoulders soak it up, then the back rounds and the hind feet
//   come through under the body, straight into the run.
// Every pose starts from the model's standing pose and the legs are solved to put each paw where it belongs, so it
// works on any Meshy quadruped rig, whatever its number of bones. Lengths are in shares of a leg's length.
import * as THREE from 'three';
import { lowestPaw, pawPoints } from './petMotion';

type V3 = THREE.Vector3;
interface Leg {
  front: boolean; right: boolean;
  shoulder?: THREE.Object3D; // the shoulder blade
  joints: THREE.Object3D[]; // hip or shoulder, knee or elbow, ankle or wrist, toes
  len: [number, number, number];
  rest: V3; // the toe joint, standing
  anchor: V3; // the hip or shoulder, standing
  pad: V3[]; // the paw's skin, from the toe joint, standing
  toeQ: THREE.Quaternion; // the toes' turn, standing
  thigh: number; // which way the thigh (or upper arm) points, standing: 0 down, + ahead
  L: number; // leg length: hip or shoulder height
}
/** A whole-body pose, apart from the feet. Angles in radians; pitch + is nose down, curve + is a round back. */
interface Body { pitch: number; curve: number; dy: number; neck: number; head: number; tail: number; tailCurl: number }
/** A foot: where it is (z ahead, y up), how the ankle or wrist leans (+ is its top ahead of the paw), the paw's tip. */
interface Foot { z: number; y: number; lean: number; tip: number }

const TAU = Math.PI * 2;
const { lerp, clamp, smoothstep } = THREE.MathUtils;

/** When in the stride each paw lands: hind pair, then (after the stretch) the front pair, then the gather. */
const LANDS = { hindL: 0, hindR: 0.08, frontL: 0.4, frontR: 0.51 };
/** The stride's point a landing picks up at: the front paws just down. */
const LAND_PHASE = 0.44;
/** How far a paw travels along the ground while it carries the cat (leg lengths). */
const SWEEP = 1.4;
/** How far the thigh can fold up from where it hangs, standing (radians). */
const THIGH_MAX = 0.75;
/** Landing: how long the front end takes to sink and rise again (s), and how deep (leg lengths). */
const ABSORB_S = 0.26, ABSORB = 0.2;

// The jump, by u: 0 leaving the ground, 0.5 the top, 1 touching down.
const AIR_U = [0, 0.2, 0.5, 0.78, 1];
const AIR = {
  pitch: [-0.5, -0.4, -0.02, 0.3, 0.36],
  curve: [-0.2, -0.12, 0.45, 0.2, 0.05],
  neck: [0.2, 0.25, 0.3, 0.1, 0],
  head: [-0.2, -0.15, 0.05, 0.12, 0.08],
  tail: [-0.35, -0.2, 0.15, 0.5, 0.65],
  // (feet: from the hip or shoulder, z and y in leg lengths)
  hindZ: [-0.62, -0.78, -0.1, -0.25, -0.1],
  hindY: [-0.78, -0.55, -0.62, -0.72, -0.78],
  hindLean: [0.8, 1.2, 0.8, 0.7, 0.35],
  hindTip: [0.9, 1.3, 0.9, 0.6, 0.3],
  frontZ: [0.3, 0.62, 0.55, 0.5, 0.3],
  frontY: [-0.4, -0.25, -0.45, -0.78, -0.95],
  frontLean: [1.6, 1.1, 0.9, 0.1, -0.25],
  frontTip: [1.2, 0.9, 0.7, 0.2, 0],
};
/** A smooth curve through the values at AIR_U. */
function at(v: number[], u: number): number {
  let i = 0;
  while (i < AIR_U.length - 2 && u > AIR_U[i + 1]) i++;
  const slope = (k: number) => (k <= 0 || k >= v.length - 1 ? 0 : (v[k + 1] - v[k - 1]) / (AIR_U[k + 1] - AIR_U[k - 1]));
  const h = AIR_U[i + 1] - AIR_U[i];
  const t = clamp((u - AIR_U[i]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * v[i] + (t3 - 2 * t2 + t) * h * slope(i) + (3 * t2 - 2 * t3) * v[i + 1] + (t3 - t2) * h * slope(i + 1);
}

/** One paw through the stride; s is the share of the stride since it landed. */
function stride(s: number, duty: number, sweep: number, front: boolean): Foot {
  const on = front ? -0.35 : -0.45, off = front ? 0.75 : 0.85; // the lean at touchdown and at push-off
  if (s < duty) {
    const k = s / duty;
    return { z: sweep * (0.5 - k), y: 0, lean: lerp(on, off, k), tip: smoothstep(k, 0.6, 1) * 0.6 };
  }
  // in the air: it follows through behind, folds up under the body and reaches ahead of where it lands
  const w = (s - duty) / (1 - duty), w2 = w * w, w3 = w2 * w;
  const v = -sweep * Math.min(1.6, (0.6 * (1 - duty)) / duty);
  const z = (2 * w3 - 3 * w2 + 1) * -0.5 * sweep + (w3 - 2 * w2 + w) * v + (3 * w2 - 2 * w3) * 0.5 * sweep + (w3 - w2) * v;
  const up = Math.sin(Math.PI * w ** 0.85);
  return { z, y: (front ? 0.42 : 0.34) * up, lean: lerp(off, on, smoothstep(w, 0.1, 1)) + (front ? 1 : 0.7) * up, tip: 0.6 * (1 - w) + 0.7 * up };
}

export class CatMotion {
  /** 0..1 through the stride */
  phase = 0;
  private bones: { bone: THREE.Object3D; q: THREE.Quaternion; p: V3 }[] = [];
  private root: THREE.Object3D;
  private spine: THREE.Object3D[];
  private neck: THREE.Object3D[];
  private head: THREE.Object3D;
  private headQ = new THREE.Quaternion();
  private tail: THREE.Object3D[];
  private legs: Leg[] = [];
  private stand = 0; // how much taller it runs, for short legs (leg lengths)
  private ground = 0; // the height of the paws' soles, standing
  private mid = new THREE.Vector3(); // between the hips and shoulders, standing
  private scale = 1; // meters in one unit of the model
  private air = 0; // 0 running, 1 in the air
  private v0 = 1; // the jump's launch speed
  private u = 0;
  private hips = 0; // how far the hips are pitched, nose down for +
  private absorb = 0; // seconds of landing left
  private mq = new THREE.Quaternion();
  private mi = new THREE.Matrix4();

  /** The cat standing as it was made, before any clip plays; null if the rig isn't one it can move. */
  static for(model: THREE.Object3D): CatMotion | null {
    const has = (n: string) => !!model.getObjectByName(n);
    const need = ['head', 'chest', ...['L', 'R'].flatMap((s) => ['front', 'rear'].flatMap((e) => ['Lwr', 'Horselink', 'Toe'].map((b) => e + b + s))), 'rearUprL', 'rearUprR'];
    return need.every(has) ? new CatMotion(model) : null;
  }

  private constructor(private model: THREE.Object3D) {
    model.updateMatrixWorld(true);
    this.frame();
    const all: THREE.Object3D[] = [];
    model.traverse((o) => { if ((o as THREE.Bone).isBone) all.push(o); }); // (parents come before children)
    this.bones = all.map((bone) => ({ bone, q: bone.quaternion.clone(), p: bone.position.clone() }));
    this.root = all[0];
    const get = (n: string) => model.getObjectByName(n)!;
    const above = (o: THREE.Object3D, re: RegExp) => {
      const out: THREE.Object3D[] = [];
      for (let b = o.parent; b && b !== model; b = b.parent) if (re.test(b.name)) out.unshift(b);
      return out;
    };
    this.head = get('head');
    this.neck = above(this.head, /^neck/);
    this.spine = above(get('frontLwrL'), /^(spine|chest)/);
    this.tail = all.filter((o) => /^tail/.test(o.name));
    this.modelQ(this.head, this.headQ);
    for (const front of [false, true]) for (const right of [false, true]) {
      const side = right ? 'R' : 'L';
      const joints = ['Lwr', 'Horselink', 'Toe'].map((b) => get(`${front ? 'front' : 'rear'}${b}${side}`));
      // (a rig without upper front legs, the chunky cat's, swings them from the shoulder blades)
      const blade = front ? model.getObjectByName(`clavicle${side}`) : undefined;
      const upper = model.getObjectByName(`${front ? 'front' : 'rear'}Upr${side}`);
      joints.unshift(upper ?? joints[0].parent!);
      const p = joints.map((j) => this.pos(j));
      this.legs.push({
        front, right, joints, rest: p[3], anchor: p[0], L: p[0].y, thigh: Math.atan2(p[1].z - p[0].z, p[0].y - p[1].y),
        shoulder: upper && blade,
        len: [p[0].distanceTo(p[1]), p[1].distanceTo(p[2]), p[2].distanceTo(p[3])],
        pad: this.skinOf(joints[3], p[3]),
        toeQ: this.modelQ(joints[3], new THREE.Quaternion()),
      });
    }
    for (const l of this.legs) this.mid.addScaledVector(l.anchor, 0.25);
    this.ground = Math.min(...this.legs.flatMap((l) => l.pad.map((v) => v.y + l.rest.y)));
    // short, folded legs would drag their hocks through the ground (the Persian's, the longhair's): run taller
    const paws = pawPoints(model, 0.25, 6);
    if (!paws) return;
    const low = lowestPaw(model, paws) - 0.03;
    const sinks = () => Array.from({ length: 20 }).some(() => { this.update(1 / 60, 8, false, 0, 0); return lowestPaw(model, paws) < low; });
    while (sinks() && this.stand < 0.3) this.stand += 0.06;
    for (const r of this.bones) { r.bone.quaternion.copy(r.q); r.bone.position.copy(r.p); }
    this.phase = 0;
    model.updateMatrixWorld(true);
  }

  /** The skin a bone mostly moves, measured from `from` (every third point is plenty). */
  private skinOf(bone: THREE.Object3D, from: V3): V3[] {
    const out: V3[] = [];
    this.model.traverse((o) => {
      const sm = o as THREE.SkinnedMesh;
      if (!sm.isSkinnedMesh) return;
      const at = sm.skeleton.bones.indexOf(bone as THREE.Bone);
      const { skinIndex, skinWeight } = sm.geometry.attributes;
      for (let i = 0; i < skinIndex.count; i += 3) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (skinIndex.getComponent(i, k) === at) w += skinWeight.getComponent(i, k);
        if (w > 0.5) out.push(sm.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(sm.matrixWorld).applyMatrix4(this.mi).sub(from));
      }
    });
    // only the outline from the side matters: the lowest point at each tip of the paw
    return out.length < 13 ? out : [...new Set(Array.from({ length: 13 }, (_, i) => out.reduce((a, b) => (below(b, i / 6) < below(a, i / 6) ? b : a))))];
  }

  /** Leaves the ground at vy m/s (0: runs off an edge); jumpV is a normal jump's launch. */
  jump(vy: number, jumpV: number): void { this.v0 = vy > 1 ? vy : jumpV; this.absorb = 0; }
  land(): void { this.phase = LAND_PHASE; this.absorb = ABSORB_S; this.u = 1; }

  /** Poses the cat. inAir: vy is its climb (m/s) and height how far the ground is below it (m). */
  update(dt: number, speed: number, inAir: boolean, vy: number, height: number): void {
    this.air = clamp(this.air + (inAir ? dt / 0.07 : -dt / 0.09), 0, 1);
    if (inAir) this.u = clamp(0.5 - (0.5 * vy) / this.v0, 0, 1);
    this.absorb = Math.max(0, this.absorb - dt);
    const w = smoothstep(this.air, 0, 1);
    const L = this.legs[0].L;

    this.model.updateMatrixWorld(true);
    this.frame();
    // a longer stride does most of the speeding up, quicker legs the rest
    const hz = Math.min(2 + speed * 0.125, speed * 0.6);
    if (!inAir) this.phase = (this.phase + hz * dt) % 1;
    const ph = this.phase;
    const perStride = hz > 0 ? speed / hz / this.scale : 0; // (model units)
    const sink = this.absorb > 0 ? Math.sin(Math.PI * (1 - this.absorb / ABSORB_S)) : 0;
    const wave = (peak: number, n = 1) => Math.cos(TAU * n * (ph - peak));
    const run: Body = {
      pitch: -0.13 * wave(0.15) + sink * 0.12,
      curve: 0.25 + 0.75 * wave(0.92) + sink * 0.25,
      dy: L * (this.stand - 0.1 + 0.05 * wave(0.36, 2) - ABSORB * sink),
      neck: 0.42 + 0.08 * wave(0.6) - sink * 0.2,
      head: 0.06 - sink * 0.05,
      tail: 0.12 + 0.16 * wave(0.7) + sink * 0.5,
      tailCurl: 0.35,
    };
    const u = this.u;
    const fly: Body = { pitch: at(AIR.pitch, u), curve: at(AIR.curve, u), dy: 0, neck: at(AIR.neck, u), head: at(AIR.head, u), tail: at(AIR.tail, u), tailCurl: 0.5 };
    const b = Object.fromEntries((Object.keys(run) as (keyof Body)[]).map((k) => [k, lerp(run[k], fly[k], w)])) as unknown as Body;
    this.body(b, ph);

    for (const l of this.legs) {
      const hip = this.pos(l.joints[0]);
      const sweep = Math.min(SWEEP * l.L, 0.5 * perStride);
      const duty = perStride > 0 ? clamp(sweep / perStride, 0.08, 0.5) : 0.5;
      const lands = l.front ? (l.right ? LANDS.frontR : LANDS.frontL) : l.right ? LANDS.hindR : LANDS.hindL;
      const g = stride((ph - lands + 1) % 1, duty, sweep, l.front);
      // (the hind feet land well under the body)
      const gz = l.anchor.z + (l.front ? 0.14 : 0.06) * l.L + g.z;
      const gy = l.rest.y + g.y * l.L;
      const e = l.front ? 'front' : 'hind';
      const half = (l.right ? 1 : -1) * 0.06; // the two of a pair are never quite together
      const az = hip.z + (at(AIR[`${e}Z`], u) + half) * l.L;
      const ay = hip.y + (at(AIR[`${e}Y`], u) + half * 0.5) * l.L;
      const paw = new THREE.Vector3(l.rest.x, lerp(gy, ay, w), lerp(gz, az, w));
      const tip = lerp(g.tip, at(AIR[`${e}Tip`], u), w);
      // no part of a paw goes into the ground
      const low = Math.min(...l.pad.map((v) => below(v, tip)));
      if (Number.isFinite(low)) paw.y = Math.max(paw.y, this.ground - height / this.scale - low);
      this.leg(l, paw, lerp(g.lean, at(AIR[`${e}Lean`], u), w), tip);
    }
    this.model.updateMatrixWorld(true);
  }

  /** Back, neck, head and tail. */
  private body(b: Body, ph: number) {
    for (const r of this.bones) { r.bone.quaternion.copy(r.q); r.bone.position.copy(r.p); }
    this.root.updateMatrixWorld(true);
    this.hips = b.pitch - b.curve / 2;
    this.turn(this.root, this.hips);
    for (const s of this.spine) this.turn(s, b.curve / this.spine.length);
    // the middle of the body stays over its spot, whatever the back does
    const m = new THREE.Vector3();
    for (const l of this.legs) m.addScaledVector(this.pos(l.joints[0]), 0.25);
    const to = this.root.getWorldPosition(new THREE.Vector3()).applyMatrix4(this.mi).add(this.mid).sub(m);
    to.y += b.dy;
    this.root.position.copy(this.root.parent!.worldToLocal(to.applyMatrix4(this.model.matrixWorld)));
    this.root.updateMatrixWorld(true);
    const chest = b.pitch + b.curve / 2;
    for (const n of this.neck) this.turn(n, (b.neck - chest) / this.neck.length);
    this.aim(this.head, b.head, this.headQ);
    // the tail streams out behind: each part a little higher than the last, a wave running down it
    const n = this.tail.length;
    this.tail.forEach((t, i) => {
      const next = this.tail[i + 1];
      if (!next || next.parent !== t) return;
      const e = b.tail + (b.tailCurl * i) / n + 0.12 * Math.sin(TAU * ph - i * 0.8);
      this.point(t, next, new THREE.Vector3(0.1 * Math.sin(TAU * ph - i * 0.6), Math.sin(e), -Math.cos(e)));
    });
  }

  /** Bends a leg so its toes are at `paw`. */
  private leg(l: Leg, paw: V3, lean: number, tip: number) {
    const [hip, knee, ankle, toe] = l.joints;
    // the shoulder blade slides with the leg, for a longer reach
    if (l.shoulder) this.turn(l.shoulder, clamp((this.pos(hip).z - paw.z) / l.L, -1, 1) * 0.3);
    const from = this.pos(hip);
    const ankleAt = new THREE.Vector3(0, Math.cos(lean), Math.sin(lean)).multiplyScalar(l.len[2]).add(paw);
    // knees bend forward, elbows back
    const kneeAt = bend(from, ankleAt, l.len[0], l.len[1], l.front ? -1 : 1);
    if (!l.front) {
      // the thigh only folds so far up against the hips, or the haunch's skin turns inside out
      const thigh = kneeAt.clone().sub(from);
      const past = Math.atan2(thigh.z, -thigh.y) - l.thigh + this.hips - THIGH_MAX;
      if (past > 0) {
        kneeAt.copy(from).add(thigh.applyAxisAngle(X, past));
        ankleAt.copy(bend(kneeAt, paw, l.len[1], l.len[2], -1)); // (the ankle folds instead)
      }
    }
    this.point(hip, knee, kneeAt.clone().sub(from));
    this.point(knee, ankle, ankleAt.sub(kneeAt));
    this.point(ankle, toe, paw.clone().sub(this.pos(ankle)));
    this.aim(toe, tip, l.toeQ);
  }

  // ---- turns, all in the cat's own space (+y up, +x its left, +z ahead) ----
  private frame() {
    this.model.getWorldQuaternion(this.mq);
    this.mi.copy(this.model.matrixWorld).invert();
    this.scale = this.model.getWorldScale(new THREE.Vector3()).z;
  }
  private pos(o: THREE.Object3D): V3 { return new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(this.mi); }
  private modelQ(o: THREE.Object3D, out: THREE.Quaternion) { return o.getWorldQuaternion(out).premultiply(this.mq.clone().invert()); }
  private setQ(o: THREE.Object3D, q: THREE.Quaternion) {
    const parent = o.parent!.getWorldQuaternion(new THREE.Quaternion());
    o.quaternion.copy(parent.invert().multiply(this.mq).multiply(q));
    o.updateMatrixWorld(true);
  }
  /** Turns a bone from where it is, nose-down for +. */
  private turn(o: THREE.Object3D, angle: number) {
    this.setQ(o, this.modelQ(o, new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromAxisAngle(X, angle)));
  }
  /** Sets a bone's turn: its standing one, tipped nose-down for +. */
  private aim(o: THREE.Object3D, angle: number, rest: THREE.Quaternion) {
    this.setQ(o, new THREE.Quaternion().setFromAxisAngle(X, angle).multiply(rest));
  }
  /** Turns a bone so its child lies in direction dir. */
  private point(o: THREE.Object3D, child: THREE.Object3D, dir: V3) {
    const now = this.pos(child).sub(this.pos(o)).normalize();
    this.setQ(o, this.modelQ(o, new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromUnitVectors(now, dir.clone().normalize())));
  }
}
/** Where the joint between two bones of lengths a and b goes, to reach from one end to the other; it bends ahead (1) or back (-1). */
function bend(from: V3, to: V3, a: number, b: number, way: number): V3 {
  const d = to.clone().sub(from);
  const far = clamp(d.length(), Math.abs(a - b) * 1.05 + 1e-4, (a + b) * 0.985);
  d.normalize();
  const along = (a * a - b * b + far * far) / (2 * far);
  const out = new THREE.Vector3(0, 0, way);
  out.addScaledVector(d, -out.dot(d)).normalize();
  return d.multiplyScalar(along).addScaledVector(out, Math.sqrt(Math.max(0, a * a - along * along))).add(from);
}
const X = new THREE.Vector3(1, 0, 0);
/** How high a point of the paw sits against the toe joint once the paw is tipped. */
const below = (v: V3, tip: number) => v.y * Math.cos(tip) - v.z * Math.sin(tip);
