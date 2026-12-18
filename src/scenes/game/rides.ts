// Rides (carts, zip-lines, lifts, coasters) and the springboards and speed strips.
// Part of GameScene: these methods are added to its prototype (see the end of
// GameScene.ts), so `this` is the running level and they can use all of it.
import Phaser from 'phaser';
import { track } from '../../analytics';
import { artScale } from '../../art/paint';
import { artBox, artFromFile } from '../../art/artFiles';
import { WATER_SURFACE } from '../../art/round2';
import * as sfx from '../../audio/sfx';
import * as music from '../../audio/music';
import { BOOST, WARN, GAME_HEIGHT, GAME_WIDTH, PET, RENDER_SCALE, SCORE, SPAWN } from '../../config';
import { saveProgress, type ObstacleKind } from '../../levels';
import { RIDE, RIDES } from '../../rides';
import type { GameScene } from '../GameScene';
import { Body, CAP_BLEND_FADE, CAP_FADE, Img, Ledge, OBSTACLES, STRIP_MARGIN, SURFACE_Y } from './shared';

export const rides = {
  // ---------- Rides ----------
  /** A ride waits on the trail just past x: hop on (or run up to it and the pet hops on by itself). */
  spawnRide(this: GameScene, x: number): void {
    const def = RIDES[this.level.ride!.kind];
    this.nextRideAt = Infinity; // (set again once this one is left behind)
    const img = this.art(this.add.image(0, 0, def.key)).setOrigin(0, 1).setDepth(1.9);
    const k = img.displayWidth / def.w;
    const left = x + 60;
    const gy = this.groundAt(left + img.displayWidth / 2);
    img.setPosition(left, gy + def.sink * k);
    const anchor = this.add.image(left + def.roof[0] * k, 0, 'shadow').setVisible(false);
    const ledge: Ledge = { img: anchor, pillars: [], w: (def.roof[1] - def.roof[0]) * k, top: img.y - (def.h - def.top) * k };
    this.ledges.push(ledge);
    this.ride = { def, img, ledge, k, state: 'waiting', leftPx: RIDE.lengthM * SCORE.pixelsPerMeter, hopped: false };
    if (def.hang) this.rideCable = this.add.graphics().setDepth(1.89);
    if (this.level.ride!.kind === 'boat') this.addRideWater(left - 40);
    this.nextSpawnIn = 200;
    this.hint(`ride-${this.level.ride!.kind}`, this.say('Hop on for a ride! Tap to jump on', 'Hop on for a ride! Press Space to jump on'));
  },
  /** A boat's water: from the end of the pier (trail px) on past the boat, until the ride is over. */
  addRideWater(this: GameScene, screenX: number): void {
    const top = SURFACE_Y - WATER_SURFACE;
    const blend = this.textures.exists('water-cap-blend');
    const cap = blend ? 'water-cap-blend' : this.softCap();
    const fade = blend ? CAP_BLEND_FADE : CAP_FADE;
    const strip = this.add.tileSprite(0, top, GAME_WIDTH + STRIP_MARGIN * 2, GAME_HEIGHT - top, 'water').setOrigin(0, 0).setTileScale(artScale(this, 'water')).setDepth(2.6);
    const ends = [0, 1].map((i) => this.art(this.add.image(0, top, cap).setOrigin(i ? 0 : 1, 0).setFlipX(i === 1).setDepth(2.6)));
    ends.forEach((e) => e.setScale(e.scaleX, ((GAME_HEIGHT - top) / e.height) * 1.0001));
    const from = this.distancePx + screenX;
    this.ride!.water = { from, to: from + GAME_WIDTH * 2, strip, ends, fade };
  },
  /** Each frame: boarding, riding (the ride stays under the pet), the hop off, and the ride left behind. */
  updateRide(this: GameScene, dx: number): void {
    const r = this.ride;
    if (!r) return;
    const anchor = r.ledge.img;
    if (r.state === 'riding') {
      anchor.x += dx; // (the ledge scrolled with the trail: the ride goes along instead)
      // the pet lands near the deck's back edge: it walks up onto the deck (the ride eases
      // back under it), so its back legs stand on the ride instead of hanging off the end
      const pw = Math.max(this.petW, this.petSprite.displayWidth * 0.85);
      const want = Math.min(Math.max(pw * 0.5 + 12, r.ledge.w * 0.3), r.ledge.w - pw * 0.4);
      const gap = this.pet.x - anchor.x - want;
      if (gap < 0) anchor.x += Math.max(gap, -RIDE.settlePx);
    } else if (r.state === 'parked') anchor.x -= dx;
    r.img.x = anchor.x - r.def.roof[0] * r.k;
    const mid = r.img.x + r.img.displayWidth / 2;
    const base = this.groundAt(mid) + r.def.sink * r.k;
    const bob = r.state === 'riding' ? Math.sin(this.time.now / (r.def.key === 'ride-boat' ? 320 : 110)) * (r.def.key === 'ride-sled' ? 0.6 : 1.4) : 0;
    r.img.y = base + bob;
    const top = base - (r.def.h - r.def.top) * r.k;
    const on = this.onLedge === r.ledge;
    if (top !== r.ledge.top) {
      r.ledge.top = top;
      // (over the hills: the pet rides up and down with it)
      if (on) this.petBody.y = top - this.petBody.height;
    }
    this.drawRideCable(r.def, r.img);
    const front = this.pet.x + this.petW / 2;
    if (r.state === 'waiting') {
      const over = this.pet.x > anchor.x + 10 && this.pet.x < anchor.x + r.ledge.w;
      if (on || (over && this.petBody.bottom <= top + 6)) {
        this.startRide();
      } else if (over) {
        // came in low beside it: up onto it (and held there: the landing check looks at last frame's feet)
        this.petBody.y = top - this.petBody.height;
        this.petBody.setVelocityY(0);
        this.prevBottom = top;
        this.startRide();
      } else if (!r.hopped && this.grounded && front > r.img.x - RIDE.hopLeadPx && this.pet.x < anchor.x) {
        r.hopped = true;
        this.jump();
      }
    } else if (r.state === 'riding') {
      r.leftPx -= dx;
      if (r.water) r.water.to = this.distancePx + GAME_WIDTH + 400;
      if (r.leftPx <= 0 && on && this.grounded) this.endRide();
      // fell off (only a ride up off the ground can be fallen off): it goes on without the pet
      else if (!on && this.grounded) this.endRide(false);
    } else if (r.img.x + r.img.displayWidth < -60 && (!r.water || r.water.to - this.distancePx < -200)) {
      r.img.destroy();
      anchor.destroy();
      this.rideCable?.destroy();
      this.rideCable = undefined;
      if (r.water) {
        r.water.strip.destroy();
        r.water.ends.forEach((e) => e.destroy());
      }
      this.ride = undefined;
      const rd = this.level.ride!;
      this.nextRideAt = this.distancePx + Phaser.Math.Between(rd.everyM[0], rd.everyM[1]) * SCORE.pixelsPerMeter;
      return;
    }
    const w = r.water;
    if (w) {
      const x0 = w.from - this.distancePx;
      const x1 = w.to - this.distancePx;
      const start = x0 - w.fade;
      const span = x1 - x0 + w.fade * 2;
      w.strip.width = Math.max(1, Math.min(span, GAME_WIDTH + STRIP_MARGIN * 2));
      const sx = Phaser.Math.Clamp(-STRIP_MARGIN, start, start + span - w.strip.width);
      w.strip.x = sx;
      w.strip.tilePositionX = (sx - start + (this.time.now / 1000) * 14) / w.strip.tileScaleX;
      w.ends[0].x = x0;
      w.ends[1].x = x1;
    }
  },
  startRide(this: GameScene): void {
    const r = this.ride!;
    r.state = 'riding';
    sfx.ding();
    this.petSound(1);
    this.toast(r.def.hello, this.darkSky ? '#fff8e8' : '#1d2b1f');
    this.easeRide(RIDE.speed, 700);
    this.challengeEvent('ride');
    this.nextSpawnIn = 260;
  },
  /** The ride's over: the pet hops off forward, and the ride stays behind. */
  endRide(this: GameScene, hop = true): void {
    const r = this.ride!;
    r.state = 'parked';
    this.ledges = this.ledges.filter((l) => l !== r.ledge);
    if (this.onLedge === r.ledge) this.onLedge = undefined;
    if (hop) {
      this.jump();
      this.toast(r.def.bye, this.darkSky ? '#fff8e8' : '#1d2b1f');
    }
    this.easeRide(1, 900);
    const end = this.distancePx + r.img.x + r.img.displayWidth;
    if (r.water) r.water.to = end - 10 * r.k;
    // the next obstacle comes after the hop off has landed
    this.lastObstacleEnd = Math.max(this.lastObstacleEnd, end + 160);
    this.nextSpawnIn = 300;
  },
  easeRide(this: GameScene, to: number, ms: number): void {
    this.rideTween?.stop();
    this.rideTween = this.tweens.addCounter({ from: this.rideFactor, to, duration: ms, onUpdate: (tw) => (this.rideFactor = tw.getValue() ?? to) });
  },
  /** Treats up on the ride: a row to run through, or an arc to jump for (jumping from the ride). */
  spawnOnRide(this: GameScene, x: number): void {
    const r = this.ride!;
    const scale = this.baseSpeed / this.level.speed.start;
    if (r.leftPx < 900) {
      // nothing more near the end, so the hop off is clear
      this.nextSpawnIn = 200;
      return;
    }
    const top = r.ledge.top;
    const made: Img[] = [];
    if (Math.random() < 0.5) {
      for (let i = 0; i < 6; i++) made.push(this.addTreat(x + i * 45, top - this.petH * 0.45));
    } else {
      const g = this.physics.world.gravity.y;
      const v = -PET.jumpVelocity * (this.level.gravity ? 1.2 * Math.sqrt(this.level.gravity) : 1);
      const speed = Math.max(150, this.speed);
      const mid = x + 120;
      const peak = (v * v) / (2 * g);
      for (let i = 0; i < 5; i++) {
        const tx = mid + (i - 2) * 45;
        const dt = (tx - mid) / speed;
        made.push(this.addTreat(tx, top - (peak - (g * dt * dt) / 2) - this.petH * 0.45));
      }
    }
    this.letterInto(made[made.length - 1]);
    this.nextSpawnIn = Phaser.Math.Between(380, 520) * scale;
  },
  // ---------- Springboards and speed strips ----------
  /** A springboard or a speed strip on the trail at x (whichever this level has). */
  spawnBoost(this: GameScene, x: number): void {
    const bo = this.level.boost!;
    this.nextBoostAt = this.distancePx + Phaser.Math.Between(bo.everyM[0], bo.everyM[1]) * SCORE.pixelsPerMeter;
    const kinds: ('spring' | 'strip')[] = [];
    if (bo.springs) kinds.push('spring');
    if (bo.strips) kinds.push('strip');
    if (Phaser.Utils.Array.GetRandom(kinds) === 'spring') this.spawnSpring(x);
    else this.spawnStrip(x);
  },
  /** How a springboard jump goes: its starting speed up and its (lighter) pull down. */
  springArc(this: GameScene, superBounce = false): { vy: number; g: number; t: number; h: number } {
    const t = superBounce ? BOOST.superAirS : BOOST.springAirS;
    const h = superBounce ? BOOST.superHeight : BOOST.springHeight;
    return { vy: (4 * h) / t, g: (8 * h) / (t * t), t, h };
  },
  /**
   * A springboard: run onto it (don't jump) and it throws the pet up in a big,
   * floaty jump, with treats along the arc and something to sail over under the top.
   */
  spawnSpring(this: GameScene, x: number): void {
    const gy = this.groundAt(x);
    // the gold one: the second springboard of the run in a level that has one (not in a boss chase)
    this.springsMade++;
    const gold = !!this.level.boost?.gold && !this.goldMade && !this.boss && this.springsMade >= BOOST.goldAfter;
    const goldArt = gold && artFromFile('springboard-gold');
    const img = this.art(this.add.image(x, gy + 1, goldArt ? 'springboard-gold' : 'springboard').setOrigin(0.5, 1).setDepth(0.98));
    this.addDecor(img);
    if (gold) {
      this.goldMade = true;
      // (Elon's gold board; until then the plain one tinted)
      if (!goldArt) img.setTint(0xffe27a, 0xffe27a, 0xffc93a, 0xffc93a);
      img.preFX?.addGlow(0xffd54a, 4, 0, false, 0.1, 12);
      // a warm glow on the ground under it, and sparkles over it
      const halo = this.add.ellipse(x, gy - 4, BOOST.springW * 1.6, 40, 0xffe066, 0.5).setDepth(0.975);
      this.addDecor(halo as unknown as Img);
      this.tweens.add({ targets: halo, alpha: { from: 0.2, to: 0.65 }, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      for (let i = 0; i < 4; i++) {
        const sp = this.add.star(x - 45 + i * 30, gy - 28 - (i % 2) * 16, 4, 2.5, 8, 0xfff3b0).setDepth(1.1);
        this.addDecor(sp as unknown as Img);
        this.tweens.add({ targets: sp, scale: { from: 0.4, to: 1.3 }, alpha: { from: 1, to: 0.25 }, duration: 480, delay: i * 140, yoyo: true, repeat: -1 });
      }
    }
    // a bobbing "Run on!" marker above it, so it reads as something to use, not jump
    const tag = this.add
      .text(x, gy - 58, 'Run on! \u2193', { fontFamily: 'Arial, sans-serif', fontSize: '17px', fontStyle: 'bold', color: gold ? '#ffe066' : '#fff8e8', stroke: '#16202a', strokeThickness: 4, resolution: RENDER_SCALE })
      .setOrigin(0.5)
      .setDepth(1.12);
    this.decor.add(tag);
    (tag.body as Body).setVelocityX(-this.speed);
    this.tweens.add({ targets: tag, y: gy - 68, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.boosts.push({ img, kind: 'spring', used: false, tag, gold });
    this.addDecor(this.add.image(x, gy, 'shadow').setDisplaySize(BOOST.springW * 1.1, 8).setDepth(0.97));
    // where the pet will be when the board throws it (just onto the board's near end)
    const from = x - BOOST.springW / 2 + 8;
    const a = this.springArc();
    const speed = Math.max(150, this.speed);
    const reach = speed * a.t;
    const made: Img[] = [];
    for (let i = 1; i <= 7; i++) {
      const f = i / 8;
      const tx = from + reach * f;
      made.push(this.addTreat(tx, this.groundAt(from) - 4 * a.h * f * (1 - f) - this.petH * 0.45));
    }
    this.letterInto(made[3]);
    // something to sail over, under the top of the jump (jumped the usual way if the board was missed)
    const jumps = (Object.keys(this.level.obstacles) as ObstacleKind[]).filter((k) => !OBSTACLES[k].slide && !OBSTACLES[k].decor);
    if (jumps.length && reach > 420) this.placeObstacle(from + reach * 0.5, Phaser.Utils.Array.GetRandom(jumps));
    // the next obstacle waits until after the landing
    this.lastObstacleEnd = Math.max(this.lastObstacleEnd, this.distancePx + from + reach);
    const scale = this.baseSpeed / this.level.speed.start;
    this.nextSpawnIn = reach + SPAWN.minGap * scale;
    if (gold) this.hint('gold-spring', 'A gold springboard! Land a jump right on it to find a secret');
    else this.hint('springboard', 'A springboard! Run onto it for a big bounce');
  },
  /** A speed strip: run over it for a short burst of the Zoomies, with a line of treats to zoom through. */
  spawnStrip(this: GameScene, x: number): void {
    const gy = this.groundAt(x);
    const img = this.art(this.add.image(x, gy + 4, 'speed-strip').setOrigin(0.5, 1).setDepth(0.96));
    img.setRotation(Math.atan2(this.groundAt(x + 40) - this.groundAt(x - 40), 80));
    this.addDecor(img);
    this.boosts.push({ img, kind: 'strip', used: false });
    this.tweens.add({ targets: img, alpha: { from: 1, to: 0.55 }, duration: 380, yoyo: true, repeat: -1 });
    const made: Img[] = [];
    for (let i = 0; i < BOOST.stripTreats; i++) {
      const tx = x + 160 + i * 48;
      made.push(this.addTreat(tx, this.groundAt(tx) - 30));
    }
    this.letterInto(made[made.length - 1]);
    this.nextSpawnIn = 380 * (this.baseSpeed / this.level.speed.start);
    this.hint('speed-strip', 'A speed strip! Run over it for a burst of the Zoomies');
  },
  /** Each frame: the pet running onto a springboard or over a strip, and landing from a springboard jump. */
  updateBoosts(this: GameScene): void {
    if (this.springFlight && this.grounded && this.time.now - this.springAt > 200) this.endSpringFlight();
    if (!this.boosts.length) return;
    const px = this.pet.x;
    for (const b of this.boosts) {
      if (b.used || !b.img.active) continue;
      const half = (b.kind === 'spring' ? BOOST.springW : BOOST.stripW) / 2;
      if (px > b.img.x + half) {
        b.used = true; // went over it in the air
        continue;
      }
      if (px < b.img.x - half + 6) continue;
      if (b.kind === 'spring') {
        // run onto it for the bounce; a jump that comes down right onto it is a super bounce
        if (this.chasing || this.state !== 'playing' || this.springFlight) continue;
        const above = b.img.y - b.img.displayHeight - this.petBody.bottom;
        const landing = !this.grounded && this.petBody.velocity.y > 0 && above <= BOOST.superLandH;
        if (!this.grounded && !landing) continue; // (in the air over it: sails on by)
        b.used = true;
        b.tag?.destroy();
        this.springLaunch(b.img, landing, b.gold);
      } else if (this.petBody.bottom >= this.groundAt(px) - 24 && this.state === 'playing' && !this.chasing) {
        b.used = true;
        this.startPower('zoomies', BOOST.stripMs, 'Speed strip! Zoom!');
        const ring = this.add.circle(px, this.petBody.bottom - 8, 14, 0xffffff, 0).setStrokeStyle(4, 0xffa63c).setDepth(5);
        this.tweens.add({ targets: ring, scaleX: 5, scaleY: 1.6, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
      }
    }
    this.boosts = this.boosts.filter((b) => b.img.active && b.img.x > -100);
  },
  /** Thrown up by a springboard: a big jump with a lighter pull, until the pet lands. */
  springLaunch(this: GameScene, board: Img, superBounce = false, gold = false): void {
    this.jump();
    this.jumpFromKey = false; // (holding Space doesn't change this one)
    const a = this.springArc(superBounce);
    // (from a little above the ground: thrown to the same top, not higher)
    const up = Math.max(0, board.y - this.petBody.bottom);
    const vy = up > 0 ? Math.sqrt(2 * a.g * Math.max(40, a.h - up)) : a.vy;
    this.petBody.setVelocityY(-vy);
    if (superBounce) {
      // off the top of the screen and back down a long way on: nothing to bump into on the way down
      const reach = Math.max(150, this.speed) * a.t;
      this.safeUntil = Math.max(this.safeUntil, this.time.now + a.t * 1000 + 600);
      this.lastObstacleEnd = Math.max(this.lastObstacleEnd, this.distancePx + this.pet.x + reach + 120);
      this.nextSpawnIn = Math.max(this.nextSpawnIn, reach + 120);
      if (gold) {
        // up and away to the secret sky run (it goes once the pet is off the top of the screen)
        this.skyDue = true;
        this.toast('Super bounce! Up, up and away...', this.darkSky ? '#fff8e8' : '#1d2b1f');
      } else if (!this.progress.found?.includes('super-bounce')) {
        // the first one ever on a plain board: a secret found, with a one-time prize in the jar
        // (in the jar now, so it's kept even if the run is lost after)
        (this.progress.found ??= []).push('super-bounce');
        this.progress.bonusTreats += BOOST.secretTreats;
        saveProgress(this.progress);
        track('secret_found', { secret: 'super_bounce', level: this.level.id });
        this.secretBanner('Secret found: Super Bounce!', `+${BOOST.secretTreats} treats in your jar`);
        this.confetti(false);
        this.petSound(2);
      } else {
        this.extraTreats += BOOST.superTreats;
        this.toast(`Super bounce! +${BOOST.superTreats} treats`, this.darkSky ? '#fff8e8' : '#1d2b1f');
      }
      sfx.ding();
    }
    this.petBody.setGravityY(a.g - this.physics.world.gravity.y);
    this.springFlight = true;
    this.springAt = this.time.now;
    this.time.delayedCall(90, () => sfx.jump());
    const sy = board.scaleY;
    this.tweens.add({ targets: board, scaleY: { from: sy * 0.55, to: sy }, duration: 420, ease: 'Back.easeOut' });
    this.challengeEvent('spring');
  },
  /** A big gold note for a secret found: pops in, stays a moment, then floats away. */
  secretBanner(this: GameScene, title: string, sub: string): void {
    const font = { fontFamily: 'Arial, sans-serif', fontStyle: 'bold', resolution: RENDER_SCALE, align: 'center' };
    const c = this.add.container(GAME_WIDTH / 2, 215).setDepth(16); // (under the toasts)
    const t1 = this.add.text(0, -18, title, { ...font, fontSize: '34px', color: '#ffe066', stroke: '#5a3a00', strokeThickness: 7 }).setOrigin(0.5);
    const t2 = this.add.text(0, 24, sub, { ...font, fontSize: '22px', color: '#fff8e8', stroke: '#16202a', strokeThickness: 5 }).setOrigin(0.5);
    const w = Math.max(t1.width, t2.width) + 48;
    const bg = this.add.graphics();
    bg.fillStyle(0x16202a, 0.72).fillRoundedRect(-w / 2, -50, w, 100, 18);
    bg.lineStyle(3, 0xffd54a, 1).strokeRoundedRect(-w / 2, -50, w, 100, 18);
    c.add([bg, t1, t2]);
    c.setScale(0.3).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 380, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, y: 185, alpha: 0, delay: 2600, duration: 500, onComplete: () => c.destroy() });
  },
  /** Off the top of the screen from the gold springboard: the run waits while the pet plays the sky run. */
  goSky(this: GameScene): void {
    this.skyDue = false;
    this.inSky = true;
    music.stopMusic(0.2);
    this.events.once(Phaser.Scenes.Events.RESUME, (_s: unknown, data?: { treats?: number }) => this.backFromSky(data?.treats ?? 0));
    this.scene.pause();
    this.scene.launch('sky');
    this.scene.bringToTop('sky');
  },
  /** Back from the sky run: the treats it got, and the pet drops back in from the top of the screen. */
  backFromSky(this: GameScene, treats: number): void {
    this.inSky = false;
    this.extraTreats += treats;
    this.challengeEvent('sky');
    music.playLevel(this.level.art);
    this.petBody.setVelocityY(0);
    const lift = this.petBody.bottom + 10; // (just above the top of the screen)
    if (lift > 0) this.pet.y -= lift;
    // (time went on while the run waited: nothing to bump into while the pet drops back down)
    const fall = Math.max(150, this.speed) * 1.6;
    this.safeUntil = this.time.now + 2200;
    this.lastObstacleEnd = Math.max(this.lastObstacleEnd, this.distancePx + this.pet.x + fall + 120);
    this.nextSpawnIn = Math.max(this.nextSpawnIn, fall + 120);
    this.toast(treats ? `Secret sky run! +${treats} treats` : 'Back down!', this.darkSky ? '#fff8e8' : '#1d2b1f');
  },
  endSpringFlight(this: GameScene): void {
    this.springFlight = false;
    this.petBody.setGravityY(0);
  },
  /**
   * Obstacles going past the pet: one it jumped (or slid or dove under)
   * without a bump counts for the challenges.
   */
  updateClears(this: GameScene): void {
    const pb = this.petBody;
    this.obstacles.children.each((c) => {
      const o = c as Img;
      const b = o.body as Body | null;
      if (!o.active || !b || o.getData('passed')) return true;
      if (b.right < pb.left) {
        o.setData('passed', true);
        if (!o.getData('touched') && !o.getData('knocked')) {
          const how = o.getData('under') ? 'duck' : o.getData('air') ? 'jump' : undefined;
          if (how) this.challengeEvent(`${how}:${o.texture.key}`);
          if (how) this.onCleared(o);
        }
      } else if (b.left < pb.right) {
        if (this.sliding && (o.getData('over') || o.getData('low'))) o.setData('under', true);
        if (!this.grounded) o.setData('air', true);
      }
      return true;
    });
  },
  /**
   * A sign pops up over a hard obstacle as it comes on screen (one to slide
   * or dive under, a tall, wide or rolling one, the first of each kind, and
   * on the first levels every one), and goes once it's close.
   */
  updateWarnings(this: GameScene): void {
    this.obstacles.children.each((c) => {
      const o = c as Img;
      if (!o.active || o.getData('warned') !== undefined || o.x > GAME_WIDTH + 30) return true;
      const key = o.texture.key;
      const first = !this.warnSeen.has(key);
      this.warnSeen.add(key);
      const box = artBox(this, key);
      const under = !!(o.getData('over') || o.getData('low'));
      const hard = under || first || this.level.id <= WARN.allUntilLevel || box.h * o.scaleY >= WARN.tall || box.w * o.scaleX >= WARN.wide || key === 'tumbleweed';
      o.setData('warned', hard);
      if (!hard || this.tut || this.boss) return true;
      const sign = this.art(this.add.image(o.x, 0, under ? 'warn-duck' : 'warn-jump').setOrigin(0.5, 1).setDepth(9));
      const scale = sign.scaleX;
      sign.setScale(0);
      this.tweens.add({ targets: sign, scale, duration: 260, ease: 'Back.easeOut' });
      sign.setData('top', -o.displayHeight * o.originY + box.y * o.scaleY);
      this.warnSigns.push({ o, sign });
      return true;
    });
    this.warnSigns = this.warnSigns.filter(({ o, sign }) => {
      const near = !o.active || o.x - this.pet.x < WARN.goneAtPx;
      if (near) {
        this.tweens.add({ targets: sign, alpha: 0, y: sign.y - 14, duration: 200, onComplete: () => sign.destroy() });
        return false;
      }
      sign.setPosition(o.x, o.y + (sign.getData('top') as number) - WARN.above + Math.sin(this.time.now / 140) * 3);
      return true;
    });
  },
  clearWarnings(this: GameScene): void {
    this.warnSigns.forEach(({ sign }) => sign.destroy());
    this.warnSigns = [];
  },
};
