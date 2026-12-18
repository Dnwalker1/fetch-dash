import Phaser from 'phaser';
import { lessMotion } from '../access';
import { connectStore } from '../store';
import { artFromFile, markArt, queueArt } from '../art/artFiles';
import { artScale, circle, paint, rad } from '../art/paint';
import { petFrameUrls, petLookFor, queuePetArt, type PetLook } from '../art/petLook';
import { SlothRider, queueSloth } from '../art/rider';
import { SIZE_SCALE, loadPet, savePet, type PetChoice } from '../art/pets';
import { paintTreats } from '../art/props';
import { paintBossArt2 } from '../art/bossArt2';
import { paintTowerArt } from '../art/towerArt';
import * as sfx from '../audio/sfx';
import * as music from '../audio/music';
import { GAME_HEIGHT, GAME_WIDTH, PET, RENDER_SCALE, SAVE_ME, SAFE_X } from '../config';
import { bossArt, bossById, type BossDef, type BossThrow } from '../bosses';
import { DizzyStars, bossPose, ensureBossBits, speechBubble, starBurst, applyPose, type PoseIn } from '../bossMotion';
import { todaysRun } from '../daily';
import { loadProgress, saveProgress, type Progress } from '../levels';
import { recordRun } from '../awards';
import { rewardedReady, showRewarded } from '../ads';
import { track } from '../analytics';
import { FLOORS, TOWER, TOWER_ART, TOWER_LETTERS, champion, floorWorld, lapSpeed, towerSave } from '../tower';
import { cardsOpen, closeCards, openSaveMe, openTowerEnd, type CardHost, type TowerResult } from '../ui/cards';

/**
 * The Boss Tower climb (tower.ts has the rules and the numbers).
 *
 * The pet runs up zig-zag ramps on its own; a spring pad at each ramp's high
 * end throws it up onto the next one, turning it round. The floor's boss
 * waits on a balcony off the tower's side, ahead of the pet, and throws its
 * own things down at it: rolling things come down the ramp (jump), dropped
 * things land ahead and stay (jump), flying things come at head height
 * (slide under). Some bosses also charge down a ramp themselves (jump).
 * After enough dodges the boss gets dizzy and tumbles onto the pet's ramp:
 * jump into it to tag it. One tag per boss. Then a checkpoint flag, all
 * paws back, and the next floor (the next world) with its boss. Above the
 * seventh floor: the summit and the Golden Ball.
 *
 * Coordinates are game px; up is smaller y. The tower starts far down
 * (BASE_Y), so everything stays positive as it climbs.
 */

type Img = Phaser.GameObjects.Image;

const BASE_Y = 100000;
/** the ramps' low ends stop this far short of the tower's far wall (room for the spring up) */
const INSET = 130;
const HUD = 2000;
const DARK = 50;
const FONT = { fontFamily: 'Arial, sans-serif', resolution: RENDER_SCALE };
const INK = '#16202a';
const GOLD = 0xffd34a;

interface Ramp {
  n: number;
  floor: number;
  /** which way the pet runs on it: 1 to the right, -1 to the left */
  dir: 1 | -1;
  /** the low end (where the pet lands) and the high end (the spring pad), x and y of the top surface */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  img: Phaser.GameObjects.TileSprite;
  spring: Img;
  /** the balcony off the tower beside its high end: where the boss stands while the pet is on this ramp */
  balcony: Img;
  bx: number;
  by: number;
  decor: Phaser.GameObjects.GameObject[];
  puddles: number[];
  puddleImgs: Img[];
}

interface Thing {
  kind: BossThrow | 'charge';
  img: Img;
  ramp: Ramp;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** in the air to where it lands, rolling down the ramp, resting on it, or flying at head height */
  state: 'air' | 'roll' | 'rest' | 'fly';
  land?: { x: number; t: number; T: number; sx: number; sy: number; then: 'roll' | 'rest' };
  w: number;
  h: number;
  /** how high its middle is above the ramp (flying things) */
  lift: number;
  dodged?: boolean;
  dead?: boolean;
}

interface Treat {
  img: Img;
  x: number;
  y: number;
  value: number;
  letter?: string;
}

interface Boss {
  def: BossDef;
  floor: number;
  img: Img;
  eyes?: Img;
  stars: DizzyStars;
  mode: 'enter' | 'throw' | 'hop' | 'charge' | 'fall' | 'dizzy' | 'out';
  /** where it stands (its feet), facing the pet */
  x: number;
  y: number;
  face: 1 | -1;
  scale: number;
  plan: (BossThrow | 'charge')[];
  nextAt: number;
  dodged: number;
  need: number;
  t: number;
  lastThrow: number;
  /** the last throw was the first of a quick pair (so the next gap is a normal one) */
  paired?: boolean;
  lastHit: number;
  lastTaunt: number;
  awayAt: number;
  ramp?: Ramp;
  tween?: Phaser.Tweens.Tween;
}

export class TowerScene extends Phaser.Scene {
  private progress!: Progress;
  private choice!: PetChoice;
  private look!: PetLook;
  private sizeF = 1;
  private frameCache = new Map<string, string[]>();

  private phase: 'ready' | 'play' | 'summit' | 'over' = 'ready';
  private paused = false;
  private frozen = false;
  /** the pet is moved by a tween (the leap onto the summit, the run to the ball, the catch) */
  private scripted = false;
  private uiTap = false;
  private clock = 0;
  private speedF = 1;
  /** the lap's speed times this floor's pace (FLOORS[].pace): each floor up runs faster */
  private get pace(): number {
    return Math.min(TOWER.maxPace, this.speedF * FLOORS[Math.min(this.floor, FLOORS.length - 1)].pace);
  }

  private TL = 0;
  private TR = 0;
  private ramps: Ramp[] = [];
  private things: Thing[] = [];
  private treats: Treat[] = [];
  private nextN = 0;

  private pet = { x: 0, y: 0, vy: 0, ground: true, hops: 0, slideUntil: 0, safeUntil: 0, splash: false };
  private ramp!: Ramp;
  private spring?: { from: { x: number; y: number }; to: Ramp; tx: number; t: number };
  private petSprite!: Phaser.GameObjects.Sprite;
  private petMarks: Phaser.GameObjects.Sprite[] = [];
  private rider?: SlothRider;

  private boss?: Boss;
  /** floor being climbed (0-6), the first floor of this try, and floors beaten */
  private floor = 0;
  private fromFloor = 0;
  private styled = 0;
  private sitting: Img[] = [];

  private paws: number = TOWER.paws;
  private pawsLost = 0;
  private saveOffered = false;
  private savesUsed = 0;
  private treatsGot = 0;
  private lettersNow = '';
  private startedAt = 0;

  private camY = 0;
  private hud!: Phaser.GameObjects.Container;
  private sky!: Phaser.GameObjects.Graphics;
  private skyCols: [number, number] = [0, 0];
  private wall!: Phaser.GameObjects.TileSprite;
  private dark?: Img;
  private pawText!: Phaser.GameObjects.Text;
  private treatText!: Phaser.GameObjects.Text;
  private floorText!: Phaser.GameObjects.Text;
  private dodgeText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;
  private bannerText!: Phaser.GameObjects.Text;
  private pauseText!: Phaser.GameObjects.Text;
  private touch?: { x: number; y: number; handled: boolean };

  constructor() {
    super({ key: 'tower', physics: { arcade: { gravity: { x: 0, y: 0 } } } });
  }

  preload(): void {
    queuePetArt(this, loadPet());
    queueSloth(this);
    const bosses = FLOORS.flatMap((f) => bossArt(bossById(f.boss)!));
    queueArt(this, ['bone', 'shadow', ...bosses, ...TOWER_ART, ...Object.values(TOWER_LETTERS).map((c) => `letter-${c}`)]);
  }

  create(data?: { auto?: boolean }): void {
    this.cameras.main.setZoom(RENDER_SCALE);
    this.progress = loadProgress();
    connectStore(() => this.progress);
    this.choice = loadPet();
    const save = towerSave(this.progress);
    this.fromFloor = Math.max(0, Math.min(FLOORS.length - 1, save.floor));
    this.floor = this.fromFloor;
    this.styled = this.floor;
    this.speedF = lapSpeed(this.progress);
    this.phase = 'ready';
    this.paused = false;
    this.frozen = false;
    this.scripted = false;
    this.summitStill = false;
    this.summit = undefined;
    this.clock = 0;
    this.ramps = [];
    this.things = [];
    this.treats = [];
    this.sitting = [];
    this.nextN = 0;
    this.boss = undefined;
    this.spring = undefined;
    this.paws = TOWER.paws;
    this.pawsLost = 0;
    this.saveOffered = false;
    this.savesUsed = 0;
    this.treatsGot = 0;
    this.lettersNow = save.letters ?? '';
    this.touch = undefined;

    markArt(this);
    paintTreats(this);
    paintTowerArt(this);
    ensureBossBits(this);
    for (const f of FLOORS) paintBossArt2(this, f.boss);
    this.paintDark();

    const tw = Math.min(TOWER.maxWidth, GAME_WIDTH - 2 * (SAFE_X + TOWER.side));
    this.TL = GAME_WIDTH / 2 - tw / 2;
    this.TR = GAME_WIDTH / 2 + tw / 2;

    // the sky (follows the camera) and the tower's wall behind the ramps
    this.skyCols = [...FLOORS[this.floor].sky];
    this.sky = this.add.graphics().setDepth(-40);
    this.drawSky();
    this.wall = this.add
      .tileSprite(GAME_WIDTH / 2, 0, tw + 70, GAME_HEIGHT + 4, 'tower-wall')
      .setOrigin(0.5, 0)
      .setTileScale(artScale(this, 'tower-wall'))
      .setTint(this.wallTint(this.floor))
      .setDepth(-30);

    // the first ramps (a flat start, then up we go)
    for (let i = 0; i < 4; i++) this.addRamp();
    this.ramp = this.ramps[0];
    this.placeLetter(this.ramps[2], this.floor);
    this.pet = { x: this.ramp.x0 + this.ramp.dir * 40, y: 0, vy: 0, ground: true, hops: 0, slideUntil: 0, safeUntil: 0, splash: false };
    this.pet.y = this.surface(this.ramp, this.pet.x);
    this.camY = this.pet.y - 90;
    this.cameras.main.centerOn(GAME_WIDTH / 2, this.camY);

    this.petSprite = this.add.sprite(this.pet.x, this.pet.y, 'shadow').setDepth(10);
    this.petMarks = [];
    this.applyPet();

    this.makeHud();
    this.setupInput();
    this.updateHud();
    this.hint(
      `${this.fromFloor ? `Back at the Floor ${this.fromFloor} flag!\n` : 'The bosses took the Golden Ball to the top!\n'}${this.say('Tap to jump · swipe down to slide', 'Space to jump · ↓ to slide')}\n${this.say('Tap to climb', 'Press Space to climb')}`,
    );
    music.playTower(this.floor);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      closeCards();
      music.stopMusic(0.2);
      this.anims.resumeAll();
    });
    if (data?.auto) this.time.delayedCall(900, () => this.phase === 'ready' && this.begin());
  }

  // ---------- Text ----------

  private get touchDevice(): boolean {
    return this.sys.game.device.input.touch;
  }

  private say(touch: string, keys: string): string {
    return this.touchDevice ? touch : keys;
  }

  // ---------- Art ----------

  /** The dark of Hoot's floor: black all round, a soft glow of light around the pet. */
  private paintDark(): void {
    paint(
      this,
      'tower-dark',
      2000,
      1300,
      (c) => {
        c.fillStyle = rad(c, 1000, 650, 120, 1000, 650, 330, [
          [0, 0x050818, 0],
          [0.6, 0x050818, 0.55],
          [1, 0x050818, 0.86],
        ]);
        c.fillRect(0, 0, 2000, 1300);
      },
      0.5,
    );
    paint(this, 'tower-puddle', 70, 14, (c) => {
      c.fillStyle = 'rgba(80,150,210,0.75)';
      c.beginPath();
      c.ellipse(35, 7, 34, 6, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.7)';
      c.beginPath();
      c.ellipse(26, 5, 10, 1.6, 0, 0, Math.PI * 2);
      c.fill();
    });
    paint(this, 'tower-glow', 60, 60, (c) => {
      c.fillStyle = rad(c, 30, 30, 4, 30, 30, 30, [
        [0, 0xfff2b0, 0.9],
        [1, 0xfff2b0, 0],
      ]);
      circle(c, 30, 30, 30);
      c.fill();
    });
  }

  private drawSky(): void {
    const [top, bottom] = this.skyCols;
    this.sky.clear();
    this.sky.fillGradientStyle(top, top, bottom, bottom, 1).fillRect(-20, 0, GAME_WIDTH + 40, GAME_HEIGHT);
    // a few stars on the night floors
    if (FLOORS[this.styled].twist === 'dark' || FLOORS[this.styled].world === 'space') {
      for (let i = 0; i < 40; i++) {
        const x = (i * 197) % GAME_WIDTH;
        const y = (i * 131) % GAME_HEIGHT;
        this.sky.fillStyle(0xffffff, 0.35 + (i % 3) * 0.2).fillCircle(x, y, i % 4 ? 1.2 : 2);
      }
    }
  }

  /** The sky and the wall turn to the next world's colors. */
  private restyleBackdrop(floor: number): void {
    const from = [...this.skyCols] as [number, number];
    const to = FLOORS[floor].sky;
    const wall0 = this.wallTint(Math.max(0, floor - 1));
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 1400,
      onUpdate: (tw) => {
        const k = tw.getValue() ?? 1;
        this.skyCols = [mixRgb(from[0], to[0], k), mixRgb(from[1], to[1], k)];
        this.drawSky();
        this.wall.setTint(mixRgb(wall0, this.wallTint(floor), k));
      },
    });
  }

  // ---------- The ramps ----------

  private surface(r: Ramp, x: number): number {
    return r.y0 + ((r.y1 - r.y0) * (x - r.x0)) / (r.x1 - r.x0);
  }

  /** The spring pad: where a ramp's run ends. */
  private springX(r: Ramp): number {
    return r.x1 - r.dir * 26;
  }

  private addRamp(): Ramp {
    const n = this.nextN++;
    const prev = this.ramps[this.ramps.length - 1];
    const dir: 1 | -1 = prev ? (prev.dir === 1 ? -1 : 1) : 1;
    const x0 = dir === 1 ? this.TL + INSET : this.TR - INSET;
    const x1 = dir === 1 ? this.TR : this.TL;
    const y0 = prev ? prev.y1 - TOWER.gapY : BASE_Y;
    const y1 = y0 - TOWER.riseY;
    const floor = this.styled;
    const key = `tower-ramp-${floor + 1}`;
    const left = { x: Math.min(x0, x1), y: dir === 1 ? y0 : y1 };
    const right = { x: Math.max(x0, x1), y: dir === 1 ? y1 : y0 };
    const len = Math.hypot(right.x - left.x, right.y - left.y);
    const img = this.add
      .tileSprite(left.x, left.y, len + 24, 48, key)
      .setOrigin(12 / (len + 24), 8 / 48)
      .setTileScale(artScale(this, key))
      .setRotation(Math.atan2(right.y - left.y, right.x - left.x))
      .setDepth(2);
    const r: Ramp = { n, floor, dir, x0, y0, x1, y1, img, spring: undefined as unknown as Img, balcony: undefined as unknown as Img, bx: 0, by: 0, decor: [], puddles: [], puddleImgs: [] };
    const sx = this.springX(r);
    r.spring = this.add
      .image(sx, this.surface(r, sx) + 2, 'tower-spring')
      .setOrigin(0.5, 1)
      .setScale(artScale(this, 'tower-spring', 0.8))
      .setRotation(img.rotation)
      .setDepth(3);
    // the balcony off the tower's side by the high end
    r.bx = dir === 1 ? this.TR + 76 : this.TL - 76;
    r.by = y1 - 150;
    const bk = `tower-balcony-${floor + 1}`;
    r.balcony = this.add.image(r.bx, r.by, bk).setOrigin(0.5, 14 / 80).setScale(artScale(this, bk, 0.6)).setDepth(1);
    this.ramps.push(r);
    if (n > 0) this.fillRamp(r);
    return r;
  }

  /** Treats along a ramp, a gold bone up high, puddles on Ollie's floor, and the floor's letter. */
  private fillRamp(r: Ramp): void {
    const f = FLOORS[r.floor];
    const len = Math.abs(r.x1 - r.x0);
    const from = r.x0 + r.dir * 70;
    const count = Math.floor((len - 170) / TOWER.treatGap);
    const start = Phaser.Math.Between(0, 2);
    for (let i = start; i < Math.min(count, start + 5); i++) {
      const x = from + r.dir * i * TOWER.treatGap;
      this.addTreat(x, this.surface(r, x) - 30, 1);
    }
    if (r.n % 2 === 0) {
      const x = r.x0 + r.dir * len * 0.62;
      this.addTreat(x, this.surface(r, x) - 150, TOWER.gold);
    }
    if (f.twist === 'splash' && r.floor === this.styled) {
      for (const k of [0.3, 0.62]) {
        const x = r.x0 + r.dir * len * k;
        r.puddles.push(x);
        r.puddleImgs.push(this.add.image(x, this.surface(r, x) - 1, 'tower-puddle').setScale(artScale(this, 'tower-puddle')).setRotation(r.img.rotation).setDepth(2.5));
      }
    }
  }

  /** A floor's F-E-T-C-H letter, up high over a ramp (until it's found). */
  private placeLetter(r: Ramp | undefined, floor: number): void {
    const ch = TOWER_LETTERS[floor];
    if (!r || !ch || this.lettersNow.includes(ch) || this.treats.some((t) => t.letter === ch)) return;
    const x = r.x0 + r.dir * Math.abs(r.x1 - r.x0) * 0.4;
    this.addTreat(x, this.surface(r, x) - 165, 0, ch);
  }

  private addTreat(x: number, y: number, value: number, letter?: string): void {
    const key = letter ? `letter-${letter}` : 'bone';
    const scale = letter ? 0.8 : value > 1 ? 1.3 : 1;
    const img = this.add.image(x, y, key).setScale(artScale(this, key, scale)).setDepth(4);
    if (value > 1) img.setTint(GOLD);
    this.tweens.add({ targets: img, y: y - 5, duration: 520 + Phaser.Math.Between(0, 200), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.treats.push({ img, x, y, value, letter });
  }

  /** A new floor: the ramps not reached yet turn into the next world's. */
  private restyleAbove(floor: number): void {
    this.styled = floor;
    for (const r of this.ramps) {
      if (r.n <= this.ramp.n) continue;
      r.floor = floor;
      r.img.setTexture(`tower-ramp-${floor + 1}`).setTileScale(artScale(this, `tower-ramp-${floor + 1}`));
      r.balcony.setTexture(`tower-balcony-${floor + 1}`);
      if (FLOORS[floor].twist !== 'splash') {
        r.puddleImgs.forEach((d) => d.destroy());
        r.puddleImgs = [];
        r.puddles = [];
      }
      this.poof((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2);
    }
    this.placeLetter(this.ramps.find((x) => x.n === this.ramp.n + 2), floor);
  }

  private poof(x: number, y: number): void {
    for (let i = 0; i < 6; i++) {
      const p = this.add.image(x + Phaser.Math.Between(-200, 200), y + Phaser.Math.Between(-10, 10), 'boss-fx-puff').setScale(0.8 / RENDER_SCALE).setDepth(3.5);
      this.tweens.add({ targets: p, scale: p.scale * 2.2, alpha: 0, duration: 600, onComplete: () => p.destroy() });
    }
  }

  /** Keeps a few ramps built above the pet and clears the ones far below. */
  private keepRamps(): void {
    if (this.phase === 'play') while (this.ramps[this.ramps.length - 1].n < this.ramp.n + 3 && !this.summitRamp()) this.addRamp();
    while (this.ramps.length && this.ramps[0].n < this.ramp.n - 2) {
      const r = this.ramps.shift()!;
      r.img.destroy();
      r.spring.destroy();
      r.balcony.destroy();
      r.decor.forEach((d) => d.destroy());
      r.puddleImgs.forEach((d) => d.destroy());
    }
    const low = this.ramp.y0 + 700;
    this.treats = this.treats.filter((t) => {
      if (t.y < low) return true;
      t.img.destroy();
      return false;
    });
    this.sitting = this.sitting.filter((s) => {
      if (s.y < low) return true;
      s.destroy();
      return false;
    });
  }

  /** Once the last boss is beaten no more ramps go up: the summit is next. */
  private summitRamp(): boolean {
    return this.floor >= FLOORS.length;
  }

  // ---------- The pet ----------

  private applyPet(): void {
    this.look = petLookFor(this, this.choice);
    this.sizeF = SIZE_SCALE[this.choice.size];
    const sp = this.petSprite;
    sp.setTexture(this.look.idle, this.look.stand).setOrigin(this.look.originX, 1).clearTint();
    if (this.look.tint !== undefined) sp.setTint(this.look.tint);
    sp.setAlpha(this.look.alpha ?? 1);
    this.petMarks.forEach((m) => m.destroy());
    this.petMarks = this.look.marks.map((k) => this.add.sprite(sp.x, sp.y, k.run, 0).setOrigin(this.look.originX, 1));
    this.rider?.destroy();
    this.rider = new SlothRider(this);
    this.rider.setup(this.choice, this.look.idle, this.look.stand);
  }

  private sliding(): boolean {
    return this.pet.ground && this.clock < this.pet.slideUntil;
  }

  private gravity(): number {
    return TOWER.gravity * (FLOORS[Math.min(this.floor, FLOORS.length - 1)].twist === 'low' && this.phase === 'play' ? TOWER.lowGravity : 1);
  }

  private jump(): void {
    if (this.paused || this.frozen || this.phase !== 'play' || this.spring) return;
    const p = this.pet;
    const low = this.gravity() < TOWER.gravity;
    if (p.ground) {
      const puddle = this.ramp.puddles.some((x) => Math.abs(x - p.x) < 44);
      p.vy = TOWER.jump * (puddle ? TOWER.splashJump : 1) * (low ? Math.sqrt(TOWER.lowGravity) : 1);
      p.ground = false;
      p.hops = 0;
      p.slideUntil = 0;
      sfx.jump();
      if (puddle) this.splash(p.x, p.y);
    } else if (p.hops < 1) {
      p.vy = TOWER.hop * (low ? Math.sqrt(TOWER.lowGravity) : 1);
      p.hops++;
      sfx.jump();
      const ring = this.add.circle(p.x, p.y, 12, 0xffffff, 0).setStrokeStyle(3, 0xffffff).setDepth(9);
      this.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 320, onComplete: () => ring.destroy() });
    }
  }

  private slide(): void {
    if (this.paused || this.frozen || this.phase !== 'play' || this.spring) return;
    const p = this.pet;
    if (!p.ground) {
      // a swipe down in the air drops it back down fast
      p.vy = Math.max(p.vy, 700);
      return;
    }
    p.slideUntil = this.clock + TOWER.slideMs;
    sfx.slide();
  }

  private splash(x: number, y: number): void {
    for (let i = 0; i < 6; i++) {
      const d = this.add.circle(x, y - 2, 3, 0x8cc8f0, 0.9).setDepth(9);
      this.tweens.add({ targets: d, x: x + Phaser.Math.Between(-40, 40), y: y - Phaser.Math.Between(20, 50), alpha: 0, duration: 420, onComplete: () => d.destroy() });
    }
  }

  /** The pet's box: its feet at (x, y). */
  private petBox(): Phaser.Geom.Rectangle {
    const w = PET.width * this.sizeF;
    const h = (this.sliding() ? PET.slideHeight : PET.height) * this.sizeF;
    return new Phaser.Geom.Rectangle(this.pet.x - w / 2, this.pet.y - h, w, h);
  }

  private updatePet(dt: number): void {
    const p = this.pet;
    if (this.spring) {
      const s = this.spring;
      s.t = Math.min(1, s.t + (dt * 1000) / TOWER.springMs);
      const k = s.t;
      const ty = this.surface(s.to, s.tx);
      const peak = Math.min(s.from.y, ty) - 70;
      // a curve up past the next ramp's end and down onto it
      p.x = s.from.x + (s.tx - s.from.x) * easeInOut(k);
      p.y = (1 - k) * (1 - k) * s.from.y + 2 * (1 - k) * k * (peak - (s.from.y - peak) * 0.25) + k * k * ty;
      if (k >= 1) {
        this.spring = undefined;
        this.ramp = s.to;
        p.y = ty;
        p.ground = true;
        p.vy = 0;
        this.landed();
      }
      return;
    }
    const r = this.ramp;
    const speed = TOWER.runSpeed * this.pace;
    let nx = p.x + r.dir * speed * dt;
    // a dizzy boss on the ramp stops a pet that runs into it (jump to tag it)
    const b = this.boss;
    if (b && b.mode === 'dizzy' && b.ramp === r && p.ground) {
      const edge = b.x - r.dir * (b.img.displayWidth * 0.32 + (PET.width * this.sizeF) / 2);
      if ((nx - edge) * r.dir > 0) {
        nx = (p.x - edge) * r.dir > 0 ? p.x : edge;
        if (this.clock % 1200 < 30) this.hint(this.say('Jump to tag it!', 'Jump to tag it!'), 700);
      }
    }
    p.x = nx;
    if (p.ground) {
      p.y = this.surface(r, p.x);
    } else {
      p.vy += this.gravity() * dt;
      p.y += p.vy * dt;
      const ground = this.surface(r, Phaser.Math.Clamp(p.x, Math.min(r.x0, r.x1), Math.max(r.x0, r.x1)));
      if (p.vy > 0 && p.y >= ground) {
        p.y = ground;
        p.vy = 0;
        p.ground = true;
        p.hops = 0;
      }
    }
    // the spring pad at the high end
    if ((p.x - this.springX(r)) * r.dir >= 0) this.startSpring();
  }

  private startSpring(): void {
    const r = this.ramp;
    const next = this.ramps.find((x) => x.n === r.n + 1);
    const p = this.pet;
    p.x = this.springX(r);
    if (!next) {
      // the summit
      if (this.phase === 'summit') this.toSummit();
      else {
        p.y = this.surface(r, p.x);
        p.ground = true;
      }
      return;
    }
    this.spring = { from: { x: p.x, y: p.y }, to: next, tx: next.x0 + next.dir * 46, t: 0 };
    p.ground = false;
    p.slideUntil = 0;
    sfx.jump();
    this.tweens.add({ targets: r.spring, scaleY: r.spring.scaleY * 0.6, duration: 90, yoyo: true });
    // the boss hops across to the balcony on the next ramp's side
    if (this.boss && (this.boss.mode === 'throw' || this.boss.mode === 'enter')) this.bossToBalcony(next, true);
  }

  /** The wall's tint for a floor (softened over Elon's painted wall, which has darker mortar than the stand-in). */
  private wallTint(floor: number): number {
    const c = FLOORS[Math.min(floor, FLOORS.length - 1)].wall;
    return artFromFile('tower-wall') ? mixRgb(c, 0xffffff, 0.3) : c;
  }

  /** The boss's speech bubble (one at a time: a new one clears the last). */
  private bubble?: Phaser.GameObjects.Container;
  private bossSays(text: string, b: Boss, ms?: number): void {
    if (this.bubble?.active) this.bubble.destroy();
    this.bubble = speechBubble(this, text, () => this.bossHead(b), HUD - 10, ms);
  }

  /** On a new ramp: the checkpoint flag, if there's one, and the ramps above. */
  private landed(): void {
    this.keepRamps();
    const flag = this.ramp.decor.find((d) => (d as Img).texture?.key === 'tower-flag-0') as Img | undefined;
    if (flag) {
      flag.setTexture('tower-flag-1');
      this.tweens.add({ targets: flag, scaleY: { from: flag.scaleY * 0.6, to: flag.scaleY }, duration: 300, ease: 'Back.easeOut' });
      sfx.ding();
      if (this.phase === 'play') this.toast(`Checkpoint! All paws back`, '#1f6f2a');
    }
  }

  private drawPet(): void {
    const p = this.pet;
    const sp = this.petSprite;
    const look = this.look;
    const r = this.spring ? (this.spring.t > 0.5 ? this.spring.to : this.ramp) : this.ramp;
    const face = r.dir;
    sp.setPosition(p.x, p.y).setScale(look.scale * this.sizeF).setFlipX(face < 0);
    sp.setOrigin(face < 0 ? 1 - look.originX : look.originX, 1);
    // leaning up the slope on the ground
    sp.setRotation(p.ground && !this.spring && !this.scripted ? r.img.rotation : 0);
    const slide = this.sliding();
    if (this.phase === 'ready' || this.phase === 'over' || (this.phase === 'summit' && p.ground && !this.spring && this.summitStill)) {
      if (sp.anims.isPlaying) sp.anims.stop();
      if (sp.texture.key !== look.idle) sp.setTexture(look.idle, look.stand);
    } else if (!p.ground || this.spring) {
      sp.anims.stop();
      if (sp.texture.key !== look.jump) sp.setTexture(look.jump);
    } else if (slide) {
      sp.anims.stop();
      if (sp.texture.key !== look.slide) sp.setTexture(look.slide);
    } else {
      if (!sp.anims.isPlaying || sp.anims.currentAnim?.key !== look.anim) sp.play(look.anim);
      sp.anims.timeScale = this.pace;
    }
    this.petMarks.forEach((m, i) => {
      const k = look.marks[i];
      if (sp.texture.key === look.jump) m.setTexture(k.jump);
      else if (sp.texture.key === look.slide) m.setTexture(k.slide);
      else m.setTexture(k.run, sp.frame.name);
      m.setPosition(sp.x, sp.y).setOrigin(sp.originX, 1).setScale(sp.scaleX, sp.scaleY).setRotation(sp.rotation).setFlipX(sp.flipX).setDepth(sp.depth + 0.01 * (i + 1)).setAlpha((k.alpha ?? 1) * sp.alpha);
      if (k.tint !== undefined) m.setTint(k.tint);
      else m.clearTint();
    });
    this.rider?.sync(sp, sp.texture.key === look.jump ? 'jump' : this.phase === 'ready' ? 'point' : 'side');
    if (this.dark) this.dark.setPosition(p.x, p.y - 40);
  }

  // ---------- The boss of the floor ----------

  private startFloor(): void {
    const def = bossById(FLOORS[this.floor].boss)!;
    const f = FLOORS[this.floor];
    const img = this.add.image(0, 0, def.art.ride).setOrigin(0.5, 1).setDepth(5);
    const b: Boss = {
      def,
      floor: this.floor,
      img,
      stars: new DizzyStars(this),
      mode: 'enter',
      x: 0,
      y: 0,
      face: -1,
      scale: artScale(this, def.art.ride, TOWER.bossScale),
      plan: [],
      nextAt: Infinity,
      dodged: 0,
      need: f.dodges,
      t: 0,
      lastThrow: -1e9,
      lastHit: -1e9,
      lastTaunt: -1e9,
      awayAt: -1e9,
    };
    if (def.id === 'owl' && this.textures.exists('owl-eyes')) b.eyes = this.add.image(0, 0, 'owl-eyes').setDepth(DARK + 1).setVisible(false);
    this.boss = b;
    if (f.twist === 'dark') this.darkOn(true);
    // it swoops in from above to the balcony ahead of the pet
    const r = this.ramp;
    b.face = (r.dir === 1 ? -1 : 1) as 1 | -1;
    b.x = r.bx;
    b.y = this.camY - GAME_HEIGHT;
    b.tween = this.tweens.add({
      targets: b,
      y: r.by,
      duration: 900,
      ease: 'Back.easeOut',
      onComplete: () => {
        b.mode = 'throw';
        b.ramp = r;
        b.lastTaunt = b.t;
        this.bossSays(def.moves.taunts[0], b);
        b.nextAt = b.t + 1100;
      },
    });
    this.banner(`Floor ${this.floor + 1} of ${FLOORS.length} · ${floorWorld(this.floor)}`, def.name);
    this.updateHud();
  }

  private bossHead(b: Boss): { x: number; y: number } {
    return { x: b.img.x, y: b.img.y - b.img.displayHeight * 0.9 };
  }

  /** The boss jumps over to the balcony beside a ramp's high end (the pet turned round below it). */
  private bossToBalcony(r: Ramp, hop: boolean): void {
    const b = this.boss!;
    b.tween?.stop();
    const was = b.mode;
    b.mode = 'hop';
    b.ramp = r;
    const face = (r.dir === 1 ? -1 : 1) as 1 | -1;
    const sx = b.x;
    const sy = b.y;
    const peak = Math.min(sy, r.by) - (hop ? 120 : 40);
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: hop ? 640 : 420,
      onUpdate: (tw) => {
        const k = tw.getValue() ?? 1;
        b.x = sx + (r.bx - sx) * k;
        b.y = (1 - k) * (1 - k) * sy + 2 * (1 - k) * k * peak + k * k * r.by;
        if (k > 0.5) b.face = face;
      },
      onComplete: () => {
        b.x = r.bx;
        b.y = r.by;
        b.face = face;
        if (b.mode === 'hop') {
          b.mode = 'throw';
          b.nextAt = Math.max(was === 'enter' ? b.t + 900 : b.nextAt, b.t + 500);
        }
      },
    });
  }

  private updateBoss(dt: number): void {
    const b = this.boss;
    if (!b) return;
    b.t += dt * 1000;
    const def = b.def;
    // ---- throwing
    if (b.mode === 'throw' && this.phase === 'play' && !this.spring) {
      if (b.dodged >= b.need) {
        if (!this.things.some((t) => !t.dead)) this.bossDizzy();
      } else if (b.t >= b.nextAt) this.bossThrow();
    }
    // ---- the picture
    const pose: PoseIn = {
      t: b.t,
      mode: b.mode === 'dizzy' ? 'dizzy' : b.mode === 'out' ? 'away' : b.mode === 'charge' ? 'run' : 'throwing',
      toThrow: b.mode === 'throw' ? b.nextAt - b.t : Infinity,
      sinceThrow: b.t - b.lastThrow,
      sinceHit: b.t - b.lastHit,
      sinceTaunt: b.t - b.lastTaunt,
      sinceAway: b.t - b.awayAt,
    };
    const key =
      b.mode === 'dizzy'
        ? def.art.dizzy
        : b.mode === 'out'
          ? (b.t - b.lastHit < 380 ? def.art.ouch : def.art.beaten) ?? def.art.dizzy
          : b.mode === 'charge'
            ? def.id === 'vroom' || def.id === 'saucer' || def.id === 'otter' || def.id === 'owl'
              ? def.art.ride
              : def.art.run
            : b.t - b.lastThrow < 260
              ? def.art.throw
              : b.nextAt - b.t < 280 && b.mode === 'throw'
                ? def.art.windup ?? def.art.ride
                : Math.floor(b.t / 220) % 2 && def.art.ride2
                  ? def.art.ride2
                  : def.art.ride;
    const k = this.textures.exists(key ?? '') ? key! : def.art.ride;
    if (b.img.texture.key !== k) b.img.setTexture(k);
    // the pictures face left; the run picture faces right
    const runPic = k === def.art.run;
    const flip = runPic ? b.face < 0 : b.face > 0;
    applyPose(b.img, b.x, b.y, b.scale, b.scale, bossPose(def.moves, pose), flip);
    b.img.setFlipX(flip);
    b.stars.update(b.t, b.mode === 'dizzy', this.bossHead(b), b.img.displayWidth, b.img.depth);
    if (b.eyes) {
      const dark = !!this.dark && b.mode !== 'dizzy' && b.mode !== 'out';
      b.eyes.setVisible(dark).setPosition(b.img.x, b.img.y - b.img.displayHeight * 0.62).setScale(artScale(this, 'owl-eyes', TOWER.bossScale)).setFlipX(flip);
    }
    // ---- dizzy on the ramp: a jump into it tags it
    if (b.mode === 'dizzy' && b.ramp === this.ramp && this.phase === 'play') {
      const box = this.petBox();
      const bw = b.img.displayWidth * 0.6;
      const bh = b.img.displayHeight * 0.7;
      // (kind to small players: a jump that sails right over it counts too)
      const bb = new Phaser.Geom.Rectangle(b.x - bw / 2, b.y - bh - 260, bw, bh + 260);
      if (Phaser.Geom.Intersects.RectangleToRectangle(box, bb) && !this.pet.ground) this.bossTagged();
      // jumped clean over it: it shakes off the dizzy spell and climbs back up
      else if ((this.pet.x - b.x) * this.ramp.dir > bw && this.pet.ground) this.bossMissed();
    }
  }

  private bossThrow(): void {
    const b = this.boss!;
    const f = FLOORS[b.floor];
    if (!b.plan.length) b.plan = [...f.throws];
    let kind = b.plan.shift()!;
    const r = this.ramp;
    const left = (this.springX(r) - this.pet.x) * r.dir;
    // (no room left on this ramp for a dropped thing or a charge: roll something instead)
    if ((kind === 'drop' || kind === 'charge') && left < 420) kind = 'roll';
    if (kind === 'fly' && left < 260) kind = 'roll';
    if (left < 200) {
      b.nextAt = b.t + 250;
      b.plan.unshift(kind);
      return;
    }
    b.lastThrow = b.t;
    sfx.whistle();
    const [lo, hi] = f.gapMs;
    // (higher up, sometimes a quick second throw right behind the first)
    const pair = b.paired ? false : Math.random() < f.pair;
    b.paired = pair;
    b.nextAt = b.t + (pair ? TOWER.pairMs : Phaser.Math.Between(lo, hi)) / this.pace;
    if (kind === 'charge') return this.bossCharge();
    const def = b.def;
    const key = def.things[kind];
    const img = this.add.image(b.x + b.face * 30, b.y - b.img.displayHeight * 0.7, key).setScale(artScale(this, key, 0.85)).setDepth(this.dark ? DARK + 2 : 6);
    const w = img.displayWidth * 0.62;
    const h = img.displayHeight * 0.62;
    const t: Thing = { kind, img, ramp: r, x: img.x, y: img.y, vx: 0, vy: 0, state: 'air', w, h, lift: h / 2 };
    if (kind === 'roll') {
      const tx = r.x1 - r.dir * 70;
      this.launch(t, tx, 520, 'roll');
    } else if (kind === 'drop') {
      const tx = this.pet.x + r.dir * Phaser.Math.Between(300, 360);
      this.launch(t, tx, 720, 'rest');
    } else {
      // flies in at head height: over a sliding pet, into a standing one
      t.state = 'fly';
      t.lift = PET.slideHeight * this.sizeF + h / 2 + 8;
      t.x = r.x1 - r.dir * 10;
      t.vx = -r.dir * TOWER.flySpeed * this.pace;
      t.y = this.surface(r, t.x) - t.lift;
      const from = { x: img.x, y: img.y };
      img.setPosition(from.x, from.y);
      // (it sweeps from the boss's paw down to its line)
      this.tweens.add({ targets: img, x: t.x, y: t.y, duration: 220 });
      t.land = { x: t.x, t: 0, T: 0.22, sx: from.x, sy: from.y, then: 'roll' };
    }
    this.things.push(t);
  }

  /** A thrown thing flies in an arc to a point on the ramp, then rolls or rests there. */
  private launch(t: Thing, tx: number, ms: number, then: 'roll' | 'rest'): void {
    const r = t.ramp;
    tx = Phaser.Math.Clamp(tx, Math.min(r.x0, r.x1) + 50, Math.max(r.x0, r.x1) - 70);
    t.land = { x: tx, t: 0, T: ms / 1000 / this.pace, sx: t.x, sy: t.y, then };
  }

  private bossCharge(): void {
    const b = this.boss!;
    const r = this.ramp;
    b.mode = 'charge';
    b.ramp = r;
    const sx = b.x;
    const sy = b.y;
    const tx = r.x1 - r.dir * 60;
    const ty = this.surface(r, tx);
    this.bossSays(b.def.moves.taunts[1] ?? b.def.moves.taunts[0], b, 900);
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 520,
      onUpdate: (tw) => {
        const k = tw.getValue() ?? 1;
        b.x = sx + (tx - sx) * k;
        b.y = (1 - k) * (1 - k) * sy + 2 * (1 - k) * k * (Math.min(sy, ty) - 80) + k * k * ty;
      },
      onComplete: () => {
        if (this.boss !== b || b.mode !== 'charge') return;
        b.face = (r.dir === 1 ? -1 : 1) as 1 | -1;
        // it runs down the ramp at the pet as a big "thing" (jump it)
        const w = b.img.displayWidth * 0.5;
        const h = b.img.displayHeight * 0.55;
        const t: Thing = { kind: 'charge', img: b.img, ramp: r, x: tx, y: ty, vx: -r.dir * TOWER.chargeSpeed * this.pace, vy: 0, state: 'roll', w, h, lift: 0 };
        this.things.push(t);
      },
    });
  }

  /** After a charge: back up to the balcony beside the ramp the pet is on. */
  private bossBack(): void {
    const b = this.boss;
    if (!b) return;
    b.mode = 'throw';
    this.bossToBalcony(this.ramp, true);
  }

  private bossDizzy(): void {
    const b = this.boss!;
    const r = this.ramp;
    const at = this.pet.x + r.dir * TOWER.dizzyAhead;
    // (needs room on this ramp ahead of the pet: else wait for the next one)
    if ((this.springX(r) - at) * r.dir < 110 || this.spring || !this.pet.ground) return;
    b.mode = 'fall';
    b.ramp = r;
    sfx.bonk();
    this.bossSays(`${b.def.short} is dizzy!`, b, 1100);
    const sx = b.x;
    const sy = b.y;
    const ty = this.surface(r, at);
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 620,
      onUpdate: (tw) => {
        const k = tw.getValue() ?? 1;
        b.x = sx + (at - sx) * k;
        b.y = (1 - k) * (1 - k) * sy + 2 * (1 - k) * k * (Math.min(sy, ty) - 60) + k * k * ty;
      },
      onComplete: () => {
        if (this.boss !== b) return;
        b.mode = 'dizzy';
        b.img.setDepth(7);
        this.hint(this.say('It’s dizzy! Tap to jump into it!', 'It’s dizzy! Jump into it!'), 1600);
      },
    });
  }

  private bossMissed(): void {
    const b = this.boss!;
    this.bossSays(b.def.moves.missed, b);
    b.need += 2;
    b.mode = 'throw';
    b.img.setDepth(5);
    b.nextAt = b.t + 1200;
    this.bossToBalcony(this.ramp, true);
  }

  private bossTagged(): void {
    const b = this.boss!;
    b.mode = 'out';
    b.lastHit = b.t;
    b.awayAt = b.t;
    sfx.bark(2);
    starBurst(this, b.x, b.y - b.img.displayHeight * 0.5, HUD - 20, 10);
    if (!lessMotion()) this.cameras.main.shake(160, 0.006);
    this.bossSays(b.def.moves.bye, b, 1500);
    // a bounce off it, up and on
    this.pet.vy = TOWER.jump * 0.7;
    this.pet.ground = false;
    this.pet.hops = 1;
    if (b.eyes) b.eyes.destroy();
    this.darkOn(false);
    // it spins off to the balcony across the tower and sits out the rest of the climb there
    const r = this.ramp;
    const seat = { x: r.dir === 1 ? this.TL - 76 : this.TR + 76, y: r.y0 - 150 };
    const balcony = this.add.image(seat.x, seat.y, `tower-balcony-${b.floor + 1}`).setOrigin(0.5, 14 / 80).setScale(artScale(this, `tower-balcony-${b.floor + 1}`, 0.6)).setDepth(1);
    r.decor.push(balcony);
    const sx = b.x;
    const sy = b.y;
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 1100,
      onUpdate: (tw) => {
        const k = tw.getValue() ?? 1;
        b.x = sx + (seat.x - sx) * k;
        b.y = (1 - k) * (1 - k) * sy + 2 * (1 - k) * k * (Math.min(sy, seat.y) - 160) + k * k * seat.y;
      },
      onComplete: () => {
        b.stars.destroy();
        const pic = b.def.art.beaten && this.textures.exists(b.def.art.beaten) ? b.def.art.beaten : b.def.art.dizzy;
        const sit = this.add
          .image(seat.x, seat.y, pic)
          .setOrigin(0.5, 1)
          .setScale(artScale(this, pic, TOWER.sitScale))
          .setFlipX(r.dir === 1)
          .setDepth(1.5);
        this.sitting.push(sit);
        b.img.destroy();
        if (this.boss === b) this.boss = undefined;
      },
    });
    this.floorDone();
  }

  /** A floor beaten: the flag on the next ramp, all paws back there, and the next world's boss (or the summit). */
  private floorDone(): void {
    const beaten = this.floor;
    this.floor++;
    const save = towerSave(this.progress);
    if (this.floor < FLOORS.length) {
      save.floor = Math.max(save.floor, this.floor);
      saveProgress(this.progress);
    }
    this.updateHud();
    track('tower_floor', { floor: beaten + 1 });
    const next = this.ramps.find((x) => x.n === this.ramp.n + 1) ?? this.addRamp();
    // the flag waits at the next ramp's low end
    const fx = next.x0 + next.dir * 100;
    const flag = this.add.image(fx, this.surface(next, fx) + 2, 'tower-flag-0').setOrigin(10 / 60, 1).setScale(artScale(this, 'tower-flag-0')).setDepth(3.2).setFlipX(next.dir < 0);
    next.decor.push(flag);
    this.paws = TOWER.paws;
    this.time.delayedCall(250, () => this.updateHud());
    if (this.floor >= FLOORS.length) {
      this.phase = 'summit';
      this.restyleAbove(FLOORS.length - 1);
      // no more ramps above the next one: its spring throws the pet onto the summit
      for (const r of [...this.ramps]) {
        if (r.n > next.n) {
          r.img.destroy();
          r.spring.destroy();
          r.balcony.destroy();
          r.decor.forEach((d) => d.destroy());
          r.puddleImgs.forEach((d) => d.destroy());
          this.ramps.splice(this.ramps.indexOf(r), 1);
        }
      }
      this.nextN = next.n + 1;
      this.buildSummit(next);
      this.toast('Seven bosses beaten! The Golden Ball is at the top!', '#b8860b');
      music.playTower(FLOORS.length);
      return;
    }
    this.restyleAbove(this.floor);
    this.restyleBackdrop(this.floor);
    music.playTower(this.floor);
    // the next boss arrives once the pet is up on the next ramp
    const wait = () => {
      if (!this.sys.isActive() || this.phase !== 'play') return;
      if (this.ramp.n >= next.n && !this.spring) this.startFloor();
      else this.time.delayedCall(120, wait);
    };
    this.time.delayedCall(1250, wait);
  }

  private darkOn(on: boolean): void {
    if (on && !this.dark) {
      this.dark = this.add.image(this.pet.x, this.pet.y, 'tower-dark').setScale(artScale(this, 'tower-dark')).setDepth(DARK).setAlpha(0);
      this.tweens.add({ targets: this.dark, alpha: 1, duration: 700 });
    } else if (!on && this.dark) {
      const d = this.dark;
      this.dark = undefined;
      this.tweens.add({ targets: d, alpha: 0, duration: 700, onComplete: () => d.destroy() });
    }
  }

  // ---------- Thrown things ----------

  private updateThings(dt: number): void {
    const box = this.petBox();
    const safe = this.clock < this.pet.safeUntil || this.spring !== undefined;
    for (const t of this.things) {
      if (t.dead) continue;
      const r = t.ramp;
      if (t.land) {
        // on its way: an arc to its landing point
        const L = t.land;
        L.t += dt;
        const k = Math.min(1, L.t / L.T);
        if (t.state === 'fly') {
          if (k >= 1) t.land = undefined;
          continue;
        }
        const ty = this.surface(r, L.x) - t.h / 2;
        const peak = Math.min(L.sy, ty) - 90;
        t.x = L.sx + (L.x - L.sx) * k;
        t.y = (1 - k) * (1 - k) * L.sy + 2 * (1 - k) * k * peak + k * k * ty;
        t.img.setPosition(t.x, t.y).setAngle(t.img.angle + dt * 400);
        if (k >= 1) {
          t.land = undefined;
          t.state = L.then;
          t.vx = L.then === 'roll' ? -r.dir * TOWER.rollSpeed * this.pace : 0;
          sfx.bonk();
        }
        continue;
      }
      if (t.state === 'roll' || t.state === 'fly') {
        t.x += t.vx * dt;
        t.y = this.surface(r, t.x) - (t.state === 'fly' ? t.lift : t.kind === 'charge' ? 0 : t.h / 2);
        if (t.kind === 'charge') {
          const b = this.boss;
          if (b) {
            b.x = t.x;
            b.y = t.y;
          }
        } else {
          t.img.setPosition(t.x, t.y);
          if (t.state === 'roll') t.img.setAngle(t.img.angle + (t.vx / (t.w * 0.8)) * 57 * dt);
        }
        // off the low end of the ramp: over the edge it goes
        if ((t.x - r.x0) * r.dir < -20) this.dropOff(t);
      }
      // past the pet without a bump: a dodge
      if (!t.dodged && r === this.ramp && (this.pet.x - t.x) * r.dir > t.w / 2 + 30) {
        t.dodged = true;
        this.dodge(t);
      }
      // left behind on a ramp below: escaped
      if (r !== this.ramp && !t.dodged) {
        t.dodged = true;
        this.dodge(t);
      }
      // a bump
      const cy = t.kind === 'charge' ? t.y - t.h / 2 : t.y;
      const tb = new Phaser.Geom.Rectangle(t.x - t.w / 2, cy - t.h / 2, t.w, t.h);
      if (!safe && !t.dodged && r === this.ramp && Phaser.Geom.Intersects.RectangleToRectangle(box, tb)) this.bump(t);
    }
    this.things = this.things.filter((t) => !t.dead);
  }

  private dropOff(t: Thing): void {
    t.dead = true;
    if (!t.dodged) {
      t.dodged = true;
      this.dodge(t);
    }
    if (t.kind === 'charge') {
      this.bossBack();
      return;
    }
    this.tweens.add({ targets: t.img, y: t.img.y + 260, alpha: 0, angle: t.img.angle + 200, duration: 600, onComplete: () => t.img.destroy() });
  }

  private dodge(t: Thing): void {
    const b = this.boss;
    if (!b || b.mode === 'out') return;
    b.dodged++;
    this.updateHud();
    if (t.kind !== 'charge' && t.state === 'rest') {
      this.tweens.add({ targets: t.img, alpha: 0, delay: 1200, duration: 400, onComplete: () => t.img.destroy() });
      t.dead = true;
    }
  }

  private bump(t: Thing): void {
    t.dodged = true;
    this.pawsLost++;
    this.paws--;
    sfx.bonk();
    if (!lessMotion()) this.cameras.main.shake(140, 0.005);
    this.pet.safeUntil = this.clock + TOWER.safeMs;
    this.tweens.add({ targets: this.petSprite, alpha: 0.35, duration: 140, yoyo: true, repeat: Math.floor(TOWER.safeMs / 280) - 1, onComplete: () => this.petSprite.setAlpha(this.look.alpha ?? 1) });
    if (t.kind === 'charge') {
      // it carries on down the ramp
    } else {
      t.dead = true;
      this.tweens.add({ targets: t.img, y: t.img.y - 60, x: t.img.x + this.ramp.dir * 60, alpha: 0, angle: 180, duration: 420, onComplete: () => t.img.destroy() });
    }
    // a bump still counts toward the dizzy spell, so a floor always ends
    this.dodge(t);
    this.updateHud();
    if (this.paws <= 0 && !this.offerSaveMe()) this.endTry(false);
  }

  private clearThings(): void {
    for (const t of this.things) {
      if (t.kind === 'charge') {
        t.dead = true;
        this.bossBack();
        continue;
      }
      t.dead = true;
      this.tweens.add({ targets: t.img, alpha: 0, duration: 250, onComplete: () => t.img.destroy() });
    }
    this.things = [];
  }

  // ---------- Treats and letters ----------

  private updateTreats(): void {
    const sp = this.petSprite;
    const h = sp.displayHeight;
    const g = { x: this.pet.x, y: this.pet.y - h * 0.5, r: Math.max(34, h * 0.55) };
    this.treats = this.treats.filter((t) => {
      if (Math.hypot(t.x - g.x, t.img.y - g.y) > g.r) return true;
      this.tweens.killTweensOf(t.img);
      this.tweens.add({ targets: t.img, y: t.img.y - 30, alpha: 0, scale: t.img.scale * 1.4, duration: 260, onComplete: () => t.img.destroy() });
      if (t.letter) {
        this.lettersNow += t.letter;
        const save = towerSave(this.progress);
        save.letters = [...'FETCH'].filter((c) => this.lettersNow.includes(c)).join('');
        sfx.ding();
        if (save.letters.length === 5 && !save.lettersPaid) {
          save.lettersPaid = true;
          this.progress.bonusTreats += TOWER.letterChest;
          this.toast(`F-E-T-C-H in the tower! +${TOWER.letterChest} treats`, '#b8860b');
        } else this.toast(`Letter ${t.letter}! ${save.letters.length} of 5 in the tower`, '#b8860b');
        saveProgress(this.progress);
      } else {
        this.treatsGot += t.value;
        sfx.crunch();
      }
      this.updateHud();
      return false;
    });
  }

  // ---------- The summit ----------

  private summitStill = false;
  private summit?: { y: number; cx: number; ball: Img; pedestal: Img };

  /** The platform at the top, above the last ramp: the Golden Ball on its stand. */
  private buildSummit(last: Ramp): void {
    const y = last.y1 - TOWER.gapY;
    const cx = GAME_WIDTH / 2;
    const top = this.add.image(cx, y, 'tower-top').setOrigin(0.5, 220 / 300).setScale(artScale(this, 'tower-top', Math.min(1, (this.TR - this.TL + 200) / 1024))).setDepth(2);
    last.decor.push(top);
    const pedestal = this.add.image(cx, y + 2, 'tower-pedestal').setOrigin(0.5, 1).setScale(artScale(this, 'tower-pedestal', 0.8)).setDepth(3);
    const ball = this.add.image(cx, pedestal.y - pedestal.displayHeight - 22, 'tower-ball').setScale(artScale(this, 'tower-ball')).setDepth(4);
    this.tweens.add({ targets: ball, y: ball.y - 8, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const glow = this.add.image(ball.x, ball.y, 'tower-glow').setScale(artScale(this, 'tower-glow', 2.4)).setDepth(3.9).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: glow, alpha: 0.5, duration: 800, yoyo: true, repeat: -1 });
    last.decor.push(pedestal, ball, glow);
    this.summit = { y, cx, ball, pedestal };
  }

  /** From the last ramp's spring up onto the summit, then a run to the ball. */
  private toSummit(): void {
    const s = this.summit!;
    const p = this.pet;
    const r = this.ramp;
    const fx = p.x;
    const fy = p.y;
    const tx = r.x1 - r.dir * 90;
    p.ground = false;
    sfx.jump();
    this.tweens.add({ targets: r.spring, scaleY: r.spring.scaleY * 0.6, duration: 90, yoyo: true });
    this.scripted = true;
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: TOWER.springMs,
      onUpdate: (tw) => {
        const k = tw.getValue() ?? 1;
        const peak = s.y - 90;
        p.x = fx + (tx - fx) * k;
        p.y = (1 - k) * (1 - k) * fy + 2 * (1 - k) * k * peak + k * k * s.y;
      },
      onComplete: () => {
        p.y = s.y;
        p.ground = true;
        this.runToBall();
      },
    });
  }

  private runToBall(): void {
    const s = this.summit!;
    const p = this.pet;
    const dir = Math.sign(s.cx - p.x) || 1;
    const stop = s.cx - dir * 70;
    const d = Math.abs(stop - p.x);
    this.ramp = { ...this.ramp, dir: dir as 1 | -1, x0: p.x - dir * 10, x1: s.cx + dir * 400, y0: s.y, y1: s.y };
    this.tweens.add({
      targets: p,
      x: stop,
      duration: (d / TOWER.runSpeed) * 1000,
      onComplete: () => this.catchBall(),
    });
  }

  /** The Golden Ball pops up, the pet leaps and catches it: the game is won. */
  private catchBall(): void {
    const s = this.summit!;
    const p = this.pet;
    this.summitStill = true;
    this.tweens.killTweensOf(s.ball);
    sfx.whistle();
    this.tweens.add({ targets: s.ball, y: s.ball.y - 150, x: p.x + (s.cx - p.x) * 0.5, duration: 520, ease: 'Quad.easeOut' });
    this.time.delayedCall(260, () => {
      this.summitStill = false;
      const y0 = p.y;
      p.ground = false;
      // the slow-motion leap
      this.tweens.addCounter({
        from: 0,
        to: 1,
        duration: 1300,
        onUpdate: (tw) => {
          const k = tw.getValue() ?? 1;
          p.y = y0 - Math.sin(k * Math.PI) * 170;
          p.x += (s.cx - 20 - p.x) * 0.02;
          if (k > 0.42 && s.ball.visible) {
            s.ball.setVisible(false);
            starBurst(this, s.ball.x, s.ball.y, HUD - 20, 14);
            sfx.cheer();
            this.petSound();
          }
        },
        onComplete: () => {
          p.y = y0;
          p.ground = true;
          this.summitStill = true;
          this.win();
        },
      });
    });
  }

  private petSound(): void {
    if (this.choice.species === 'cat') sfx.meow();
    else sfx.bark(2);
  }

  /** The bosses line up along the summit and cheer; fireworks; then the win screen. */
  private win(): void {
    const s = this.summit!;
    this.rider?.cheer(Infinity);
    const span = Math.min(this.TR - this.TL + 160, GAME_WIDTH - 2 * SAFE_X - 80);
    FLOORS.forEach((f, i) => {
      const def = bossById(f.boss)!;
      const x = s.cx - span / 2 + (span * i) / (FLOORS.length - 1);
      if (Math.abs(x - s.cx) < 90) return;
      const pic = this.textures.exists(def.art.ride2 ?? '') ? def.art.ride2! : def.art.ride;
      const img = this.add
        .image(x, s.y - 400, pic)
        .setOrigin(0.5, 1)
        .setScale(artScale(this, pic, TOWER.sitScale))
        .setFlipX(x < s.cx)
        .setDepth(6);
      this.tweens.add({ targets: img, y: s.y + 6, duration: 500 + i * 90, ease: 'Bounce.easeOut' });
      this.tweens.add({ targets: img, y: s.y - 12, delay: 900 + i * 90, duration: 260, yoyo: true, repeat: -1, ease: 'Sine.easeOut' });
      if (i === 3 || i === 0) this.time.delayedCall(1100 + i * 150, () => speechBubble(this, i === 0 ? 'Okay, okay, you win!' : 'Champion!', () => ({ x: img.x, y: img.y - img.displayHeight }), HUD - 10, 1800));
    });
    for (let i = 0; i < 6; i++) {
      this.time.delayedCall(300 + i * 380, () => {
        starBurst(this, Phaser.Math.Between(this.TL, this.TR), s.y - Phaser.Math.Between(180, 320), HUD - 20, 12);
        sfx.ding();
      });
    }
    this.toast('You got the Golden Ball!', '#b8860b');
    this.time.delayedCall(2900, () => this.endTry(true));
  }

  // ---------- Save me and the end ----------

  private offerSaveMe(): boolean {
    if (this.saveOffered || this.phase !== 'play') return false;
    const video = rewardedReady();
    if (this.progress.bonusTreats < SAVE_ME.treats && !video) return false;
    this.saveOffered = true;
    this.freeze(true);
    const no = () => {
      this.freeze(false);
      this.endTry(false);
    };
    openSaveMe(this.host(), { price: SAVE_ME.treats, video, seconds: SAVE_ME.seconds }, {
      treats: () => {
        this.progress.bonusTreats -= SAVE_ME.treats;
        saveProgress(this.progress);
        this.saved();
      },
      video: () =>
        showRewarded((earned) => {
          track('video_reward', { placement: 'saveme', earned });
          if (!earned) return no();
          this.saved();
        }),
      no,
    });
    return true;
  }

  private saved(): void {
    this.freeze(false);
    this.savesUsed++;
    this.paws = TOWER.paws;
    this.clearThings();
    this.pet.safeUntil = this.clock + SAVE_ME.safeMs;
    this.tweens.add({ targets: this.petSprite, alpha: 0.35, duration: 150, yoyo: true, repeat: Math.floor(SAVE_ME.safeMs / 300) - 1, onComplete: () => this.petSprite.setAlpha(this.look.alpha ?? 1) });
    sfx.ding();
    this.toast('Saved! Keep climbing!', '#1f6f2a');
    this.updateHud();
  }

  private freeze(on: boolean): void {
    this.frozen = on;
    if (on) {
      this.tweens.pauseAll();
      this.time.paused = true;
      this.anims.pauseAll();
      music.pauseMusic();
    } else {
      this.tweens.resumeAll();
      this.time.paused = false;
      this.anims.resumeAll();
      music.resumeMusic();
    }
  }

  private endTry(won: boolean): void {
    if (this.phase === 'over') return;
    const climbed = this.floor;
    this.phase = 'over';
    this.clearThings();
    this.darkOn(false);
    music.stopMusic(0.6);
    const ms = Math.round(this.clock - this.startedAt);
    const p = loadProgress();
    // (the checkpoint and the letters were saved as they happened)
    const save = towerSave(p);
    p.bonusTreats += this.treatsGot;
    let chest = 0;
    let newBest = false;
    let stars = 0;
    if (won) {
      if (!champion(p)) {
        chest = TOWER.chest;
        p.bonusTreats += chest;
      }
      save.wins = (save.wins ?? 0) + 1;
      save.floor = 0;
      stars = 1 + (this.pawsLost === 0 ? 1 : 0) + (this.fromFloor === 0 && this.savesUsed === 0 ? 1 : 0);
      save.stars = Math.max(save.stars ?? 0, stars);
      if (this.fromFloor === 0 && (!save.bestMs || ms < save.bestMs)) {
        save.bestMs = ms;
        newBest = true;
      }
    }
    saveProgress(p);
    this.progress = p;
    recordRun(p, { mode: 'tower', level: 0, boss: 'tower', won, clean: won && this.pawsLost === 0, ranOff: false, meters: 0, treats: this.treatsGot, score: this.treatsGot, calls: 0, powers: 0 });
    track(won ? 'tower_won' : 'tower_lost', { floor: Math.min(climbed + 1, FLOORS.length), from: this.fromFloor + 1, ms });
    if (won) sfx.cheer();
    else {
      sfx.whistle();
      this.hint(`Out of paws on Floor ${Math.min(climbed + 1, FLOORS.length)}!`, 1600);
    }
    const res: TowerResult = {
      won,
      floor: Math.min(climbed, FLOORS.length),
      from: this.fromFloor,
      checkpoint: save.floor,
      treats: this.treatsGot,
      ms,
      bestMs: save.bestMs,
      newBest,
      pawsLost: this.pawsLost,
      saves: this.savesUsed,
      stars,
      chest,
      jar: p.bonusTreats,
      letters: save.letters ?? '',
    };
    this.time.delayedCall(won ? 300 : 1400, () => {
      if (this.sys.isActive()) openTowerEnd(this.host(), res);
    });
  }

  // ---------- Each frame ----------

  update(_t: number, delta: number): void {
    if (this.paused || this.frozen) {
      this.followCamera(0);
      return;
    }
    const dt = Math.min(delta, 50) / 1000;
    this.clock += dt * 1000;
    if (this.phase === 'play' || this.phase === 'summit') {
      if (!this.scripted) this.updatePet(dt);
      this.updateBoss(dt);
      this.updateThings(dt);
      this.updateTreats();
    }
    this.drawPet();
    this.followCamera(dt);
  }

  private followCamera(dt: number): void {
    const target = this.pet.y - 90;
    this.camY += (target - this.camY) * Math.min(1, dt * 4);
    this.cameras.main.centerOn(GAME_WIDTH / 2, this.camY);
    const top = this.camY - GAME_HEIGHT / 2;
    this.hud.setPosition(0, top);
    this.sky.setPosition(0, top);
    this.wall.setPosition(GAME_WIDTH / 2, top);
    this.wall.tilePositionY = top / this.wall.tileScaleY;
  }

  // ---------- HUD ----------

  private makeHud(): void {
    const big = { ...FONT, fontStyle: 'bold', color: '#ffffff', stroke: INK, strokeThickness: 6 };
    const cx = GAME_WIDTH / 2;
    const L = SAFE_X + 20;
    const R = GAME_WIDTH - SAFE_X - 20;
    const bone = this.add.image(L + 66, 30, 'bone').setScale(artScale(this, 'bone', 1.2)).setTint(GOLD);
    this.pawText = this.add.text(L + 30, 54, '', { ...big, fontSize: '22px' }).setOrigin(0, 0);
    this.treatText = this.add.text(L + 86, 14, '', { ...big, fontSize: '26px' });
    this.floorText = this.add.text(cx, 8, '', { ...big, fontSize: '24px' }).setOrigin(0.5, 0);
    this.dodgeText = this.add.text(cx, 40, '', { ...big, fontSize: '18px', strokeThickness: 5 }).setOrigin(0.5, 0);
    const hintStyle = { ...FONT, fontStyle: 'bold', color: '#fff8e8', stroke: INK, strokeThickness: 6, align: 'center' };
    this.hintText = this.add.text(cx, 190, '', { ...hintStyle, fontSize: '26px', lineSpacing: 6 }).setOrigin(0.5);
    this.toastText = this.add.text(cx, 96, '', { ...hintStyle, fontSize: '22px' }).setOrigin(0.5).setAlpha(0);
    this.bannerText = this.add.text(cx, 150, '', { ...hintStyle, fontSize: '30px', lineSpacing: 4 }).setOrigin(0.5).setAlpha(0);
    this.pauseText = this.add.text(cx, 250, `Paused\n${this.say('Tap', 'Click or press Space')} to keep going`, { ...hintStyle, fontSize: '32px' }).setOrigin(0.5).setVisible(false);
    const button = (x: number, label: string, onTap: (b: Phaser.GameObjects.Text) => void) => {
      const b = this.add.text(x, 30, label, { ...FONT, fontSize: '26px' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      b.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
        e.stopPropagation();
        this.uiTap = true;
        sfx.unlock();
        onTap(b);
      });
      return b;
    };
    const pauseBtn = button(L + 4, '⏸️', () => this.togglePause());
    const sound = button(R - 4, music.soundIcon(), (b) => {
      const mode = music.nextSoundMode();
      b.setText(mode.icon);
      this.toast(mode.say, '#fff8e8');
    });
    this.hud = this.add
      .container(0, 0, [bone, this.pawText, this.treatText, this.floorText, this.dodgeText, this.hintText, this.toastText, this.bannerText, this.pauseText, pauseBtn, sound])
      .setDepth(HUD);
    this.pawText.setX(L - 4);
  }

  private updateHud(): void {
    if (!this.pawText) return;
    this.pawText.setText(`${'🐾'.repeat(Math.max(0, this.paws))}${'·'.repeat(Math.max(0, TOWER.paws - this.paws))}`);
    this.treatText.setText(`${this.treatsGot}`);
    const f = Math.min(this.floor, FLOORS.length - 1);
    const def = bossById(FLOORS[f].boss)!;
    this.floorText.setText(this.floor >= FLOORS.length ? 'The summit!' : `Floor ${this.floor + 1} of ${FLOORS.length} · ${def.short}`);
    const b = this.boss;
    if (b && b.mode !== 'out' && this.floor < FLOORS.length) {
      const left = Math.max(0, b.need - b.dodged);
      this.dodgeText.setText(left ? `Dodge ${left} more` : `${def.short} is dizzy!`);
    } else this.dodgeText.setText('');
  }

  private hint(text: string, ms?: number): void {
    this.tweens.killTweensOf(this.hintText);
    this.hintText.setText(text).setAlpha(1);
    if (ms) this.tweens.add({ targets: this.hintText, alpha: 0, delay: ms, duration: 400 });
  }

  private toast(text: string, color: string): void {
    this.tweens.killTweensOf(this.toastText);
    this.toastText.setText(text).setColor(color === '#fff8e8' ? color : '#fff8e8').setAlpha(1);
    this.toastText.setStroke(color === '#fff8e8' ? INK : color, 6);
    this.tweens.add({ targets: this.toastText, alpha: 0, delay: 1800, duration: 500 });
  }

  private banner(title: string, sub: string): void {
    this.tweens.killTweensOf(this.bannerText);
    this.bannerText.setText(`${title}\n${sub}`).setAlpha(0).setScale(0.6);
    this.tweens.add({ targets: this.bannerText, alpha: 1, scale: 1, duration: 300, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.bannerText, alpha: 0, delay: 1900, duration: 500 });
  }

  // ---------- Input ----------

  private begin(): void {
    if (this.phase !== 'ready') return;
    this.phase = 'play';
    this.startedAt = this.clock;
    this.hintText.setAlpha(0);
    track('tower_start', { floor: this.fromFloor + 1 });
    this.startFloor();
  }

  private setupInput(): void {
    const kb = this.input.keyboard;
    kb?.on('keydown', (e: KeyboardEvent) => {
      sfx.unlock();
      if (cardsOpen() || e.repeat) return;
      if (this.paused) {
        if (e.code === 'Space') this.resume();
        return;
      }
      if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) {
        if (this.phase === 'ready') this.begin();
        else this.jump();
      }
      if (['ArrowDown', 'KeyS'].includes(e.code)) this.slide();
    });
    kb?.on('keydown-P', () => !cardsOpen() && this.togglePause());
    kb?.on('keydown-ESC', () => !cardsOpen() && this.togglePause());
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      sfx.unlock();
      if (this.uiTap) {
        this.uiTap = false;
        return;
      }
      if (cardsOpen() || this.phase === 'over') return;
      if (this.paused) {
        this.resume();
        return;
      }
      if (this.phase === 'ready') {
        this.begin();
        return;
      }
      this.touch = { x: p.x, y: p.y, handled: false };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const t = this.touch;
      if (!t || t.handled || !p.isDown) return;
      const dy = (p.y - t.y) / RENDER_SCALE;
      const dx = (p.x - t.x) / RENDER_SCALE;
      if (Math.abs(dy) < 24 || Math.abs(dy) < Math.abs(dx)) return;
      t.handled = true;
      if (dy > 0) this.slide();
      else this.jump();
    });
    this.input.on('pointerup', () => {
      const t = this.touch;
      this.touch = undefined;
      if (t && !t.handled) this.jump();
    });
    const autoPause = () => {
      if (document.hidden) this.pause();
    };
    document.addEventListener('visibilitychange', autoPause);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener('visibilitychange', autoPause);
      kb?.removeAllListeners('keydown');
      kb?.removeAllListeners('keydown-P');
      kb?.removeAllListeners('keydown-ESC');
      this.input.removeAllListeners();
    });
  }

  private togglePause(): void {
    if (this.paused) this.resume();
    else this.pause();
  }

  private pause(): void {
    if (this.paused || this.frozen || this.phase === 'over' || this.phase === 'ready') return;
    this.paused = true;
    music.pauseMusic();
    this.tweens.pauseAll();
    this.anims.pauseAll();
    this.time.paused = true;
    this.pauseText.setVisible(true);
  }

  private resume(): void {
    if (!this.paused) return;
    this.paused = false;
    music.resumeMusic();
    this.tweens.resumeAll();
    this.anims.resumeAll();
    this.time.paused = false;
    this.pauseText.setVisible(false);
  }

  // ---------- Cards ----------

  private host(): CardHost {
    return {
      choice: () => this.choice,
      setChoice: (c) => {
        this.choice = c;
        savePet(c);
        this.applyPet();
        if (queuePetArt(this, c)) {
          this.load.once(Phaser.Loader.Events.COMPLETE, () => this.sys.isActive() && this.applyPet());
          this.load.start();
        }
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
        this.scene.start('game', { level: lvl, auto: true });
      },
      playBonus: (after) => {
        closeCards();
        saveProgress(this.progress);
        this.scene.start('bonus', { after });
      },
      playBoss: (id) => {
        const b = bossById(id);
        if (!b) return;
        closeCards();
        this.progress.current = b.after;
        saveProgress(this.progress);
        savePet(this.choice);
        this.scene.start('game', { level: b.after, boss: id, auto: true });
      },
      playDaily: () => {
        closeCards();
        saveProgress(this.progress);
        savePet(this.choice);
        this.scene.start('game', { level: todaysRun(this.progress).level, daily: true, auto: true });
      },
      playTower: () => {
        closeCards();
        saveProgress(this.progress);
        savePet(this.choice);
        this.scene.restart({ auto: true });
      },
    };
  }

  /** (for the debug tools) */
  get debug(): { floor: number; boss?: string; mode?: string; paws: number; x: number; y: number; ramp: number; phase: string } {
    return { floor: this.floor, boss: this.boss?.def.id, mode: this.boss?.mode, paws: this.paws, x: Math.round(this.pet.x), y: Math.round(this.pet.y), ramp: this.ramp?.n, phase: this.phase };
  }

  /** (for the debug tools) a hand to test it: true to jump, 'slide' to slide */
  press(what: 'jump' | 'slide'): void {
    if (this.phase === 'ready') this.begin();
    else if (what === 'jump') this.jump();
    else this.slide();
  }

  /** (for tests) where the dangers are around the pet */
  peek(): { x: number; y: number; w: number; h: number; kind: string; state: string; dx: number; lift: number }[] {
    return this.things.filter((t) => !t.dead && t.ramp === this.ramp).map((t) => ({ x: t.x, y: t.y, w: t.w, h: t.h, kind: t.kind, state: t.state, dx: (t.x - this.pet.x) * this.ramp.dir, lift: t.state === 'fly' ? t.lift : 0 }));
  }

  /** (for tests) the dizzy boss's distance ahead, or undefined */
  dizzyAhead(): number | undefined {
    const b = this.boss;
    return b && b.mode === 'dizzy' && b.ramp === this.ramp ? (b.x - this.pet.x) * this.ramp.dir : undefined;
  }

}

function easeInOut(k: number): number {
  return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
}

function mixRgb(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
