import Phaser from 'phaser';
import { artFromFile, markArt, queueArt } from '../art/artFiles';
import { artScale, circle, ellipse, paint, type Ctx } from '../art/paint';
import { petLookFor, type PetLook } from '../art/petLook';
import { SIZE_SCALE, loadPet } from '../art/pets';
import { paintTreats } from '../art/props';
import * as sfx from '../audio/sfx';
import * as music from '../audio/music';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE, SAFE_X } from '../config';

/**
 * The secret sky run (Don, 3 December): a super bounce on a level's gold
 * springboard throws the pet off the top of the screen and up here. A short
 * run along the tops of the clouds, hopping the gaps, with gold treats to
 * grab; then the pet drops back down into the level (GameScene.goSky and
 * backFromSky), which waits, paused, underneath.
 *
 * Tap, Space or Up to jump, and once more in the air for a hop. Falling
 * through a gap ends it early.
 *
 * TEXTURES (code stand-ins painted here until Elon paints them):
 *   sky-cloud 300 x 90   a cloud to run on, its top 18 px down (stretched to each cloud's width)
 *   sky-puff  220 x 80   a soft far-off cloud for the backdrop
 *   sky-star   40 x 40   the big gold treat (5)
 * Shared with the runner: bone (tinted gold here).
 */
/** Elon's pictures for the sky run (batch 6), in public/art/bonus/. */
export const SKY_ART = ['bone', 'sky-bg', 'sky-cloud', 'sky-puff', 'sky-star'];

export const SKY = {
  seconds: 16,
  speed: [380, 470] as [number, number], // scroll speed at the start and at the end (px/s)
  gravity: 2100,
  jump: -900,
  hop: -760, // the second jump, in the air
  petX: SAFE_X + 210,
  cloudTop: 18, // how far down the sky-cloud picture its top is
  gap: [90, 190] as [number, number],
  width: [260, 480] as [number, number],
  topY: [300, 440] as [number, number],
  stepY: 70, // the most one cloud's top is above or below the last one's
  star: 5, // the big gold treat's worth
  starEvery: 3, // a big gold treat high over every this many gaps
};

const HUD = 2000;
const FONT = { fontFamily: 'Arial, sans-serif', resolution: RENDER_SCALE };
const INK = '#16202a';
const GOLD = 0xffd34a;

interface Cloud {
  /** the cloud picture, in pieces about 300 px wide (one long stretched picture looks flat) */
  imgs: Phaser.GameObjects.Image[];
  x: number;
  w: number;
  top: number;
}

interface Treat {
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
  value: number;
}

export class SkyScene extends Phaser.Scene {
  private look!: PetLook;
  private sizeF = 1;
  private petSprite!: Phaser.GameObjects.Sprite;
  private petMarks: Phaser.GameObjects.Sprite[] = [];
  private pet = { y: 0, vy: 0, ground: false, hops: 0 };

  private clouds: Cloud[] = [];
  private treats: Treat[] = [];
  private puffs: { img: Phaser.GameObjects.Image; f: number }[] = [];
  /** where the next cloud starts, and its top (in scrolled-to-the-left world px) */
  private nextX = 0;
  private lastTop = 400;
  private gaps = 0;

  private clock = 0;
  private timeLeft = 0;
  private total = 0;
  private phase: 'play' | 'out' | 'done' = 'play';
  private paused = false;

  private timerText!: Phaser.GameObjects.Text;
  private treatText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private pauseText!: Phaser.GameObjects.Text;

  constructor() {
    super({ key: 'sky' });
  }

  preload(): void {
    // (GameScene queues these with a gold-board level, so they're usually in already)
    queueArt(this, SKY_ART);
  }

  create(): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.cameras.main.fadeIn(350, 255, 255, 255);
    this.clouds = [];
    this.treats = [];
    this.puffs = [];
    this.clock = 0;
    this.timeLeft = SKY.seconds * 1000;
    this.total = 0;
    this.phase = 'play';
    this.paused = false;
    this.gaps = 0;
    markArt(this);
    paintTreats(this);
    this.paintArt();

    // the sky: blue overhead, warm gold low down, a big sun, and far-off clouds drifting by
    const painted = artFromFile('sky-bg');
    if (painted) {
      // Elon's sky (its sun and the cloud sea far below are in the picture)
      this.add.image(GAME_WIDTH / 2, 0, 'sky-bg').setOrigin(0.5, 0).setScale(artScale(this, 'sky-bg')).setDepth(-30);
    } else {
      const bg = this.add.graphics().setDepth(-30);
      bg.fillGradientStyle(0x3d8fe0, 0x3d8fe0, 0xffe2a8, 0xffe2a8, 1).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      const sx = GAME_WIDTH * 0.76;
      this.add.circle(sx, 120, 92, 0xfff3c4, 0.25).setDepth(-29);
      this.add.circle(sx, 120, 60, 0xfff6d6, 1).setDepth(-29);
    }
    for (let i = 0; i < 7; i++) {
      const f = i < 4 ? 0.12 : 0.3;
      const img = this.add
        .image(Phaser.Math.Between(0, GAME_WIDTH), i < 4 ? Phaser.Math.Between(70, 200) : Phaser.Math.Between(250, 380), 'sky-puff')
        .setScale(artScale(this, 'sky-puff', i < 4 ? 0.7 : 1.1))
        .setAlpha(i < 4 ? 0.4 : 0.5)
        .setTint(0xd4e4f6)
        .setDepth(i < 4 ? -25 : -20);
      this.puffs.push({ img, f });
    }
    // the cloud sea far below
    if (!painted) for (let x = -60; x < GAME_WIDTH + 200; x += 170) {
      const img = this.add.image(x, GAME_HEIGHT - 4, 'sky-puff').setScale(artScale(this, 'sky-puff', 1.3)).setOrigin(0.5, 0.5).setAlpha(0.75).setTint(0xf2ecdf).setDepth(-15);
      this.puffs.push({ img, f: 0.5 });
    }

    // a long first cloud to land on, then the rest come along
    this.nextX = -40;
    this.lastTop = 400;
    this.addCloud(SKY.petX + 1100, 400);
    while (this.nextX < GAME_WIDTH + 400) this.addNext();

    // the pet comes up from below, thrown up by the gold springboard
    const choice = loadPet();
    this.look = petLookFor(this, choice);
    this.sizeF = SIZE_SCALE[choice.size];
    this.petSprite = this.add.sprite(SKY.petX, GAME_HEIGHT + 60, this.look.jump).setOrigin(this.look.originX, 1).setDepth(10);
    if (this.look.tint !== undefined) this.petSprite.setTint(this.look.tint);
    this.petSprite.setAlpha(this.look.alpha ?? 1);
    this.petMarks = this.look.marks.map((k) => this.add.sprite(SKY.petX, GAME_HEIGHT, k.jump).setOrigin(this.look.originX, 1));
    this.pet = { y: GAME_HEIGHT + 60, vy: -1350, ground: false, hops: 1 };

    this.makeHud();
    this.setupInput();
    music.playBonus();
    sfx.ding();
  }

  // ---------- Art ----------

  private paintArt(): void {
    const puffs = (c: Ctx, w: number, h: number, top: number) => {
      const r = h * 0.36;
      const n = Math.max(3, Math.round(w / (r * 1.3)));
      for (let i = 0; i < n; i++) {
        const x = r + ((w - r * 2) * i) / (n - 1);
        circle(c, x, top + r * (i % 2 ? 0.9 : 0.75), r * (i % 2 ? 0.85 : 1));
        c.fill();
      }
      ellipse(c, w / 2, h - r * 0.9, w / 2 - 2, r * 0.9);
      c.fill();
    };
    paint(this, 'sky-cloud', 300, 90, (c) => {
      c.fillStyle = '#c9dcef';
      c.save();
      c.translate(0, 8);
      puffs(c, 300, 82, 6);
      c.restore();
      c.fillStyle = '#ffffff';
      puffs(c, 300, 76, 4);
      c.fillStyle = 'rgba(255,255,255,0.9)';
      ellipse(c, 150, 22, 120, 9);
      c.fill();
    });
    paint(this, 'sky-puff', 220, 80, (c) => {
      c.fillStyle = 'rgba(255,255,255,0.85)';
      puffs(c, 220, 80, 10);
    });
    paint(this, 'sky-star', 40, 40, (c) => {
      c.fillStyle = '#ffd34a';
      c.strokeStyle = '#a8701a';
      c.lineWidth = 2.5;
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 ? 8 : 18;
        c.lineTo(20 + Math.cos(a) * r, 21 + Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = '#fff6c2';
      circle(c, 16, 15, 4);
      c.fill();
    });
  }

  // ---------- The clouds and treats ----------

  private addCloud(w: number, top: number): void {
    const x = this.nextX;
    const n = Math.max(1, Math.round(w / 300));
    const pw = w / n;
    const imgs: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < n; i++) {
      // (the pieces overlap a little, and each one bobs a touch differently, so they read as one cloud)
      const over = i ? 30 : 0;
      imgs.push(
        this.add
          .image(x + i * pw - over, top - SKY.cloudTop + (i % 2 ? 3 : 0), 'sky-cloud')
          .setOrigin(0, 0)
          .setDisplaySize(pw + over + (i < n - 1 ? 10 : 0), 90)
          .setDepth(2 + (i % 2) * 0.01)
          .setFlipX(i % 2 === 1),
      );
    }
    this.clouds.push({ imgs, x, w, top });
    // a line of gold treats along it (not on the very first one: the pet lands there)
    if (x > SKY.petX) {
      const n = Math.max(2, Math.floor((w - 80) / 56));
      for (let i = 0; i < n; i++) this.addTreat(x + 60 + i * 56, top - 34);
    }
    this.nextX = x + w;
    this.lastTop = top;
  }

  /** A gap, with treats arcing over it (and now and then a big one up high), then the next cloud. */
  private addNext(): void {
    const late = 1 - this.timeLeft / (SKY.seconds * 1000);
    const gap = Phaser.Math.Between(SKY.gap[0], Math.round(SKY.gap[0] + (SKY.gap[1] - SKY.gap[0]) * (0.5 + late / 2)));
    const w = Phaser.Math.Between(SKY.width[0], SKY.width[1]);
    const top = Phaser.Math.Clamp(this.lastTop + Phaser.Math.Between(-SKY.stepY, SKY.stepY), SKY.topY[0], SKY.topY[1]);
    const x0 = this.nextX;
    const hi = Math.min(this.lastTop, top);
    for (let i = 1; i <= 3; i++) {
      const f = i / 4;
      this.addTreat(x0 - 40 + (gap + 80) * f, hi - 60 - 4 * 80 * f * (1 - f));
    }
    this.gaps++;
    if (this.gaps % SKY.starEvery === 0) this.addTreat(x0 + gap / 2, hi - 215, true);
    this.nextX = x0 + gap;
    this.addCloud(w, top);
  }

  private addTreat(x: number, y: number, star = false): void {
    const key = star ? 'sky-star' : 'bone';
    const img = this.add
      .image(x, y, key)
      .setScale(artScale(this, key, star ? 1.2 : 1))
      .setDepth(5);
    if (!star) img.setTint(GOLD);
    this.tweens.add({ targets: img, y: y - 6, duration: 520 + Phaser.Math.Between(0, 200), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    if (star) this.tweens.add({ targets: img, angle: 360, duration: 2400, repeat: -1 });
    this.treats.push({ img, x, y, value: star ? SKY.star : 1 });
  }

  // ---------- The pet ----------

  private jump(): void {
    if (this.paused || this.phase !== 'play') return;
    const p = this.pet;
    if (p.ground) {
      p.vy = SKY.jump;
      p.ground = false;
      p.hops = 0;
      sfx.jump();
    } else if (p.hops < 1) {
      p.vy = SKY.hop;
      p.hops++;
      sfx.jump();
      const ring = this.add.circle(SKY.petX, p.y, 12, 0xffffff, 0).setStrokeStyle(3, 0xffffff).setDepth(9);
      this.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 320, onComplete: () => ring.destroy() });
    }
  }

  private cloudUnder(): Cloud | undefined {
    const px = SKY.petX;
    return this.clouds.find((c) => px >= c.x + 6 && px <= c.x + c.w - 6);
  }

  private updatePet(dt: number): void {
    const p = this.pet;
    const under = this.cloudUnder();
    if (p.ground) {
      if (!under || Math.abs(under.top - p.y) > 2) {
        // ran off the end of a cloud (or onto a higher one's side: the step is small, so up it goes)
        if (under && under.top < p.y && p.y - under.top <= 12) p.y = under.top;
        else p.ground = false;
      }
    }
    if (!p.ground) {
      const was = p.y;
      p.vy += SKY.gravity * dt;
      p.y += p.vy * dt;
      if (p.vy > 0 && under && was <= under.top + 4 && p.y >= under.top) {
        p.y = under.top;
        p.vy = 0;
        p.ground = true;
      }
    }
  }

  private drawPet(): void {
    const p = this.pet;
    const sp = this.petSprite;
    const look = this.look;
    sp.setPosition(SKY.petX, p.y).setScale(look.scale * this.sizeF);
    if (!p.ground) {
      sp.anims.stop();
      if (sp.texture.key !== look.jump) sp.setTexture(look.jump);
    } else if (!sp.anims.isPlaying || sp.anims.currentAnim?.key !== look.anim) sp.play(look.anim);
    this.petMarks.forEach((m, i) => {
      const k = look.marks[i];
      if (sp.texture.key === look.jump) m.setTexture(k.jump);
      else m.setTexture(k.run, sp.frame.name);
      m.setPosition(sp.x, sp.y).setScale(sp.scaleX, sp.scaleY).setDepth(sp.depth + 0.01 * (i + 1)).setAlpha(k.alpha ?? 1);
      if (k.tint !== undefined) m.setTint(k.tint);
      else m.clearTint();
    });
  }

  /** The middle of the pet, where it grabs treats. */
  private grab(): { x: number; y: number; r: number } {
    const h = this.petSprite.displayHeight;
    return { x: SKY.petX + this.petSprite.displayWidth * 0.1, y: this.pet.y - h * 0.5, r: Math.max(34, h * 0.5) };
  }

  // ---------- Each frame ----------

  update(_t: number, delta: number): void {
    if (this.paused || this.phase === 'done') return;
    const dt = Math.min(delta, 50) / 1000;
    this.clock += dt * 1000;
    const late = 1 - this.timeLeft / (SKY.seconds * 1000);
    const speed = SKY.speed[0] + (SKY.speed[1] - SKY.speed[0]) * late;
    const dx = speed * dt;

    if (this.phase === 'play') {
      const before = Math.ceil(this.timeLeft / 1000);
      this.timeLeft = Math.max(0, this.timeLeft - dt * 1000);
      if (Math.ceil(this.timeLeft / 1000) !== before) this.updateHud();
      if (this.timeLeft <= 0) this.out('Time to head back down!');
    }

    // everything slides left; new clouds come in on the right while the clock runs
    for (const c of this.clouds) {
      c.x -= dx;
      c.imgs.forEach((img) => (img.x -= dx));
    }
    for (const t of this.treats) {
      t.x -= dx;
      t.img.x = t.x;
    }
    for (const pf of this.puffs) {
      pf.img.x -= dx * pf.f;
      if (pf.img.x < -160) pf.img.x += GAME_WIDTH + 320;
    }
    this.nextX -= dx;
    if (this.phase === 'play') while (this.nextX < GAME_WIDTH + 400) this.addNext();
    this.clouds = this.clouds.filter((c) => {
      if (c.x + c.w > -50) return true;
      c.imgs.forEach((img) => img.destroy());
      return false;
    });

    this.updatePet(dt);
    this.drawPet();

    // treats
    const g = this.grab();
    this.treats = this.treats.filter((t) => {
      if (t.x < -40) {
        t.img.destroy();
        return false;
      }
      if (Math.hypot(t.x - g.x, t.img.y - g.y) > g.r) return true;
      this.total += t.value;
      this.updateHud();
      sfx.crunch();
      if (t.value > 1) this.pop(t.x, t.img.y, `+${t.value}`);
      this.tweens.killTweensOf(t.img);
      this.tweens.add({ targets: t.img, y: t.img.y - 30, alpha: 0, scale: t.img.scale * 1.4, duration: 260, onComplete: () => t.img.destroy() });
      return false;
    });

    // fell through a gap: that's the end of it
    if (this.phase === 'play' && this.pet.y > GAME_HEIGHT + 40 && this.pet.vy > 0) this.out('Whoops! Back down you go!');
  }

  /** The end: a word, a white fade, and back to the level. */
  private out(text: string): void {
    if (this.phase !== 'play') return;
    this.phase = 'out';
    this.hintText.setText(`${text}\n+${this.total} treats`).setAlpha(1);
    sfx.cheer();
    this.time.delayedCall(1100, () => {
      this.cameras.main.fadeOut(400, 255, 255, 255);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.finish());
    });
  }

  private finish(): void {
    if (this.phase === 'done') return;
    this.phase = 'done';
    music.stopMusic(0.2);
    this.scene.resume('game', { treats: this.total });
    this.scene.stop();
  }

  // ---------- HUD and input ----------

  private makeHud(): void {
    const big = { ...FONT, fontStyle: 'bold', color: '#ffffff', stroke: INK, strokeThickness: 6 };
    this.timerText = this.add.text(GAME_WIDTH / 2, 10, '', { ...big, fontSize: '30px' }).setOrigin(0.5, 0).setDepth(HUD);
    this.add.image(SAFE_X + 26, 30, 'bone').setScale(artScale(this, 'bone', 1.2)).setTint(GOLD).setDepth(HUD);
    this.treatText = this.add.text(SAFE_X + 50, 14, '', { ...big, fontSize: '28px' }).setDepth(HUD);
    const touch = this.sys.game.device.input.touch;
    this.hintText = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT * 0.3, `Secret Sky Run!\nHop from cloud to cloud and grab the gold treats\n${touch ? 'Tap to jump, tap again in the air to hop' : 'Space to jump, again in the air to hop'}`, {
        ...big,
        fontSize: '26px',
        align: 'center',
        lineSpacing: 6,
      })
      .setOrigin(0.5)
      .setDepth(HUD);
    this.tweens.add({ targets: this.hintText, alpha: 0, delay: 2600, duration: 500 });
    this.pauseText = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2, `Paused\n${touch ? 'Tap' : 'Click or press Space'} to keep going`, { ...big, fontSize: '30px', align: 'center' })
      .setOrigin(0.5)
      .setDepth(HUD + 1)
      .setVisible(false);
    this.updateHud();
  }

  private updateHud(): void {
    this.timerText.setText(`${Math.ceil(this.timeLeft / 1000)}`);
    this.treatText.setText(`${this.total}`);
  }

  private pop(x: number, y: number, text: string): void {
    const t = this.add
      .text(x, y, text, { ...FONT, fontSize: '26px', fontStyle: 'bold', color: '#ffd34a', stroke: INK, strokeThickness: 5 })
      .setOrigin(0.5)
      .setDepth(HUD - 5);
    this.tweens.add({ targets: t, y: y - 40, alpha: 0, delay: 300, duration: 700, onComplete: () => t.destroy() });
  }

  private setupInput(): void {
    const kb = this.input.keyboard;
    kb?.on('keydown', (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (this.paused) {
        if (e.code === 'Space') this.resume();
        return;
      }
      if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) this.jump();
      if (e.code === 'KeyP' || e.code === 'Escape') this.pause();
    });
    this.input.on('pointerdown', () => {
      sfx.unlock();
      if (this.paused) this.resume();
      else this.jump();
    });
    const autoPause = () => {
      if (document.hidden || !document.hasFocus()) this.pause();
    };
    document.addEventListener('visibilitychange', autoPause);
    window.addEventListener('blur', autoPause);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener('visibilitychange', autoPause);
      window.removeEventListener('blur', autoPause);
      kb?.removeAllListeners('keydown');
      this.input.removeAllListeners('pointerdown');
    });
  }

  private pause(): void {
    if (this.paused || this.phase !== 'play') return;
    this.paused = true;
    music.pauseMusic();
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
}
