// Power bonuses, the treat streak and Save me.
// Part of GameScene: these methods are added to its prototype (see the end of
// GameScene.ts), so `this` is the running level and they can use all of it.
import Phaser from 'phaser';
import { freeBonusLeft, watchForBonus } from '../../store';
import { track } from '../../analytics';
import { POWERS, POWER_KINDS, type PowerKind } from '../../art/powers';
import * as sfx from '../../audio/sfx';
import { SAVE_ME, STREAK, GAME_WIDTH, RENDER_SCALE, SAFE_X, SCORE } from '../../config';
import { saveProgress } from '../../levels';
import { openSaveMe } from '../../ui/cards';
import { tutorialDone } from '../../tutorial';
import { rewardedReady, showRewarded } from '../../ads';
import type { GameScene } from '../GameScene';
import { Body, FLIGHT, Img, MAGNET_REACH, PAWS, POWER_EVERY_M, POWER_GRACE_MS, Rect, ZOOMIES_SPEED, dim } from './shared';
import { runMemo } from '../GameScene';

export const powers = {
  // ---------- Power bonuses ----------
  /** Whether a power bone is due on the trail. */
  powerDue(this: GameScene): boolean {
    return !this.tut && this.distancePx >= this.nextPowerAt;
  },
  /** Which bonus the next power bone holds: any but the one that's on. */
  nextPowerKind(this: GameScene): PowerKind {
    this.nextPowerAt = this.distancePx + Phaser.Math.Between(POWER_EVERY_M[0], POWER_EVERY_M[1]) * SCORE.pixelsPerMeter;
    const options = POWER_KINDS.filter((k) => k !== this.power?.kind && !(k === 'shield' && this.shield));
    return Phaser.Utils.Array.GetRandom(options);
  },
  /** A glowing power bone on the trail, with its bonus's badge: run through it. */
  spawnPowerBone(this: GameScene, x: number, y: number): void {
    const kind = this.nextPowerKind();
    const t = this.art(this.add.image(x, y, 'power-bone').setDepth(1.1));
    t.setData('power', kind);
    this.treats.add(t);
    const body = t.body as Body;
    body.setAllowGravity(false);
    body.setVelocityX(-this.speed);
    this.roomyTreat(t);
    const icon = this.art(this.add.image(x + 14, y - 14, `pw-${kind}`).setDepth(1.12), 0.55);
    this.addDecor(icon);
    t.setData('icon', icon);
    this.tweens.add({ targets: t, angle: { from: -8, to: 8 }, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.hint('power-bone', 'A power bone! Run through it for a bonus');
  },
  /** A power bone or a letter was picked up (true), or it's an ordinary treat (false). */
  pickup(this: GameScene, t: Img): boolean {
    if (t.getData('evItem')) {
      this.collectEventItem(t.x, t.y);
      t.destroy();
      return true;
    }
    const ch = t.getData('letter') as string | undefined;
    if (ch) {
      this.collectLetter(ch, t.x, t.y);
      t.destroy();
      return true;
    }
    if (t.getData('fuel')) {
      const r = this.rocket;
      if (r && !r.out) {
        const full = this.distancePx + (this.level.rocket?.lengthM ?? 0) * SCORE.pixelsPerMeter;
        r.endAt = Math.min(full, this.flightCap(), Math.max(r.endAt, this.distancePx) + FLIGHT.cellM * SCORE.pixelsPerMeter);
      }
      const ring = this.add.circle(t.x, t.y, 16, 0xffffff, 0).setStrokeStyle(5, 0x6aff8a).setDepth(5);
      this.tweens.add({ targets: ring, scale: 4, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
      sfx.ding();
      this.toast('Fuel cell! Tank topped up', '#fff8e8');
      this.challengeEvent('fuel');
      t.destroy();
      return true;
    }
    if (t.getData('rocket')) {
      (t.getData('extras') as Phaser.GameObjects.GameObject[] | undefined)?.forEach((e) => e.destroy());
      const ring = this.add.circle(t.x, t.y, 16, 0xffffff, 0).setStrokeStyle(5, 0xffc93c).setDepth(5);
      this.tweens.add({ targets: ring, scale: 4, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
      t.destroy();
      this.rocketPickup = undefined;
      this.startRocket();
      return true;
    }
    const kind = t.getData('power') as PowerKind | undefined;
    if (kind) {
      (t.getData('icon') as Img | undefined)?.destroy();
      const ring = this.add.circle(t.x, t.y, 14, 0xffffff, 0).setStrokeStyle(4, POWERS[kind].color).setDepth(5);
      this.tweens.add({ targets: ring, scale: 4, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
      t.destroy();
      this.startPower(kind);
      return true;
    }
    return false;
  },
  /** For a run into the screen: a letter that's due, or a power bone, to put on the trail there. */
  takePickup(this: GameScene): { key: string; data: Record<string, unknown>; faded?: boolean } | undefined {
    if (this.tut) return undefined;
    const ch = this.lettersDue.shift();
    if (ch) return { key: `letter-${ch}`, data: { letter: ch }, faded: this.lettersFound.includes(ch) };
    if (this.powerDue()) return { key: 'power-bone', data: { power: this.nextPowerKind() } };
    return undefined;
  },
  /** An ordinary treat: counted, and counted again while Double Treats is on. */
  gotTreat(this: GameScene): void {
    this.treatCount += 1;
    if (this.power?.kind === 'double') this.extraTreats += 1;
    this.challengeEvent('treat');
    if (this.rocket) this.challengeEvent('fly-treat');
    this.addToStreak();
  },
  /** `ms` and `tip`: a shorter burst with its own line (a speed strip's Zoomies). */
  startPower(this: GameScene, kind: PowerKind, ms?: number, tip?: string): void {
    if (this.state !== 'playing') return;
    this.runPowers++;
    const def = POWERS[kind];
    sfx.ding();
    this.petSound(1);
    this.toast(tip ?? def.tip, this.darkSky ? '#fff8e8' : '#1d2b1f');
    if (kind === 'shield') {
      if (this.shield) return;
      const bubble = this.art(this.add.image(0, 0, 'shield-bubble'));
      this.shield = { bubble, badge: this.makeBadge('shield', 142) };
      this.tweens.add({ targets: bubble, alpha: { from: 0.75, to: 1 }, duration: 500, yoyo: true, repeat: -1 });
      this.followPet();
      return;
    }
    this.endPower(true);
    const badge = this.makeBadge(kind, 106);
    this.power = { kind, leftMs: ms ?? def.ms, totalMs: ms ?? def.ms, badge, bar: badge.getData('bar') as Rect };
    if (kind === 'zoomies') {
      this.easePower(ZOOMIES_SPEED, 300);
      // nothing distracts a pet with the zoomies
      if (this.distraction) this.clearDistraction();
    }
  },
  /** The timed bonus runs out (or makes way for a new one). */
  endPower(this: GameScene, replaced = false): void {
    const p = this.power;
    if (!p) return;
    this.power = undefined;
    p.badge.destroy();
    if (p.kind === 'zoomies') {
      this.easePower(1, 500);
      // a moment to get your bearings at the usual speed
      this.safeUntil = Math.max(this.safeUntil, this.time.now + POWER_GRACE_MS);
    }
    if (!replaced) this.toast(`${POWERS[p.kind].name} is over`, this.darkSky ? '#fff8e8' : '#1d2b1f');
  },
  easePower(this: GameScene, to: number, ms: number): void {
    this.powerTween?.stop();
    this.powerTween = this.tweens.addCounter({ from: this.powerFactor, to, duration: ms, onUpdate: (tw) => (this.powerFactor = tw.getValue() ?? to) });
  },
  /** The run is over: the bubble, the bonus badge and the rocket pack come off (quietly). */
  clearBonuses(this: GameScene): void {
    const sh = this.shield;
    if (sh) {
      this.shield = undefined;
      sh.badge.destroy();
      this.tweens.killTweensOf(sh.bubble);
      sh.bubble.destroy();
    }
    if (this.power) {
      this.power.badge.destroy();
      this.power = undefined;
    }
    const r = this.rocket;
    if (r) {
      this.rocket = undefined;
      r.flames.forEach((f) => f.destroy());
      r.pack.destroy();
      if (!r.out) r.fuel.destroy();
    }
  },
  /** The bubble takes a bump and pops. */
  popShield(this: GameScene): void {
    const sh = this.shield;
    if (!sh) return;
    this.shield = undefined;
    sh.badge.destroy();
    this.tweens.killTweensOf(sh.bubble);
    this.tweens.add({ targets: sh.bubble, scale: sh.bubble.scale * 1.5, alpha: 0, duration: 260, onComplete: () => sh.bubble.destroy() });
    sfx.whistle();
    this.toast('Pop! The bubble took the bump', '#1f6f2a');
  },
  /** A badge in the corner while a bonus is on: its picture, its name and (if it runs out) a bar. */
  makeBadge(this: GameScene, kind: PowerKind, y: number): Phaser.GameObjects.Container {
    const def = POWERS[kind];
    const c = this.add.container(SAFE_X + 22, y).setDepth(20);
    const bg = this.add.rectangle(0, 0, 150, 32, 0x16202a, 0.55).setOrigin(0, 0.5);
    const icon = this.art(this.add.image(16, 0, `pw-${kind}`), 0.8);
    const name = this.add.text(36, def.ms ? -7 : 0, def.name, { fontFamily: 'Arial, sans-serif', fontSize: '14px', fontStyle: 'bold', color: '#fff8e8', resolution: RENDER_SCALE }).setOrigin(0, 0.5);
    c.add([bg, icon, name]);
    if (def.ms) {
      c.add(this.add.rectangle(36, 8, 104, 6, 0xffffff, 0.3).setOrigin(0, 0.5));
      const bar = this.add.rectangle(36, 8, 104, 6, def.color).setOrigin(0, 0.5);
      c.add(bar);
      c.setData('bar', bar);
    }
    this.tweens.add({ targets: c, scale: { from: 1.25, to: 1 }, duration: 260, ease: 'Back.easeOut' });
    return c;
  },
  /** Each frame of a run: the bonus's clock, the Zoomies streaks, the magnet's pull. */
  updatePowers(this: GameScene, deltaMs: number, dt: number): void {
    const p = this.power;
    if (p) {
      p.leftMs -= deltaMs;
      p.bar.width = 104 * Math.max(0, p.leftMs / p.totalMs);
      if (p.leftMs <= 0) this.endPower();
    }
    const kind = this.power?.kind;
    if (kind === 'zoomies') {
      this.zoomTrail += deltaMs;
      if (this.zoomTrail > 40) {
        this.zoomTrail = 0;
        const sp = this.petSprite;
        const y = sp.y - Phaser.Math.FloatBetween(0.15, 0.85) * sp.displayHeight;
        const streak = this.add.rectangle(sp.x - sp.displayWidth * 0.45, y, Phaser.Math.Between(22, 40), 3, 0xfff2c8, 0.9).setOrigin(1, 0.5).setDepth(1.95);
        this.tweens.add({ targets: streak, x: streak.x - 140, alpha: 0, duration: 260, onComplete: () => streak.destroy() });
      }
    } else if (kind === 'magnet' && !this.horizon) {
      const k = Math.min(1, dt * 7);
      this.treats.children.each((c) => {
        const t = c as Img;
        // (the F-E-T-C-H letters are left where they are: they bob on a tween that holds
        // their height, so a pull only slid them sideways, over the pet too early, and past it)
        if (t.active && !t.getData('letter') && t.x > this.pet.x - 30 && t.x - this.pet.x < MAGNET_REACH) {
          t.x += (this.pet.x - t.x) * k;
          t.y += (this.pet.y - t.y) * k;
        }
        return true;
      });
    }
  },
  /** Zoomies: an obstacle goes flying instead of tripping the pet. */
  knockAway(this: GameScene, o: Img): void {
    o.setData('safe', true).setData('knocked', true);
    if (o.body) this.physics.world.disable(o);
    this.tweens.add({ targets: o, x: o.x + 260, y: o.y - 220, angle: 540, alpha: 0, duration: 650, ease: 'Quad.easeOut', onComplete: () => o.destroy() });
    sfx.bonk();
  },
  /** "Start with a bonus?": four buttons under "Tap to run", paid for from the treat jar. */
  showBoosts(this: GameScene): void {
    this.boostUi?.destroy();
    this.boostUi = undefined;
    if (this.level.id === 1 && !tutorialDone()) return;
    const jar = this.progress.bonusTreats;
    const c = this.add.container(GAME_WIDTH / 2, 296).setDepth(20);
    const color = this.darkSky ? '#fff8e8' : '#1d2b1f';
    c.add(
      this.add
        .text(0, -40, `Start with a bonus?   Treat jar: ${jar}`, { fontFamily: 'Arial, sans-serif', fontSize: '16px', fontStyle: 'bold', color, resolution: RENDER_SCALE })
        .setOrigin(0.5)
        .setShadow(0, 1, this.darkSky ? 'rgba(0,0,0,0.4)' : 'rgba(255,255,255,0.6)', 0),
    );
    const short: Record<PowerKind, string> = { zoomies: 'Zoomies', magnet: 'Magnet', shield: 'Bubble', double: 'Double' };
    const frames: [PowerKind, Rect][] = [];
    const refresh = () => frames.forEach(([k, bg]) => bg.setStrokeStyle(k === this.boost ? 4 : 2, k === this.boost ? 0x3f9a3a : 0xc79a3e));
    POWER_KINDS.forEach((kind, i) => {
      const def = POWERS[kind];
      const afford = jar >= def.price;
      const b = this.add.container((i - 1.5) * 124, 0).setAlpha(afford ? 1 : 0.5);
      const bg = this.add.rectangle(0, 0, 114, 50, 0xfbf6ea, 0.94).setInteractive({ useHandCursor: true });
      const icon = this.art(this.add.image(-36, 0, `pw-${kind}`), 0.95);
      const font = { fontFamily: 'Arial, sans-serif', fontStyle: 'bold', color: '#16202a', resolution: RENDER_SCALE };
      const name = this.add.text(-14, -9, short[kind], { ...font, fontSize: '15px' }).setOrigin(0, 0.5);
      const price = this.add.text(-14, 10, `${def.price} treats`, { ...font, fontSize: '12px', fontStyle: 'normal' }).setOrigin(0, 0.5);
      b.add([bg, icon, name, price]);
      c.add(b);
      frames.push([kind, bg]);
      bg.on('pointerdown', () => {
        this.uiTap = true;
        if (!afford) {
          this.toast(`${def.name} needs ${def.price} treats in the jar`, color);
          return;
        }
        if (this.boostFree) {
          this.toast(`Your free ${POWERS[this.boost!].name} comes on when you start`, color);
          return;
        }
        this.boost = this.boost === kind ? undefined : kind;
        refresh();
        if (this.boost) this.toast(`${def.name} comes on when you start`, color);
      });
    });
    if (this.boost && !this.boostFree && jar < POWERS[this.boost].price) this.boost = undefined;
    refresh();
    // Retrying a level just lost: a free bonus for a short video (a few a day, phone app only)
    if (runMemo.lostOn === this.level.id && !this.boostFree && rewardedReady() && freeBonusLeft()) {
      const font = { fontFamily: 'Arial, sans-serif', fontStyle: 'bold', color: '#16202a', resolution: RENDER_SCALE };
      const bg = this.add.rectangle(0, 48, 300, 34, 0xffe9a8, 0.96).setStrokeStyle(2, 0xc79a3e).setInteractive({ useHandCursor: true });
      const label = this.add.text(0, 48, '🎬 Watch a video for a free bonus', { ...font, fontSize: '15px' }).setOrigin(0.5);
      c.add([bg, label]);
      bg.on('pointerdown', () => {
        this.uiTap = true;
        bg.disableInteractive();
        watchForBonus((earned) => {
          if (!earned || this.state !== 'ready') {
            bg.setInteractive({ useHandCursor: true });
            return;
          }
          const kind = Phaser.Utils.Array.GetRandom([...POWER_KINDS]);
          this.boost = kind;
          this.boostFree = true;
          refresh();
          bg.destroy();
          label.destroy();
          this.toast(`Free ${POWERS[kind].name}! It comes on when you start`, color);
        });
      });
    }
    this.boostUi = c;
  },
  // ---------- Treat streak ----------
  streakMult(this: GameScene): number {
    return 1 + STREAK.steps.filter((n) => this.streak >= n).length;
  },
  /** A treat caught: the streak grows, and from x2 up each treat scores extra points. */
  addToStreak(this: GameScene): void {
    const before = this.streakMult();
    this.streak += 1;
    this.streakBest = Math.max(this.streakBest, this.streak);
    const m = this.streakMult();
    if (m > 1) this.bonus += (m - 1) * SCORE.treat;
    if (m > before) {
      this.streakText.setText(`x${m} streak`).setVisible(true);
      this.tweens.add({ targets: this.streakText, scale: { from: 1.8, to: 1 }, duration: 380, ease: 'Back.easeOut' });
      this.toast(`Treat streak! Treats score x${m}`, '#d6402b');
      sfx.ding();
    }
  },
  /** A bump, or a treat let past: the streak starts over. */
  breakStreak(this: GameScene): void {
    if (this.streakMult() > 1) {
      const t = this.streakText;
      this.tweens.add({ targets: t, alpha: 0, duration: 300, onComplete: () => t.setVisible(false).setAlpha(1) });
    }
    this.streak = 0;
  },
  /** Side-on: a plain treat that went past the pet without being caught breaks the streak. */
  updateMissedTreats(this: GameScene): void {
    if (!this.streak) return;
    const behind = this.pet.x - this.petW;
    this.treats.children.each((c) => {
      const t = c as Img;
      if (!t.active || t.getData('missed') || t.x > behind) return true;
      t.setData('missed', true);
      if (!t.getData('letter') && !t.getData('golden') && !t.getData('power') && !t.getData('pickup')) this.breakStreak();
      return true;
    });
  },
  // ---------- Save me ----------
  /**
   * The last paw is gone: once a run, the game stops and offers to keep going
   * from right here, for treats from the jar or a short video (phone app).
   * False when it can't be offered (the run ends as usual).
   */
  offerSaveMe(this: GameScene): boolean {
    if (this.saveOffered || this.boss || this.tut || this.state !== 'playing') return false;
    const video = rewardedReady();
    if (this.progress.bonusTreats < SAVE_ME.treats && !video) return false;
    this.saveOffered = true;
    sfx.bonk();
    this.paws = 0;
    this.updatePaws();
    // everything stops where it is
    this.paused = true;
    this.physics.pause();
    this.tweens.pauseAll();
    this.time.paused = true;
    this.anims.pauseAll();
    this.weather.forEach((w) => w.pause());
    this.pauseBtn?.setVisible(false);
    this.petSprite.setTint(dim(this.look.tint ?? 0xffffff));
    const unfreeze = () => {
      this.paused = false;
      this.time.paused = false;
      this.petSprite.setTint(this.look.tint ?? 0xffffff);
      if (this.look.tint === undefined) this.petSprite.clearTint();
    };
    const no = () => {
      unfreeze();
      this.physics.resume();
      this.tweens.resumeAll();
      // (the animation clock is shared by the whole game: left paused, the next
      // level started with the pet frozen mid-stride until a pause and resume)
      this.anims.resumeAll();
      this.weather.forEach((w) => w.resume());
      this.endRun('Bonk!');
    };
    track('save_me_offer', { level: this.level.id, video, treats: this.progress.bonusTreats >= SAVE_ME.treats });
    openSaveMe(this.cardHost(), { price: SAVE_ME.treats, video, seconds: SAVE_ME.seconds }, {
      treats: () => {
        track('save_me_treats', { level: this.level.id, price: SAVE_ME.treats });
        this.progress.bonusTreats -= SAVE_ME.treats;
        saveProgress(this.progress);
        unfreeze();
        this.saveMe();
      },
      video: () => showRewarded((earned) => {
        track('video_reward', { placement: 'saveme', earned });
        if (!earned) return no();
        unfreeze();
        this.saveMe();
      }),
      no,
    });
    return true;
  },
  /** Saved: all paws back, the trail just ahead cleared, a moment of blinking, and off again. */
  saveMe(this: GameScene): void {
    this.paused = true;
    this.resume();
    this.pauseBtn?.setVisible(true);
    this.paws = PAWS;
    this.updatePaws();
    this.pawIcons.forEach((p) => this.tweens.add({ targets: p, scale: { from: 1.7, to: 1 }, duration: 320, ease: 'Back.easeOut' }));
    if (this.distraction) this.clearDistraction();
    // clear the way
    this.obstacles.children.each((c) => {
      const o = c as Img;
      if (o.active && o.x < this.pet.x + SAVE_ME.clearPx) {
        o.setData('safe', true).setData('knocked', true);
        this.tweens.add({ targets: o, alpha: 0, duration: 250, onComplete: () => o.destroy() });
      }
      return true;
    });
    this.horizon?.clearNear(SAVE_ME.clearPx);
    this.safeUntil = this.time.now + SAVE_ME.safeMs;
    this.tweens.add({ targets: this.petSprite, alpha: 0.35, duration: 150, yoyo: true, repeat: Math.floor(SAVE_ME.safeMs / 300) - 1, onComplete: () => this.petSprite.setAlpha(1) });
    this.setSpeedFactor(1, 300);
    sfx.ding();
    this.petSound(2);
    this.toast('Saved! Keep going!', '#1f6f2a');
  },
};
