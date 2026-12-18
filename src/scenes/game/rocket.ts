// The rocket pack runs (Mars Dash, Ring Planet, Asteroid Belt) and the swim flights.
// Part of GameScene: these methods are added to its prototype (see the end of
// GameScene.ts), so `this` is the running level and they can use all of it.
import Phaser from 'phaser';
import * as sfx from '../../audio/sfx';
import { GAME_HEIGHT, GAME_WIDTH, PET, RENDER_SCALE, SAFE_X, SCORE } from '../../config';
import type { GameScene } from '../GameScene';
import { Body, FLIGHT, RING, ROCKET, STEER, SWIM_FLIGHT } from './shared';

export const rocket = {
  // ---------- Rocket pack (Mars Dash, Ring Planet) ----------
  /** A rocket pack waiting on the trail, glowing: run into it to put it on. */
  spawnRocketPack(this: GameScene, x: number): void {
    // It floats up off the ground in a glowing ring with sparkles, like a prize,
    // so it doesn't read as one more rock on the trail.
    // (low enough that the smallest pets still run into it)
    const y = this.groundAt(x) - 46;
    const halo = this.add.circle(x, y, 40, 0xfffbe6, 0.6).setStrokeStyle(4, 0xffc93c).setDepth(1.05);
    this.decor.add(halo);
    (halo.body as Body).setVelocityX(-this.speed);
    this.tweens.add({ targets: halo, scale: { from: 0.92, to: 1.1 }, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const t = this.art(this.add.image(x, y, 'rocket-pack').setDepth(1.1), 1.05);
    t.setData('rocket', true);
    this.treats.add(t);
    const body = t.body as Body;
    body.setAllowGravity(false);
    body.setVelocityX(-this.speed);
    this.roomyTreat(t);
    this.tweens.add({ targets: t, angle: { from: -8, to: 8 }, duration: 480, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const extras: Phaser.GameObjects.GameObject[] = [halo];
    [[-38, -30, 0], [40, -20, 260], [34, 34, 520], [-36, 30, 780]].forEach(([dx, dy, delay]) => {
      const st = this.add.text(x + dx, y + dy, '\u2726', { fontFamily: 'Arial, sans-serif', fontSize: '20px', color: '#fff3a8', resolution: RENDER_SCALE }).setOrigin(0.5).setDepth(1.12);
      this.decor.add(st);
      (st.body as Body).setVelocityX(-this.speed);
      this.tweens.add({ targets: st, alpha: { from: 1, to: 0.15 }, scale: { from: 1.15, to: 0.6 }, duration: 520, delay, yoyo: true, repeat: -1 });
      extras.push(st);
    });
    const tag = this.add
      .text(x, y - 56, 'Grab it!', { fontFamily: 'Arial, sans-serif', fontSize: '16px', fontStyle: 'bold', color: '#fff8e8', stroke: '#16202a', strokeThickness: 4, resolution: RENDER_SCALE })
      .setOrigin(0.5)
      .setDepth(1.12);
    this.decor.add(tag);
    (tag.body as Body).setVelocityX(-this.speed);
    extras.push(tag);
    t.setData('extras', extras);
    this.rocketPickup = t;
    this.nextRocketAt = Infinity;
    this.nextSpawnIn = 700;
    this.hint('rocket-pack', 'A rocket pack! Run into the glowing ring to grab it');
  },
  /** The pack goes on: a fuel gauge in the corner, and holding now flies. endless: it never runs out (the saucer chase), and there's no gauge. */
  startRocket(this: GameScene, endless = false): void {
    const rk = this.level.rocket ?? (endless ? { lengthM: 1 } : undefined);
    if (!rk || this.state !== 'playing') return;
    if (this.distraction) this.clearDistraction();
    this.stopSlide();
    this.braking = false;
    const pack = this.art(this.add.image(0, 0, 'rocket-pack').setDepth(1.95), ROCKET.packScale);
    const flames = [this.add.ellipse(0, 0, 9, 24, 0xff8a3d, 0.95), this.add.ellipse(0, 0, 9, 24, 0xff8a3d, 0.95), this.add.ellipse(0, 0, 4, 14, 0xfff0a0), this.add.ellipse(0, 0, 4, 14, 0xfff0a0)];
    flames.forEach((f) => f.setOrigin(0.5, 0).setDepth(1.94));
    const fuel = this.add.container(SAFE_X + 22, 142).setDepth(20);
    fuel.add(this.add.rectangle(0, 0, 150, 32, 0x16202a, 0.55).setOrigin(0, 0.5));
    fuel.add(this.art(this.add.image(17, 0, 'rocket-pack'), 0.32));
    fuel.add(this.add.text(36, -7, 'Rocket fuel', { fontFamily: 'Arial, sans-serif', fontSize: '14px', fontStyle: 'bold', color: '#fff8e8', resolution: RENDER_SCALE }).setOrigin(0, 0.5));
    fuel.add(this.add.rectangle(36, 8, 104, 6, 0xffffff, 0.3).setOrigin(0, 0.5));
    const bar = this.add.rectangle(36, 8, 104, 6, 0xff8a3d).setOrigin(0, 0.5);
    fuel.add(bar);
    this.rocketVx = 0;
    this.steer = undefined;
    this.rocket = { endAt: endless ? Infinity : Math.min(this.flightCap(), this.distancePx + rk.lengthM * SCORE.pixelsPerMeter), pack, flames, out: false, fuel, bar };
    const sea = !!this.level.underwater;
    fuel.setVisible(!endless && !sea);
    // (under the sea there's no pack: the pet just swims)
    if (sea) {
      pack.setVisible(false);
      flames.forEach((f) => f.setVisible(false));
    }
    this.skyTrails = 0;
    this.ringFuelM = 0;
    sfx.ding();
    this.petSound(1);
    if (sea) this.toast(this.say('Hold your finger down to swim up, let go to sink', 'Hold Space to swim up, let go to sink'), '#fff8e8');
    else if (!endless) this.toast(this.say('Rocket pack! Hold your finger down and slide it to steer', 'Rocket pack! Arrow keys steer, Space flies up'), '#fff8e8');
    this.nextSpawnIn = 520;
    this.followRocket(false);
  },
  /** Each frame with the pack on: the push up while held, the ceiling, the flames and the fuel. */
  updateRocket(this: GameScene, dt: number): void {
    const pk = this.rocketPickup;
    if (pk && !pk.active) {
      // ran past it: another one a little later
      this.rocketPickup = undefined;
      this.nextRocketAt = this.distancePx + 1600;
    }
    const r = this.rocket;
    if (!r) return;
    const b = this.petBody;
    const sea = !!this.level.underwater;
    let hold: boolean;
    if (sea) {
      // (under the sea it's still hold to swim up, let go to sink)
      hold = !r.out && (this.spaceDown || !!this.upKey?.isDown || !!this.pointerStart);
      const k = SWIM_FLIGHT;
      if (hold) b.setVelocityY(Math.max(k.maxUp, b.velocity.y - (this.physics.world.gravity.y + k.lift) * dt));
      else if (b.velocity.y > k.maxFall) b.setVelocityY(k.maxFall);
    } else hold = this.steerRocket(r, dt);
    if (sea && hold && this.time.now >= this.bubbleAt) {
      this.bubbleAt = this.time.now + SWIM_FLIGHT.bubbleMs;
      const sp = this.petSprite;
      this.bubble(sp.x + sp.displayWidth * 0.35, sp.y - sp.displayHeight * 0.7, 2 + Math.random() * 3, 1400);
    }
    if (b.y < ROCKET.topY) {
      b.y = ROCKET.topY;
      if (b.velocity.y < 0) b.setVelocityY(0);
    }
    const left = r.endAt === Infinity ? 1 : Math.max(0, r.endAt - this.distancePx) / (this.level.rocket!.lengthM * SCORE.pixelsPerMeter);
    r.bar.width = 104 * Math.min(1, left);
    this.followRocket(hold);
    this.updateRings();
    if (!r.out && left <= 0) {
      r.out = true;
      r.fuel.destroy();
      const landing = r.endAt >= this.flightCap() - 1;
      this.toast(this.level.underwater ? 'Down to the sand for the ball!' : landing && this.level.rocket?.whole ? 'Coming in to land for the ball!' : 'Out of fuel! Coming in to land', '#fff8e8');
    }
    if (r.out && this.grounded) this.dropPack();
  },
  /**
   * The pack's steering (STEER), each frame: the speed it wants, reached
   * smoothly. True while it's pushing up (long flames).
   */
  steerRocket(this: GameScene, r: NonNullable<GameScene['rocket']>, dt: number): boolean {
    const b = this.petBody;
    // (the saucer's chase keeps the pet in its place, and an empty pack just comes down)
    const sideways = r.endAt !== Infinity && !r.out;
    const minX = PET.homeX - STEER.back;
    const maxX = Math.min(GAME_WIDTH - 180, PET.homeX + STEER.ahead);
    const minY = ROCKET.topY;
    const maxY = this.groundAt(this.pet.x) - this.petH / 2;
    let wantY: number;
    let wantX = 0;
    // (the finger was already down when the pack went on: it holds where it is until the finger slides)
    if (this.pointerStart && !this.steer) this.steer = { x: NaN, y: NaN, tx: this.pet.x, ty: b.center.y };
    const f = this.steer;
    if (r.out) {
      // out of fuel: it falls as it used to
      if (b.velocity.y > ROCKET.maxFall) b.setVelocityY(ROCKET.maxFall);
      this.rocketVx = this.homeDrift();
      return false;
    }
    if (f && this.pointerStart) {
      f.tx = Phaser.Math.Clamp(f.tx, minX, maxX);
      f.ty = Phaser.Math.Clamp(f.ty, minY, maxY);
      wantY = Phaser.Math.Clamp((f.ty - b.center.y) * STEER.follow, -STEER.maxVy, STEER.maxVy);
      if (sideways) wantX = Phaser.Math.Clamp((f.tx - this.pet.x) * STEER.follow, -STEER.maxVx, STEER.maxVx);
    } else {
      const up = this.spaceDown || !!this.upKey?.isDown;
      const down = !!this.downKey?.isDown;
      wantY = up ? -STEER.maxVy : down ? STEER.maxVy : STEER.glide;
      const lr = (this.rightKey?.isDown ? 1 : 0) - (this.leftKey?.isDown ? 1 : 0);
      if (sideways) wantX = lr ? lr * STEER.maxVx : this.homeDrift(STEER.home);
    }
    if (!sideways) wantX = this.homeDrift();
    // (and never past the edges it can fly to)
    if (this.pet.x <= minX && wantX < 0) wantX = 0;
    if (this.pet.x >= maxX && wantX > 0) wantX = 0;
    // ease toward it (and hold off the level's gravity while it does)
    const g = this.physics.world.gravity.y * dt;
    const vy = b.velocity.y;
    b.setVelocityY(vy + Phaser.Math.Clamp(wantY - vy, -STEER.ease * dt, STEER.ease * dt) - g);
    const vx = this.rocketVx;
    this.rocketVx = vx + Phaser.Math.Clamp(wantX - vx, -STEER.ease * dt, STEER.ease * dt);
    return wantY < -40;
  },
  /** Back toward the pet's usual place, at `speed` (px/s), or still once it's there. */
  homeDrift(this: GameScene, speed = STEER.home): number {
    const d = PET.homeX - this.pet.x;
    return Math.abs(d) < 3 ? 0 : Math.sign(d) * Math.min(speed, Math.abs(d) * 4);
  },
  /** The pack on the pet's back, and its flames (long while flying up, a flicker otherwise). */
  followRocket(this: GameScene, hold: boolean): void {
    const r = this.rocket;
    if (!r) return;
    const sp = this.petSprite;
    const x = sp.x - sp.displayWidth * 0.2;
    const y = sp.y - sp.displayHeight * 0.58;
    r.pack.setPosition(x, y).setAngle(sp.angle);
    const by = y + r.pack.displayHeight * 0.42;
    const dx = r.pack.displayWidth * 0.12;
    const k = r.out ? 0 : hold ? Phaser.Math.FloatBetween(0.85, 1.25) : Phaser.Math.FloatBetween(0.2, 0.35);
    r.flames.forEach((f, i) => f.setPosition(x - dx + (i % 2) * dx * 2 + dx * 0.4, by).setScale(1, k).setVisible(k > 0 && !this.level.underwater));
  },
  /** Landed with an empty pack: it drops off behind, and the next one comes later. */
  dropPack(this: GameScene): void {
    const r = this.rocket!;
    this.rocket = undefined;
    r.flames.forEach((f) => f.destroy());
    this.tweens.add({ targets: r.pack, x: r.pack.x - 160, y: r.pack.y + 30, angle: -120, alpha: 0, duration: 700, ease: 'Quad.easeIn', onComplete: () => r.pack.destroy() });
    const rk = this.level.rocket!;
    this.nextRocketAt = this.distancePx + Phaser.Math.Between(rk.everyM[0], rk.everyM[1]) * SCORE.pixelsPerMeter;
    this.nextSpawnIn = Math.max(this.nextSpawnIn, 420);
    this.calmUntil = this.time.now + 2500;
  },
  /** While flying: a floating rock at some height, with a trail of treats along another, and clear sky at the end to land in. */
  spawnInSky(this: GameScene, x: number): void {
    const r = this.rocket!;
    const rk = this.level.rocket!;
    const scale = this.baseSpeed / this.level.speed.start;
    if (r.out || this.distancePx + x - this.pet.x > r.endAt - 500) {
      this.nextSpawnIn = 300;
      return;
    }
    const gy = this.groundAt(x);
    // (in a whole-level flight they drift farther up and down, so the way round keeps changing)
    const drift = rk.whole ? FLIGHT.drift : 12;
    // (a rock bobs up by `drift` from where it's put: even at the top of its bob it stays below the score and paws)
    const top = ROCKET.topY + 36 + drift;
    const bottom = gy - 64;
    const rock = (rx: number, ry: number) => {
      const o = this.addObstacle(rx, ry, Phaser.Utils.Array.GetRandom(rk.rocks ?? [rk.rock]));
      o.setScale(o.scaleX * (o.texture.key === 'jelly' || o.texture.key === 'puffer' ? 1.15 : 1.35));
      this.tweens.add({ targets: o, y: ry - drift, duration: Phaser.Math.Between(900, 1300) * (rk.whole ? 1.8 : 1), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.tweens.add({ targets: o, angle: Phaser.Math.Between(-20, 20), duration: 1600, yoyo: true, repeat: -1 });
    };
    const ry = Phaser.Math.Between(top, bottom);
    rock(x, ry);
    // treats along the part of the sky away from the rock
    const mid = (top + bottom) / 2;
    const ty = ry > mid ? Phaser.Math.Between(top, Math.max(top, ry - 120)) : Phaser.Math.Between(Math.min(bottom, ry + 120), bottom);
    // (the trail starts a little way past the rock, never tight behind it, so there's room to steer across)
    const lead = Phaser.Math.Between(120, 230) * Math.max(1, scale * 0.85);
    // (some trails end in a boost ring: a straight line of treats leading into it)
    this.skyTrails++;
    if (rk.whole && !this.level.underwater && this.skyTrails % FLIGHT.cellEvery === 0) {
      // a fuel cell at the end of the trail
      for (let i = 0; i < 4; i++) this.addTreat(x + lead + i * 42, ty);
      this.addFuelCell(x + lead + 4 * 42 + 30, ty);
    } else if (this.skyTrails > 1 && Math.random() < RING.share) {
      // (not so high it crowds the score, nor so low it brushes the ground)
      const ringY = Phaser.Math.Clamp(ty, Math.min(ROCKET.topY + 110, bottom - 50), bottom - 50);
      for (let i = 0; i < 4; i++) this.addTreat(x + lead + i * 42, ringY);
      this.addRing(x + lead + 4 * 42 + 40, ringY);
    } else {
      for (let i = 0; i < 6; i++) this.addTreat(x + lead + i * 42, ty + Math.sin(i * 0.9) * 22);
    }
    // now and then a second rock a little later, at another height
    // (a second rock only on later packs, and never so close it can't be flown round)
    if (this.distancePx > 1600 * SCORE.pixelsPerMeter / 4 && Math.random() < 0.3) {
      const ry2 = ry > mid ? Phaser.Math.Between(top, Math.max(top, ry - 170)) : Phaser.Math.Between(Math.min(bottom, ry + 170), bottom);
      rock(x + Math.max(380 * scale, lead + 6 * 42 + 110), ry2);
      this.nextSpawnIn = Phaser.Math.Between(820, 940) * scale;
    } else {
      this.nextSpawnIn = Phaser.Math.Between(560, 700) * scale;
    }
    if (this.level.underwater) this.hint('reef-swim', this.say('Swim over or under them: hold to swim up, let go to sink', 'Swim over or under them: hold Space to swim up'));
    else this.hint('rocket-steer', this.say('Slide your finger to steer round the rocks. Let go to glide', 'Arrow keys steer round the rocks. Let go to glide'));
  },
  /** The end of a whole-level flight: far enough before the ball to land and run to it. */
  flightCap(this: GameScene): number {
    return this.level.rocket?.whole ? this.goalPx() - FLIGHT.landPx : Infinity;
  },
  /** A fuel cell floating in the sky (Asteroid Belt): fly into it for more fuel. */
  addFuelCell(this: GameScene, x: number, y: number): void {
    const t = this.art(this.add.image(x, y, 'fuel-cell').setDepth(1.1), 1.1);
    t.setData('fuel', true);
    this.treats.add(t);
    const body = t.body as Body;
    body.setAllowGravity(false);
    body.setVelocityX(-this.speed);
    this.tweens.add({ targets: t, angle: { from: -10, to: 10 }, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.hint('fuel-cell', 'A fuel cell! Fly into it to top up the rocket');
  },
  /** A bubble rising and wobbling (under the sea), gone after `ms`. */
  bubble(this: GameScene, x: number, y: number, r: number, ms: number): void {
    const b = this.add.circle(x, y, r, 0xdff8ff, 0.25).setStrokeStyle(1.2, 0xffffff, 0.7).setDepth(2.4);
    this.tweens.add({ targets: b, y: y - Phaser.Math.Between(90, 160), x: x + Phaser.Math.Between(-20, 20), alpha: 0, duration: ms, ease: 'Sine.easeOut', onComplete: () => b.destroy() });
  },
  /** Under the sea: bubbles rising from the reef now and then. */
  updateReef(this: GameScene): void {
    if (!this.level.underwater || this.time.now < this.reefBubbleAt) return;
    this.reefBubbleAt = this.time.now + Phaser.Math.Between(120, 300);
    this.bubble(Phaser.Math.Between(0, GAME_WIDTH), GAME_HEIGHT - Phaser.Math.Between(0, 120), 2 + Math.random() * 4, Phaser.Math.Between(2200, 3600));
  },
  /** A boost ring in the sky: the back half behind the pet, the front half over it. */
  addRing(this: GameScene, x: number, y: number): void {
    const back = this.art(this.add.image(x, y, 'boost-ring-back').setDepth(1.85));
    const front = this.art(this.add.image(x, y, 'boost-ring-front').setDepth(2.05));
    // (under the sea it's a ring of bubbles)
    if (this.level.underwater) for (const o of [back, front]) o.setTint(0x9ae8ff).setAlpha(0.85);
    for (const o of [back, front]) this.decor.add(o);
    this.tweens.add({ targets: [back, front], scaleY: { from: back.scaleY * 0.96, to: back.scaleY * 1.04 }, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.rings.push({ back, front, used: false });
    if (this.level.underwater) this.hint('bubble-ring', 'A bubble ring! Swim through it for a burst of speed');
    else this.hint('boost-ring', 'A boost ring! Fly through it for more fuel and a burst of speed');
  },
  /** Through a ring: more fuel, a burst of speed and treats. Past it outside: it fades. */
  updateRings(this: GameScene): void {
    if (!this.rings.length) return;
    const r = this.rocket;
    const px = this.pet.x;
    const cy = this.petBody.center.y;
    for (const g of this.rings) {
      if (g.used || !g.front.active) continue;
      if (px < g.front.x - 8) continue;
      g.used = true;
      if (r && !r.out && Math.abs(cy - g.front.y) <= RING.reach && px < g.front.x + 40) {
        const full = this.distancePx + this.level.rocket!.lengthM * SCORE.pixelsPerMeter;
        const addM = Math.min(RING.fuelM, RING.maxFuelM - this.ringFuelM);
        this.ringFuelM += addM;
        r.endAt = Math.min(full, this.flightCap(), r.endAt + addM * SCORE.pixelsPerMeter);
        this.bonus += RING.bonus;
        this.startPower('zoomies', RING.zoomMs, `Boost ring! +${RING.bonus}`);
        this.challengeEvent('ring');
        for (const o of [g.back, g.front]) {
          this.tweens.killTweensOf(o);
          this.tweens.add({ targets: o, scaleX: o.scaleX * 2.2, scaleY: o.scaleY * 1.3, alpha: 0, duration: 420, ease: 'Quad.easeOut', onComplete: () => o.destroy() });
        }
        const burst = this.add.circle(g.front.x, g.front.y, 20, 0xfff6c0, 0.8).setDepth(2.1);
        this.tweens.add({ targets: burst, scale: 4, alpha: 0, duration: 380, onComplete: () => burst.destroy() });
      } else {
        for (const o of [g.back, g.front]) o.setAlpha(0.45);
      }
    }
    this.rings = this.rings.filter((g) => g.front.active && g.front.x > -100);
  },
};
