// Dig spots and tunnels, and Burrow Run's deep caves.
// Part of GameScene: these methods are added to its prototype (see the end of
// GameScene.ts), so `this` is the running level and they can use all of it.
import Phaser from 'phaser';
import { artScale, outlined, resOf } from '../../art/paint';
import { artBox } from '../../art/artFiles';
import { LEDGE_H } from '../../art/ledges';
import { TUNNEL_CEILING, paintDigSpot, paintRoots, paintTunnel } from '../../art/tunnel';
import { paintNightLight } from '../../art/round2';
import * as sfx from '../../audio/sfx';
import { SIZE_SCALE } from '../../art/pets';
import { DISTRACTION, TUNNEL, GAME_HEIGHT, GAME_WIDTH, GROUND_Y, PET, RENDER_SCALE, SCORE } from '../../config';
import type { GameScene } from '../GameScene';
import { Body, CALM_AFTER_MS, CRYSTAL_PX, DEEP_PX, DEN_SINK, DistractionKind, HITBOX, Img, OBSTACLES } from './shared';

export const tunnels = {
  // ---------- Dig spots and tunnels ----------
  /** Loose dirt on the trail with a bone poking out. Slide on it to dig into a tunnel. */
  spawnDigSpot(this: GameScene, x: number): void {
    const key = paintDigSpot(this, this.level.theme.dirt);
    const img = this.art(this.add.image(x, this.groundAt(x) + 6, key).setOrigin(0.5, 1).setDepth(1.02));
    const touch = this.sys.game.device.input.touch;
    const label = this.add
      .text(x, 0, touch ? 'Swipe down to dig!' : 'Press \u2193 to dig!', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#fff8e8',
        backgroundColor: 'rgba(110,70,30,0.88)',
        padding: { x: 7, y: 3 },
        resolution: RENDER_SCALE,
      })
      .setOrigin(0.5, 1)
      .setDepth(10);
    this.digSpot = { img, label, done: false };
    const k = Math.max(1, this.baseSpeed / 300);
    // flat ground from the spot through the whole tunnel (in Burrow Run, to the ball)
    const to = this.level.dig?.burrow ? this.level.goalMeters * SCORE.pixelsPerMeter + 2000 : this.distancePx + x + (TUNNEL.lengthPx + 900) * k;
    this.flats.push({ from: this.distancePx + x - 200, to });
    this.nextSpawnIn = 900 * k; // a clear stretch after the spot
    const d = this.level.dig!;
    this.nextDigAt = this.distancePx + Phaser.Math.Between(d.everyM[0], d.everyM[1]) * SCORE.pixelsPerMeter;
    this.hint('dig', touch ? 'A dig spot! Swipe down on it to dig in' : 'A dig spot! Press \u2193 on it to dig in');
  },
  updateDig(this: GameScene, dx: number): void {
    const s = this.digSpot;
    if (s) {
      s.img.x -= dx;
      s.label.setPosition(s.img.x, s.img.y - s.img.displayHeight - 4 + Math.sin(performance.now() / 130) * 3);
      if (!s.done && this.sliding && this.grounded && this.pet.x - s.img.x > -TUNNEL.digReach && this.pet.x - s.img.x < TUNNEL.digPast) this.enterTunnel();
      if (s.img.x < -80) {
        s.img.destroy();
        s.label.destroy();
        this.digSpot = undefined;
      }
    }
    const t = this.tunnel;
    if (t) {
      t.strip.tilePositionX += dx / t.strip.tileScaleX;
      if (this.distancePx >= t.endAt) this.exitTunnel();
      this.updateBurrow(dx);
    }
  },
  /** Down the hole: a quick fade, then the run goes on underground. */
  enterTunnel(this: GameScene): void {
    const s = this.digSpot!;
    s.done = true;
    this.challengeEvent('dig');
    s.label.setVisible(false);
    this.dust(10);
    sfx.slide();
    const k = Math.max(1, this.baseSpeed / 300);
    const cam = this.cameras.main;
    cam.fadeOut(150, 40, 26, 14);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (this.state !== 'playing') return;
      const ceiling = this.tunnelCeiling();
      const key = paintTunnel(this, ceiling);
      const strip = this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, key).setOrigin(0, 0).setDepth(0.92).setTileScale(artScale(this, key));
      // (Burrow Run's tunnel goes all the way to the ball)
      const burrow = this.level.dig?.burrow;
      this.tunnel = { endAt: burrow ? Infinity : this.distancePx + TUNNEL.lengthPx * k, strip, golden: false, ceiling };
      // what was on the trail stays up there (and its treats don't count against the treat star)
      this.leaveTreatsBehind();
      for (const g of [this.obstacles, this.treats, this.decor]) g.clear(true, true);
      this.dens.forEach((den) => (this.tweens.killTweensOf(den.list), den.destroy()));
      this.dens = [];
      this.fgLayer?.setVisible(false);
      this.weather.forEach((w) => w.setVisible(false));
      this.setHudDark(true);
      this.nextSpawnIn = 300;
      cam.fadeIn(220, 40, 26, 14);
      this.toast(burrow ? 'Digging in! This tunnel goes all the way' : 'Digging in! Bones down here', '#fff8e8');
      this.hint('tunnel', 'Jump the stones, slide under the roots');
      this.digSpot?.label.destroy();
      this.digSpot?.img.destroy();
      this.digSpot = undefined;
    });
  },
  /**
   * How high the tunnel's ceiling sits for this pet (the y its head stops at).
   * Every pet gets the same leeway to time a jump over a stone: the ceiling
   * goes up until the jump keeps the pet's feet above the stone long enough
   * to carry its whole length over it (TUNNEL.jumpWindow to spare at
   * TUNNEL.windowSpeed). Bigger pets are taller and longer, so they get more
   * headroom, and then TUNNEL.roomPerPx more on top so it feels roomy. Never lower than TUNNEL_CEILING.
   */
  tunnelCeiling(this: GameScene): number {
    // the stone's hit area: its height above the ground and its width
    const box = artBox(this, 'rock');
    const res = resOf(this, 'rock');
    const imgH = (this.textures.get('rock').getSourceImage() as HTMLImageElement).height / res;
    const hitBottom = GROUND_Y - OBSTACLES.rock.lift - imgH / 2 + (box.y + box.h) / res;
    const stoneH = GROUND_Y - (hitBottom - (box.h * HITBOX.height) / res);
    const stoneW = (box.w * HITBOX.width) / res;
    const g = this.physics.world.gravity.y;
    const v = -PET.jumpVelocity;
    const top = (v * v) / (2 * g); // a full jump with nothing overhead
    // time the feet spend above the stone when the head stops the rise at `lift`
    const air = (lift: number): number => {
      const t1 = (v - Math.sqrt(v * v - 2 * g * stoneH)) / g;
      const t2 = (v - Math.sqrt(v * v - 2 * g * lift)) / g;
      return t2 - t1 + Math.sqrt((2 * (lift - stoneH)) / g);
    };
    const need = TUNNEL.jumpWindow + (stoneW + this.petW) / TUNNEL.windowSpeed;
    let lo = stoneH + 1;
    let hi = top;
    if (air(hi) <= need) lo = hi;
    for (let i = 0; i < 30 && hi - lo > 0.5; i++) {
      const mid = (lo + hi) / 2;
      if (air(mid) < need) lo = mid;
      else hi = mid;
    }
    // plus extra room for a bigger pet (a large one gets about 50 px more)
    const extra = TUNNEL.roomPerPx * Math.max(0, this.petH - PET.height * SIZE_SCALE.small);
    const ceiling = Math.round(GROUND_Y - this.petH - Math.max(lo, hi) - extra);
    return Phaser.Math.Clamp(ceiling, TUNNEL.highestCeiling, TUNNEL_CEILING);
  },
  /** Light text over a dark background (a night sky or a tunnel), dark text over a light one. */
  setHudDark(this: GameScene, dark: boolean): void {
    this.darkSky = dark;
    this.scoreText.setColor(dark ? '#fff8e8' : '#1d2b1f').setShadow(0, 2, dark ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.5)', 0);
  },
  /** Out of the hole and back on the trail. */
  exitTunnel(this: GameScene): void {
    const t = this.tunnel!;
    this.tunnel = undefined;
    const cam = this.cameras.main;
    cam.fadeOut(150, 40, 26, 14);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      t.strip.destroy();
      for (const g of [this.obstacles, this.decor]) g.clear(true, true);
      this.fgLayer?.setVisible(true);
      this.weather.forEach((w) => w.setVisible(true));
      this.setHudDark(this.skyIsDark);
      cam.fadeIn(220, 40, 26, 14);
      this.dust(10);
      this.calmUntil = this.time.now + CALM_AFTER_MS;
      this.toast('Back on the trail!', this.darkSky ? '#fff8e8' : '#1d2b1f');
    });
  },
  /** Underground: stones to jump, roots to slide under, and lines of buried bones. */
  spawnInTunnel(this: GameScene, x: number): void {
    const t = this.tunnel!;
    const k = Math.max(1, this.baseSpeed / 300);
    const burrow = this.level.dig?.burrow;
    const left = burrow ? this.level.goalMeters * SCORE.pixelsPerMeter - (this.distancePx + x - this.pet.x) : t.endAt - (this.distancePx + x - this.pet.x);
    const deep = this.deep;
    if (deep && this.distancePx + x - this.pet.x > deep.endAt - TUNNEL.clearEndPx * k) {
      // the end of a deep cave: a golden bone, then back up
      this.nextSpawnIn = 200;
      if (!deep.golden) {
        deep.golden = true;
        this.addTreat(x, this.groundAt(x) - 30, true);
      }
      return;
    }
    if (left < TUNNEL.clearEndPx * k || (burrow && left < this.finishClearPx() + 900)) {
      this.nextSpawnIn = 200;
      if (!t.golden) {
        t.golden = true;
        this.addTreat(x, this.groundAt(x) - 30, true);
      }
      return;
    }
    // Burrow Run's crystal cave: crystals along the walls on the last stretch
    if (burrow && left < CRYSTAL_PX) this.crystals(x);
    if (deep) this.glowworms(x);
    const roll = Math.random();
    // (a deeper hole now and then, but not in a deep cave or near the end)
    const holeOk = burrow && !deep && !this.deepSpot && this.distancePx - this.lastDeepAt > 3200 * k && left > DEEP_PX * k + CRYSTAL_PX;
    if (holeOk && roll < 0.22) {
      this.spawnDeepSpot(x);
      this.nextSpawnIn = 820 * k;
      return;
    }
    const pebbles = burrow ? (deep ? 0.4 : 0.22) : 0;
    if (roll < pebbles) {
      this.spawnPebble(x);
    } else if (Math.random() < 0.5) {
      this.placeObstacle(x, 'rock');
    } else {
      const key = paintRoots(this, t.ceiling);
      const h = (this.textures.get(key).getSourceImage() as HTMLCanvasElement).height / resOf(this, key);
      // ('low': slide under it, for the warning sign and the challenges)
      this.addObstacle(x, t.ceiling - 6 + h / 2, key).setData('low', true);
      this.hint('roots', this.say('Swipe down to slide under the roots!', 'Press \u2193 to slide under the roots!'));
    }
    if (this.powerDue()) {
      this.spawnPowerBone(x + 200 * k, this.groundAt(x + 200 * k) - 34);
    } else {
      // a line of bones, low or in a little arc (longer lines down in a deep cave)
      const arc = Math.random() < 0.5;
      const n = deep ? 6 : 4;
      let last: Img | undefined;
      for (let i = 0; i < n; i++) {
        const tx = x + 200 * k + i * 45;
        last = this.addTreat(tx, this.groundAt(tx) - 30 - (arc ? Math.sin((i / (n - 1)) * Math.PI) * 45 : 0));
      }
      this.letterInto(last);
    }
    // Burrow Run gets a little busier the deeper into the level you go
    const busy = burrow ? 1 - 0.22 * Math.min(1, this.distancePx / (this.level.goalMeters * SCORE.pixelsPerMeter)) : 1;
    this.nextSpawnIn = Phaser.Math.Between(TUNNEL.gap[0], TUNNEL.gap[1]) * k * busy;
  },
  addTreat(this: GameScene, x: number, y: number, golden = false): Img {
    // (outlined, so a pale bone still shows on a pale sky, like Blossom Garden's)
    const key = outlined(this, this.choice.species === 'cat' ? 'fish' : 'bone');
    const t = this.art(this.add.image(x, y, key).setDepth(1.1), golden ? 1.5 : 1);
    if (golden) {
      t.setTint(0xffd24a).setData('golden', TUNNEL.goldenBonus);
      this.tweens.add({ targets: t, angle: { from: -10, to: 10 }, duration: 400, yoyo: true, repeat: -1 });
    }
    this.treats.add(t);
    const body = t.body as Body;
    body.setAllowGravity(false);
    body.setVelocityX(-this.speed);
    this.roomyTreat(t);
    // now and then the seasonal event's item instead (season.ts); it isn't counted as a treat for the stars
    const ev = golden ? undefined : this.eventItemDue();
    if (ev) this.eventInto(t, ev);
    else if (!golden) this.treatsSpawned += 1;
    return t;
  },
  /** Dens move with the ground, sit on it and tilt with the hill. */
  moveDens(this: GameScene, dx: number): void {
    if (!this.dens.length) return;
    this.dens = this.dens.filter((den) => {
      den.x -= dx;
      if (den.x < -80) {
        this.tweens.killTweensOf(den.list);
        den.destroy();
        return false;
      }
      this.placeDen(den);
      return true;
    });
  },
  placeDen(this: GameScene, den: Phaser.GameObjects.Container): void {
    const slope = Math.atan2(this.groundAt(den.x + 30) - this.groundAt(den.x - 30), 60);
    den.setRotation(slope);
    // the container's origin is the pictures' uncut bottom: lower it by the cut, so the hole's front edge sits on the line
    den.y = this.groundAt(den.x) - DEN_SINK + (den.getData('cut') as number);
  },
  /** Ledges and their pillars move with the trail (by hand: they're wider than the usual clean-up allows). */
  moveLedges(this: GameScene, dx: number): void {
    if (!this.ledges.length) return;
    this.ledges = this.ledges.filter((l) => {
      l.img.x -= dx;
      for (const p of l.pillars) {
        p.x -= dx;
        // stand the pillar on the ground under it, over the hills too
        const top = l.top + LEDGE_H - 8;
        const h = this.groundAt(p.x) - top + 6;
        // (a painted pillar tiles: it grows, a code-painted one stretches)
        if (p instanceof Phaser.GameObjects.TileSprite) p.setSize(p.width, h);
        else p.displayHeight = h;
      }
      if (l.img.x + l.w > -40) return true;
      l.img.destroy();
      l.pillars.forEach((p) => p.destroy());
      if (this.onLedge === l) this.onLedge = undefined;
      return false;
    });
  },
  /** Show the warning, then let the distraction take over if the player doesn't act. */
  warn(this: GameScene, kind: DistractionKind, mark: string, warnMs: number, onGiveIn: () => void): void {
    this.distraction = { kind, active: false };
    this.alertText.setText(mark).setVisible(true);
    this.swipeArrow.setVisible(true);
    sfx.chitter();
    this.distractionTimer?.remove();
    this.distractionTimer = this.time.delayedCall(warnMs, () => {
      if (!this.distraction || this.state !== 'playing') return;
      this.distraction.active = true;
      onGiveIn();
    });
  },
  callBack(this: GameScene): void {
    sfx.whistle();
    this.runCalls++;
    const quick = this.distraction && !this.distraction.active;
    this.clearDistraction();
    this.doPendingMove();
    if (quick) {
      this.challengeEvent('focus');
      this.bonus += DISTRACTION.focusBonus;
      this.toast(`Good focus! +${DISTRACTION.focusBonus}`, '#1f6f2a');
      sfx.ding();
    } else {
      this.toast(this.choice.species === 'cat' ? 'Here, kitty!' : 'Here, pup!', '#1f6f2a');
    }
  },
  /**
   * Lets the player press up and down (or tap) together, in either order:
   * a slide or jump pressed just before the call-back happens right after it.
   * Holding the down arrow also counts.
   */
  doPendingMove(this: GameScene): void {
    const p = this.pendingMove;
    this.pendingMove = undefined;
    const recent = p && this.clock() - p.at < DISTRACTION.comboWindowMs;
    // The most recent press wins; a held down arrow counts as a slide
    if (recent && p.kind === 'jump' && this.grounded) {
      this.jump();
    } else if ((recent && p.kind === 'slide') || this.downKey?.isDown) {
      this.startSlide();
    }
  },
  clearDistraction(this: GameScene): void {
    this.distraction = undefined;
    this.returning = true;
    this.distractionTimer?.remove();
    this.alertText.setVisible(false);
    this.swipeArrow.setVisible(false);
    this.setSpeedFactor(1, 600);
  },
  setSpeedFactor(this: GameScene, target: number, ms: number): void {
    this.tweens.killTweensOf(this);
    this.tweens.add({ targets: this, speedFactor: target, duration: ms, ease: 'Sine.easeInOut' });
  },
  // ---------- Burrow Run: deep caves, pebbles, moles, crystals ----------
  /** A deeper hole in the tunnel floor: swipe down on it to dig into a dark cave full of bones. */
  spawnDeepSpot(this: GameScene, x: number): void {
    const img = this.art(this.add.image(x, this.groundAt(x) + 5, 'deep-hole').setOrigin(0.5, 1).setDepth(1.02));
    const touch = this.sys.game.device.input.touch;
    const label = this.add
      .text(x, 0, touch ? 'Swipe down to dig deeper!' : 'Press ↓ to dig deeper!', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#eaffc8',
        backgroundColor: 'rgba(30,20,10,0.88)',
        padding: { x: 7, y: 3 },
        resolution: RENDER_SCALE,
      })
      .setOrigin(0.5, 1)
      .setDepth(10);
    this.deepSpot = { img, label };
    this.lastDeepAt = this.distancePx;
    this.hint('deep', 'A deeper hole! Dig down for more bones (it’s dark down there)');
  },
  /** Each frame underground: the deeper hole, the deep cave's end, falling pebbles and moles. */
  updateBurrow(this: GameScene, dx: number): void {
    const ds = this.deepSpot;
    if (ds) {
      ds.img.x -= dx;
      ds.label.setPosition(ds.img.x, ds.img.y - 26 + Math.sin(performance.now() / 130) * 3);
      if (!this.deep && this.sliding && this.grounded && this.pet.x - ds.img.x > -TUNNEL.digReach && this.pet.x - ds.img.x < TUNNEL.digPast) this.enterDeep();
      else if (ds.img.x < -90) {
        ds.img.destroy();
        ds.label.destroy();
        this.deepSpot = undefined;
      }
    }
    const d = this.deep;
    if (d && d.endAt > 0 && this.distancePx >= d.endAt) this.exitDeep();
    // pebbles let go of the ceiling when the pet is about a second away, and land on the floor ahead of it
    this.obstacles.children.each((c) => {
      const o = c as Img;
      if (!o.getData('pebble') || o.getData('fallen') || o.x - this.pet.x > this.speed * 0.95 + 40) return true;
      o.setData('fallen', true);
      this.tweens.killTweensOf(o);
      o.setAngle(0);
      const floor = this.groundAt(o.x) - OBSTACLES.rock.lift;
      this.tweens.add({
        targets: o,
        y: floor,
        duration: 340,
        ease: 'Quad.easeIn',
        onUpdate: () => (o.y = Math.min(o.y, this.groundAt(o.x) - OBSTACLES.rock.lift)),
        onComplete: () => {
          for (let i = 0; i < 5; i++) {
            const puff = this.add.circle(o.x + Phaser.Math.Between(-12, 12), floor + 14, Phaser.Math.Between(3, 6), 0xc8a880, 0.8).setDepth(1.5);
            this.tweens.add({ targets: puff, y: puff.y - Phaser.Math.Between(6, 16), scale: 2, alpha: 0, duration: 420, onComplete: () => puff.destroy() });
          }
        },
      });
      const sh = o.getData('shade') as Img | undefined;
      if (sh?.active) this.tweens.add({ targets: sh, alpha: 0.6, scaleX: sh.scaleX * 1.4, duration: 340 });
      return true;
    });
    this.moles = this.moles.filter((m) => {
      m.x -= dx;
      if (m.x > -60) return true;
      this.tweens.killTweensOf(m.list);
      m.destroy();
      return false;
    });
  },
  /** The tunnel's ceiling line for this pet (bigger pets get a higher one). */
  ceiling(this: GameScene): number {
    return this.tunnel?.ceiling ?? TUNNEL_CEILING;
  },
  /** A pebble hanging from the ceiling with its shadow on the floor; it drops as the pet comes. */
  spawnPebble(this: GameScene, x: number): void {
    const o = this.addObstacle(x, this.ceiling() + 18, 'rock');
    o.setData('pebble', true);
    this.tweens.add({ targets: o, angle: { from: -5, to: 5 }, duration: 120, yoyo: true, repeat: -1 });
    const w = artBox(this, 'rock').w / resOf(this, 'rock');
    const shade = this.add.image(x, this.groundAt(x), 'shadow').setDisplaySize(w * 0.9, 7).setAlpha(0.3).setDepth(0.97);
    this.addDecor(shade);
    o.setData('shade', shade);
    this.lastObstacleEnd = Math.max(this.lastObstacleEnd, this.distancePx + x + w / 2);
    this.hint('pebble', 'Pebbles drop from the ceiling! Jump them once they land');
  },
  enterDeep(this: GameScene): void {
    this.challengeEvent('deep');
    const ds = this.deepSpot;
    if (ds) {
      ds.img.destroy();
      ds.label.destroy();
      this.deepSpot = undefined;
    }
    const k = Math.max(1, this.baseSpeed / 300);
    // (endAt is set once the fade is done; until then the cave isn't over)
    this.deep = { endAt: -1, golden: false };
    this.dust(10);
    sfx.slide();
    const cam = this.cameras.main;
    cam.fadeOut(150, 10, 8, 20);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (this.state !== 'playing' || !this.deep || !this.tunnel) return;
      this.deep.endAt = this.distancePx + DEEP_PX * k;
      this.leaveTreatsBehind();
      for (const g of [this.obstacles, this.treats, this.decor]) g.clear(true, true);
      this.tunnel.strip.setTint(0x8a7ab0);
      if (!this.nightLight) this.nightLight = this.add.image(0, 0, paintNightLight(this)).setDepth(3.5);
      this.followPet();
      this.glowworms(GAME_WIDTH * 0.3);
      this.glowworms(GAME_WIDTH * 0.75);
      this.nextSpawnIn = 300;
      cam.fadeIn(220, 10, 8, 20);
      this.toast('Down into the glow-worm cave!', '#eaffc8');
    });
  },
  exitDeep(this: GameScene): void {
    this.deep = undefined;
    const cam = this.cameras.main;
    cam.fadeOut(150, 10, 8, 20);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (!this.tunnel) return;
      this.leaveTreatsBehind();
      for (const g of [this.obstacles, this.treats, this.decor]) g.clear(true, true);
      this.tunnel.strip.clearTint();
      if (!this.level.dark) {
        this.nightLight?.destroy();
        this.nightLight = undefined;
      }
      this.nextSpawnIn = 300;
      this.calmUntil = this.time.now + CALM_AFTER_MS;
      cam.fadeIn(220, 10, 8, 20);
      this.dust(8);
      this.toast('Back up to the main tunnel', '#fff8e8');
    });
  },
  /** Glow-worms on the cave ceiling, over the dark (they light themselves). */
  glowworms(this: GameScene, x: number): void {
    for (let i = 0; i < 4; i++) {
      const g = this.art(this.add.image(x + Phaser.Math.Between(0, 380), this.ceiling() + Phaser.Math.Between(4, 40), 'glowworm').setDepth(3.6), Phaser.Math.FloatBetween(0.6, 1.1));
      this.addDecor(g);
      this.tweens.add({ targets: g, alpha: { from: 0.45, to: 1 }, duration: Phaser.Math.Between(500, 900), yoyo: true, repeat: -1 });
    }
  },
  /** The crystal cave at the end of Burrow Run: crystals hanging from the ceiling and growing from the wall. */
  crystals(this: GameScene, x: number): void {
    for (let i = 0; i < 2; i++) {
      const key = `crystal-${Phaser.Math.Between(0, 2)}`;
      const top = i === 0;
      const c = this.art(this.add.image(x + Phaser.Math.Between(-60, 260), top ? this.ceiling() - 4 : GROUND_Y - Phaser.Math.Between(50, 80), key).setOrigin(0.5, 1).setDepth(0.95), Phaser.Math.FloatBetween(0.7, 1.05));
      if (top) c.setFlipY(true).setOrigin(0.5, 0);
      this.addDecor(c);
    }
    this.hint('crystals', 'The crystal cave! The ball is close');
  },
  /** In Burrow Run's tunnel: a mole pops up out of the floor ahead, and the pet wants to stare. */
  startMole(this: GameScene): void {
    const x = GAME_WIDTH + 50;
    const gy = this.groundAt(x);
    const hole = this.art(this.add.image(0, 3, 'mole-hole'));
    const mole = this.art(this.add.image(0, 16, 'gopher'));
    const crop = () => {
      const h = Math.min(mole.displayHeight, 6 - (mole.y - mole.displayHeight / 2));
      mole.setVisible(h > 0.5);
      if (h > 0.5) mole.setCrop(0, 0, mole.width, h / mole.scaleY);
    };
    crop();
    const m = this.add.container(x, gy, [mole, hole]).setDepth(0.98);
    this.moles.push(m);
    this.tweens.add({ targets: mole, y: -6, duration: 320, yoyo: true, hold: 700, repeat: -1, repeatDelay: 300, delay: 200, onUpdate: crop });
    this.stare('A mole! Swipe up!');
  },
};
