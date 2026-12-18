// Swimming: the water stretches, hops, dives, lily pad chains and duck families.
// Part of GameScene: these methods are added to its prototype (see the end of
// GameScene.ts), so `this` is the running level and they can use all of it.
import Phaser from 'phaser';
import { artScale, resOf } from '../../art/paint';
import { WATER_CAP_W, WATER_SURFACE } from '../../art/round2';
import * as sfx from '../../audio/sfx';
import { CLIMB, GAME_HEIGHT, GAME_WIDTH, GROUND_Y, PET, SCORE, SPECIES, SWIM } from '../../config';
import type { GameScene } from '../GameScene';
import { BACK_WATER_H, CAP_BLEND_FADE, CAP_FADE, FAR_WATER_H, FAR_WATER_UP, Img, STRIP_MARGIN, SURFACE_Y, SWIMMERS } from './shared';

export const swim = {
  // ---------- Swimming ----------
  /** A stretch of water starting a little past x (screen px), `len` trail px long. */
  spawnWater(this: GameScene, x: number, len: number): void {
    const from = this.distancePx + x + 120;
    const to = from + len;
    // level ground under the water and its banks
    this.flats.push({ from: from - CLIMB.flatRamp, to: to + CLIMB.flatRamp });
    const top = SURFACE_Y - WATER_SURFACE;
    const inset = WATER_CAP_W * 1.1;
    // the painted blend cap fades over the strip; otherwise the plain cap gets a short fade here
    const blend = this.textures.exists('water-cap-blend');
    const cap = blend ? 'water-cap-blend' : this.softCap();
    const fade = blend ? CAP_BLEND_FADE : CAP_FADE;
    // (the strip runs a little under each shore piece, where it fades out)
    const span = len - inset * 2 + fade * 2;
    const strip = this.add
      .tileSprite(0, top, Math.min(span, GAME_WIDTH + STRIP_MARGIN * 2), GAME_HEIGHT - top, 'water')
      .setOrigin(0, 0)
      .setTileScale(artScale(this, 'water'))
      .setDepth(2.6);
    const ends = [0, 1].map((i) => this.art(this.add.image(0, top, cap).setOrigin(i ? 0 : 1, 0).setFlipX(i === 1).setDepth(2.6)));
    // stretch the ends down to the bottom of the screen
    ends.forEach((e) => e.setScale(e.scaleX, ((GAME_HEIGHT - top) / e.height) * 1.0001));
    // The lake behind the pet, so it swims out in the water instead of along
    // the shore. Drawn squashed (it's farther away), behind the pet and the
    // things floating in it; its shore pieces turned over, so the far bank
    // curves away from the camera.
    let back: Phaser.GameObjects.TileSprite;
    let backEnds: Img[];
    if (this.textures.exists('water-far') && this.textures.exists('water-far-cap')) {
      // the painted far water, out to a soft far shore (it fades into the bank at each end)
      const farTop = SURFACE_Y - FAR_WATER_UP;
      back = this.add.tileSprite(0, farTop, strip.width, FAR_WATER_H, 'water-far').setOrigin(0, 0).setTileScale(artScale(this, 'water-far')).setDepth(0.93);
      backEnds = [0, 1].map((i) => this.art(this.add.image(0, farTop, 'water-far-cap').setOrigin(i ? 0 : 1, 0).setFlipX(i === 1).setDepth(0.93)));
    } else {
      const backTop = GROUND_Y - BACK_WATER_H;
      // (down past the front water's wavy top edge, so nothing behind shows between the waves)
      const backH = top - backTop + 12;
      back = this.add
        .tileSprite(0, backTop, strip.width, backH, 'water')
        .setOrigin(0, 0)
        .setTileScale(artScale(this, 'water'), artScale(this, 'water') * 0.5)
        .setDepth(0.93);
      backEnds = [0, 1].map((i) => this.art(this.add.image(0, backTop, cap).setOrigin(i ? 0 : 1, 0).setFlip(i === 1, true).setDepth(0.93)));
      backEnds.forEach((e) => e.setScale(e.scaleX, (backH / e.height) * 1.0001));
    }
    if (this.level.theme.storm) {
      for (const o of [strip, back, ...ends, ...backEnds]) o.setTint(0xc8bca0);
    }
    this.waters.push({ from, to, strip, ends, back, backEnds, fade, span, spawned: false });
    this.placeWater();
    // (a boss chase in the water is one long stretch, on a level that may have no swimming of its own)
    const sw = this.level.swim;
    this.nextSwimAt = sw && !this.boss ? to + Phaser.Math.Between(sw.gapM[0], sw.gapM[1]) * SCORE.pixelsPerMeter - GAME_WIDTH : Infinity;
    this.nextSpawnIn = 300;
  },
  /** Lines the water up with the trail (it moves with it). */
  placeWater(this: GameScene): void {
    const inset = WATER_CAP_W * 1.1;
    const drift = (this.time.now / 1000) * 14;
    for (const w of this.waters) {
      const x0 = w.from + inset - this.distancePx;
      // the strips cover the part of the water on screen, their pattern fixed to the water
      const start = x0 - w.fade;
      const x = Phaser.Math.Clamp(-STRIP_MARGIN, start, start + w.span - w.strip.width);
      for (const strip of [w.strip, w.back]) {
        strip.x = x;
        strip.tilePositionX = (x - start + drift * (strip === w.back ? 0.6 : 1)) / strip.tileScaleX;
      }
      // the curved ends meet the strip at each bank (and fade into it)
      const x1 = x0 + w.span - w.fade * 2;
      w.ends[0].x = x0;
      w.ends[1].x = x1;
      w.backEnds[0].x = x0;
      w.backEnds[1].x = x1;
    }
  },
  /**
   * The shore piece with its water side fading out, so it blends into the
   * water strip under it instead of meeting it in a straight seam.
   */
  softCap(this: GameScene): string {
    const key = 'water-cap-soft';
    if (this.textures.exists(key)) return key;
    const src = this.textures.get('water-cap').getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const res = resOf(this, 'water-cap');
    const cv = document.createElement('canvas');
    cv.width = src.width;
    cv.height = src.height;
    const g = cv.getContext('2d')!;
    g.drawImage(src, 0, 0);
    const fade = CAP_FADE * res;
    const grad = g.createLinearGradient(cv.width - fade, 0, cv.width, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = grad;
    g.fillRect(cv.width - fade, 0, fade, cv.height);
    const tex = this.textures.addCanvas(key, cv);
    if (tex) (tex.customData as { res?: number }).res = res;
    return key;
  },
  updateWater(this: GameScene, dt: number): void {
    if (!this.waters.length && !this.swimming && this.waterFactor === 1) return;
    this.placeWater();
    this.waters = this.waters.filter((w) => {
      if (w.to - this.distancePx > -200) return true;
      w.strip.destroy();
      w.back.destroy();
      [...w.ends, ...w.backEnds].forEach((e) => e.destroy());
      return false;
    });
    // Swimming once the pet is past the top of the bank
    const px = this.distancePx + this.pet.x;
    const inWater = this.waters.some((w) => px > w.from + SWIM.bankPx * 0.4 && px < w.to - SWIM.bankPx * 0.4);
    if (inWater !== this.swimming) {
      this.swimming = inWater;
      if (inWater) {
        this.splash(14);
        this.splashBurst();
        sfx.slide();
        this.hint('swim', this.say('Swimming! Tap to hop over, swipe down to dive under', 'Swimming! Space hops over, \u2193 dives under'));
      } else {
        this.splash(6);
      }
    }
    // Slower in the water (cats more so), and back up to speed on land
    const onPad = !!this.onLedge?.img.getData('pad');
    const want = this.swimming && !onPad ? SPECIES[this.choice.species].swimSpeed : 1;
    this.waterFactor += (want - this.waterFactor) * Math.min(1, dt * 3);
    if (Math.abs(want - this.waterFactor) < 0.002) this.waterFactor = want;
    this.updateDiveBubbles();
    this.updateChain();
    this.updateDuckFamily(dt);
    // a ripple now and then behind the paddling pet, bubbles while it dives
    if (this.swimming && this.grounded && Math.random() < dt * 6) {
      if (this.sliding) this.bubbles(2);
      else this.splash(1);
    }
  },
  /** Drops of water kicked up around the pet. */
  splash(this: GameScene, count: number): void {
    const x = this.pet.x;
    const y = SURFACE_Y;
    for (let i = 0; i < count; i++) {
      const d = this.art(this.add.image(x + Phaser.Math.Between(-18, 14), y, 'splash'), Phaser.Math.FloatBetween(0.7, 1.4)).setDepth(2.65).setAlpha(0.9);
      this.tweens.add({
        targets: d,
        x: d.x - Phaser.Math.Between(10, 50),
        y: y - Phaser.Math.Between(8, 34),
        alpha: 0,
        duration: Phaser.Math.Between(300, 520),
        ease: 'Quad.easeOut',
        onComplete: () => d.destroy(),
      });
    }
  },
  /** The painted splash where the pet meets the water (on going in, a dive and landing a hop); it drifts off with the water. */
  splashBurst(this: GameScene): void {
    if (!this.anims.exists('splash-burst')) return;
    const s = this.art(this.add.sprite(this.pet.x + 6, SURFACE_Y, 'splash-burst', 0)).setOrigin(0.5, 0.83).setDepth(2.65);
    s.play('splash-burst');
    s.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => s.destroy());
    this.tweens.add({ targets: s, x: s.x - this.speed * 0.33, duration: 333 });
  },
  /** The painted bubbles over the diving pet, while it's under. */
  updateDiveBubbles(this: GameScene): void {
    const diving = this.swimming && this.sliding && this.grounded && this.state === 'playing';
    if (diving && !this.diveBubbles && this.anims.exists('bubbles')) {
      this.diveBubbles = this.art(this.add.sprite(0, SURFACE_Y, 'bubbles', 0)).setOrigin(0.5, 0.06).setDepth(2.62);
      this.diveBubbles.play('bubbles');
    } else if (!diving && this.diveBubbles) {
      this.diveBubbles.destroy();
      this.diveBubbles = undefined;
    }
    this.diveBubbles?.setX(this.pet.x + 10);
  },
  /** Bubbles rising from the diving pet to the surface. */
  bubbles(this: GameScene, count: number): void {
    for (let i = 0; i < count; i++) {
      const b = this.add.circle(this.pet.x + Phaser.Math.Between(-20, 24), SURFACE_Y + Phaser.Math.Between(10, 34), Phaser.Math.FloatBetween(1.5, 3.5), 0xffffff, 0).setStrokeStyle(1.2, 0xffffff, 0.85).setDepth(2.65);
      this.tweens.add({
        targets: b,
        y: SURFACE_Y - 2,
        x: b.x - Phaser.Math.Between(20, 60),
        alpha: 0,
        delay: i * 60,
        duration: Phaser.Math.Between(420, 700),
        ease: 'Sine.easeOut',
        onComplete: () => b.destroy(),
      });
    }
  },
  /** Something in the water: a floating log, crate or lily pad to hop, or a footbridge to dive under. */
  spawnInWater(this: GameScene, x: number): void {
    // a lily pad chain or a duck family now and then, if there's room before the far bank
    const ex = this.level.swim!.extras ?? [];
    const wx = this.distancePx + x;
    const water = this.waters.find((w) => wx > w.from && wx < w.to);
    const room = water ? water.to - SWIM.bankPx - 260 - wx : 0;
    if (ex.includes('chain') && !this.chain && Math.random() < 0.3 && room > 4 * this.lilyPitch() + 200) {
      this.spawnLilyChain(x);
      return;
    }
    if (ex.includes('ducks') && !this.duckFamily && Math.random() < 0.25 && room > 1600) {
      this.spawnDuckFamily(x);
      return;
    }
    const kinds = this.level.swim!.obstacles;
    const kind = Phaser.Utils.Array.GetRandom(kinds);
    const def = SWIMMERS[kind];
    // (a floating thing painted half under the water goes over the water strip)
    const painted = !!def.fallback && this.textures.exists(def.key);
    const { key, lift } = painted || !def.fallback ? def : def.fallback;
    const y = SURFACE_Y - lift + (def.dive ? this.overheadDrop() : 0);
    if (this.textures.exists(key)) {
      if (kind === 'footbridge') {
        const pile = ['footbridge-post', 'wood-post', 'umbrella-pole'].find((k) => this.textures.exists(k))!;
        for (const dx of [-72, 72]) {
          const post = this.add.image(x + dx, GAME_HEIGHT, pile).setOrigin(0.5, 1).setDisplaySize(7, GAME_HEIGHT - y).setDepth(1.95);
          this.addDecor(post);
          // a ring where the post goes into the water
          if (this.textures.exists('post-ripple')) this.addDecor(this.art(this.add.image(x + dx, SURFACE_Y, 'post-ripple')).setDepth(2.62));
        }
        // the shade under the deck
        if (this.textures.exists('footbridge-gap')) this.addDecor(this.art(this.add.image(x, y + 6, 'footbridge-gap')).setOrigin(0.5, 0).setDepth(1.94));
      }
      this.addObstacle(x, y, key, def.dive);
      const o = this.obstacles.getLast(true) as Img | null;
      // floating things sit low in the water, behind its surface (or over it, painted half under)
      if (o) {
        o.setDepth(painted ? 2.65 : 1.95);
        if (!def.dive) {
          // landing on top of it is fine (see hits)
          o.setData('float', true);
          this.tweens.add({ targets: o, angle: { from: -3, to: 3 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        }
      }
      if (def.dive) this.hint('dive', this.sys.game.device.input.touch ? 'Swipe down to dive under the bridge!' : 'Press \u2193 to dive under the bridge!');
      else this.hint('hop', this.say('Tap to hop over it!', 'Press Space to hop over it!'));
    }
    // treats bobbing on the water, in a line or over the thing in an arc
    const arc = !def.dive && Math.random() < 0.5;
    for (let i = 0; i < 4; i++) {
      const tx = arc ? x - 60 + i * 40 : x + 200 + i * 45;
      this.addTreat(tx, SURFACE_Y - 24 - (arc ? Math.sin((i / 3) * Math.PI) * 70 : 0));
    }
    const k = Math.max(1, this.baseSpeed / 300);
    this.nextSpawnIn = Phaser.Math.Between(SWIM.gap[0], SWIM.gap[1]) * k;
  },
  // ---------- Lily pad chains and duck families (swimming) ----------
  /** How far apart a chain's pads are: one hop out of the water at full speed. */
  lilyPitch(this: GameScene): number {
    const v = -PET.jumpVelocity * SPECIES[this.choice.species].swimHop;
    return Math.max(150, this.baseSpeed) * ((2 * v) / this.physics.world.gravity.y);
  },
  /**
   * Four big lily pads in a row, one hop apart: hop up onto the first and on
   * along them, pad to pad, running at full speed instead of swimming, with
   * treats over each hop. All four is a hop chain bonus.
   */
  spawnLilyChain(this: GameScene, x: number): void {
    const pitch = this.lilyPitch();
    const pads: Img[] = [];
    const v = -PET.jumpVelocity * SPECIES[this.choice.species].swimHop;
    const top = (v * v) / (2 * this.physics.world.gravity.y);
    for (let i = 0; i < 4; i++) {
      // (the first is bigger: hopping up onto it out of the water lands a little short)
      const W = i ? 130 : 170;
      const left = x + i * pitch - (i ? 0 : 40);
      const pad = this.art(this.add.image(left, SURFACE_Y + 3, 'lily')).setOrigin(0, 0.5).setDepth(2.65);
      pad.setScale((W / pad.width) * (pad.scaleX / Math.abs(pad.scaleX)), (W / pad.width) * 0.9);
      pad.setData('pad', true);
      pads.push(pad);
      this.ledges.push({ img: pad, pillars: [], w: W, top: SURFACE_Y - 3 });
      // treats over the hop to the next pad
      if (i < 3) {
        for (const f of [0.3, 0.5, 0.7]) {
          this.addTreat(left + W / 2 + pitch * f, SURFACE_Y - 3 - 4 * top * f * (1 - f) - this.petH * 0.45);
        }
      }
    }
    this.chain = { pads, landed: new Set() };
    this.nextSpawnIn = 4 * pitch + 260;
    this.hint('lily-chain', this.say('Lily pads! Hop on and hop along them, pad to pad', 'Lily pads! Hop on (Space) and hop along them, pad to pad'));
  },
  updateChain(this: GameScene): void {
    const c = this.chain;
    if (!c) return;
    const pad = this.onLedge?.img;
    if (pad && c.pads.includes(pad) && !c.landed.has(pad)) {
      c.landed.add(pad);
      this.splash(3);
      this.tweens.add({ targets: pad, y: pad.y + 3, duration: 120, yoyo: true });
      if (c.landed.size === c.pads.length) {
        this.bonus += 50;
        sfx.ding();
        this.toast('Hop chain! +50', '#1f6f2a');
        this.challengeEvent('chain');
      }
    }
    if (c.pads.every((p) => !p.active || p.x < -140)) this.chain = undefined;
  },
  /**
   * A mother duck and three ducklings paddle along ahead of the pet, a bit
   * slower than it swims, leaving a trail of treats to follow. When the pet
   * catches up they flap off out of the way, with a bonus.
   */
  spawnDuckFamily(this: GameScene, x: number): void {
    const imgs = ['hz-duck', 'hz-duckling', 'hz-duckling', 'hz-duckling'].map((key, i) => {
      const img = this.art(this.add.image(x - i * (i ? 26 : 0) - (i ? 20 : 0), SURFACE_Y + 9, key), 1.2).setOrigin(0.5, 1).setDepth(1.96);
      return img;
    });
    this.duckFamily = { imgs, dropMs: 0, done: false };
    this.nextSpawnIn = 1800;
    this.hint('duck-family', 'A duck family! Follow their trail of treats');
  },
  updateDuckFamily(this: GameScene, dt: number): void {
    const f = this.duckFamily;
    if (!f) return;
    if (f.done) {
      if (f.imgs.every((d) => !d.active)) this.duckFamily = undefined;
      return;
    }
    // they paddle forward at about half the pet's pace, so it slowly catches up
    const dx = this.speed * dt * 0.5;
    f.imgs.forEach((d, i) => {
      d.x -= dx;
      d.y = SURFACE_Y + 9 + Math.sin(this.time.now / 260 + i) * 1.5;
    });
    // a treat bobbing behind the last duckling now and then
    f.dropMs -= dt * 1000;
    const last = f.imgs[f.imgs.length - 1];
    const wx = this.distancePx + last.x - 30;
    const inWater = this.waters.some((w) => wx > w.from + SWIM.bankPx && wx < w.to - SWIM.bankPx);
    if (f.dropMs <= 0 && inWater && last.x < GAME_WIDTH) {
      f.dropMs = 320;
      this.addTreat(last.x - 30, SURFACE_Y - 24);
    }
    // caught up: they flap off out of the way
    if (f.imgs[0].x - this.pet.x < 150 || !inWater) {
      f.done = true;
      const caught = f.imgs[0].x - this.pet.x < 150;
      f.imgs.forEach((d, i) => {
        this.tweens.add({ targets: d, x: d.x + 160 + i * 30, y: d.y - 160 - i * 20, alpha: 0, angle: -20, duration: 900, delay: i * 80, ease: 'Quad.easeOut', onComplete: () => d.destroy() });
      });
      this.splash(6);
      if (caught) {
        this.bonus += 30;
        sfx.ding();
        this.toast('Quack! Thanks for following! +30', '#1f6f2a');
        this.challengeEvent('ducks');
      }
    }
  },
};
