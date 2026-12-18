import Phaser from 'phaser';
import { artBox } from '../art/artFiles';
import { artScale, resOf } from '../art/paint';
import * as sfx from '../audio/sfx';
import { GAME_HEIGHT, GAME_WIDTH, HORIZON, WARN, skyPlacement } from '../config';
import type { LevelDef, ObstacleKind } from '../levels';
import type { BackLook } from '../art/petLook';
import type { BossDef, BossThrow } from '../bosses';
import { DizzyStars, MOTION, applyPose, bossPose, speechBubble, starBurst } from '../bossMotion';
import { groundTile, paintDark, paintHorizonWorldArt, paintRamp, paintStreetArt, paintZoneArt, roadTile, zoneTiles, ROAD_HALF, TILE, type HorizonLook, type HorizonZone } from '../art/horizon3d';

/**
 * A run into the screen: the trail turns and heads for a vanishing point on
 * the horizon. The pet runs in one of three lanes (swipe or arrow left and
 * right), and tap still jumps. Things start as dots on the horizon and grow
 * as they come closer.
 *
 * It's drawn over the side-on trail (which is left as it is underneath) and
 * owns everything on screen except the HUD and the pet, which it borrows
 * from the game and gives back when the stretch ends.
 *
 * Distances ahead of the pet (z) are trail px, the same as the side-on run,
 * so the distance and the treats carry on in step. A thing z px ahead is
 * drawn at scale focal / (focal + z).
 *
 * Depth (1 December): the land and the trail are painted tiles laid out in
 * perspective strips, so the ground itself streams toward the camera. The
 * trail bends left and right and over gentle rises (it only looks that way:
 * the lanes and the timing are the same), a haze swallows the far end, big
 * things whip past right beside the trail, and springboards launch big jumps.
 */

type Img = Phaser.GameObjects.Image;

/** Draw order: everything in a run into the screen sits between these depths (the HUD is at 10). */
const DEPTH_BACK = 4;
const DEPTH_FAR = 4.1;
const DEPTH_NEAR = 4.9;
/** The pet is drawn bigger than on the side-on trail: it's close to the camera. */
const NEAR_SCALE = HORIZON.nearScale;
/** Lanes are -1, 0 and 1. */
const LANES = [-1, 0, 1];
/** Obstacles are this tall (px at full size, at the pet's distance) as far as jumping over them goes. */
const CLEAR_H = 0.75;
/**
 * A jump is drawn this much as high as it really is (and treats in an arc
 * too). Going straight up the screen reads as running off toward the
 * horizon, so the pet rises less and grows a little instead.
 */
const RISE = 0.58;
/** The pet is drawn this much bigger again than the things at its distance, so it's the star (as in most runs into the screen). */
const PET_BOOST = 1.22;
const AIR_GROW = 0.1;
export interface HorizonHost {
  scene: Phaser.Scene;
  level: LevelDef;
  petSprite: Phaser.GameObjects.Sprite;
  petShadow: Img;
  /** The pet's scale on the side-on trail (look scale x size). */
  petScale: number;
  jumpTexture: string;
  runAnim: string;
  /** the run frame that reads most like standing (for riding in the mine cart) */
  standFrame?: number;
  /** the pet seen from behind, if it's painted that way and loaded (else the side-on pet runs in) */
  back?: BackLook;
  treatKey: string;
  /** Cats are quicker side to side and jump higher. */
  tune: { laneMs: number; jump: number };
  onTreatSpawned(n: number): void;
  /** `air`: caught well up off the ground (for the challenges) */
  onTreat(x: number, y: number, golden: boolean, air?: boolean): void;
  /** Bumped into something; true if the pet had the Zoomies and knocked it flying. */
  onBump(img: Img): boolean;
  /** A letter or a power bone (true), not a plain treat. */
  onPickup(img: Img): boolean;
  /** A letter or power bone to put on the trail, if one is due. */
  takePickup(): { key: string; data: Record<string, unknown>; faded?: boolean } | undefined;
  /** The seasonal event's item picture, if this treat should be one instead (season.ts). */
  eventItem?(): string | undefined;
  /** The Magnet Bone is on: treats drift over to the pet's lane (letters stay put). */
  magnet(): boolean;
  /** The Zoomies are on (streaks fly past). */
  zooming?(): boolean;
  /** The pet ducking (its slide picture). */
  slideTexture: string;
  hint(key: string, text: string): void;
  /** Went past an obstacle in its lane without a bump: jumped it or ducked under it (for the challenges). */
  onCleared?(how: 'jump' | 'duck', key: string): void;
  /** Ran up a springboard. */
  onSpring?(): void;
  /** A treat in the pet's lane went past without being caught (the treat streak starts over). */
  onMissedTreat?(): void;
  /** A boss chase down the trail (Vroom-9000 after Canyon Highway): see the "Boss chase" section below. */
  boss?: HorizonBossHost;
}

export interface HorizonBossHost {
  def: BossDef;
  /** the ball's picture (it pops out after the last tag) */
  ballKey: string;
  /** tagged (tags so far), at this spot on screen */
  onTag(tags: number, x: number, y: number): void;
  /** the pet picked up the dropped ball: the chase is won */
  onBall(): void;
  toast(text: string): void;
}

/** A boss chase into the screen: how far ahead the boss rides, and how its throws behave. */
/** Tags it takes (as in the side-on chase). */
const BOSS_TAGS_HZ = 3;
const BOSS_HZ = {
  z: 640, // where it rides while throwing (trail px ahead)
  size: 1.5, // its width, in lanes, at the pet's distance
  throwMs: 340, // a throw's flight from the boss to where it lands
  rush: { roll: 260, drop: 0, fly: 140 } as Record<BossThrow, number>, // how much faster than the trail each kind comes at the pet (px/s)
  flyLift: 64, // a flying throw's height off the ground (px at full size): duck under it
  scale: 1.5, // throws are shown this much bigger than on the side-on trail
  comeBackMs: 1500, // dizzy: how long it takes to drift back to the pet
  tagZ: 70, // dizzy, this close: a jump into it in its lane is a tag
  waitZ: 40, // dizzy, it waits this far ahead of the pet
  dizzyMs: 1700, // how long it stays there before shaking it off
};

/** How long a duck under an arch lasts (ms). */
const DUCK_MS = 620;
/** The crouch from behind (until a back-view slide is painted): which step of the run, and how much it squashes. */
const DUCK_FRAME = 3;
const DUCK_SQUASH = { x: 1.12, y: 0.6 };
/** The step of the run from behind the pet holds while it rides in the mine cart (legs under it, inside the tub). */
const CART_FRAME = 0;

interface Thing {
  img: Img;
  z: number;
  /** Where across the trail: a lane (-1, 0, 1) or, for scenery, a farther offset. */
  lane: number;
  kind: 'obstacle' | 'treat' | 'scenery' | 'ramp';
  /** Height off the ground (treats in an arc), px at full size. */
  lift: number;
  /** For obstacles, how tall they are at full size. */
  h: number;
  /** Something overhead (a rock arch): duck under it; jumping doesn't help. */
  overhead?: boolean;
  /** Rolling across the lanes (lanes per second), spinning as it goes. */
  drift?: number;
  /** Coming at the pet faster than the trail (px/s): a boss's rolling throw. */
  rush?: number;
  /** Still dropping onto the trail from a boss's throw: its height off the ground falls to `lift` by this clock time (ms). */
  landAt?: number;
  fromLift?: number;
  restLift?: number;
  /** The picture's size at full scale. */
  base: number;
  shadow?: Img;
  /** the warning sign over it while it's coming in the pet's lane */
  warn?: Img;
}

/** Scale at distance z ahead of the pet. */
export function depthAt(z: number): number {
  return HORIZON.focal / Math.max(1, HORIZON.focal + z);
}

export class HorizonRun {
  readonly lengthPx: number;
  private traveled = 0;
  private nextRowAt = 100;
  private nextSceneryAt = [0, 0];
  private things: Thing[] = [];
  /** a boss chase down the trail, when this run is one */
  private chase?: {
    def: BossDef;
    img: Img;
    shadow: Img;
    /** how far ahead it is, and which lane it rides in (and is steering to) */
    z: number;
    lane: number;
    laneTo: number;
    mode: 'enter' | 'throwing' | 'dizzy' | 'back' | 'away';
    tags: number;
    plan: BossThrow[];
    nextAt: number;
    /** when the mode's timing ends (dizzy: shakes it off; back: throwing again) */
    until: number;
    /** a hop (px at full size) when it hits a pothole or is tagged */
    hop: number;
    /** its motion (bossMotion.ts): the clock when it last threw, was tagged, taunted and went off; the next taunt line */
    threwAt: number;
    hitAt: number;
    tauntAt: number;
    awayAt: number;
    taunt: number;
    stars: DizzyStars;
  };
  private back: Phaser.GameObjects.GameObject[] = [];
  /** the land and the trail, in strips from the horizon down (see drawGround) */
  private bands: { ground: Phaser.GameObjects.TileSprite; road: Phaser.GameObjects.TileSprite; gk: string; rk: string }[] = [];
  /** where each strip starts, as a distance ahead (far to near; one more than there are strips) */
  private bandZ: number[] = [];
  /** the level's far painted layer on the horizon (it slides sideways on a bend) */
  private farTile?: Phaser.GameObjects.TileSprite;
  /** the trail's smooth edges, drawn over the strips' stepped ones */
  private edges!: Phaser.GameObjects.Graphics;
  /** streaks from the horizon on a springboard jump or the Zoomies */
  private streaks!: Phaser.GameObjects.Graphics;
  /** how far the trail bends (-1 left to 1 right) and rises (1) or dips (-1) ahead, and where it's heading */
  private bend = 0;
  private bendTo = 0;
  private hill = 0;
  private hillTo = 0;
  private bendNext = 0;
  /** the middle lane at the pet's distance, and the vanishing point (px across) */
  private midX: number;
  private vanishX: number;
  /** this jump's length (ms) and height: a springboard's is bigger */
  private airMs = HORIZON.jumpMs;
  private airH = HORIZON.jumpHeight;
  private nextNearAt = 400;
  /** the dropped ball rolls down whichever lane the pet is in */
  private ballLane = false;
  private look: HorizonLook;
  /** rings on the ground under what's coming in the pet's lane */
  private cue!: Phaser.GameObjects.Graphics;
  private speed = 300;
  private lane = 0;
  private laneF = 0;
  private laneFrom = 0;
  private laneAt = -1e9;
  private airAt = -1e9;
  private clock = 0;
  private petDepth: number;
  private shadowDepth: number;
  private golden = false;
  private duckAt = -1e9;
  /** what the level adds to a long run into the screen (see LevelDef.horizon.extras) */
  private extras: Set<string>;
  /** A long run with extras (Canyon Highway) gets busier as it goes. */
  private busy: boolean;
  /** Stretches with their own look, in trail px from the run's start (see LevelDef.horizon.zones). */
  private zones: { from: number; to: number; kind: HorizonZone; ground: string; road: string }[] = [];
  private zoneNow?: HorizonZone;
  private landKeys = { ground: '', road: '' };
  /** In the dark: everything but the pet's cone of light (see LevelDef.horizon.dark). */
  private dark?: Img;
  /** The mine cart the pet rides in (Mine Cart Caverns), drawn over its legs. */
  private cart?: Img;

  constructor(
    private host: HorizonHost,
    lengthPx: number,
  ) {
    this.lengthPx = lengthPx;
    this.extras = new Set(host.level.horizon?.extras ?? []);
    this.busy = ['arch', 'roll', 'weave'].some((e) => this.extras.has(e));
    this.look = host.level.horizon?.scenery ?? 'meadow';
    paintZoneArt(host.scene);
    paintStreetArt(host.scene);
    for (const zd of host.level.horizon?.zones ?? []) {
      const tiles = zoneTiles(host.scene, zd.kind, this.look, host.level.theme);
      this.zones.push({ from: zd.from * lengthPx, to: (zd.to ?? 1.2) * lengthPx, kind: zd.kind, ...tiles });
    }
    this.petDepth = host.petSprite.depth;
    this.shadowDepth = host.petShadow.depth;
    // seen from behind, the pet runs straight up the middle; a side-on pet
    // (no back view painted) runs a little left of it, so it reads as running away
    this.midX = host.back ? GAME_WIDTH / 2 : HORIZON.petX;
    this.vanishX = host.back ? GAME_WIDTH / 2 + 16 : HORIZON.vanishX;
    paintRamp(host.scene);
    paintHorizonWorldArt(host.scene);
    // Mine Cart Caverns: the pet rides the whole way in a mine cart
    if (this.look === 'mine') this.cart = host.scene.add.image(0, 0, 'hz-cart').setOrigin(0.5, 0);
    this.drawBack();
    if (host.level.horizon?.dark) {
      const key = paintDark(host.scene, GAME_WIDTH, GAME_HEIGHT, HORIZON.nearY - 40, HORIZON.horizonY - 10);
      this.dark = host.scene.add.image(0, 0, key).setOrigin(0.5, 0).setDepth(DEPTH_NEAR + 0.06);
      this.back.push(this.dark);
    }
    if (host.boss) this.bossSetup(host.boss);
    // Fill the trail ahead with scenery so it doesn't start empty
    for (let z = HORIZON.spawnZ; z > -60; z -= 140) {
      for (const side of [-1, 1]) this.addScenery(side, z - Math.random() * 120);
    }
    this.nextSceneryAt = [120, 160];
    this.place();
  }

  get done(): boolean {
    return this.traveled >= this.lengthPx;
  }

  /** How far along this run is (0 to 1), for the scene (the ski slope speeds up). */
  get share(): number {
    return this.progress;
  }

  /** How far along this run is (0 to 1). */
  private get progress(): number {
    return Math.min(1, this.traveled / this.lengthPx);
  }

  /** Swipe left or right: move a lane over. */
  steer(dir: number): void {
    const to = Phaser.Math.Clamp(this.lane + dir, -1, 1);
    if (to === this.lane) return;
    this.lane = to;
    this.laneFrom = this.laneF;
    this.laneAt = this.clock;
    sfx.slide();
  }

  /** Tap: jump, if not already in the air (or ducking). */
  jump(): void {
    if (this.airborne) return;
    this.duckAt = -1e9;
    this.airAt = this.clock;
    this.airMs = HORIZON.jumpMs;
    this.airH = HORIZON.jumpHeight;
    // (low gravity on the comet: a longer, floatier jump)
    const g = this.host.level.gravity;
    if (g) {
      this.airMs /= Math.sqrt(g);
      this.airH *= 1.25;
    }
    sfx.jump();
  }

  /** Ran up a springboard: a big, long jump (treats hang along its arc). */
  private launch(): void {
    this.duckAt = -1e9;
    this.airAt = this.clock;
    this.airMs = HORIZON.jumpMs * HORIZON.bigJump.ms;
    this.airH = HORIZON.jumpHeight * HORIZON.bigJump.height;
    sfx.jump();
    this.host.scene.time.delayedCall(90, () => sfx.jump());
    this.host.onSpring?.();
  }

  /** A springboard jump is under way. */
  private get bigAir(): boolean {
    return this.airborne && this.airMs > HORIZON.jumpMs;
  }

  /** Swipe down: duck low for a moment (under a rock arch). */
  duck(): void {
    if (this.airborne) return;
    this.duckAt = this.clock;
    sfx.slide();
  }

  private get ducking(): boolean {
    return this.clock - this.duckAt < DUCK_MS;
  }

  private get airborne(): boolean {
    return this.clock - this.airAt < this.airMs;
  }

  /** How high the pet is (px at full size). */
  private get height(): number {
    const t = (this.clock - this.airAt) / this.airMs;
    if (t < 0 || t > 1) return 0;
    return Math.sin(t * Math.PI) * this.airH * this.host.tune.jump;
  }

  update(dt: number, speed: number): void {
    this.clock += dt * 1000;
    this.speed = speed;
    const dz = speed * dt;
    this.traveled += dz;
    // the lane change eases across
    const lt = Math.min(1, (this.clock - this.laneAt) / this.host.tune.laneMs);
    this.laneF = this.laneFrom + (this.lane - this.laneFrom) * Phaser.Math.Easing.Sine.Out(lt);
    this.steerTrail(dt, dz);

    for (const t of this.things) {
      t.z -= dz;
      if (t.drift) {
        t.lane += t.drift * dt;
        // (a duck waddles; a tumbleweed spins)
        if (t.img.getData('waddle')) t.img.angle = Math.sin(this.clock / 85 + t.lane * 3) * 7;
        else t.img.angle += t.drift * dt * 220;
      }
      if (t.rush) {
        t.z -= t.rush * dt;
        if (!t.overhead) t.img.angle -= t.rush * dt * 0.9;
      }
      if (t.landAt !== undefined) {
        const k = Phaser.Math.Clamp(1 - (t.landAt - this.clock) / BOSS_HZ.throwMs, 0, 1);
        t.lift = t.restLift! + (t.fromLift! - t.restLift!) * (1 - k) + Math.sin(k * Math.PI) * 50;
        if (k >= 1) t.landAt = undefined;
      }
    }
    // the Magnet Bone: treats coming up drift over to the pet's lane and height (not the F-E-T-C-H letters)
    if (this.host.magnet()) {
      const k = Math.min(1, dt * 5);
      for (const t of this.things) {
        if (t.kind !== 'treat' || t.img.getData('letter') || t.z > 900 || t.z < -20) continue;
        t.lane += (this.laneF - t.lane) * k;
        t.lift += (this.height + 20 - t.lift) * k;
      }
    }
    if (this.ballLane) for (const t of this.things) if (t.img.getData('ball') && t.z > 120) t.lane += (this.laneF - t.lane) * Math.min(1, dt * 6);
    this.collide();
    // past the pet: a clean jump (or duck) counts for the challenges
    const passed = (t: Thing) => {
      if (t.kind === 'treat' && t.img.active && !t.img.getData('passed') && !t.img.getData('pickup') && !t.img.getData('golden') && !t.img.getData('ball')) {
        t.img.setData('passed', true);
        if (Math.abs(t.lane - this.laneF) < 0.45) this.host.onMissedTreat?.();
        return;
      }
      if (t.kind !== 'obstacle' || !t.img.active || t.img.getData('passed')) return;
      t.img.setData('passed', true);
      const how = t.img.getData('clear') as 'jump' | 'duck' | undefined;
      if (how && !t.img.getData('hit')) this.host.onCleared?.(how, t.img.texture.key);
    };
    for (const t of this.things) if (t.z <= -HORIZON.hitZ) passed(t);
    this.things = this.things.filter((t) => {
      // (big things beside the trail stay a little longer, as they slide off the screen's edges)
      if (t.z > -HORIZON.focal * (t.kind === 'scenery' ? 0.3 : 0.12) && t.img.active) return true;
      passed(t);
      t.img.destroy();
      t.warn?.destroy();
      t.shadow?.destroy();
      return false;
    });

    // New rows of obstacles and treats, until the last stretch, which stays clear
    const left = this.lengthPx - this.traveled;
    this.nextRowAt -= dz;
    if (this.chase) {
      this.updateChase(dt);
    } else if (this.nextRowAt <= 0 && left > HORIZON.spawnZ + 500) {
      this.spawnRow();
      const k = Math.max(1, speed / 300);
      // a long run with extras gets busier the farther it goes
      const busy = this.busy ? 1 - 0.25 * this.progress : 1;
      this.nextRowAt = Phaser.Math.Between(HORIZON.gap[0], HORIZON.gap[1]) * k * busy;
    } else if (!this.chase && !this.golden && left < HORIZON.spawnZ + 200) {
      this.golden = true;
      this.addTreat(this.lane, HORIZON.spawnZ, 20, true);
    }
    for (const i of [0, 1]) {
      this.nextSceneryAt[i] -= dz;
      if (this.nextSceneryAt[i] <= 0) {
        this.addScenery(i ? 1 : -1, HORIZON.spawnZ);
        // (the boardwalk's posts close together, the woods thick with trees)
        const zone = this.zoneAt(this.traveled + HORIZON.spawnZ);
        this.nextSceneryAt[i] = zone === 'boardwalk' ? 95 : zone === 'forest' ? Phaser.Math.Between(60, 140) : Phaser.Math.Between(110, 260);
      }
    }
    // now and then something big right beside the trail, to whip past the camera
    this.nextNearAt -= dz;
    if (this.nextNearAt <= 0) {
      this.addNear(Phaser.Utils.Array.GetRandom([-1, 1]), HORIZON.spawnZ);
      this.nextNearAt = Phaser.Math.Between(HORIZON.nearEvery[0], HORIZON.nearEvery[1]);
    }
    // into the woods, or up onto the boardwalk
    const zone = this.zoneAt(this.traveled);
    if (zone !== this.zoneNow) {
      this.zoneNow = zone;
      if (zone === 'forest') this.host.hint('hz-forest', 'Into the woods!');
      else if (zone === 'boardwalk') this.host.hint('hz-boardwalk', 'Up on the boardwalk! Jump the gaps!');
    }
    this.drawGround();
    this.drawStreaks();
    this.place();
    this.placeWarnings();
  }

  /** The zone at this far along the run (trail px), if any. */
  private zoneAt(at: number): HorizonZone | undefined {
    return this.zones.find((zd) => at >= zd.from && at < zd.to)?.kind;
  }

  /** Save me: clears the obstacles (and a boss's throws) this close ahead of the pet. */
  clearNear(z: number): void {
    for (const t of this.things) {
      if (t.kind !== 'obstacle' || t.z > z || !t.img.active) continue;
      t.img.setData('hit', true);
      t.shadow?.setVisible(false);
      t.warn?.setVisible(false);
      this.host.scene.tweens.add({ targets: t.img, alpha: 0, duration: 250, onComplete: () => t.img.destroy() });
    }
  }

  /** Puts the side-on trail's pet back and clears everything away. */
  destroy(): void {
    const sp = this.host.petSprite;
    for (const t of this.things) {
      t.img.destroy();
      t.shadow?.destroy();
      t.warn?.destroy();
    }
    this.things = [];
    this.chase?.img.destroy();
    this.chase?.shadow.destroy();
    this.chase = undefined;
    this.back.forEach((o) => o.destroy());
    this.back = [];
    this.cart?.destroy();
    this.cart = undefined;
    this.bands = [];
    sp.setAngle(0);
    sp.setDepth(this.petDepth);
    this.host.petShadow.setDepth(this.shadowDepth);
  }

  // ---------- Drawing ----------

  /**
   * Where a spot on the trail shows on screen: `lane` across (0 = the middle
   * lane), z ahead. A bend swings the far end sideways and a rise lifts it,
   * more the farther ahead (nothing at the pet's distance).
   */
  private xAt(lane: number, z: number): number {
    const s = depthAt(z);
    const far = Math.max(0, 1 - s);
    return this.vanishX + (this.midX + lane * HORIZON.laneGap - this.vanishX) * s + this.bend * HORIZON.bendPx * far * far;
  }

  private yAt(z: number): number {
    const s = depthAt(z);
    const far = Math.max(0, 1 - s);
    return HORIZON.horizonY + (HORIZON.nearY - HORIZON.horizonY) * s - this.hill * HORIZON.hillPx * far * far;
  }

  /**
   * The trail picks a new bend and rise every few seconds and eases into it.
   * It straightens out for the last stretch, so the turn back to the side-on
   * trail starts straight.
   */
  private steerTrail(dt: number, dz: number): void {
    const left = this.lengthPx - this.traveled;
    if (left < HORIZON.spawnZ) {
      this.bendTo = 0;
      this.hillTo = 0;
    } else if (this.clock >= this.bendNext) {
      this.bendTo = Math.random() < 0.25 ? 0 : (Math.random() * 2 - 1) * (0.55 + 0.45 * Math.random());
      this.hillTo = Math.random() < 0.45 ? 0 : Math.random() * 1.8 - 1;
      this.bendNext = this.clock + Phaser.Math.Between(HORIZON.bendEveryMs[0], HORIZON.bendEveryMs[1]);
    }
    const step = HORIZON.bendRate * dt;
    this.bend += Phaser.Math.Clamp(this.bendTo - this.bend, -step, step);
    this.hill += Phaser.Math.Clamp(this.hillTo - this.hill, -step, step);
    // going round a bend, the faraway hills slide the other way
    if (this.farTile) this.farTile.tilePositionX += this.bend * dz * 0.1;
  }

  private depthOf(z: number): number {
    return DEPTH_FAR + (DEPTH_NEAR - DEPTH_FAR) * Phaser.Math.Clamp(1 - z / HORIZON.spawnZ, 0, 1.05);
  }

  /** Sky, faraway scenery on the horizon, and the land below it (drawn once). */
  private drawBack(): void {
    const sc = this.host.scene;
    const t = this.host.level.theme;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.back.push(o);
      return o;
    };
    const skyKey = `sky-${this.host.level.art}`;
    if (this.look === 'burrow' || this.look === 'mine') {
      // underground: dark earth (or rock) all the way up
      const g = add(sc.add.graphics().setDepth(DEPTH_BACK));
      g.fillGradientStyle(0x120c08, 0x120c08, 0x3a2818, 0x3a2818, 1);
      g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    } else if (sc.textures.exists(skyKey)) {
      const sky = add(sc.add.image(0, 0, skyKey).setOrigin(0, 0).setDepth(DEPTH_BACK));
      const at = skyPlacement(sky.width, sky.height, undefined, HORIZON.horizonY);
      sky.setPosition(at.x, at.y).setScale(at.scaleX, at.scaleY);
    } else {
      const g = add(sc.add.graphics().setDepth(DEPTH_BACK));
      g.fillGradientStyle(t.skyTop, t.skyTop, t.skyBottom, t.skyBottom, 1);
      g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    }
    // the level's farthest painted layer, sitting on the horizon (not underground)
    const far = this.look === 'burrow' || this.look === 'mine' ? undefined : t.layers.find((l) => sc.textures.exists(l.key));
    if (far) {
      const src = sc.textures.get(far.key).getSourceImage() as HTMLImageElement;
      const scale = far.src ? (far.scale ?? 1) * 0.55 : artScale(sc, far.key, 0.55);
      // (painted strips have clear rows on top: skip them, as the side-on view does, so the strip's edge doesn't show)
      const h = (src.height - (far.src ? 4 : 0)) * scale;
      const tile = add(
        sc.add
          .tileSprite(0, HORIZON.horizonY + 6 - h, GAME_WIDTH, h, far.key)
          .setOrigin(0, 0)
          .setTileScale(scale)
          .setDepth(DEPTH_BACK + 0.01),
      );
      tile.tilePositionX = 300;
      if (far.src) tile.tilePositionY = 2;
      if (far.tint !== undefined) tile.setTint(far.tint);
      this.farTile = tile;
    }
    // the land under the strips, for the sliver just under the horizon
    // (underground the haze is dark)
    const haze = this.look === 'burrow' || this.look === 'mine' ? 0x1a120c : t.haze;
    const g = add(sc.add.graphics().setDepth(DEPTH_BACK + 0.02));
    g.fillGradientStyle(haze, haze, t.grass, t.grass, 1);
    g.fillRect(0, HORIZON.horizonY, GAME_WIDTH, 40);
    g.fillStyle(t.grass, 1);
    g.fillRect(0, HORIZON.horizonY + 40, GAME_WIDTH, GAME_HEIGHT - HORIZON.horizonY - 40);
    // the land and the trail in strips, thin near the horizon and thicker
    // near the camera: each strip is a slice of a tile, shrunk for its distance
    const groundKey = groundTile(sc, this.look, t);
    const roadKey = roadTile(sc, this.look, t);
    this.landKeys = { ground: groundKey, road: roadKey };
    const N = HORIZON.bands;
    const top = HORIZON.horizonY + 1.5;
    const bottom = GAME_HEIGHT + 8;
    this.bandZ = [];
    for (let k = 0; k <= N; k++) {
      const y = top + (bottom - top) * Math.pow(k / N, 1.45);
      // the distance ahead that shows at this height on a flat, straight trail
      this.bandZ.push((HORIZON.focal * (HORIZON.nearY - HORIZON.horizonY)) / (y - HORIZON.horizonY) - HORIZON.focal);
    }
    for (let k = 0; k < N; k++) {
      const ground = add(sc.add.tileSprite(0, 0, GAME_WIDTH, 4, groundKey).setOrigin(0, 0).setDepth(DEPTH_BACK + 0.025));
      const road = add(sc.add.tileSprite(0, 0, 64, 4, roadKey).setOrigin(0, 0).setDepth(DEPTH_BACK + 0.03));
      this.bands.push({ ground, road, gk: groundKey, rk: roadKey });
    }
    // haze over the far end (things farther than HORIZON.fogZ are drawn under it)
    const fog = add(sc.add.graphics().setDepth(this.depthOf(HORIZON.fogZ)));
    const fogBottom = this.yAt(HORIZON.fogZ);
    fog.fillGradientStyle(haze, haze, haze, haze, 0, 0, HORIZON.fogAlpha, HORIZON.fogAlpha);
    fog.fillRect(0, HORIZON.horizonY - 26, GAME_WIDTH, 26);
    fog.fillGradientStyle(haze, haze, haze, haze, HORIZON.fogAlpha, HORIZON.fogAlpha, 0, 0);
    fog.fillRect(0, HORIZON.horizonY, GAME_WIDTH, fogBottom - HORIZON.horizonY);
    this.edges = add(sc.add.graphics().setDepth(DEPTH_BACK + 0.035));
    this.cue = add(sc.add.graphics().setDepth(DEPTH_BACK + 0.04));
    this.streaks = add(sc.add.graphics().setDepth(DEPTH_NEAR + 0.08));
    this.drawGround();
  }

  /**
   * Lays the land and trail strips out for this moment: each strip covers a
   * slice of distance ahead, and shows that slice of its tile, squeezed to
   * the strip's height and shrunk for its distance. The tiles slide down as
   * the pet runs, so the ground itself streams toward the camera.
   */
  private drawGround(): void {
    const roadW = ROAD_HALF * 2 * HORIZON.laneGap; // the trail tile's width, in px at the pet's distance
    const roadTexel = roadW / TILE;
    const groundTexel = 1.6; // px at the pet's distance per texel of the land tile
    for (let k = 0; k < this.bands.length; k++) {
      const band = this.bands[k];
      const { ground, road } = band;
      const zf = this.bandZ[k];
      const zn = this.bandZ[k + 1];
      const yTop = this.yAt(zf);
      const h = Math.max(1, this.yAt(zn) - yTop + 0.75);
      const zm = (zf + zn) / 2;
      if (this.zones.length) {
        // (a zone's own land and trail, from where it starts along the run)
        const zd = this.zones.find((q) => this.traveled + zm >= q.from && this.traveled + zm < q.to);
        const gk = zd?.ground ?? this.landKeys.ground;
        const rk = zd?.road ?? this.landKeys.road;
        if (band.gk !== gk) ground.setTexture((band.gk = gk));
        if (band.rk !== rk) road.setTexture((band.rk = rk));
      }
      const s = depthAt(zm);
      const cx = this.xAt(0, zm);
      const sx = s / groundTexel;
      ground.setPosition(0, yTop).setSize(GAME_WIDTH, h);
      ground.setTileScale(sx, h / ((zf - zn) / groundTexel));
      ground.tilePositionX = -cx / sx;
      ground.tilePositionY = -(this.traveled + zf) / groundTexel;
      const w = roadW * s;
      road.setPosition(cx - w / 2, yTop).setSize(w, h);
      road.setTileScale(w / TILE, h / ((zf - zn) / roadTexel));
      road.tilePositionX = 0;
      road.tilePositionY = -(this.traveled + zf) / roadTexel;
    }
    // a soft lip where the dirt ends
    const g = this.edges;
    const t = this.host.level.theme;
    g.clear();
    const zNear = this.bandZ[this.bandZ.length - 1];
    const zFar = this.bandZ[0];
    const strip = (l0: number, l1: number, color: number, alpha: number) => {
      g.fillStyle(color, alpha);
      g.beginPath();
      const zs = [zNear, 0, 300, 900, 2500, zFar];
      zs.forEach((z, i) => (i ? g.lineTo(this.xAt(l0, z), this.yAt(z)) : g.moveTo(this.xAt(l0, z), this.yAt(z))));
      [...zs].reverse().forEach((z) => g.lineTo(this.xAt(l1, z), this.yAt(z)));
      g.closePath();
      g.fillPath();
    };
    for (const side of [-1, 1]) {
      strip(side * 1.73, side * 1.77, t.dirtDark, 0.35);
    }
  }

  /** Streaks from the horizon past the edges of the screen: a springboard jump, or the Zoomies. */
  private drawStreaks(): void {
    const g = this.streaks;
    g.clear();
    const on = this.bigAir || this.host.zooming?.();
    if (!on) return;
    const cx = this.xAt(0, 1e5);
    const cy = HORIZON.horizonY;
    const r = Math.hypot(GAME_WIDTH, GAME_HEIGHT);
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const from = r * (0.42 + Math.random() * 0.2);
      const len = r * (0.08 + Math.random() * 0.12);
      g.lineStyle(2 + Math.random() * 2, 0xffffff, 0.25 + Math.random() * 0.25);
      g.lineBetween(cx + Math.cos(a) * from, cy + Math.sin(a) * from * 0.8, cx + Math.cos(a) * (from + len), cy + Math.sin(a) * (from + len) * 0.8);
    }
  }

  /** Moves and sizes everything for its distance, and the pet for its lane and jump. */
  private place(): void {
    for (const t of this.things) {
      const s = depthAt(t.z);
      const x = this.xAt(t.lane, t.z);
      const y = this.yAt(t.z);
      t.img.setPosition(x, y - t.lift * RISE * s * NEAR_SCALE).setScale(t.base * s * NEAR_SCALE).setDepth(this.depthOf(t.z));
      // fade in from the haze
      t.img.setAlpha(Phaser.Math.Clamp((HORIZON.spawnZ - t.z) / 400, 0, 1) * (t.img.getData('faded') ? 0.55 : 1));
      const sw = (t.shadow?.getData('w') as number | undefined) ?? 1;
      if (t.shadow) t.shadow.setPosition(x, y).setScale(sw * s * NEAR_SCALE, artScale(this.host.scene, 'shadow') * s * NEAR_SCALE).setDepth(this.depthOf(t.z) - 0.001).setAlpha(t.img.alpha * ((t.shadow.getData('a') as number | undefined) ?? 0.8));
    }
    const sp = this.host.petSprite;
    const back = this.host.back;
    const x = this.xAt(this.laneF, 0);
    const y = this.yAt(0);
    const h = this.height;
    const up = Math.min(1.6, h / (HORIZON.jumpHeight * this.host.tune.jump));
    sp.setPosition(x, y - h * RISE * NEAR_SCALE)
      .setScale(this.host.petScale * NEAR_SCALE * PET_BOOST * (1 + AIR_GROW * up))
      // leaning into a bend
      .setAngle(h > 0 ? 0 : this.bend * 5)
      .setFlipX(false)
      .setDepth(this.depthOf(0));
    if (h > 0) {
      sp.anims.stop();
      sp.setTexture(back?.jump ?? this.host.jumpTexture);
    } else if (this.ducking && back) {
      // No slide is painted from behind yet, so the pet crouches: one gathered
      // step of the run from behind, squashed low to the ground (its feet
      // stay put, as the picture's origin is at the bottom).
      sp.anims.stop();
      sp.setTexture(back.anim, DUCK_FRAME).setScale(sp.scaleX * DUCK_SQUASH.x, sp.scaleY * DUCK_SQUASH.y);
    } else if (this.ducking) {
      sp.anims.stop();
      sp.setTexture(this.host.slideTexture);
    } else if (this.cart) {
      // Riding in the mine cart: the pet stands in the tub instead of running
      // (a running stride bobbing over the rim looked like a glitch). It still
      // leans into a lane change, and rattles along with the cart.
      const turning = this.clock - this.laneAt < this.host.tune.laneMs + 80;
      const anim = back ? (turning ? (this.lane < this.laneFrom ? back.leanLeft : back.leanRight) : back.anim) : this.host.runAnim;
      const frames = this.host.scene.anims.get(anim)?.frames ?? [];
      const f = frames[Math.min(frames.length - 1, back ? CART_FRAME : (this.host.standFrame ?? 0))]?.frame;
      sp.anims.stop();
      if (f) sp.setTexture(f.texture.key, f.name);
      sp.y += Math.sin(this.clock / 70) * 1.2;
    } else {
      // from behind, the pet leans into a lane change
      const turning = this.clock - this.laneAt < this.host.tune.laneMs + 80;
      const anim = !back ? this.host.runAnim : turning ? (this.lane < this.laneFrom ? back.leanLeft : back.leanRight) : back.anim;
      if (!sp.anims.isPlaying || sp.anims.currentAnim?.key !== anim) {
        // carry on from the same step of the stride
        const at = sp.anims.isPlaying ? (sp.anims.currentFrame?.index ?? 1) - 1 : 0;
        sp.play({ key: anim, startFrame: at });
      }
    }
    // the shadow stays on the ground in the lane, dark enough to judge the jump by
    const ss = NEAR_SCALE * Math.max(0.4, 1 - h / 300);
    this.host.petShadow
      .setPosition(x, y + 2)
      .setScale(ss * (back ? 0.6 : 1) * PET_BOOST, ss * PET_BOOST)
      .setAlpha(Math.max(0.6, 1 - h / 400))
      .setDepth(this.depthOf(0) - 0.002);
    this.dark?.setPosition(x, 0);
    if (this.cart) {
      // (the cart hops with the pet, its tub over the pet's legs)
      // (its rim about halfway up the pet, its wheels on the rails under it)
      const w = Math.max(40, sp.displayHeight * 0.9);
      this.cart.setPosition(x, sp.y - sp.displayHeight * 0.45).setScale(w / this.cart.width).setAngle(sp.angle).setDepth(sp.depth + 0.0005);
    }
    this.placeChase();
    this.drawCues();
  }

  /**
   * A warning sign over each obstacle coming in the pet's lane (see WARN),
   * from when it comes out of the haze until it's close: yellow to jump it,
   * blue to duck under it. It fades when the pet moves out of its lane.
   */
  private placeWarnings(): void {
    const sc = this.host.scene;
    for (const t of this.things) {
      if (t.kind !== 'obstacle' || !t.img.active || this.chase) continue;
      const inLane = Math.abs(t.lane - this.lane) < 0.45 && t.z < WARN.hzFrom && t.z > WARN.hzGone && !t.img.getData('hit');
      if (!t.warn) {
        if (!inLane) continue;
        const key = t.overhead ? 'warn-duck' : 'warn-jump';
        t.warn = sc.add.image(0, 0, key).setOrigin(0.5, 1).setAlpha(0);
        t.warn.setData('bh', artBox(sc, t.img.texture.key).h);
      }
      const w = t.warn;
      const s = depthAt(t.z);
      const top = t.img.y - (w.getData('bh') as number) * t.img.scaleY;
      w.setPosition(t.img.x, top - 10 * s * NEAR_SCALE + Math.sin(this.clock / 140) * 3)
        .setScale(artScale(sc, w.texture.key) * Phaser.Math.Clamp(s * NEAR_SCALE * 1.6, 0.55, 1.1))
        .setDepth(this.depthOf(t.z) + 0.003);
      const want = inLane ? t.img.alpha : 0;
      w.setAlpha(w.alpha + (want - w.alpha) * 0.25);
    }
  }

  /**
   * A ring on the ground under each obstacle coming in the pet's lane. It
   * turns gold when it's time to jump (the pet would be at the top of its
   * jump as it passes over).
   */
  private drawCues(): void {
    const g = this.cue;
    g.clear();
    const air = HORIZON.jumpMs / 1000;
    const [soon, late] = [this.speed * air * 0.32, this.speed * air * 0.68];
    for (const t of this.things) {
      if (t.kind !== 'obstacle' || !t.img.active || t.img.getData('hit')) continue;
      if (Math.abs(t.lane - this.lane) > 0.45 || t.z < -10 || t.z > 1100) continue;
      const s = depthAt(t.z);
      if (t.drift) continue;
      const v = (this.speed + (t.rush ?? 0)) / this.speed;
      const now = t.overhead ? t.z <= this.speed * v * (DUCK_MS / 1000) * 0.7 : t.z >= soon * v && t.z <= late * v;
      const w = HORIZON.laneGap * 0.78 * s * NEAR_SCALE;
      const fade = Phaser.Math.Clamp((1100 - t.z) / 400, 0, 1);
      // gold: time to jump; blue: time to duck (under an arch)
      g.lineStyle(Math.max(2, 5 * s * NEAR_SCALE), now ? (t.overhead ? 0x6ad0ff : 0xffd24a) : 0xffffff, (now ? 0.95 : 0.45) * fade);
      g.strokeEllipse(this.xAt(t.lane, t.z), this.yAt(t.z) + 2 * s, w, w * 0.28);
    }
    // a dizzy boss coming back: a gold ring under it in its lane says jump into it now
    const c = this.chase;
    if (c?.mode === 'dizzy') {
      const s = depthAt(c.z);
      const w = HORIZON.laneGap * 0.95 * s * NEAR_SCALE;
      const now = c.z <= BOSS_HZ.tagZ + this.speed * 0.12;
      g.lineStyle(Math.max(3, 6 * s * NEAR_SCALE), now ? 0xffd24a : 0xffffff, now ? 1 : 0.6);
      g.strokeEllipse(this.xAt(c.lane, c.z), this.yAt(c.z) + 2 * s, w, w * 0.3);
    }
  }

  // ---------- Boss chase ----------
  //
  // The boss rides ahead down the trail with the ball and throws things back
  // into the lanes: a roll comes at the pet fast (jump it or change lanes), a
  // drop sits in its lane (jump it or change lanes), and a flying one comes at
  // head height (duck under it or change lanes). After a round of throws its
  // battery runs low: it drifts back to just ahead of the pet, and a jump into
  // it in its lane is a tag. Three tags and it drops the ball.

  private bossSetup(b: HorizonBossHost): void {
    const sc = this.host.scene;
    const def = b.def;
    const img = sc.add.image(0, 0, this.bossPic(def.art.ride)).setOrigin(0.5, 1);
    const shadow = sc.add.image(0, 0, 'shadow');
    const never = -Infinity;
    this.chase = { def, img, shadow, z: HORIZON.spawnZ, lane: 0, laneTo: 0, mode: 'enter', tags: 0, plan: [], nextAt: 0, until: 0, hop: 0, threwAt: never, hitAt: never, tauntAt: never, awayAt: never, taunt: 0, stars: new DizzyStars(sc) };
  }

  /** The boss seen from behind (<picture>-back), if that's painted; else its side-on picture. */
  private bossPic(key: string): string {
    return this.host.scene.textures.exists(`${key}-back`) ? `${key}-back` : key;
  }

  private placeChase(): void {
    const c = this.chase;
    if (!c) return;
    const s = depthAt(c.z);
    const x = this.xAt(c.lane, c.z);
    const y = this.yAt(c.z);
    const t = this.clock;
    this.chaseFrame();
    const base = (HORIZON.laneGap * BOSS_HZ.size) / (c.img.width * NEAR_SCALE);
    const mode = c.mode === 'dizzy' || c.mode === 'away' ? c.mode : c.mode === 'throwing' ? 'throwing' : 'wait';
    const pose = bossPose(c.def.moves, {
      t,
      mode,
      toThrow: c.mode === 'throwing' && c.plan.length ? c.nextAt - t : Infinity,
      sinceThrow: t - c.threwAt,
      sinceHit: t - c.hitAt,
      sinceTaunt: t - c.tauntAt,
      sinceAway: t - c.awayAt,
    });
    // (seen from behind, so it leans and lunges up and down the trail, not across it)
    const k = s * NEAR_SCALE;
    pose.dx = 0;
    pose.dy *= k;
    applyPose(c.img, x, y - c.hop * RISE * k, base * k, base * k, pose);
    c.img
      .setDepth(this.depthOf(c.z) + 0.002)
      .setAlpha(Phaser.Math.Clamp((HORIZON.spawnZ - c.z) / 300, 0, 1));
    const sw = (c.img.width * base) / (64 / artScale(this.host.scene, 'shadow'));
    c.shadow
      .setPosition(x, y)
      .setScale(sw * s * NEAR_SCALE * 0.9, artScale(this.host.scene, 'shadow') * s * NEAR_SCALE * 1.4)
      .setDepth(this.depthOf(c.z) + 0.001)
      .setAlpha(c.img.alpha * Math.max(0.3, 0.8 - c.hop / 120));
    c.stars.update(t, c.img.visible && c.img.alpha > 0.5 && (c.mode === 'dizzy' || c.mode === 'away'), { x, y: c.img.y - c.img.displayHeight * 0.95 }, c.img.displayWidth, c.img.depth);
  }

  /**
   * Which painted pose the boss shows (seen from behind where that's painted):
   * ouch just after a tag, beaten once the ball is dropped, dizzy, the throw
   * as it lets go, the wind-up just before, else its two ride frames in turn.
   * The extra frames are only used from behind (a side-on one would look wrong here).
   */
  private chaseFrame(): void {
    const c = this.chase!;
    const a = c.def.art;
    const t = this.clock;
    const tex = this.host.scene.textures;
    const back = (k?: string) => (k && tex.exists(`${k}-back`) ? `${k}-back` : undefined);
    let key: string | undefined;
    if (t - c.hitAt < 650) key = back(a.ouch) ?? (c.mode === 'away' ? this.bossPic(a.dizzy) : this.bossPic(a.ride));
    else if (c.mode === 'away') key = back(a.beaten) ?? this.bossPic(a.dizzy);
    else if (c.mode === 'dizzy') key = this.bossPic(a.dizzy);
    else if (t - c.threwAt < 360) key = this.bossPic(a.throw);
    else if (c.mode === 'throwing' && c.plan.length && c.nextAt - t < MOTION.windupMs) key = back(a.windup) ?? this.bossPic(a.ride);
    else key = (Math.floor(t / 170) % 2 === 1 && back(a.ride2)) || this.bossPic(a.ride);
    if (c.img.texture.key !== key) c.img.setTexture(key);
  }

  /** The boss hops and says something over its head. */
  private bossSay(text: string, hop: boolean): void {
    const c = this.chase;
    if (!c) return;
    if (hop) c.tauntAt = this.clock;
    const img = c.img;
    speechBubble(this.host.scene, text, () => (img.active && img.visible && img.alpha > 0.3 ? { x: img.x, y: img.y - img.displayHeight - 2 } : undefined), 9);
  }

  private updateChase(dt: number): void {
    const c = this.chase!;
    const ease = (to: number, rate: number) => (c.z += (to - c.z) * Math.min(1, dt * rate));
    // it steers between lanes as it rides
    c.lane += Phaser.Math.Clamp(c.laneTo - c.lane, -dt * 2.2, dt * 2.2);
    if (c.mode === 'enter') {
      ease(BOSS_HZ.z, 1.6);
      if (c.z < BOSS_HZ.z + 30) {
        this.bossRoundHz(900);
        this.bossSay(c.def.moves.taunts[c.taunt++ % c.def.moves.taunts.length], true);
      }
    } else if (c.mode === 'throwing') {
      ease(BOSS_HZ.z, 2);
      if (c.plan.length && this.clock >= c.nextAt) this.bossThrowHz(c.plan.shift()!);
      else if (!c.plan.length && this.clock >= c.nextAt && !this.things.some((t) => t.img.getData('boss') && t.z > -20)) this.bossDizzyHz();
    } else if (c.mode === 'dizzy') {
      // drifting back to just ahead of the pet, then waiting there
      ease(BOSS_HZ.waitZ, 1000 / BOSS_HZ.comeBackMs * 2.2);
      if (c.z < BOSS_HZ.tagZ && this.airborne && this.height > 18 && Math.abs(c.lane - this.laneF) < 0.5) this.bossTagHz();
      else if (this.clock >= c.until) {
        c.mode = 'back';
        c.img.setTexture(this.bossPic(c.def.art.ride));
        this.host.boss!.toast(`${c.def.short} shook it off! Next time, jump into ${c.def.he === 'it' ? 'it' : 'him'}`);
        this.bossSay(c.def.moves.missed, true);
        c.until = this.clock + 900;
      }
    } else if (c.mode === 'back') {
      ease(BOSS_HZ.z, 2.4);
      if (this.clock >= c.until) this.bossRoundHz(500, true);
    } else if (c.mode === 'away') {
      c.z += dt * 900;
      if (c.z > HORIZON.spawnZ * 1.3) c.img.setVisible(false);
    }
  }

  /** The next round of throws for the tags so far (a short one after a missed tag). */
  private bossRoundHz(delayMs: number, short = false): void {
    const c = this.chase!;
    const ph = c.def.phases[Math.min(c.tags, c.def.phases.length - 1)];
    c.plan = short ? ph.throws.slice(0, 2) : [...ph.throws];
    c.mode = 'throwing';
    c.nextAt = this.clock + delayMs;
  }

  /** One throw: it arcs out of the boss into a lane (mostly the pet's) and comes down the trail. */
  private bossThrowHz(kind: BossThrow): void {
    const c = this.chase!;
    const def = c.def;
    c.img.setTexture(this.bossPic(def.art.throw));
    c.threwAt = this.clock;
    sfx.whistle();
    // aim at the pet's lane most of the time (so it has to move), sometimes next to it
    const lane = Math.random() < 0.7 ? this.lane : Phaser.Math.Clamp(this.lane + Phaser.Utils.Array.GetRandom([-1, 1]), -1, 1);
    c.laneTo = lane;
    const t = this.addObstacle(def.things[kind], lane, c.z - 20, BOSS_HZ.scale);
    if (t) {
      t.img.setData('boss', true);
      t.rush = BOSS_HZ.rush[kind];
      t.restLift = kind === 'fly' ? BOSS_HZ.flyLift : 0;
      t.fromLift = 90;
      t.landAt = this.clock + BOSS_HZ.throwMs;
      t.lift = t.fromLift;
      if (kind === 'fly') {
        t.overhead = true;
        this.host.hint('boss-hz-fly', this.touch ? `Swipe down to duck under ${def.flyName}, or change lanes!` : `Press ↓ to duck under ${def.flyName}, or change lanes!`);
      } else {
        this.host.hint('boss-hz-jump', this.touch ? 'Tap to jump it, or swipe to change lanes!' : 'Space jumps it, or ← → to change lanes!');
      }
    }
    const [lo, hi] = def.phases[Math.min(c.tags, def.phases.length - 1)].gapMs;
    c.nextAt = this.clock + Phaser.Math.Between(lo, hi) * 0.8;
  }

  private bossDizzyHz(): void {
    const c = this.chase!;
    c.mode = 'dizzy';
    c.laneTo = Phaser.Utils.Array.GetRandom(LANES);
    c.img.setTexture(this.bossPic(c.def.art.dizzy));
    c.until = this.clock + BOSS_HZ.comeBackMs + BOSS_HZ.dizzyMs;
    sfx.bonk();
    this.host.boss!.toast(c.def.dizzy);
    this.host.hint('boss-hz-tag', this.touch ? 'Get in its lane and tap to jump into it!' : 'Get in its lane and press Space to jump into it!');
    this.host.scene.tweens.add({ targets: c, hop: 30, duration: 170, yoyo: true, ease: 'Quad.easeOut' });
  }

  /** Tagged! Treats pop out along the lane and the boss is knocked back up the trail (or drops the ball). */
  private bossTagHz(): void {
    const c = this.chase!;
    c.tags += 1;
    this.host.boss!.onTag(c.tags, c.img.x, c.img.y - c.img.displayHeight * 0.6);
    // squashed, a white flash and stars
    c.hitAt = this.clock;
    c.img.setTintFill(0xffffff);
    this.host.scene.time.delayedCall(70, () => c.img.active && c.img.clearTint());
    starBurst(this.host.scene, c.img.x, c.img.y - c.img.displayHeight * 0.55, c.img.depth + 0.05);
    this.host.scene.tweens.add({ targets: c, hop: 40, duration: 220, yoyo: true, ease: 'Quad.easeOut' });
    for (let i = 0; i < 5; i++) this.addTreat(this.lane, 260 + i * 60, HORIZON.treatHeight);
    if (c.tags >= BOSS_TAGS_HZ) {
      // the ball pops out and rolls down the pet's lane; the boss spins out and zooms off
      c.mode = 'away';
      c.awayAt = this.clock;
      c.img.setTexture(this.bossPic(c.def.art.dizzy));
      this.bossSay(c.def.moves.bye, false);
      const sc = this.host.scene;
      const img = sc.add.image(0, 0, this.host.boss!.ballKey).setData('ball', true);
      this.things.push({ img, z: 520, lane: this.lane, kind: 'treat', lift: 24, h: 0, base: artScale(sc, this.host.boss!.ballKey, 1.6), shadow: sc.add.image(0, 0, 'shadow').setData('w', 0.4 * artScale(sc, 'shadow')) });
      this.ballLane = true;
      return;
    }
    c.img.setTexture(this.bossPic(c.def.art.ride));
    this.bossSay(c.def.moves.ouch, false);
    c.mode = 'back';
    c.until = this.clock + 1400;
    this.host.scene.time.delayedCall(1300, () => c.mode !== 'away' && this.bossSay(c.def.moves.taunts[c.taunt++ % c.def.moves.taunts.length], true));
  }

  // ---------- Things on the trail ----------

  private spawnRow(): void {
    const kinds = this.host.level.horizon!.obstacles;
    const z = HORIZON.spawnZ;
    const x = this.extras;
    const zone = this.zoneAt(this.traveled + z);
    if (zone === 'boardwalk') {
      this.spawnBoardwalkRow(z);
      return;
    }
    // a duck family crossing from a pond beside the trail, now and then
    if (x.has('ducks') && zone !== 'forest' && Math.random() < 0.3) {
      this.addDucks(z);
      return;
    }
    // one obstacle, or two in different lanes, never all three (two more often as a long run goes on)
    const lanes = Phaser.Utils.Array.Shuffle([...LANES]);
    const n = Math.random() < 0.4 + (this.busy ? 0.2 * this.progress : 0) ? 2 : 1;
    const blocked = lanes.slice(0, n);
    // a rock arch in one of the blocked lanes now and then (duck under it, or change lanes)
    const arch = x.has('arch') && Math.random() < 0.3 ? blocked[0] : undefined;
    for (const lane of blocked) {
      if (lane === arch) this.addArch(lane, z);
      else this.addObstacle(Phaser.Utils.Array.GetRandom(kinds), lane, z);
    }
    if (arch !== undefined) {
      const what = this.look === 'mine' ? 'A low beam' : 'A rock arch';
      this.host.hint(`horizon-arch-${this.look}`, this.touch ? `${what}! Swipe down to duck under it` : `${what}! Press ↓ to duck under it`);
    }
    // a tumbleweed rolling across the lanes, timed to cross somewhere near the pet
    if (x.has('roll') && Math.random() < 0.3 + 0.2 * this.progress) this.addRoller(z + Phaser.Math.Between(250, 420));
    // a springboard in an open lane now and then, with treats hanging along the big jump's arc
    const ramp = n === 1 && arch === undefined && Math.random() < HORIZON.rampChance ? lanes[2] : undefined;
    if (ramp !== undefined) this.addRamp(ramp, z);
    // a letter or a power bone in the open lane
    const pick = this.host.takePickup();
    if (pick) this.addPickup(lanes[n], z + 200, HORIZON.treatHeight + 6, pick);
    // treats stepping from lane to lane: steer along them
    if (ramp !== undefined) {
      // (the springboard's lane has its own treats)
    } else if (x.has('weave') && Math.random() < 0.35) {
      const from = Phaser.Utils.Array.GetRandom([-1, 1]);
      for (let i = 0; i < 9; i++) this.addTreat(from - Math.sign(from) * Math.floor(i / 3), z + 330 + i * 50, HORIZON.treatHeight);
      this.host.hint('horizon-weave', 'Steer along the treats!');
    } else if (Math.random() < 0.75) {
      const over = Math.random() < 0.35;
      const lane = over ? blocked[0] : lanes[n];
      for (let i = 0; i < 4; i++) {
        const dz = (i - 1.5) * 55;
        const lift = over ? HORIZON.treatHeight + 30 + Math.cos((i - 1.5) * 0.7) * 70 : HORIZON.treatHeight;
        this.addTreat(lane, z + (over ? dz : 260 + i * 60), lift);
      }
    }
    this.host.hint('horizon-steer', this.touch ? 'Swipe left or right to change lanes!' : 'Press ← → to change lanes!');
  }

  /** On the boardwalk: gaps in the planks to jump, in one or two lanes, and treats over them. */
  private spawnBoardwalkRow(z: number): void {
    const lanes = Phaser.Utils.Array.Shuffle([...LANES]);
    const n = Math.random() < 0.45 ? 2 : 1;
    for (const lane of lanes.slice(0, n)) {
      const t = this.addObstacle('hz-gap', lane, z);
      if (t) {
        t.shadow?.destroy();
        t.shadow = undefined;
        t.h = Math.max(t.h, 18);
      }
    }
    // treats arcing over a gap, or along the open lane
    const over = Math.random() < 0.5;
    const lane = over ? lanes[0] : lanes[n];
    for (let i = 0; i < 4; i++) {
      const dz = (i - 1.5) * 55;
      this.addTreat(lane, z + (over ? dz : 260 + i * 60), over ? HORIZON.treatHeight + 30 + Math.cos((i - 1.5) * 0.7) * 70 : HORIZON.treatHeight);
    }
    const pick = this.host.takePickup();
    if (pick) this.addPickup(lanes[n], z + 200, HORIZON.treatHeight + 6, pick);
  }

  /**
   * A mother duck and three ducklings waddle across the lanes from a pond
   * beside the trail, timed to cross somewhere near the pet: jump them or
   * steer around them.
   */
  private addDucks(z: number): void {
    const sc = this.host.scene;
    const side = Phaser.Utils.Array.GetRandom([-1, 1]);
    const start = side * 2.3;
    const at = Phaser.Utils.Array.GetRandom(LANES);
    const secs = z / Math.max(150, this.speed);
    const drift = (at - start) / secs;
    // the pond they come from, just beside the trail
    if (sc.textures.exists('hz-pond')) {
      const img = sc.add.image(0, 0, 'hz-pond').setOrigin(0.5, 1);
      this.things.push({ img, z: z + 80, lane: side * 3.4, kind: 'scenery', lift: 0, h: 0, base: artScale(sc, 'hz-pond', 1.3) });
    }
    ['hz-duck', 'hz-duckling', 'hz-duckling', 'hz-duckling'].forEach((key, i) => {
      if (!sc.textures.exists(key)) return;
      const img = sc.add.image(0, 0, key).setOrigin(0.5, 1).setData('waddle', true).setFlipX(drift < 0);
      const box = artBox(sc, key);
      const res = resOf(sc, key);
      const shadow = sc.add.image(0, 0, 'shadow').setData('w', (box.w / res / 64) * 1.1 * artScale(sc, 'shadow'));
      // the ducklings follow in a line behind her
      const lane = start - Math.sign(drift) * i * 0.32;
      const base = artScale(sc, key, 1.15);
      this.things.push({ img, z, lane, kind: 'obstacle', lift: 0, h: (box.h / res) * 1.15 * CLEAR_H, base, shadow, drift });
    });
    // a treat or two to follow over them
    for (let i = 0; i < 3; i++) this.addTreat(at, z + (i - 1) * 55, HORIZON.treatHeight + 40 + (i === 1 ? 20 : 0));
    this.host.hint('horizon-ducks', 'Ducks crossing! Jump them or steer around');
  }

  private get touch(): boolean {
    return this.host.scene.sys.game.device.input.touch;
  }

  private addObstacle(kind: ObstacleKind | string, lane: number, z: number, big = 1): Thing | undefined {
    const sc = this.host.scene;
    if (!sc.textures.exists(kind)) return undefined;
    const box = artBox(sc, kind);
    const res = resOf(sc, kind);
    const img = sc.add.image(0, 0, kind);
    const src = img.frame;
    // stand the painted part on the ground
    img.setOrigin((box.x + box.w / 2) / src.width, (box.y + box.h) / src.height);
    const base = big / res;
    // the shadow texture is 64 px wide at its own resolution
    const shadow = sc.add.image(0, 0, 'shadow').setData('w', ((box.w * big) / res / 64) * 1.1 * artScale(sc, 'shadow'));
    const t: Thing = { img, z, lane, kind: 'obstacle', lift: 0, h: ((box.h * big) / res) * CLEAR_H, base, shadow };
    this.things.push(t);
    return t;
  }

  private addTreat(lane: number, z: number, lift: number, golden = false): void {
    const sc = this.host.scene;
    const key = this.host.treatKey;
    // now and then the seasonal event's item instead (caught like a letter, not counted as a treat)
    const ev = golden ? undefined : this.host.eventItem?.();
    const img = sc.add.image(0, 0, ev ?? key);
    if (golden) {
      img.setTint(0xffd24a).setData('golden', true);
      sc.tweens.add({ targets: img, angle: { from: -10, to: 10 }, duration: 400, yoyo: true, repeat: -1 });
    } else if (ev) {
      img.setData('pickup', true).setData('evItem', true);
    } else {
      this.host.onTreatSpawned(1);
    }
    // a small shadow on the ground under it, so its height reads
    const shadow = sc.add.image(0, 0, 'shadow').setData('w', 0.32 * artScale(sc, 'shadow')).setData('a', 0.35);
    this.things.push({ img, z, lane, kind: 'treat', lift, h: 0, base: artScale(sc, ev ?? key, golden ? 1.5 : 1.15), shadow });
  }

  /**
   * A springboard: run up it (don't jump) for a big jump. Treats hang along
   * the jump's arc, and something to sail over waits under the top of it.
   */
  private addRamp(lane: number, z: number): void {
    const sc = this.host.scene;
    const img = sc.add.image(0, 0, 'hz-ramp').setOrigin(0.5, 1);
    const base = (HORIZON.laneGap * 0.8) / (img.width * NEAR_SCALE);
    const shadow = sc.add.image(0, 0, 'shadow').setData('w', ((img.width * base) / 64) * 1.05 * artScale(sc, 'shadow') * 64 / 64);
    this.things.push({ img, z, lane, kind: 'ramp', lift: 0, h: 0, base, shadow });
    const air = (HORIZON.jumpMs * HORIZON.bigJump.ms) / 1000;
    const reach = Math.max(260, this.speed) * air;
    const top = HORIZON.jumpHeight * HORIZON.bigJump.height * this.host.tune.jump;
    for (let i = 1; i <= 7; i++) {
      const f = i / 8;
      this.addTreat(lane, z + reach * f, Math.sin(f * Math.PI) * top * 0.92 + 10);
    }
    const kinds = this.host.level.horizon!.obstacles.filter((k) => k !== 'tumbleweed');
    if (kinds.length) this.addObstacle(Phaser.Utils.Array.GetRandom(kinds), lane, z + reach * 0.5);
    this.host.hint('horizon-ramp', this.touch ? 'A springboard! Run up it (don\u2019t tap) for a big jump' : 'A springboard! Run up it (don\u2019t jump) for a big jump');
  }

  /** Something big right beside the trail (a tree, sunflowers, a rock pillar) that whips past the camera. */
  private addNear(side: number, z: number): void {
    const sc = this.host.scene;
    // (until one is painted for it, the level's own tree, sunflower or cactus, shown bigger)
    const painted = `hz-near-${this.look}`;
    const key = sc.textures.exists(painted) ? painted : this.zoneAt(this.traveled + z) === 'forest' ? 'hz-tree' : { meadow: 'hz-tree', sunflowers: 'hz-sunflower', canyon: 'cactus', street: 'hz-lamp', woods: 'hz-tree', burrow: 'rock', snow: 'tree-snow', mine: 'mine-post', comet: 'ice-rock' }[this.look];
    if (!sc.textures.exists(key)) return;
    const img = sc.add.image(0, 0, key).setOrigin(0.5, 1);
    const big = (key === painted ? 1.1 : key === 'hz-tree' || key === 'tree-snow' ? 2 : key === 'hz-lamp' || key === 'mine-post' ? 1.7 : 2.6) * (1 + Math.random() * 0.35);
    const base = artScale(sc, key, big);
    const shadow = sc.add.image(0, 0, 'shadow').setData('w', ((img.width / resOf(sc, key)) * big / 64) * 0.9 * artScale(sc, 'shadow'));
    this.things.push({ img, z, lane: side * (2.45 + Math.random() * 0.4), kind: 'scenery', lift: 0, h: 0, base, shadow });
  }

  /** A sandstone arch over one lane: too low to run under standing up. */
  private addArch(lane: number, z: number): void {
    const sc = this.host.scene;
    const img = sc.add.image(0, 0, this.look === 'mine' ? 'mine-beam' : 'hz-arch').setOrigin(0.5, 1);
    // as wide as the lane at the pet's distance
    const base = (HORIZON.laneGap * 0.98) / (img.width * NEAR_SCALE);
    this.things.push({ img, z, lane, kind: 'obstacle', lift: 0, h: 0, base, overhead: true });
  }

  /**
   * A tumbleweed rolling in from one side, across the lanes. On the comet run
   * it is a chunk of ice tumbling across instead (a tumbleweed in space read
   * as a mistake, and only the code stand-in was there to show).
   */
  private addRoller(z: number): void {
    const sc = this.host.scene;
    const space = this.look === 'comet';
    const key = space ? 'ice-rock' : 'tumbleweed';
    if (!sc.textures.exists(key)) return;
    const box = artBox(sc, key);
    // game px per picture px: the tumbleweed is drawn at its own size, the ice
    // chunk is shrunk to about a tumbleweed's width
    const base = space ? 44 / box.w : 1 / resOf(sc, key);
    const w = box.w * base;
    const h = box.h * base;
    const img = sc.add.image(0, 0, key);
    img.setOrigin((box.x + box.w / 2) / img.frame.width, (box.y + box.h / 2) / img.frame.height);
    const side = Phaser.Utils.Array.GetRandom([-1, 1]);
    const start = side * 2.4;
    // it reaches the pet's distance as it crosses one of the lanes
    const at = Phaser.Utils.Array.GetRandom(LANES);
    const secs = z / Math.max(150, this.speed);
    const shadow = sc.add.image(0, 0, 'shadow').setData('w', (w / 64) * 1.1 * artScale(sc, 'shadow'));
    this.things.push({ img, z, lane: start, kind: 'obstacle', lift: h * 0.5, h: h * CLEAR_H, base, shadow, drift: (at - start) / secs });
    this.host.hint(`horizon-roll${space ? '-ice' : ''}`, space ? 'Tumbling ice! Jump it or get out of its way' : 'Tumbleweed! Jump it or get out of its way');
  }

  /** A letter or a power bone (picked up like a treat, but it does something). */
  private addPickup(lane: number, z: number, lift: number, pick: { key: string; data: Record<string, unknown>; faded?: boolean }): void {
    const sc = this.host.scene;
    if (!sc.textures.exists(pick.key)) return;
    const img = sc.add.image(0, 0, pick.key);
    for (const [k, v] of Object.entries(pick.data)) img.setData(k, v);
    img.setData('pickup', true);
    if (pick.faded) img.setData('faded', true);
    this.things.push({ img, z, lane, kind: 'treat', lift, h: 0, base: artScale(sc, pick.key, 1.1) });
  }

  private addScenery(side: number, z: number): void {
    const sc = this.host.scene;
    const scenery = this.host.level.horizon!.scenery;
    const zone = this.zoneAt(this.traveled + z);
    if (zone) {
      this.addZoneScenery(zone, side, z);
      return;
    }
    if (scenery === 'street') {
      this.addStreetScenery(side, z);
      return;
    }
    if (scenery === 'woods' || scenery === 'burrow') {
      this.addDarkScenery(scenery, side, z);
      return;
    }
    if (scenery === 'snow' || scenery === 'mine' || scenery === 'comet') {
      this.addWorldScenery(scenery, side, z);
      return;
    }
    const kinds =
      scenery === 'sunflowers'
        ? ['hz-sunflower', 'hz-sunflower', 'hz-sunflower', 'hz-bush', 'hz-post']
        : scenery === 'canyon'
          ? ['cactus', 'cactus', 'cactus', 'cactus', 'rock', 'hz-post']
          : ['hz-bush', 'hz-flowers', 'hz-flowers', 'hz-tree', 'hz-post'];
    const key = Phaser.Utils.Array.GetRandom(kinds);
    if (!sc.textures.exists(key)) return;
    const img = sc.add.image(0, 0, key).setOrigin(0.5, 1);
    // posts line the trail's edge; the rest stand farther out
    // (boulders stay well out from the road, so they don't look like the rocks on it)
    const lane = side * (key === 'hz-post' ? 2.15 : key === 'rock' && scenery === 'canyon' ? 4 + Math.random() * 3 : 2.6 + Math.random() * (key === 'hz-tree' ? 4 : 2.5));
    // (the canyon's cacti and boulders are the trail's own pictures, shown bigger out by the road)
    const big = key === 'hz-tree' ? 1.4 : scenery === 'canyon' && key !== 'hz-post' ? 1.5 + Math.random() * 0.8 : 1;
    const shadow = key === 'hz-flowers' ? undefined : sc.add.image(0, 0, 'shadow').setData('w', ((img.width / resOf(sc, key)) * big / 64) * 0.85 * artScale(sc, 'shadow')).setData('a', 0.5);
    this.things.push({ img, z, lane, kind: 'scenery', lift: 0, h: 0, base: artScale(sc, key, big), shadow });
  }

  /** Night Woods: trees and bushes close to the trail. Burrow Run: boulders along the tunnel's sides. */
  private addDarkScenery(scenery: 'woods' | 'burrow', side: number, z: number): void {
    const sc = this.host.scene;
    const key = scenery === 'burrow' ? 'rock' : Math.random() < 0.7 ? 'hz-tree' : 'hz-bush';
    if (!sc.textures.exists(key)) return;
    const img = sc.add.image(0, 0, key).setOrigin(0.5, 1).setTint(scenery === 'burrow' ? 0x9a8070 : 0x8a98b8);
    const rock = key === 'rock';
    const lane = side * (rock ? 2.3 + Math.random() * 1.6 : 2.4 + Math.random() * 2.2);
    const big = rock ? 2.2 + Math.random() * 1.6 : key === 'hz-tree' ? 1.5 + Math.random() * 0.5 : 1;
    const shadow = sc.add.image(0, 0, 'shadow').setData('w', ((img.width / resOf(sc, key)) * big / 64) * 0.85 * artScale(sc, 'shadow')).setData('a', 0.5);
    this.things.push({ img, z, lane, kind: 'scenery', lift: 0, h: 0, base: artScale(sc, key, big), shadow });
  }

  /**
   * Ski Slope: snowy pines, and slalom flags along the piste's edges (red on
   * the left, blue on the right). Mine Cart Caverns: timber props with lanterns,
   * glowing crystals and boulders. Comet Run: big ice rocks and crystals.
   */
  private addWorldScenery(scenery: 'snow' | 'mine' | 'comet', side: number, z: number): void {
    const sc = this.host.scene;
    const kinds = scenery === 'snow' ? ['tree-snow', 'tree-snow', 'hz-flag', 'hz-flag'] : scenery === 'mine' ? ['mine-post', 'mine-post', 'crystal', 'rock'] : ['ice-rock', 'ice-rock', 'crystal'];
    const key = Phaser.Utils.Array.GetRandom(kinds);
    if (!sc.textures.exists(key)) return;
    const img = sc.add.image(0, 0, key).setOrigin(0.5, 1);
    if (key === 'hz-flag') img.setTint(side < 0 ? 0xff5a4a : 0x4a7aff);
    if (key === 'rock') img.setTint(0x8a8088);
    if (key === 'crystal' && scenery === 'comet') img.setTint(0xc8f4ff);
    const edge = key === 'hz-flag' || key === 'mine-post';
    const lane = side * (edge ? 2.1 + Math.random() * 0.15 : 2.6 + Math.random() * 2.6);
    const big = key === 'tree-snow' ? 1.5 + Math.random() * 0.6 : key === 'ice-rock' || key === 'rock' ? 2 + Math.random() * 1.4 : key === 'crystal' ? 1.2 + Math.random() * 0.6 : 1.1;
    const shadow = key === 'crystal' ? undefined : sc.add.image(0, 0, 'shadow').setData('w', ((img.width / resOf(sc, key)) * big / 64) * 0.85 * artScale(sc, 'shadow')).setData('a', 0.5);
    this.things.push({ img, z, lane, kind: 'scenery', lift: 0, h: 0, base: artScale(sc, key, big), shadow });
  }

  /** Main Street: lamp posts along the curb, shop fronts and the odd tree farther out. */
  private addStreetScenery(side: number, z: number): void {
    const sc = this.host.scene;
    const key = Phaser.Utils.Array.GetRandom(['hz-lamp', 'hz-lamp', 'hz-shop', 'hz-shop', 'hz-tree']);
    if (!sc.textures.exists(key)) return;
    const img = sc.add.image(0, 0, key).setOrigin(0.5, 1);
    const lane = side * (key === 'hz-lamp' ? 2.15 : key === 'hz-shop' ? 3.7 + Math.random() * 0.9 : 2.7 + Math.random());
    const big = key === 'hz-shop' ? 1.4 : key === 'hz-tree' ? 1.3 : 1.1;
    const shadow = key === 'hz-shop' ? undefined : sc.add.image(0, 0, 'shadow').setData('w', ((img.width / resOf(sc, key)) * big / 64) * 0.85 * artScale(sc, 'shadow')).setData('a', 0.5);
    this.things.push({ img, z, lane, kind: 'scenery', lift: 0, h: 0, base: artScale(sc, key, big), shadow });
  }

  /** The woods: trees crowding close to the trail. The boardwalk: its posts, close together, over the marsh. */
  private addZoneScenery(zone: HorizonZone, side: number, z: number): void {
    const sc = this.host.scene;
    const key = zone === 'forest' ? (Math.random() < 0.8 ? 'hz-tree' : 'hz-bush') : 'hz-post';
    if (!sc.textures.exists(key)) return;
    const img = sc.add.image(0, 0, key).setOrigin(0.5, 1);
    const tree = key === 'hz-tree';
    const lane = side * (zone === 'boardwalk' ? 2.05 : tree ? 2.4 + Math.random() * 2.5 : 2.3 + Math.random() * 1.5);
    const big = tree ? 1.6 + Math.random() * 0.6 : 1;
    // (darker in the woods)
    if (zone === 'forest') img.setTint(0xb8c8b0);
    const shadow = zone === 'boardwalk' ? undefined : sc.add.image(0, 0, 'shadow').setData('w', ((img.width / resOf(sc, key)) * big / 64) * 0.85 * artScale(sc, 'shadow')).setData('a', 0.5);
    this.things.push({ img, z, lane, kind: 'scenery', lift: 0, h: 0, base: artScale(sc, key, big), shadow });
  }

  /** Zoomies: the thing goes flying off the trail. */
  private knock(t: Thing): void {
    const sc = this.host.scene;
    const fly = sc.add.image(t.img.x, t.img.y, t.img.texture.key).setOrigin(t.img.originX, t.img.originY).setScale(t.img.scale).setDepth(t.img.depth);
    sc.tweens.add({ targets: fly, x: fly.x + (t.lane < 0 ? -260 : 260), y: fly.y - 200, angle: 400, alpha: 0, duration: 600, ease: 'Quad.easeOut', onComplete: () => fly.destroy() });
    t.img.destroy();
  }

  /** Treats picked up and obstacles bumped, at the pet's distance. */
  private collide(): void {
    const h = this.height;
    for (const t of this.things) {
      if (t.kind === 'scenery' || !t.img.active || Math.abs(t.z) > HORIZON.hitZ) continue;
      if (Math.abs(t.lane - this.laneF) > 0.45) continue;
      if (t.kind === 'ramp') {
        if (!t.img.getData('used') && !this.airborne) {
          t.img.setData('used', true);
          this.launch();
        }
        continue;
      }
      if (t.kind === 'treat') {
        if (Math.abs(t.lift - h) > 60) continue;
        if (t.img.getData('ball')) this.host.boss?.onBall();
        else if (!t.img.getData('pickup') || !this.host.onPickup(t.img)) this.host.onTreat(t.img.x, t.img.y, !!t.img.getData('golden'), h > 30);
        t.img.destroy();
      } else if ((t.overhead ? !this.ducking : h < t.h) && !t.img.getData('hit')) {
        t.img.setData('hit', true);
        if (this.host.onBump(t.img)) this.knock(t);
      } else if (!t.img.getData('hit')) {
        // getting over (or under) it, so far
        t.img.setData('clear', t.overhead ? 'duck' : 'jump');
      }
    }
  }
}
