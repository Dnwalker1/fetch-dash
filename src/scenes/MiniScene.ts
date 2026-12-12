import Phaser from 'phaser';
import { connectStore } from '../store';
import { markArt, queueArt } from '../art/artFiles';
import { MINI_GROUND, paintMiniArt } from '../art/bonusArt2';
import { artScale } from '../art/paint';
import { petFrameUrls, petLookFor, queuePetArt, type PetLook } from '../art/petLook';
import { SlothRider, queueSloth } from '../art/rider';
import { SIZE_SCALE, loadPet, savePet, type PetChoice } from '../art/pets';
import { paintTreats } from '../art/props';
import * as sfx from '../audio/sfx';
import * as music from '../audio/music';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE, SAFE_X } from '../config';
import { cap, displayName, loadHero } from '../hero/store';
import { bossById } from '../bosses';
import { todaysRun } from '../daily';
import { BONUS_NAMES, loadProgress, saveProgress, type BonusKind, type Progress } from '../levels';
import { recordBonus } from '../awards';
import { cardsOpen, closeCards, openBonusEnd, type CardHost } from '../ui/cards';

/**
 * The side-on bonus games (3 December): one short round each, played with
 * the pet seen from the side, as in the runner.
 *
 *   rain      Treat Rain (after Wild Trails): run left and right to catch the
 *             treats falling from the sky; dodge the broccoli and the bath sponges.
 *   firefly   Firefly Catch (after Farm and Mountains): a night lawn; jump to
 *             catch the fireflies drifting about. The gold ones are worth more.
 *   snowdig   Snow Dig (after Winter Nights): stop on a snow pile and the pet
 *             digs; toys and treats are buried in them.
 *   flirt     Flirt Pole (dogs) / Feather Wand (cats) (after Big City): drag
 *             the toy around; the pet chases it and pounces, and grabs the
 *             stars it runs through on the way.
 *
 * Controls: hold a finger (or the mouse) to one side and the pet runs that
 * way; a quick tap jumps. Keys: arrows or A/D to run, Space or Up to jump.
 * In Flirt Pole the finger or mouse moves the toy instead (the arrow keys too).
 *
 * TEXTURES (code stand-ins in src/art/bonusArt2.ts until the paintings come):
 *   mini-rain-bg, mini-firefly-bg, mini-snow-bg, mini-flirt-bg   1280 x 540, the ground from y 462
 *   broccoli 32x36, sponge 34x26, snow-mound 90x34, toy-duck 30x28, toy-ring 30x30, toy-rope 34x22,
 *   lure-pom 28x28, lure-feather 26x40, mini-star 28x28, mini-glow 40x40
 * Shared with the runner: bone, fish, shadow.
 */
export type MiniKind = 'rain' | 'firefly' | 'snowdig' | 'flirt';
export const MINI_TEXTURES = [
  'mini-rain-bg', 'mini-firefly-bg', 'mini-snow-bg', 'mini-flirt-bg', 'broccoli', 'sponge', 'snow-mound',
  'toy-duck', 'toy-ring', 'toy-rope', 'lure-pom', 'lure-feather', 'mini-star', 'mini-glow',
];

type Img = Phaser.GameObjects.Image;
type Point = { x: number; y: number };

export const MINI = {
  roundSeconds: 45,
  gravity: 2100,
  jumpVelocity: -930,
  runSpeed: 400,
  accel: 2400,
  /** a touch shorter than this (ms) and moved less than `tapMove` px is a jump */
  tapMs: 220,
  tapMove: 14,
  rain: {
    everyMs: [520, 300] as [number, number], // start of the round to the end
    fall: [150, 260] as [number, number],
    golden: 0.1,
    yuck: 0.17,
    goldenTreats: 5,
    dizzyMs: 900,
    streak: { length: 10, bonus: 5 },
  },
  firefly: { count: 5, plain: 1, gold: 4, goldShare: 0.15, low: 215, high: 330 },
  snowdig: { mounds: 4, digMs: 850, toy: 5, treats: 3, golden: 10, goldenShare: 0.12, backMs: 1100 },
  flirt: { pounce: 4, star: 2, stars: 5, travel: 260, holdMs: 1200, follow: 9 },
};

const HUD = 2000;
const FONT = { fontFamily: 'Arial, sans-serif', resolution: RENDER_SCALE };
const INK = '#16202a';
const GROUND = MINI_GROUND;
const L = SAFE_X + 30;
const R = GAME_WIDTH - SAFE_X - 30;

interface Thing {
  img: Img;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: string;
  /** phase for drifting and swaying */
  t: number;
  value: number;
  dead?: boolean;
}

interface Mound {
  img: Img;
  x: number;
  dig: number;
  /** what's inside */
  prize: 'toy' | 'treats' | 'golden';
  active: boolean;
  backAt: number;
}

export class MiniScene extends Phaser.Scene {
  private game_!: MiniKind;
  private after?: number;
  private progress!: Progress;
  private choice!: PetChoice;
  private look!: PetLook;
  private sizeF = 1;
  private frameCache = new Map<string, string[]>();

  private phase: 'ready' | 'play' | 'over' = 'ready';
  private paused = false;
  private clock = 0;
  private timeLeft = 0;
  private uiTap = false;

  private pet = { x: 0, y: GROUND, vx: 0, vy: 0, face: 1, ground: true, dizzyUntil: 0 };
  private petSprite!: Phaser.GameObjects.Sprite;
  /** the sloth on the pet's head, if the player brought him along */
  private rider?: SlothRider;
  private petMarks: Phaser.GameObjects.Sprite[] = [];
  private petShadow!: Img;

  private things: Thing[] = [];
  private mounds: Mound[] = [];
  private nextDrop = 0;
  private digG!: Phaser.GameObjects.Graphics;
  private lure?: { img: Img; x: number; y: number; tx: number; ty: number; travel: number; heldUntil: number; lx: number; ly: number };
  private lineG!: Phaser.GameObjects.Graphics;

  // input
  private keys!: Record<'LEFT' | 'RIGHT' | 'UP' | 'DOWN' | 'W' | 'A' | 'S' | 'D' | 'SPACE', Phaser.Input.Keyboard.Key>;
  private touch?: { id: number; x: number; y: number; x0: number; y0: number; at: number };

  // score
  private total = 0;
  private counts: Record<string, number> = {};
  private run = 0;

  // HUD
  private timerText!: Phaser.GameObjects.Text;
  private treatText!: Phaser.GameObjects.Text;
  private countText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;
  private pauseText!: Phaser.GameObjects.Text;

  constructor() {
    super({ key: 'mini', physics: { arcade: { gravity: { x: 0, y: 0 } } } });
  }

  preload(): void {
    queuePetArt(this, loadPet());
    queueSloth(this);
    queueArt(this, ['bone', 'fish', 'shadow', ...MINI_TEXTURES]);
  }

  create(data?: { after?: number; game?: BonusKind }): void {
    const g = data?.game;
    this.game_ = g === 'rain' || g === 'firefly' || g === 'snowdig' || g === 'flirt' ? g : 'rain';
    this.after = data?.after;
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.progress = loadProgress();
    // treat packs bought in the app are added to this scene's progress (store.ts)
    connectStore(() => this.progress);
    this.choice = loadPet();
    this.phase = 'ready';
    this.paused = false;
    this.clock = 0;
    this.timeLeft = MINI.roundSeconds * 1000;
    this.things = [];
    this.mounds = [];
    this.nextDrop = 0;
    this.lure = undefined;
    this.touch = undefined;
    this.total = 0;
    this.counts = {};
    this.run = 0;

    markArt(this);
    paintTreats(this);
    paintMiniArt(this);

    const bg = { rain: 'mini-rain-bg', firefly: 'mini-firefly-bg', snowdig: 'mini-snow-bg', flirt: 'mini-flirt-bg' }[this.game_];
    this.add.image(GAME_WIDTH / 2, 0, bg).setOrigin(0.5, 0).setScale(artScale(this, bg)).setDepth(-30);
    this.digG = this.add.graphics().setDepth(HUD - 20);
    this.lineG = this.add.graphics().setDepth(5);

    this.pet = { x: GAME_WIDTH / 2, y: GROUND, vx: 0, vy: 0, face: 1, ground: true, dizzyUntil: 0 };
    this.petShadow = this.add.image(this.pet.x, GROUND + 2, 'shadow').setDepth(1).setAlpha(0.8);
    this.petSprite = this.add.sprite(this.pet.x, GROUND, 'shadow').setDepth(10);
    this.petMarks = [];
    this.applyPet();

    if (this.game_ === 'firefly') for (let i = 0; i < MINI.firefly.count; i++) this.addFirefly(true);
    if (this.game_ === 'snowdig') {
      for (let i = 0; i < MINI.snowdig.mounds; i++) this.addMound(L + 60 + ((R - L - 120) * (i + 0.5)) / MINI.snowdig.mounds);
      this.add
        .particles(GAME_WIDTH / 2, -10, this.flake(), {
          x: { min: -GAME_WIDTH / 2, max: GAME_WIDTH / 2 },
          speedY: { min: 30, max: 70 },
          speedX: { min: -20, max: 20 },
          scale: { min: 0.5, max: 1 },
          alpha: 0.85,
          lifespan: 9000,
          frequency: 90,
        })
        .setDepth(20);
    }
    if (this.game_ === 'flirt') {
      const key = this.cat ? 'lure-feather' : 'lure-pom';
      const x = GAME_WIDTH / 2 + 220;
      const y = GROUND - 30;
      this.lure = { img: this.add.image(x, y, key).setScale(artScale(this, key, 1.3)).setDepth(12), x, y, tx: x, ty: y, travel: 0, heldUntil: 0, lx: x, ly: y };
      for (let i = 0; i < MINI.flirt.stars; i++) this.addStar();
    }

    this.makeHud();
    this.setupInput();
    this.hint(this.startHint(), '#fff8e8');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      closeCards();
      music.stopMusic(0.2);
    });
  }

  /** A snowflake: a soft white dot. */
  private flake(): string {
    if (!this.textures.exists('mini-flake')) {
      const g = this.make.graphics({}, false);
      g.fillStyle(0xffffff, 0.5).fillCircle(5, 5, 5);
      g.fillStyle(0xffffff, 1).fillCircle(5, 5, 3);
      g.generateTexture('mini-flake', 10, 10);
      g.destroy();
    }
    return 'mini-flake';
  }

  private get cat(): boolean {
    return this.choice.species === 'cat';
  }

  private get name(): string {
    return displayName(loadHero(), this.choice.species);
  }

  private get title(): string {
    return this.game_ === 'flirt' && this.cat ? 'Feather Wand' : BONUS_NAMES[this.game_];
  }

  private startHint(): string {
    const touch = this.sys.game.device.input.touch;
    const move = touch ? 'Hold a finger to one side to run, tap to jump' : 'Arrow keys to run, Space to jump';
    switch (this.game_) {
      case 'rain':
        return `Catch the falling treats!\nDodge the ${this.cat ? 'broccoli and sponges' : 'broccoli and bath sponges'}\n${move}`;
      case 'firefly':
        return `Jump to catch the fireflies!\nGold ones are worth more\n${move}`;
      case 'snowdig':
        return `Stop on a snow pile to dig!\nToys and treats are buried in the snow\n${move}`;
      case 'flirt':
        return `${touch ? 'Drag' : 'Move'} the ${this.cat ? 'feather' : 'toy'} and ${cap(this.name)} chases it!\nRun it through the stars, then let ${cap(this.name)} pounce\n${touch ? '' : 'Mouse or arrow keys'}`;
    }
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
        this.scene.restart({ after: after ?? this.after, game: this.game_ });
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
      playTower: () => {
        closeCards();
        saveProgress(this.progress);
        savePet(this.choice);
        this.scene.start('tower', { auto: true });
      },
      playDaily: () => {
        closeCards();
        saveProgress(this.progress);
        savePet(this.choice);
        this.scene.start('game', { level: todaysRun(this.progress).level, daily: true, auto: true });
      },
    };
  }

  // ---------- The pet ----------

  private applyPet(): void {
    this.look = petLookFor(this, this.choice);
    this.sizeF = SIZE_SCALE[this.choice.size];
    const sp = this.petSprite;
    sp.setTexture(this.look.idle, this.look.stand).setOrigin(this.look.originX, 1).clearTint();
    if (this.look.tint !== undefined) sp.setTint(this.look.tint);
    this.petMarks.forEach((m) => m.destroy());
    this.petMarks = this.look.marks.map((k) => this.add.sprite(sp.x, sp.y, k.run, 0).setOrigin(this.look.originX, 1));
    this.rider?.destroy();
    this.rider = new SlothRider(this);
    this.rider.setup(this.choice, this.look.idle, this.look.stand);
  }

  /** Which way the player wants the pet to run: -1, 0 or 1, and how hard (0 to 1). */
  private wish(): number {
    if (this.game_ === 'flirt') return this.chaseLure();
    const k = this.keys;
    const kx = (k.RIGHT.isDown || k.D.isDown ? 1 : 0) - (k.LEFT.isDown || k.A.isDown ? 1 : 0);
    if (kx) return kx;
    const t = this.touch;
    if (t && this.clock - t.at > MINI.tapMs * 0.6) {
      const dx = t.x - this.pet.x;
      if (Math.abs(dx) < 12) return 0;
      return Phaser.Math.Clamp(dx / 60, -1, 1);
    }
    return 0;
  }

  /** Flirt Pole: the pet runs after the toy, and leaps for it when it's up high and close. */
  private chaseLure(): number {
    const l = this.lure!;
    if (this.clock < l.heldUntil) return 0;
    if (l.travel < MINI.flirt.travel && this.counts.pounce) return 0; // waits for the toy to move again
    const dx = l.x - this.pet.x;
    const near = Math.abs(dx) < 90 * this.sizeF;
    if (near && this.pet.ground && l.y < GROUND - 70 * this.sizeF && Math.abs(dx) < 130) this.jump(0.75 + Math.min(0.35, (GROUND - l.y) / 600));
    if (Math.abs(dx) < 8) return 0;
    return Phaser.Math.Clamp(dx / 70, -1, 1);
  }

  private jump(power = 1): void {
    const p = this.pet;
    if (!p.ground || this.clock < p.dizzyUntil || this.phase === 'over') return;
    p.vy = MINI.jumpVelocity * power;
    p.ground = false;
    sfx.jump();
    this.begin();
  }

  private updatePet(dt: number): void {
    const p = this.pet;
    const dizzy = this.clock < p.dizzyUntil;
    const want = this.phase === 'over' || dizzy ? 0 : this.wish();
    const target = want * MINI.runSpeed;
    const most = MINI.accel * dt * (p.ground ? 1 : 0.6);
    p.vx += Phaser.Math.Clamp(target - p.vx, -most, most);
    p.x = Phaser.Math.Clamp(p.x + p.vx * dt, L, R);
    if (p.x === L || p.x === R) p.vx = 0;
    if (!p.ground) {
      p.vy += MINI.gravity * dt;
      p.y += p.vy * dt;
      if (p.y >= GROUND) {
        p.y = GROUND;
        p.vy = 0;
        p.ground = true;
      }
    }
    if (Math.abs(p.vx) > 30) p.face = Math.sign(p.vx);
    if (want && this.phase === 'ready' && this.game_ !== 'flirt') this.begin();
  }

  private drawPet(): void {
    const p = this.pet;
    const sp = this.petSprite;
    const look = this.look;
    const base = look.scale * this.sizeF;
    const dizzy = this.clock < p.dizzyUntil;
    sp.setPosition(p.x, p.y).setScale(base).setFlipX(p.face < 0);
    sp.setOrigin(p.face < 0 ? 1 - look.originX : look.originX, 1);
    sp.setAngle(dizzy ? Math.sin(this.clock / 60) * 8 : 0);
    const digging = this.digging();
    if (!p.ground) {
      sp.anims.stop();
      sp.setTexture(look.jump);
    } else if (Math.abs(p.vx) > 25 || digging) {
      if (!sp.anims.isPlaying || sp.anims.currentAnim?.key !== look.anim) sp.play(look.anim);
      // digging: paws going fast on the spot
      sp.anims.timeScale = digging ? 1.8 : Phaser.Math.Clamp(Math.abs(p.vx) / MINI.runSpeed, 0.5, 1.1);
    } else {
      if (sp.anims.isPlaying) sp.anims.stop();
      if (sp.texture.key !== look.idle) sp.setTexture(look.idle, look.stand);
    }
    const air = GROUND - p.y;
    this.petShadow
      .setPosition(p.x, GROUND + 2)
      .setScale(artScale(this, 'shadow', this.sizeF * Math.max(0.4, 1 - air / 260)))
      .setAlpha(0.8 * Math.max(0.4, 1 - air / 300));
    this.petMarks.forEach((m, i) => {
      const k = look.marks[i];
      if (sp.texture.key === look.jump) m.setTexture(k.jump);
      else m.setTexture(k.run, sp.frame.name);
      m.setPosition(sp.x, sp.y).setOrigin(sp.originX, 1).setScale(sp.scaleX, sp.scaleY).setAngle(sp.angle).setFlipX(sp.flipX).setDepth(sp.depth + 0.01 * (i + 1));
      m.setAlpha(k.alpha ?? 1);
      if (k.tint !== undefined) m.setTint(k.tint);
      else m.clearTint();
    });
    // arms up on a jump; before the first move, standing still, he points the way ("go!")
    const still = p.ground && Math.abs(p.vx) <= 25 && !digging;
    this.rider?.sync(sp, sp.texture.key === look.jump ? 'jump' : this.phase === 'ready' && still ? 'point' : 'side');
  }

  /** The pet's head (what catches things): a circle near the front top of the picture. */
  private head(): Point & { r: number } {
    const sp = this.petSprite;
    const h = sp.displayHeight;
    return { x: this.pet.x + this.pet.face * sp.displayWidth * 0.22, y: this.pet.y - h * 0.62, r: Math.max(26, h * 0.42) };
  }

  /** The pet's whole body, for catching falling treats. */
  private body(): Phaser.Geom.Rectangle {
    const sp = this.petSprite;
    const w = sp.displayWidth * 0.8;
    const h = sp.displayHeight * 0.95;
    return new Phaser.Geom.Rectangle(this.pet.x - w / 2, this.pet.y - h, w, h);
  }

  // ---------- Treat Rain ----------

  private updateRain(dt: number): void {
    const cfg = MINI.rain;
    if (this.phase === 'play' && this.clock >= this.nextDrop) {
      const share = 1 - this.timeLeft / (MINI.roundSeconds * 1000);
      this.nextDrop = this.clock + Phaser.Math.Linear(cfg.everyMs[0], cfg.everyMs[1], share) * Phaser.Math.FloatBetween(0.7, 1.3);
      const r = Math.random();
      const kind = r < cfg.yuck ? (Math.random() < 0.5 ? 'broccoli' : 'sponge') : r < cfg.yuck + cfg.golden ? 'golden' : 'treat';
      const key = kind === 'golden' || kind === 'treat' ? (this.cat ? 'fish' : 'bone') : kind;
      const x = Phaser.Math.FloatBetween(L + 10, R - 10);
      const img = this.add.image(x, -30, key).setScale(artScale(this, key, kind === 'golden' ? 2.3 : kind === 'treat' ? 2 : 1.4)).setDepth(8);
      if (kind === 'golden') img.setTint(0xffd23f);
      const fall = Phaser.Math.Linear(cfg.fall[0], cfg.fall[1], share) * Phaser.Math.FloatBetween(0.85, 1.15);
      this.things.push({ img, x, y: -30, vx: 0, vy: fall, kind, t: Math.random() * 6, value: kind === 'golden' ? cfg.goldenTreats : 1 });
    }
    const body = this.body();
    for (const t of this.things) {
      t.t += dt;
      t.y += t.vy * dt;
      const sway = Math.sin(t.t * 2.4) * 18;
      t.img.setPosition(t.x + sway, t.y).setAngle(Math.sin(t.t * 3) * 14);
      if (t.y >= GROUND - 6) {
        // missed: it lands and fades
        t.dead = true;
        this.tweens.add({ targets: t.img, alpha: 0, y: GROUND - 2, duration: 350, onComplete: () => t.img.destroy() });
        continue;
      }
      if (this.phase !== 'play' || !body.contains(t.x + sway, t.y)) continue;
      t.dead = true;
      t.img.destroy();
      if (t.kind === 'broccoli' || t.kind === 'sponge') {
        this.pet.dizzyUntil = this.clock + cfg.dizzyMs;
        this.run = 0;
        this.count('yuck');
        sfx.bonk();
        this.pop(t.x, t.y - 20, t.kind === 'broccoli' ? 'Yuck, broccoli!' : 'Bath time? No!', '#9ae86a', 22);
        continue;
      }
      this.count(t.kind);
      this.addTreats(t.value);
      this.pop(t.x, t.y - 20, `+${t.value}`, '#ffd23f', t.kind === 'golden' ? 28 : 22);
      if (t.kind === 'golden') sfx.ding();
      else sfx.crunch();
      this.run++;
      if (this.run >= cfg.streak.length) {
        this.run = 0;
        this.count('streak');
        this.addTreats(cfg.streak.bonus);
        this.toast(`${cfg.streak.length} in a row! +${cfg.streak.bonus}`, '#ffb547');
        this.rider?.cheer(2000);
        sfx.cheer();
      }
    }
    this.things = this.things.filter((t) => !t.dead);
  }

  // ---------- Firefly Catch ----------

  private addFirefly(anywhere = false): void {
    const cfg = MINI.firefly;
    const gold = Math.random() < cfg.goldShare;
    const fromLeft = Math.random() < 0.5;
    const x = anywhere ? Phaser.Math.FloatBetween(L, R) : fromLeft ? L - 30 : R + 30;
    const y = Phaser.Math.FloatBetween(cfg.low, cfg.high);
    const img = this.add.image(x, y, 'mini-glow').setDepth(9).setBlendMode(Phaser.BlendModes.ADD);
    img.setScale(artScale(this, 'mini-glow', gold ? 1.2 : 0.95));
    if (gold) img.setTint(0xffd23f);
    const speed = Phaser.Math.FloatBetween(40, 90) * (gold ? 1.5 : 1);
    this.things.push({ img, x, y, vx: anywhere ? (Math.random() < 0.5 ? -speed : speed) : fromLeft ? speed : -speed, vy: 0, kind: gold ? 'gold' : 'fly', t: Math.random() * 6, value: gold ? cfg.gold : cfg.plain });
  }

  private updateFireflies(dt: number): void {
    const h = this.head();
    for (const t of this.things) {
      t.t += dt;
      t.x += t.vx * dt;
      // a lazy loop up and down as it goes, and a blink
      const y = t.y + Math.sin(t.t * 1.7) * 34 + Math.sin(t.t * 4.1) * 8;
      t.img.setPosition(t.x, y).setAlpha(0.55 + 0.45 * Math.abs(Math.sin(t.t * 2.6)));
      if (t.x < L - 60 || t.x > R + 60) {
        t.dead = true;
        t.img.destroy();
        continue;
      }
      if (this.phase !== 'play' && this.phase !== 'ready') continue;
      if (Math.hypot(t.x - h.x, y - h.y) > h.r + 10) continue;
      t.dead = true;
      this.begin();
      this.count(t.kind);
      this.addTreats(t.value);
      this.pop(t.x, y - 24, `+${t.value}`, t.kind === 'gold' ? '#ffd23f' : '#d8ff8a', t.kind === 'gold' ? 28 : 22);
      if (t.kind === 'gold') sfx.ding();
      else sfx.crunch();
      this.tweens.add({ targets: t.img, scale: t.img.scale * 2, alpha: 0, duration: 260, onComplete: () => t.img.destroy() });
    }
    this.things = this.things.filter((t) => !t.dead);
    while (this.things.length < MINI.firefly.count) this.addFirefly();
  }

  // ---------- Snow Dig ----------

  private addMound(x: number): void {
    const cfg = MINI.snowdig;
    const img = this.add.image(x, GROUND + 6, 'snow-mound').setOrigin(0.5, 1).setScale(artScale(this, 'snow-mound', 1.3)).setDepth(6);
    const r = Math.random();
    const prize: Mound['prize'] = r < cfg.goldenShare ? 'golden' : r < 0.6 ? 'toy' : 'treats';
    this.mounds.push({ img, x, dig: 0, prize, active: true, backAt: 0 });
  }

  /** The pet is standing still on a snow pile. */
  private digging(): Mound | undefined {
    if (this.game_ !== 'snowdig' || this.phase === 'over' || !this.pet.ground || Math.abs(this.pet.vx) > 40) return undefined;
    return this.mounds.find((m) => m.active && Math.abs(m.x - this.pet.x) < 46);
  }

  private updateSnow(dt: number): void {
    const cfg = MINI.snowdig;
    const g = this.digG.clear();
    const m = this.digging();
    if (m) {
      this.begin();
      m.dig += (dt * 1000) / cfg.digMs;
      // snow flies up behind the pet as it digs
      if (Math.random() < 0.5) this.puff(m.x - this.pet.face * 14, GROUND - 8, 0xffffff, 3);
      m.img.setScale(artScale(this, 'snow-mound', 1.3 * (1 - 0.35 * m.dig)));
      const w = 70;
      g.fillStyle(0x16202a, 0.5).fillRoundedRect(m.x - w / 2, GROUND - 130, w, 10, 5);
      g.fillStyle(0x8ad8ff, 1).fillRoundedRect(m.x - w / 2, GROUND - 130, Math.max(10, w * Math.min(1, m.dig)), 10, 5);
      if (m.dig >= 1) this.dugUp(m);
    }
    for (const mound of this.mounds) {
      if (!mound.active && this.clock >= mound.backAt) {
        // a new pile somewhere away from the pet and the other piles
        let x = mound.x;
        for (let i = 0; i < 30; i++) {
          x = Phaser.Math.FloatBetween(L + 50, R - 50);
          if (Math.abs(x - this.pet.x) > 120 && this.mounds.every((o) => o === mound || !o.active || Math.abs(o.x - x) > 130)) break;
        }
        mound.img.destroy();
        this.mounds.splice(this.mounds.indexOf(mound), 1);
        this.addMound(x);
        const fresh = this.mounds[this.mounds.length - 1];
        fresh.img.setScale(0);
        this.tweens.add({ targets: fresh.img, scale: artScale(this, 'snow-mound', 1.3), duration: 260, ease: 'Back.easeOut' });
        break;
      }
    }
    // dug-up toys pop up and fall back
    for (const t of this.things) {
      t.t += dt;
      t.vy += MINI.gravity * 0.6 * dt;
      t.y = Math.min(GROUND - 10, t.y + t.vy * dt);
      t.x += t.vx * dt;
      t.img.setPosition(t.x, t.y).setAngle(t.img.angle + t.vx * dt * 2);
      if (t.t > 1.1 && !t.dead) {
        t.dead = true;
        this.tweens.add({ targets: t.img, alpha: 0, y: t.y - 20, duration: 300, onComplete: () => t.img.destroy() });
      }
    }
    this.things = this.things.filter((t) => !t.dead);
  }

  private dugUp(m: Mound): void {
    const cfg = MINI.snowdig;
    m.active = false;
    m.backAt = this.clock + cfg.backMs;
    m.img.setVisible(false);
    for (let i = 0; i < 10; i++) this.puff(m.x + Phaser.Math.Between(-30, 30), GROUND - 10, 0xffffff, 5);
    const value = m.prize === 'golden' ? cfg.golden : m.prize === 'toy' ? cfg.toy : cfg.treats;
    const key = m.prize === 'toy' ? Phaser.Utils.Array.GetRandom(['toy-duck', 'toy-ring', 'toy-rope']) : this.cat ? 'fish' : 'bone';
    const img = this.add.image(m.x, GROUND - 20, key).setScale(artScale(this, key, m.prize === 'golden' ? 1.8 : 1.5)).setDepth(9);
    if (m.prize === 'golden') img.setTint(0xffd23f);
    this.things.push({ img, x: m.x, y: GROUND - 20, vx: Phaser.Math.Between(-40, 40), vy: -620, kind: m.prize, t: 0, value });
    this.count(m.prize);
    this.addTreats(value);
    const say = m.prize === 'golden' ? `Golden ${this.cat ? 'fish' : 'bone'}! +${value}` : m.prize === 'toy' ? `A toy! +${value}` : `Treats! +${value}`;
    this.pop(m.x, GROUND - 160, say, m.prize === 'golden' ? '#ffd23f' : '#fff8e8', m.prize === 'treats' ? 22 : 26);
    if (m.prize === 'treats') sfx.crunch();
    else sfx.ding();
    if (m.prize !== 'treats') {
      this.rider?.cheer(m.prize === 'golden' ? 1500 : 1000);
      if (this.cat) sfx.meow();
      else sfx.bark(1);
    }
  }

  // ---------- Flirt Pole / Feather Wand ----------

  private addStar(): void {
    const x = Phaser.Math.FloatBetween(L + 40, R - 40);
    const y = Phaser.Math.FloatBetween(GROUND - 190, GROUND - 40);
    const img = this.add.image(x, y, 'mini-star').setScale(0).setDepth(9);
    this.tweens.add({ targets: img, scale: artScale(this, 'mini-star', 1.1), duration: 240, ease: 'Back.easeOut' });
    this.things.push({ img, x, y, vx: 0, vy: 0, kind: 'star', t: Math.random() * 6, value: MINI.flirt.star });
  }

  private updateFlirt(dt: number): void {
    const cfg = MINI.flirt;
    const l = this.lure!;
    // keys nudge the toy too
    const k = this.keys;
    const kx = (k.RIGHT.isDown || k.D.isDown ? 1 : 0) - (k.LEFT.isDown || k.A.isDown ? 1 : 0);
    const ky = (k.DOWN.isDown || k.S.isDown ? 1 : 0) - (k.UP.isDown || k.W.isDown || k.SPACE.isDown ? 1 : 0);
    if (kx || ky) {
      l.tx += kx * 520 * dt;
      l.ty += ky * 420 * dt;
      this.begin();
    }
    l.tx = Phaser.Math.Clamp(l.tx, L, R);
    l.ty = Phaser.Math.Clamp(l.ty, 150, GROUND - 14);
    const held = this.clock < l.heldUntil;
    if (held) {
      // the pet has it: it hangs from the pet's mouth, tugging
      const h = this.head();
      l.x = h.x + this.pet.face * 10;
      l.y = h.y + Math.sin(this.clock / 50) * 3;
    } else {
      const f = 1 - Math.exp(-cfg.follow * dt);
      l.x += (l.tx - l.x) * f;
      l.y += (l.ty - l.y) * f;
    }
    l.travel += Math.hypot(l.x - l.lx, l.y - l.ly);
    l.lx = l.x;
    l.ly = l.y;
    l.img.setPosition(l.x, l.y).setAngle(Math.sin(this.clock / 120) * 18);
    // the line from the pole, off the top of the screen above the toy
    const g = this.lineG.clear();
    const topX = l.x - 70 + Math.sin(this.clock / 400) * 10;
    g.lineStyle(2, 0x3a2a20, 0.85);
    g.beginPath();
    g.moveTo(topX, -10);
    g.lineTo((topX + l.x) / 2 + 6, (l.y - 10) / 2 + 18);
    g.lineTo(l.x, l.y - 8);
    g.strokePath();
    if (this.phase !== 'play') return;
    const h = this.head();
    // stars the pet runs or leaps through
    for (const t of this.things) {
      t.t += dt;
      t.img.setAngle(t.t * 40).setPosition(t.x, t.y + Math.sin(t.t * 2) * 4);
      if (t.dead || Math.hypot(t.x - h.x, t.y - h.y) > h.r + 14) continue;
      t.dead = true;
      this.count('star');
      this.addTreats(t.value);
      this.pop(t.x, t.y - 22, `+${t.value}`, '#ffd23f', 22);
      sfx.ding();
      this.tweens.add({ targets: t.img, scale: 0, alpha: 0, duration: 200, onComplete: () => t.img.destroy() });
      this.time.delayedCall(700, () => this.sys.isActive() && this.phase === 'play' && this.addStar());
    }
    this.things = this.things.filter((t) => !t.dead);
    // the pounce
    const ready = l.travel >= cfg.travel || !this.counts.pounce;
    if (!held && ready && Math.hypot(l.x - h.x, l.y - h.y) < h.r + 10) {
      l.heldUntil = this.clock + cfg.holdMs;
      l.travel = 0;
      this.count('pounce');
      this.addTreats(cfg.pounce);
      this.pop(l.x, l.y - 40, `Pounce! +${cfg.pounce}`, '#ffb547', 26);
      this.rider?.cheer(1000);
      if (this.cat) sfx.meow();
      else sfx.bark(2);
      this.time.delayedCall(cfg.holdMs, () => {
        if (!this.sys.isActive() || !this.lure) return;
        // lets go: the toy springs up and away
        this.lure.tx = Phaser.Math.Clamp(this.lure.x + Phaser.Math.Between(-260, 260), L, R);
        this.lure.ty = GROUND - Phaser.Math.Between(80, 200);
        this.lure.x = Phaser.Math.Linear(this.lure.x, this.lure.tx, 0.3);
        if (!this.shown) {
          this.shown = true;
          this.toast(`Move it again and ${cap(this.name)} will chase!`, '#fff8e8', 2200);
        }
      });
    }
  }

  private shown = false;

  // ---------- Input ----------

  private setupInput(): void {
    const kb = this.input.keyboard;
    this.keys = kb!.addKeys('LEFT,RIGHT,UP,DOWN,W,A,S,D,SPACE', false) as MiniScene['keys'];
    kb?.on('keydown', (e: KeyboardEvent) => {
      sfx.unlock();
      if (cardsOpen() || e.repeat) return;
      if (this.paused) {
        if (e.code === 'Space') this.resume();
        return;
      }
      if (this.game_ !== 'flirt' && ['Space', 'ArrowUp', 'KeyW'].includes(e.code)) this.jump();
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
      const w = this.cameras.main.getWorldPoint(p.x, p.y);
      this.touch = { id: p.id, x: w.x, y: w.y, x0: w.x, y0: w.y, at: this.clock };
      if (this.lure) this.aimLure(w);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.paused) return;
      const w = this.cameras.main.getWorldPoint(p.x, p.y);
      // the mouse moves the toy without a button held down
      if (this.lure && (this.touch?.id === p.id || !p.wasTouch)) this.aimLure(w);
      const t = this.touch;
      if (!t || t.id !== p.id) return;
      t.x = w.x;
      t.y = w.y;
    });
    const up = (p: Phaser.Input.Pointer) => {
      const t = this.touch;
      if (!t || t.id !== p.id) return;
      this.touch = undefined;
      const quick = this.clock - t.at < MINI.tapMs && Math.hypot(t.x - t.x0, t.y - t.y0) < MINI.tapMove;
      if (quick && this.game_ !== 'flirt') this.jump();
    };
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);

    const autoPause = () => {
      if (document.hidden || !document.hasFocus()) this.pause();
    };
    document.addEventListener('visibilitychange', autoPause);
    window.addEventListener('blur', autoPause);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener('visibilitychange', autoPause);
      window.removeEventListener('blur', autoPause);
    });
  }

  private aimLure(w: Point): void {
    if (!this.lure || this.phase === 'over' || cardsOpen()) return;
    this.lure.tx = w.x;
    this.lure.ty = w.y;
    this.begin();
  }

  // ---------- Pause ----------

  private togglePause(): void {
    if (this.paused) this.resume();
    else this.pause();
  }

  private pause(): void {
    if (this.paused || this.phase === 'over' || cardsOpen()) return;
    this.paused = true;
    music.pauseMusic();
    this.touch = undefined;
    this.tweens.pauseAll();
    this.petSprite.anims.pause();
    this.time.paused = true;
    this.pauseText.setVisible(true);
  }

  private resume(): void {
    if (!this.paused) return;
    this.paused = false;
    music.resumeMusic();
    this.tweens.resumeAll();
    this.petSprite.anims.resume();
    this.time.paused = false;
    this.pauseText.setVisible(false);
  }

  // ---------- HUD ----------

  private makeHud(): void {
    const night = this.game_ === 'firefly';
    const ink = night ? '#f4f6ff' : '#1d2b1f';
    const glow = night ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.65)';
    const big = { ...FONT, fontStyle: 'bold', color: ink };
    const cx = GAME_WIDTH / 2;
    this.timerText = this.add.text(cx, 8, '', { ...big, fontSize: '32px' }).setOrigin(0.5, 0).setDepth(HUD).setShadow(0, 2, glow, 0);
    this.treatText = this.add.text(L + 34, 14, '', { ...big, fontSize: '24px' }).setDepth(HUD).setShadow(0, 2, glow, 0);
    this.countText = this.add.text(R - 34, 14, '', { ...big, fontSize: '24px' }).setOrigin(1, 0).setDepth(HUD).setShadow(0, 2, glow, 0);
    const hintStyle = { ...FONT, fontStyle: 'bold', color: '#fff8e8', stroke: INK, strokeThickness: 6, align: 'center' };
    this.hintText = this.add.text(cx, 200, '', { ...hintStyle, fontSize: '26px', lineSpacing: 6 }).setOrigin(0.5).setDepth(HUD);
    this.toastText = this.add.text(cx, 76, '', { ...hintStyle, fontSize: '24px' }).setOrigin(0.5).setDepth(HUD).setAlpha(0);
    this.pauseText = this.add.text(cx, 230, 'Paused\nTap to go on', { ...hintStyle, fontSize: '36px' }).setOrigin(0.5).setDepth(HUD + 1).setVisible(false);
    const button = (x: number, label: string, onTap: (b: Phaser.GameObjects.Text) => void) => {
      const b = this.add.text(x, 30, label, { ...FONT, fontSize: '26px' }).setOrigin(0.5).setDepth(HUD).setInteractive({ useHandCursor: true });
      b.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
        e.stopPropagation();
        this.uiTap = true;
        sfx.unlock();
        onTap(b);
      });
      return b;
    };
    button(SAFE_X + 30, '⏸️', () => this.togglePause());
    button(GAME_WIDTH - SAFE_X - 30, music.soundIcon(), (b) => {
      const mode = music.nextSoundMode();
      b.setText(mode.icon);
      this.toast(mode.say, '#fff8e8');
    });
    this.updateHud();
  }

  private countIcon(): string {
    switch (this.game_) {
      case 'rain':
        return this.cat ? '\u{1F41F}' : '\u{1F9B4}';
      case 'firefly':
        return '\u{2728}';
      case 'snowdig':
        return '\u{2744}\u{FE0F}';
      case 'flirt':
        return '\u{1F43E}';
    }
  }

  private countNow(): number {
    const c = this.counts;
    switch (this.game_) {
      case 'rain':
        return (c.treat ?? 0) + (c.golden ?? 0);
      case 'firefly':
        return (c.fly ?? 0) + (c.gold ?? 0);
      case 'snowdig':
        return (c.toy ?? 0) + (c.treats ?? 0) + (c.golden ?? 0);
      case 'flirt':
        return c.pounce ?? 0;
    }
  }

  private updateHud(): void {
    const secs = Math.ceil(this.timeLeft / 1000);
    this.timerText.setText(`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`);
    if (this.phase === 'play' && secs <= 10) this.timerText.setColor('#ff5a4a');
    this.treatText.setText(`${this.cat ? '\u{1F41F}' : '\u{1F9B4}'} ${this.total}`);
    this.countText.setText(`${this.countIcon()} ${this.countNow()}`);
  }

  private count(k: string): void {
    this.counts[k] = (this.counts[k] ?? 0) + 1;
    this.updateHud();
  }

  private addTreats(n: number): void {
    this.total += n;
    this.updateHud();
    this.tweens.add({ targets: this.treatText, scale: 1.2, duration: 110, yoyo: true });
  }

  private hint(text: string, color = '#fff8e8'): void {
    this.hintText.setText(text).setColor(color).setAlpha(1);
  }

  private toast(text: string, color: string, ms = 1600): void {
    this.toastText.setText(text).setColor(color).setAlpha(1).setScale(0.8);
    this.tweens.killTweensOf(this.toastText);
    this.tweens.add({ targets: this.toastText, scale: 1, duration: 180, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.toastText, alpha: 0, delay: ms, duration: 400 });
  }

  private pop(x: number, y: number, text: string, color: string, size: number): void {
    const t = this.add
      .text(x, y, text, { ...FONT, fontSize: `${size}px`, fontStyle: 'bold', color, stroke: INK, strokeThickness: 5 })
      .setOrigin(0.5)
      .setDepth(HUD - 5);
    this.tweens.add({ targets: t, y: y - 36, alpha: 0, delay: 350, duration: 700, onComplete: () => t.destroy() });
  }

  private puff(x: number, y: number, color: number, r: number): void {
    const c = this.add.circle(x, y, r, color, 0.9).setDepth(11);
    this.tweens.add({
      targets: c,
      x: x + Phaser.Math.Between(-24, 24),
      y: y - Phaser.Math.Between(20, 60),
      alpha: 0,
      scale: 1.6,
      duration: 500,
      onComplete: () => c.destroy(),
    });
  }

  // ---------- The round ----------

  /** The clock and the music start with the first move. */
  private begin(): void {
    if (this.phase !== 'ready') return;
    this.phase = 'play';
    music.playBonus();
    this.tweens.add({ targets: this.hintText, alpha: 0, duration: 400 });
  }

  update(_t: number, delta: number): void {
    if (this.paused || cardsOpen()) return;
    const dt = Math.min(delta, 50) / 1000;
    this.clock += dt * 1000;
    if (this.phase === 'play') {
      const before = Math.ceil(this.timeLeft / 1000);
      this.timeLeft = Math.max(0, this.timeLeft - dt * 1000);
      const now = Math.ceil(this.timeLeft / 1000);
      if (now !== before) {
        this.updateHud();
        if (now <= 3 && now > 0) sfx.ding();
      }
      if (this.timeLeft <= 0) this.endRound();
    }
    this.updatePet(dt);
    if (this.game_ === 'rain') this.updateRain(dt);
    else if (this.game_ === 'firefly') this.updateFireflies(dt);
    else if (this.game_ === 'snowdig') this.updateSnow(dt);
    else this.updateFlirt(dt);
    this.drawPet();
  }

  /** The end card's story for each game. */
  private result(): { title: string; rows: [string, number][]; tip: string } {
    const c = (k: string) => this.counts[k] ?? 0;
    const name = cap(this.name);
    const treat = this.cat ? 'fish' : 'bones';
    switch (this.game_) {
      case 'rain': {
        const n = c('treat') + c('golden');
        return {
          title: n ? `${name} caught ${n} treat${n === 1 ? '' : 's'}!` : "Time's up!",
          rows: [
            [`Treats caught (${c('treat')})`, c('treat')],
            [`Golden ${treat} (${c('golden')} × ${MINI.rain.goldenTreats})`, c('golden') * MINI.rain.goldenTreats],
            [`${MINI.rain.streak.length} in a row (${c('streak')} × ${MINI.rain.streak.bonus})`, c('streak') * MINI.rain.streak.bonus],
          ],
          tip: 'Run under the falling treats, and stay away from the broccoli',
        };
      }
      case 'firefly': {
        const n = c('fly') + c('gold');
        return {
          title: n ? `${name} caught ${n} firefl${n === 1 ? 'y' : 'ies'}!` : "Time's up!",
          rows: [
            [`Fireflies (${c('fly')} × ${MINI.firefly.plain})`, c('fly') * MINI.firefly.plain],
            [`Gold fireflies (${c('gold')} × ${MINI.firefly.gold})`, c('gold') * MINI.firefly.gold],
          ],
          tip: 'Jump when a firefly drifts over your head',
        };
      }
      case 'snowdig': {
        const n = c('toy') + c('treats') + c('golden');
        return {
          title: n ? `${name} dug up ${n} surprise${n === 1 ? '' : 's'}!` : "Time's up!",
          rows: [
            [`Toys (${c('toy')} × ${MINI.snowdig.toy})`, c('toy') * MINI.snowdig.toy],
            [`Treats (${c('treats')} × ${MINI.snowdig.treats})`, c('treats') * MINI.snowdig.treats],
            [`Golden ${treat} (${c('golden')} × ${MINI.snowdig.golden})`, c('golden') * MINI.snowdig.golden],
          ],
          tip: 'Stop right on a snow pile and wait a moment',
        };
      }
      case 'flirt':
        return {
          title: c('pounce') ? `${name} pounced ${c('pounce')} time${c('pounce') === 1 ? '' : 's'}!` : "Time's up!",
          rows: [
            [`Pounces (${c('pounce')} × ${MINI.flirt.pounce})`, c('pounce') * MINI.flirt.pounce],
            [`Stars (${c('star')} × ${MINI.flirt.star})`, c('star') * MINI.flirt.star],
          ],
          tip: `Drag the ${this.cat ? 'feather' : 'toy'} low near ${name}, then lead the way through the stars`,
        };
    }
  }

  private endRound(): void {
    if (this.phase === 'over') return;
    this.phase = 'over';
    music.stopMusic(0.5);
    this.touch = undefined;
    this.digG.clear();
    this.updateHud();
    this.progress = loadProgress();
    this.progress.bonusTreats += this.total;
    saveProgress(this.progress);
    recordBonus(this.progress, this.total);
    sfx.whistle();
    this.rider?.cheer(Infinity);
    this.hint("Time's up!");
    const res = this.result();
    this.time.delayedCall(1300, () => {
      if (!this.sys.isActive()) return;
      openBonusEnd(this.host(), {
        after: this.after,
        name: cap(this.name),
        species: this.choice.species,
        returned: 0,
        airCatches: 0,
        golden: 0,
        streaks: 0,
        total: this.total,
        jar: this.progress.bonusTreats,
        game: this.title,
        ...res,
      });
    });
  }
}
