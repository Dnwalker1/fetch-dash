// Boss chases, and the boss who steals the ball at the end of the level before.
// Part of GameScene: these methods are added to its prototype (see the end of
// GameScene.ts), so `this` is the running level and they can use all of it.
import Phaser from 'phaser';
import { artScale, resOf } from '../../art/paint';
import { artBox } from '../../art/artFiles';
import { paintNightLight } from '../../art/round2';
import { type HorizonBossHost } from '../horizon';
import * as sfx from '../../audio/sfx';
import { GAME_WIDTH, PET, RENDER_SCALE, SAFE_X, SCORE } from '../../config';
import { saveProgress, LEVELS, TREAT_STAR_SHARE } from '../../levels';
import { openEnd } from '../../ui/cards';
import { paintBossArt2 } from '../../art/bossArt2';
import { firstLap, lapSpeed } from '../../tower';
import { DizzyStars, MOTION, TRAIL_EVERY, applyPose, bossPose, ensureBossBits, speechBubble, starBurst, trailPuff, type BossTrail } from '../../bossMotion';
import { BOSS_TAGS, bossArt, bossExtras, bossBeaten, disarmBoss, type BossDef, type BossThrow } from '../../bosses';
import type { GameScene } from '../GameScene';
import { BOSS_DIZZY_MS, BOSS_FLY_BOTTOM, BOSS_MOVES, BOSS_OUCH_MS, BOSS_PAIR_GAP, BOSS_REACH, BOSS_RIDE_FRAME_MS, BOSS_SCALE, BOSS_TAG_BONUS, BOSS_THROW_MS, BOSS_VX, BossFight, Img, ROCKET, SURFACE_Y, THIEF } from './shared';

export const bossChase = {
  // ---------- Boss chases (bosses.ts) ----------
  /** Where the ball waits on this run (trail px): the level's end, or on a boss chase wherever the boss dropped it. */
  goalPx(this: GameScene): number {
    return this.boss ? this.boss.goalPx : this.level.goalMeters * SCORE.pixelsPerMeter;
  },
  /** Makes this run a boss chase: the boss waits ahead with the ball, and the level's own extras are off. */
  /**
   * The end of the level before an unbeaten boss: once the ball is in sight,
   * the boss runs in, grabs it and runs off with it. The pet still finishes
   * the level, just without the ball, and the boss chase comes next.
   */
  updateThief(this: GameScene, dt: number): void {
    const th = this.thief;
    if (!th || th.phase === 'gone') return;
    const def = th.def;
    const ball = this.ball;
    if (th.phase === 'wait') {
      if (this.state !== 'playing' || this.horizon || !ball?.active || ball.x - (this.pet.x + this.petW / 2) > THIEF.startAhead) return;
      const x = GAME_WIDTH + 140;
      th.img = this.art(this.add.image(x, this.groundAt(x) + 4, def.art.run).setOrigin(0.5, 1).setDepth(1.6).setFlipX(true), THIEF.scale);
      // (its run cycle is done in code: bossMotion.ts)
      Object.assign(th, { x, sx: th.img.scaleX, sy: th.img.scaleY, t0: this.time.now, puffAt: 0, turned: false });
      th.phase = 'in';
      this.toast(`Hey! It\u2019s ${def.name}!`, this.darkSky ? '#fff8e8' : '#d6402b');
      sfx.whistle();
      return;
    }
    const img = th.img;
    if (!img?.active) {
      th.phase = 'gone';
      return;
    }
    const v = this.speed;
    if (th.phase === 'in') {
      th.x -= (v + THIEF.inVx) * dt;
      if (!ball?.active || th.x - img.displayWidth * 0.3 <= ball.x) this.thiefGrabs();
    } else if (th.phase === 'grab') {
      // it skids to a stop with the ball (moving back with the trail), turns round, and is off
      th.x -= v * dt;
      if (!th.turned && this.time.now - th.at > THIEF.grabMs - MOTION.turnMs / 2) {
        th.turned = true;
        img.setFlipX(false);
      }
      if (this.time.now - th.at > THIEF.grabMs) th.phase = 'out';
    } else if (th.phase === 'out') {
      th.x += THIEF.outVx * dt;
      if (th.x - img.displayWidth / 2 > GAME_WIDTH + 40) {
        img.destroy();
        this.ball?.destroy();
        th.phase = 'gone';
        return;
      }
    }
    this.poseThief();
    this.carryBall();
  },
  /** The thief's run cycle on top of where it is, its skid and its turn round with the ball. */
  poseThief(this: GameScene): void {
    const th = this.thief!;
    const img = th.img!;
    const now = this.time.now;
    const gy = this.groundAt(th.x) + 4;
    const grab = th.phase === 'grab' ? now - th.at : Infinity;
    const pose = bossPose(th.def.moves, { t: now - th.t0, mode: grab < Infinity ? 'wait' : 'run', toThrow: Infinity, sinceThrow: Infinity, sinceHit: Infinity, sinceTaunt: grab < Infinity ? grab : Infinity, sinceAway: Infinity });
    if (grab < Infinity) {
      // the skid: leaning back on its heels at first
      const k = Math.max(0, 1 - grab / 260);
      pose.angle += 10 * k;
      // the turn: squeezed thin through the middle of it
      const turn = (grab - (THIEF.grabMs - MOTION.turnMs)) / MOTION.turnMs;
      if (turn > 0 && turn < 1) pose.sx *= Math.max(0.08, Math.abs(Math.cos(turn * Math.PI)));
    }
    applyPose(img, th.x, gy, th.sx, th.sy, pose, !img.flipX);
    // dust from its feet (a flying thief drops a feather, the saucer sparkles)
    const kind: BossTrail = th.def.moves.trail === 'splash' ? 'dust' : th.def.moves.trail;
    if (now - th.puffAt > TRAIL_EVERY[kind] * (grab < 300 ? 0.4 : 1) && th.x < GAME_WIDTH + 20) {
      th.puffAt = now;
      const back = img.flipX ? 0.3 : -0.3;
      const at = kind === 'dust' ? gy - 2 : img.y - img.displayHeight * 0.4;
      trailPuff(this, kind, th.x + back * img.displayWidth, at, this.speed, img.depth - 0.01);
    }
  },
  /** The boss has the ball: it goes where the boss holds it. */
  thiefGrabs(this: GameScene): void {
    const th = this.thief!;
    this.stolen = true;
    th.phase = th.img?.active ? 'grab' : 'gone';
    th.at = this.time.now;
    const ball = this.ball;
    if (ball?.active) {
      if (ball.body) {
        this.decor.remove(ball);
        this.physics.world.disable(ball);
      }
      if (!th.img?.active) ball.destroy();
    }
    this.toast(`${th.def.short} stole the ball!`, this.darkSky ? '#fff8e8' : '#d6402b');
    sfx.bonk();
    const img = th.img;
    if (img?.active) th.bubble = speechBubble(this, th.def.moves.grab, () => (img.active ? { x: img.x, y: img.y - img.displayHeight - 4 } : undefined), 9);
    this.carryBall();
  },
  carryBall(this: GameScene): void {
    const th = this.thief;
    const img = th?.img;
    const ball = this.ball;
    if (!th || !img?.active || !ball?.active || !this.stolen) return;
    const c = th.def.carry;
    const fx = img.flipX ? 1 - c.x : c.x;
    ball.setPosition(img.x + (fx - 0.5) * img.displayWidth, img.y - (1 - c.y) * img.displayHeight).setDepth(img.depth + 0.01);
  },
  setupBoss(this: GameScene, def: BossDef): void {
    this.baseSpeed = def.speed * lapSpeed(this.progress);
    // just the boss and what it throws: no tunnels, climbs, water, runs into the screen, bonuses or secrets
    this.nextDigAt = Infinity;
    this.nextClimbAt = Infinity;
    this.nextSwimAt = Infinity;
    this.nextHorizonAt = Infinity;
    this.nextPowerAt = Infinity;
    this.nextRocketAt = Infinity;
    this.nextBoostAt = Infinity;
    this.nextRideAt = Infinity;
    this.letterPlan = [];
    this.sniffPlan = [];
    this.letterIcons.forEach((l) => l.setVisible(false));
    // the boss has the ball
    this.ballSpawned = true;
    const extras = bossExtras(def);
    for (const k of bossArt(def)) if (!this.textures.exists(k) && !extras.has(k)) this.paintBossStandIn(k);
    const homeX = GAME_WIDTH - SAFE_X - 190;
    // the otter's chase is all in the river: it starts a little way in front of the pet
    if (def.view === 'swim') this.spawnWater(PET.homeX + 40, 1e7);
    const gy = this.groundAt(homeX);
    const img = this.art(this.add.image(homeX, gy + 4, def.art.ride).setOrigin(0.5, 1).setDepth(1.6), BOSS_SCALE);
    const shadow = this.add.image(homeX, gy + 2, 'shadow').setDisplaySize(img.displayWidth * 0.8, 12).setDepth(1.55);
    // (a chase into the screen draws the boss itself, down the trail; the otter swims, with no shadow)
    if (def.view === 'horizon' && this.level.horizon) [img, shadow].forEach((o) => o.setVisible(false));
    if (def.view === 'swim') shadow.setVisible(false);
    // the owl's chase is in the dark (on a level that isn't, it brings the dark), and its eyes glow over it
    let eyes: Img | undefined;
    if (def.view === 'dark') {
      if (!this.nightLight) this.nightLight = this.add.image(0, 0, paintNightLight(this)).setDepth(3.5);
      if (!this.textures.exists('owl-eyes')) paintBossArt2(this, 'owl');
      eyes = this.art(this.add.image(homeX, gy, 'owl-eyes').setDepth(3.6), BOSS_SCALE);
      this.tweens.add({ targets: eyes, alpha: { from: 1, to: 0.75 }, duration: 600, yoyo: true, repeat: -1 });
    }
    const label = this.add
      .text(GAME_WIDTH - SAFE_X - 120, 44, '', { fontFamily: 'Arial, sans-serif', fontSize: '15px', fontStyle: 'bold', color: this.darkSky ? '#fff8e8' : '#1d2b1f', resolution: RENDER_SCALE })
      .setOrigin(0.5, 0)
      .setDepth(10)
      .setShadow(0, 1, this.darkSky ? 'rgba(0,0,0,0.4)' : 'rgba(255,255,255,0.6)', 0)
      // (shown once the chase starts: the Home button sits there before)
      .setVisible(false);
    const lift = this.bossLiftGoal(def, 'wait', 0);
    ensureBossBits(this);
    const never = -Infinity;
    this.boss = {
      def, img, shadow, homeX, mode: 'wait', tags: 0, plan: [], t: 0, nextAt: Infinity, lastArrive: 0, until: 0, hop: 0, lift, eyes, label, goalPx: Infinity,
      x: homeX, y: gy + 4, sx: img.scaleX, sy: img.scaleY, threwAt: never, hitAt: never, tauntAt: never, awayAt: never, taunt: 0, puffAt: 0, stars: new DizzyStars(this),
    };
    // (its ride's motion, wind-ups, wobbles and spins are done each frame: bossMotion.ts)
    this.updateHud();
    this.bossLabel();
  },
  /** A plain stand-in for a boss picture whose file didn't come (a slow or broken connection). */
  paintBossStandIn(this: GameScene, key: string): void {
    const g = this.add.graphics();
    if (key.startsWith('boss-')) {
      const fly = key.endsWith('-fly');
      const [w, h] = key === 'boss-peel' ? [52, 30] : fly ? [48, 30] : [40, 48];
      g.fillStyle(key === 'boss-peel' ? 0xf2d23c : 0xa9adb3, 1).fillEllipse(w / 2, h / 2, w, h);
      g.generateTexture(key, w, h);
    } else {
      g.fillStyle(0xd6402b, 1).fillRect(10, 110, 150, 60);
      g.fillStyle(0x6f6a66, 1).fillEllipse(90, 80, 90, 110);
      g.fillStyle(0x2b2b2b, 1).fillCircle(40, 182, 10).fillCircle(140, 182, 10);
      g.generateTexture(key, 174, 192);
    }
    g.destroy();
  },
  bossLabel(this: GameScene): void {
    const b = this.boss;
    if (b) b.label.setText(`${b.def.icon} Tag ${b.def.short}: ${b.tags} of ${BOSS_TAGS}`);
  },
  startBoss(this: GameScene): void {
    const b = this.boss!;
    b.label.setVisible(true);
    this.toast(b.def.intro, this.darkSky ? '#fff8e8' : '#1d2b1f');
    // a chase into the screen: the run into the screen does the boss (horizon.ts)
    if (b.def.view === 'horizon' && this.level.horizon) this.enterHorizon(true);
    else {
      // the saucer's chase: the rocket pack goes on at once, and never runs out
      if (b.def.view === 'rocket') {
        this.startRocket(true);
        this.hint('boss-rocket2', this.say('Hold your finger down and slide it up or down to fly', 'Up or Space flies up, Down dives, let go to glide'));
      }
      this.bossRound(b.def.view === 'rocket' ? 2200 : 1700);
      this.time.delayedCall(350, () => this.bossTaunt());
    }
  },
  /** Two hops and a line in a speech bubble (or `line` instead of the next taunt). */
  bossTaunt(this: GameScene, line?: string, hop = true): void {
    const b = this.boss;
    if (!b || !b.img.active || this.state !== 'playing') return;
    if (hop) b.tauntAt = b.t;
    const m = b.def.moves;
    const text = line ?? m.taunts[b.taunt++ % m.taunts.length];
    b.bubble?.destroy();
    const img = b.img;
    b.bubble = speechBubble(this, text, () => (img.active && img.visible ? { x: b.x - img.displayWidth * 0.15, y: b.y - img.displayHeight - 2 } : undefined), 9);
  },
  /**
   * How high a flying boss wants to be (px above the ground) in this part of
   * the chase: the owl flies high and lands when it's dizzy; the saucer bobs
   * up and down (so its throws come at all heights) and sinks when it's dizzy.
   */
  bossLiftGoal(this: GameScene, def: BossDef, mode: BossFight['mode'], t: number): number {
    const m = BOSS_MOVES;
    if (def.view === 'dark') return mode === 'dizzy' ? 0 : m.owlLift + Math.sin(t / 420) * 10 + (mode === 'away' ? 120 : 0);
    if (def.view === 'rocket') {
      if (mode === 'dizzy') return m.ufoDizzy;
      if (mode === 'wait') return (m.ufoLow + m.ufoHigh) / 2;
      return m.ufoLow + (m.ufoHigh - m.ufoLow) * (0.5 - 0.5 * Math.cos((t / m.ufoBobMs) * Math.PI * 2));
    }
    return 0;
  },
  /** A chase into the screen: what the run into the screen tells the game. */
  horizonBoss(this: GameScene): HorizonBossHost {
    const b = this.boss!;
    return {
      def: b.def,
      ballKey: this.ballKey(),
      toast: (text) => this.toast(text, this.darkSky ? '#fff8e8' : '#1f6f2a'),
      onTag: (tags, x, y) => {
        b.tags = tags;
        this.bonus += BOSS_TAG_BONUS;
        sfx.ding();
        this.petSound(2);
        this.treatPop(x, y);
        this.shake(160, 4);
        this.bossLabel();
        this.updateHud();
        this.toast(tags >= BOSS_TAGS ? `${b.def.short} dropped the ball! Go get it!` : `Tag! ${tags} of ${BOSS_TAGS}`, this.darkSky ? '#fff8e8' : '#1f6f2a');
      },
      onBall: () => {
        if (this.state === 'playing') this.endRun('You caught the ball!', true);
      },
    };
  },
  /** The next round of throws for the tags so far (a short one after a missed tag). */
  bossRound(this: GameScene, delayMs: number, short = false): void {
    const b = this.boss!;
    const ph = b.def.phases[Math.min(b.tags, b.def.phases.length - 1)];
    b.plan = short ? ph.throws.slice(0, 2) : [...ph.throws];
    b.mode = 'throwing';
    b.nextAt = b.t + delayMs;
    b.lastArrive = 0;
  },
  /** Each frame of a chase: the boss's throws, its dizzy spell and the tags. */
  updateBoss(this: GameScene, deltaMs: number): void {
    const b = this.boss;
    if (!b) return;
    b.t += deltaMs;
    const gy = this.groundAt(b.img.x);
    b.lift += (this.bossLiftGoal(b.def, b.mode, b.t) - b.lift) * Math.min(1, (deltaMs / 1000) * 3);
    // (the otter swims, low in the river and bobbing)
    const baseY = b.def.view === 'swim' ? SURFACE_Y + BOSS_MOVES.swimSink - b.hop : gy + 4 - b.hop - b.lift;
    this.bossFrame();
    const pose = bossPose(b.def.moves, {
      t: b.t,
      mode: b.mode,
      toThrow: b.mode === 'throwing' && b.plan.length ? b.nextAt - b.t : Infinity,
      sinceThrow: b.t - b.threwAt,
      sinceHit: b.t - b.hitAt,
      sinceTaunt: b.t - b.tauntAt,
      sinceAway: b.t - b.awayAt,
    });
    b.y = baseY;
    applyPose(b.img, b.x, baseY, b.sx, b.sy, pose, b.img.flipX);
    this.bossExtras(gy);
    b.shadow.setPosition(b.img.x, gy + 2).setAlpha(Math.max(0.15, 1 - (b.hop + b.lift) / 60) * (b.lift > 0 ? 0.6 : 1));
    if (b.eyes) {
      // the glow is on its eyes while it flies (it's dizzy on the ground in the light)
      const e = BOSS_MOVES.owlEyes[b.img.texture.key.replace(`${b.def.id}-`, '')];
      if (e) {
        const fx = b.img.flipX ? 1 - e.x : e.x;
        b.eyes.setPosition(b.img.x + (fx - 0.5) * b.img.displayWidth, b.img.y - (1 - e.y) * b.img.displayHeight);
      }
      b.eyes.setVisible(!!e && b.img.x < GAME_WIDTH + 100);
    }
    if (b.mode === 'throwing') {
      if (b.plan.length && b.t >= b.nextAt) this.bossThrow(b.plan.shift()!);
      // the last throw has gone by: time for the dizzy spell
      else if (!b.plan.length && b.t >= b.lastArrive + 650) this.bossDizzy();
    } else if (b.mode === 'dizzy') {
      if (!this.grounded && this.bossTouch()) this.bossTagged();
      else if (b.t >= b.until) this.bossRecover();
    }
  },
  /**
   * Which painted pose the boss shows this frame: ouch just after a tag,
   * beaten once it has dropped the ball, dizzy, the throw as it lets go, the
   * wind-up just before, and otherwise its two ride frames in turn. (A frame
   * that didn't load falls back to ride, or dizzy for beaten.)
   */
  bossFrame(this: GameScene): void {
    const b = this.boss!;
    const a = b.def.art;
    const has = (k?: string) => (k && this.textures.exists(k) ? k : undefined);
    let key: string;
    if (b.t - b.hitAt < BOSS_OUCH_MS) key = has(a.ouch) ?? (b.mode === 'away' ? a.dizzy : a.ride);
    else if (b.mode === 'away') key = has(a.beaten) ?? a.dizzy;
    else if (b.mode === 'dizzy') key = a.dizzy;
    else if (b.t - b.threwAt < BOSS_THROW_MS) key = a.throw;
    else if (b.mode === 'throwing' && b.plan.length && b.nextAt - b.t < MOTION.windupMs) key = has(a.windup) ?? a.ride;
    else {
      const ms = BOSS_RIDE_FRAME_MS[b.def.moves.ride];
      // (the owl's wings are down, its second frame, on the up-swing of its flap: bossMotion.ts)
      const second = b.def.moves.ride === 'fly' ? Math.sin((b.t / ms) * Math.PI) > 0 : Math.floor(b.t / ms) % 2 === 1;
      key = (second && has(a.ride2)) || a.ride;
    }
    if (b.img.texture.key !== key) b.img.setTexture(key);
  },
  /** The stars round a dizzy boss's head, and what it kicks up as it goes. */
  bossExtras(this: GameScene, gy: number): void {
    const b = this.boss!;
    const img = b.img;
    const on = img.visible && (b.mode === 'dizzy' || b.mode === 'away');
    b.stars.update(b.t, on, { x: b.x, y: img.y - img.displayHeight * 0.92 }, img.displayWidth, img.depth);
    const kind = b.def.moves.trail;
    if (!img.visible || this.state !== 'playing' || b.t - b.puffAt < TRAIL_EVERY[kind] || b.x > GAME_WIDTH + 60) return;
    // (the owl drops a feather only while it flies; the otter's ripples are at the water's surface)
    if (kind === 'feather' && b.mode === 'dizzy') return;
    b.puffAt = b.t;
    const w = img.displayWidth;
    const h = img.displayHeight;
    const side = Phaser.Math.FloatBetween(-0.3, 0.35);
    if (kind === 'dust') trailPuff(this, kind, b.x + side * w, gy, this.speed, img.depth - 0.01);
    else if (kind === 'splash') trailPuff(this, kind, b.x + side * w, SURFACE_Y + 2, this.speed, img.depth + 0.01);
    else if (kind === 'feather') trailPuff(this, kind, b.x + side * w, img.y - h * 0.5, this.speed, img.depth - 0.01);
    else trailPuff(this, kind, b.x + w * 0.42, img.y - h * 0.3, this.speed, img.depth - 0.01);
  },
  /** How long (ms) a throw of this kind takes to reach the pet from where it lands. */
  bossTravel(this: GameScene, kind: BossThrow): number {
    const land = this.bossLandX(kind);
    return 320 + ((land - (this.pet.x + this.petW / 2)) / Math.max(120, this.speed + BOSS_VX[kind])) * 1000;
  },
  bossLandX(this: GameScene, kind: BossThrow): number {
    const b = this.boss!;
    return b.img.x - b.img.displayWidth * 0.55 - (kind === 'fly' || b.def.view === 'rocket' ? 0 : 20);
  },
  /**
   * Where a thrown thing goes (its middle's y) for a picture whose painted bottom
   * is `bottom` px below its middle: on the trail, or at head height for a fly;
   * floating in the river (or at head height, to dive under) in the otter's
   * chase; at the saucer's own height in the rocket chase.
   */
  bossThrowY(this: GameScene, kind: BossThrow, landX: number, bottom: number): number {
    const b = this.boss!;
    const gy = this.groundAt(landX);
    const view = b.def.view;
    if (view === 'swim') return kind === 'fly' ? SURFACE_Y - 14 + this.overheadDrop() - bottom : SURFACE_Y + 8 - bottom;
    if (view === 'rocket') {
      const at = b.img.y - b.img.displayHeight * 0.4;
      return Phaser.Math.Clamp(at, ROCKET.topY + 30, gy - 2 - bottom);
    }
    return kind === 'fly' ? gy - BOSS_FLY_BOTTOM + this.overheadDrop() - bottom : gy + 2 - bottom;
  },
  /** The hint for the first thrown thing of each kind: what to do about it in this chase. */
  bossHint(this: GameScene, kind: BossThrow): void {
    const def = this.boss!.def;
    if (def.view === 'rocket') this.hint('boss-dodge-rocket2', this.say('Slide up over it, or down under it!', 'Fly up over it, or press Down to dive under it!'));
    else if (def.view === 'swim' && kind === 'fly') this.hint('boss-dive', this.say(`Swipe down to dive under ${def.flyName}!`, `Press ↓ to dive under ${def.flyName}!`));
    else if (def.view === 'swim') this.hint('boss-hop', this.say('Tap to hop over it!', 'Press Space to hop over it!'));
    else if (kind === 'fly') this.hint('boss-fly', this.say(`Swipe down to slide under ${def.flyName}!`, `Press ↓ to slide under ${def.flyName}!`));
    else this.hint('boss-jump', this.say('Tap to jump it!', 'Press Space to jump it!'));
  },
  /** The boss throws one thing: it arcs out of its paw onto the trail (or straight at the pet's head). */
  bossThrow(this: GameScene, kind: BossThrow): void {
    const b = this.boss!;
    const def = b.def;
    b.img.setTexture(def.art.throw);
    b.threwAt = b.t;
    sfx.whistle();
    const key = def.things[kind];
    const landX = this.bossLandX(kind);
    // (its painted part's bottom on the ground, or BOSS_FLY_BOTTOM above it; lower over a small pet)
    const res = resOf(this, key);
    const box = artBox(this, key);
    const h = this.textures.get(key).getSourceImage().height / res;
    const bottom = (box.y + box.h) / res - h / 2;
    const y = this.bossThrowY(kind, landX, bottom);
    const view = def.view;
    // (the saucer zaps things straight out of its front; the owl drops them from its talons)
    const from = view === 'rocket' ? { x: b.img.x - b.img.displayWidth * 0.4, y } : view === 'dark' ? { x: b.img.x - b.img.displayWidth * 0.1, y: b.img.y - b.img.displayHeight * 0.15 } : { x: b.img.x - b.img.displayWidth * 0.3, y: b.img.y - b.img.displayHeight * 0.72 };
    const arc = view === 'rocket' ? 0 : kind === 'fly' ? 20 : 70;
    const spins = kind !== 'fly' && view !== 'rocket';
    const phase = def.phases[Math.min(b.tags, def.phases.length - 1)];
    // (the saucer zaps some out two at a time: the second at another height, with room to fly between, over or under)
    const y2 = view === 'rocket' && Math.random() < (phase.pairs ?? 0) ? this.bossPairY(y, landX, bottom) : undefined;
    for (const yy of y2 === undefined ? [y] : [y, y2]) this.bossLaunch(kind, key, from, landX, yy, arc, spins);
    // when it gets to the pet, and when the next throw goes so the one after comes a fair while later
    b.lastArrive = b.t + this.bossTravel(kind);
    const next = b.plan[0];
    if (next) {
      const [lo, hi] = phase.gapMs;
      b.nextAt = Math.max(b.t + 450, b.lastArrive + Phaser.Math.Between(lo, hi) - this.bossTravel(next));
    }
  },
  /** The other height for a pair of zaps from the saucer: at least BOSS_PAIR_GAP from the first, or none if the sky is too short. */
  bossPairY(this: GameScene, y: number, landX: number, bottom: number): number | undefined {
    const lo = ROCKET.topY + 30;
    const hi = this.groundAt(landX) - 2 - bottom;
    const far = y - lo > hi - y ? lo : hi;
    if (Math.abs(far - y) < BOSS_PAIR_GAP) return undefined;
    // (somewhere between the gap and the far edge, so the pair isn't always the same shape)
    const d = Phaser.Math.Between(BOSS_PAIR_GAP, Math.abs(far - y));
    return y + Math.sign(far - y) * d;
  },
  /** One thrown thing on its way from the boss's paw (or the saucer's front) to where it lands. */
  bossLaunch(this: GameScene, kind: BossThrow, key: string, from: { x: number; y: number }, landX: number, y: number, arc: number, spins: boolean): void {
    const view = this.boss!.def.view;
    const flying = this.art(this.add.image(from.x, from.y, key).setDepth(1.7));
    const k = { t: 0 };
    this.tweens.add({
      targets: k,
      t: 1,
      duration: 320,
      onUpdate: () => {
        const t = k.t;
        flying.setPosition(from.x + (landX - from.x) * t, from.y + (y - from.y) * t - arc * 4 * t * (1 - t));
        if (spins) flying.setAngle(-300 * t);
      },
      onComplete: () => {
        flying.destroy();
        if (this.state !== 'playing' || !this.boss) return;
        const o = this.addObstacle(landX, y, key, kind === 'fly');
        o.setData('vx', BOSS_VX[kind]);
        if (view === 'swim' && kind !== 'fly') {
          // floating, low in the water behind its surface (landing on top is fine, as on a log)
          o.setDepth(1.95).setData('float', true);
          this.tweens.add({ targets: o, angle: { from: -4, to: 4 }, duration: kind === 'roll' ? 420 : 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        } else if (view === 'rocket') {
          this.tweens.add({ targets: o, angle: kind === 'drop' ? 360 : { from: -6, to: 6 }, duration: kind === 'drop' ? 5000 : 200, yoyo: kind !== 'drop', repeat: -1 });
        } else {
          if (kind === 'roll') this.tweens.add({ targets: o, angle: { from: -8, to: 8 }, duration: 160, yoyo: true, repeat: -1 });
          if (kind === 'fly') this.tweens.add({ targets: o, scaleY: o.scaleY * 0.8, duration: 120, yoyo: true, repeat: -1 });
        }
        this.bossHint(kind);
      },
    });
  },
  /** The boss hits a pothole and gets dizzy, and drifts back to the pet: a jump into it now is a tag. */
  bossDizzy(this: GameScene): void {
    const b = this.boss!;
    b.mode = 'dizzy';
    b.img.setTexture(b.def.art.dizzy);
    sfx.bonk();
    this.toast(b.def.dizzy, this.darkSky ? '#fff8e8' : '#1f6f2a');
    this.tweens.add({ targets: b, hop: 26, duration: 170, yoyo: true, ease: 'Quad.easeOut' });
    const drift = 1500;
    b.move?.stop();
    b.move = this.tweens.add({ targets: b, x: this.pet.x + BOSS_REACH, duration: drift, delay: 250, ease: 'Sine.easeInOut' });
    b.until = b.t + 250 + drift + BOSS_DIZZY_MS;
  },
  /** Whether the pet (in the air) is touching the boss's body (not the wheels). */
  bossTouch(this: GameScene): boolean {
    const i = this.boss!.img;
    const w = i.displayWidth;
    const h = i.displayHeight;
    const left = i.x - w / 2;
    const top = i.y - h;
    const pb = this.petBody;
    return pb.right > left + w * 0.1 && pb.left < left + w * 0.85 && pb.bottom > top + h * 0.1 && pb.top < top + h * 0.62;
  },
  /** Tagged! A bounce off the boss, points and a few treats, then it's back to its spot (or it drops the ball). */
  bossTagged(this: GameScene): void {
    const b = this.boss!;
    b.tags += 1;
    b.mode = 'wait';
    b.move?.stop();
    this.bonus += BOSS_TAG_BONUS;
    sfx.ding();
    this.petSound(2);
    this.petBody.setVelocityY(-560);
    this.treatPop(b.img.x, b.img.y - b.img.displayHeight * 0.6);
    // squashed flat with a white flash and a burst of stars, then a jelly wobble
    b.hitAt = b.t;
    b.img.setTintFill(0xffffff);
    this.time.delayedCall(70, () => b.img.active && b.img.clearTint());
    starBurst(this, b.img.x, b.img.y - b.img.displayHeight * 0.55, b.img.depth + 0.05);
    this.shake(160, 4);
    for (let i = 0; i < 5; i++) {
      const x = this.pet.x + 190 + i * 44;
      this.addTreat(x, this.groundAt(x) - 30 - (i % 2) * 22);
    }
    this.bossLabel();
    this.updateHud();
    if (b.tags >= BOSS_TAGS) {
      this.bossDropsBall();
      return;
    }
    this.toast(`Tag! ${b.tags} of ${BOSS_TAGS}`, this.darkSky ? '#fff8e8' : '#1f6f2a');
    b.img.setTexture(b.def.art.ride);
    this.bossTaunt(b.def.moves.ouch, false);
    // knocked spinning, then back to its spot, and a taunt
    this.tweens.add({ targets: b, hop: 34, duration: 220, yoyo: true, ease: 'Quad.easeOut' });
    b.move = this.tweens.add({ targets: b, x: b.homeX, duration: 1200, ease: 'Sine.easeInOut', onComplete: () => this.bossTaunt() });
    this.bossRound(2000);
  },
  /** Not tagged in time: the boss shakes it off and goes back to throwing (a short round, then dizzy again). */
  bossRecover(this: GameScene): void {
    const b = this.boss!;
    b.img.setTexture(b.def.art.ride);
    this.toast(`${b.def.short} shook it off! Next time, jump into ${b.def.he === 'it' ? 'it' : 'him'}`, this.darkSky ? '#fff8e8' : '#1d2b1f');
    b.move?.stop();
    this.bossTaunt(b.def.moves.missed);
    b.move = this.tweens.add({ targets: b, x: b.homeX, duration: 900, ease: 'Sine.easeInOut' });
    this.bossRound(1400, true);
  },
  /** The last tag: the ball pops out onto the trail ahead and the boss rolls off, still dizzy. */
  bossDropsBall(this: GameScene): void {
    const b = this.boss!;
    b.mode = 'away';
    b.awayAt = b.t;
    b.img.setTexture(b.def.art.dizzy);
    this.toast(`${b.def.short} dropped the ball!`, this.darkSky ? '#fff8e8' : '#1f6f2a');
    // spun out: round and round with stars, then off
    starBurst(this, b.img.x, b.img.y - b.img.displayHeight * 0.6, b.img.depth + 0.05, 10);
    this.time.delayedCall(250, () => this.bossTaunt(b.def.moves.bye, false));
    const ball = (this.ball = this.art(this.add.image(b.img.x, b.img.y - b.img.displayHeight * 0.6, this.ballKey()).setDepth(1.7)));
    const from = { x: ball.x, y: ball.y };
    const toX = this.pet.x + 430;
    const k = { t: 0 };
    this.tweens.add({
      targets: k,
      t: 1,
      duration: 750,
      onUpdate: () => {
        const t = k.t;
        const toY = this.groundAt(toX) - 14;
        ball.setPosition(from.x + (toX - from.x) * t, from.y + (toY - from.y) * t - 130 * 4 * t * (1 - t));
      },
      onComplete: () => {
        if (!this.boss || this.state !== 'playing') return;
        this.addDecor(ball);
        this.boss.goalPx = this.distancePx + toX - (PET.homeX + this.petW / 2);
        this.toast('Go get the ball!', this.darkSky ? '#fff8e8' : '#1f6f2a');
      },
    });
    b.move?.stop();
    b.move = this.tweens.add({ targets: b, x: GAME_WIDTH + 280, duration: 2400, delay: 400, ease: 'Quad.easeIn' });
  },
  /** The end of a chase: a win opens the next level (and the first one fills the treat jar); no level scores are touched. */
  endBoss(this: GameScene, reason: string, won: boolean, finished: boolean, three = false): void {
    const b = this.boss!;
    const def = b.def;
    const p = this.progress;
    let chest = 0;
    if (won) {
      if (!bossBeaten(p, def)) {
        p.bosses.push(def.id);
        // (the first-win chest pays on the first lap only: Start over can't win it again)
        chest = firstLap(p) ? def.chest : 0;
        p.bonusTreats += chest;
      }
      p.unlocked = Math.max(p.unlocked, Math.min(LEVELS.length, def.after + 1));
    } else if (!bossBeaten(p, def)) {
      // lost: win the level before again (the boss steals the ball at its end) for another try
      disarmBoss(p, def);
    }
    p.bonusTreats += this.treatCount + this.extraTreats;
    saveProgress(p);
    this.updateHud();
    if (won) this.prefetch(def.after + 1);
    const score = this.score();
    const goals = {
      finish: won,
      treats: this.treatsSpawned > 0 && this.treatCount >= Math.ceil(this.treatsSpawned * TREAT_STAR_SHARE),
      clean: !this.bumped,
    };
    const stars = won ? 1 + Number(goals.treats) + Number(goals.clean) : 0;
    this.time.delayedCall(won ? (finished ? 450 : 1100) : 650, () => {
      openEnd(this.cardHost(), {
        three,
        level: def.after,
        won,
        reason: won ? reason : `${def.short} got away!`,
        score,
        best: score,
        newBest: false,
        meters: this.meters(),
        treats: this.treatCount,
        treatsTotal: this.treatsSpawned,
        goals,
        stars,
        bestStars: stars,
        boss: { id: def.id, tags: b.tags, chest },
      });
    });
  },
  /** Sizes a picture painted in code (which holds RENDER_SCALE pixels per game pixel) to `scale` times its game size. */
  art<T extends Phaser.GameObjects.Image | Phaser.GameObjects.Sprite>(this: GameScene, o: T, scale = 1): T {
    o.setScale(artScale(this, o.texture.key, scale));
    return o;
  },
  addLayer(this: GameScene, key: string, y: number, h: number, factor: number): Phaser.GameObjects.TileSprite {
    const tile = this.add.tileSprite(0, y, GAME_WIDTH, h, key).setOrigin(0, 0);
    this.layers.push({ tile, factor });
    return tile;
  },
  makeAnimations(this: GameScene): void {
    // Made once all its pictures exist: a level loads only the painted critters it uses
    const flap = (key: string, frames: string[], rate: number) => {
      if (!frames.every((k) => this.textures.exists(k))) return;
      const made = this.anims.get(key);
      if (made && made.frames.length === frames.length) return;
      if (made) this.anims.remove(key);
      this.anims.create({ key, frames: frames.map((k) => ({ key: k })), frameRate: rate, repeat: -1 });
    };
    flap('butterfly-flap', ['butterfly-0', 'butterfly-1'], 10);
    flap('bird-flap', ['bird-0', 'bird-1'], 8);
    flap('gull-flap', ['gull-0', 'gull-1'], 6);
    flap('pigeon-flap', ['pigeon-0', 'pigeon-1'], 9);
    flap('duck-flap', ['duck-0', 'duck-1'], 8);
    flap('owl-flap', ['owl-0', 'owl-1'], 4);
    flap('cardinal-flap', ['cardinal-0', 'cardinal-1'], 9);
    flap('person-wave', ['person-0', 'person-1'], 4);
    flap('crow-flap', ['crow-0', 'crow-1'], 8);
    flap('hawk-flap', ['hawk-0', 'hawk-1'], 4);
    flap('parrot-flap', ['parrot-0', 'parrot-1'], 10);
    flap('balloon-flap', ['balloon-0', 'balloon-1'], 2);
    flap('ufo-flap', ['ufo-0', 'ufo-1'], 5);
    // the painted splash (once) and dive bubbles (a loop)
    for (const [key, rate, repeat] of [['splash-burst', 12, 0], ['bubbles', 8, -1]] as const) {
      if (this.anims.exists(key) || !this.textures.exists(key) || this.textures.get(key).frameTotal < 3) continue;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers(key), frameRate: rate, repeat });
    }
  },
};
