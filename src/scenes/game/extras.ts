// Level extras: climbing, the dark and the storm, the worlds' special levels, the Daily Trail and the mini-challenges.
// Part of GameScene: these methods are added to its prototype (see the end of
// GameScene.ts), so `this` is the running level and they can use all of it.
import Phaser from 'phaser';
import { fontPx } from '../../access';
import { artScale } from '../../art/paint';
import { LEDGE_H, ledgeTexture, pillarIsArt, pillarTexture } from '../../art/ledges';
import { paintNightLight } from '../../art/round2';
import * as sfx from '../../audio/sfx';
import { CHALLENGE_HUD, CLIMB, CLIMB_TALL, GAME_HEIGHT, GAME_WIDTH, GROUND_Y, RENDER_SCALE, SAFE_X } from '../../config';
import { saveProgress, TREAT_STAR_SHARE, type ObstacleKind } from '../../levels';
import { openEnd } from '../../ui/cards';
import { headTop, paintedWithSloth } from '../../art/rider';
import { tutorialDone } from '../../tutorial';
import { dailyStreak, finishDaily } from '../../daily';
import { CHALLENGE_TREATS, challengeDone, challengesFor, counts, markChallenge } from '../../challenges';
import { type RideDef } from '../../rides';
import type { GameScene } from '../GameScene';
import { AGILITY, Body, HELMET, ICE, Img, OBSTACLES, PRESS_BONUS, Rect } from './shared';

export const extras = {
  // ---------- Climbing sections ----------
  /**
   * Stone ledges in steps up to a high ridge with treats (and a golden treat
   * at the far end) on top. The trail below keeps a couple of obstacles, so
   * the high road pays and the low road doesn't.
   */
  spawnClimb(this: GameScene, x0: number): number {
    const c = this.level.climb!;
    const k = Math.max(1, this.baseSpeed / 300); // faster runs need longer steps
    const steps = (c.tall ? CLIMB_TALL : CLIMB.steps).map((st) => ({ x: x0 + st.dx * k, w: st.w * k, h: st.h }));
    const end = steps[steps.length - 1];
    const span = end.x + end.w - x0;
    // Flat ground under the section (it's still off screen to the right)
    this.flats = this.flats.filter((f) => f.to > this.distancePx);
    this.flats.push({ from: this.distancePx + x0, to: this.distancePx + x0 + span + CLIMB.flatRamp });
    const base = GROUND_Y;
    const cat = this.choice.species === 'cat';
    steps.forEach((st, i) => {
      const top = base - st.h;
      const key = ledgeTexture(this, c.style, st.w);
      const img = this.art(this.add.image(st.x, top - 4, key).setOrigin(0, 0).setDepth(1.05));
      const w = img.displayWidth;
      const pillars = (w > 300 ? [0.25, 0.75] : [0.5]).map((f) => {
        const px = st.x + w * f;
        const pk = pillarTexture(this, c.style);
        const ph = this.groundAt(px) - (top + LEDGE_H - 8) + 6;
        // Elon's painted pillar tiles top to bottom, so it's shown at its height, not stretched
        if (pillarIsArt(this, c.style)) {
          return this.add.tileSprite(px, top + LEDGE_H - 8, 44, ph, pk).setOrigin(0.5, 0).setTileScale(artScale(this, pk)).setDepth(0.94);
        }
        const p = this.art(this.add.image(px, top + LEDGE_H - 8, pk).setOrigin(0.5, 0).setDepth(0.94));
        p.displayHeight = ph;
        return p;
      });
      this.ledges.push({ img, pillars, w, top });
      // Treats along the high steps, a golden one at the very end
      if (st.h >= CLIMB.treatsAbove) {
        const n = Math.max(2, Math.floor(w / 70));
        for (let j = 0; j < n; j++) {
          const golden = i === steps.length - 1 && j === n - 1;
          const t = this.art(this.add.image(st.x + 30 + j * ((w - 60) / Math.max(1, n - 1)), top - 30, cat ? 'fish' : 'bone').setDepth(1.1), golden ? 1.5 : 1);
          if (golden) {
            t.setTint(0xffd24a).setData('golden', true);
            this.tweens.add({ targets: t, angle: { from: -10, to: 10 }, duration: 400, yoyo: true, repeat: -1 });
          } else {
            this.treatsSpawned += 1;
          }
          this.treats.add(t);
          const body = t.body as Body;
          body.setAllowGravity(false);
          body.setVelocityX(-this.speed);
        }
      }
    });
    // The low road: obstacles to jump under the ridge
    const jumps = (Object.keys(this.level.obstacles) as ObstacleKind[]).filter((kd) => !OBSTACLES[kd].slide);
    for (const f of CLIMB.lowRoad) {
      if (jumps.length) this.placeObstacle(x0 + span * f, Phaser.Utils.Array.GetRandom(jumps));
    }
    this.hint('climb', 'Jump up the ledges for treats!');
    return span;
  },
  // ---------- Night Woods, the storm, the Moon ----------
  /** The dark and the pet's light, lightning in a storm, and the space helmet. */
  setupExtras(this: GameScene): void {
    if (this.level.dark) {
      this.nightLight = this.add.image(0, 0, paintNightLight(this)).setDepth(3.5);
      this.hint('dark', 'It\u2019s dark! Your pet\u2019s little light shows the way');
    }
    if (this.level.theme.storm) {
      const strike = () => {
        if (!this.sys.isActive()) return;
        if (this.state === 'playing' && !this.paused && !this.tunnel) {
          const flash = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0xf4f6ff, 0.55).setOrigin(0, 0).setDepth(3.4);
          this.tweens.add({ targets: flash, alpha: 0, duration: 380, ease: 'Quad.easeIn', onComplete: () => flash.destroy() });
          this.time.delayedCall(120, () => flash.active && flash.setAlpha(0.4));
        }
        this.time.delayedCall(Phaser.Math.Between(4500, 9000), strike);
      };
      this.time.delayedCall(3000, strike);
    }
    if (this.level.gravity) {
      const stand = headTop(this, this.look.idle, this.look.stand ?? '__BASE', false);
      if (stand) {
        this.helmetBaseH = stand.h;
        this.helmet = this.add.image(0, 0, 'helmet').setDepth(2.05);
        this.slothBubble = this.add.image(0, 0, 'sloth-bubble').setDepth(2.07).setVisible(false);
        if (paintedWithSloth(this.choice)) this.chewyTop = this.add.image(0, 0, this.look.idle).setVisible(false);
      }
    }
    this.followPet();
  },
  /** Keeps the light, the helmet and the bubble on the pet. */
  followPet(this: GameScene): void {
    const sh = this.shield;
    if (sh) {
      const sp = this.petSprite;
      const size = Math.max(sp.displayWidth, sp.displayHeight) * 1.35;
      sh.bubble.setPosition(sp.x, sp.y - sp.displayHeight * 0.5).setDepth(sp.depth + 0.06).setScale(artScale(this, 'shield-bubble', size / 96));
    }
    if (this.nightLight) this.nightLight.setPosition(this.pet.x, this.pet.y);
    this.syncHelmet();
  },
  /** Puts the helmet on the pet's head in the frame showing (hidden from behind, or if the head can't be found). */
  syncHelmet(this: GameScene): void {
    const hm = this.helmet;
    if (!hm) return;
    const sp = this.petSprite;
    const back = sp.texture.key.includes('-back-');
    const o = sp.visible && !back ? headTop(this, sp.texture.key, sp.frame.name, false) : undefined;
    if (!o) {
      hm.setVisible(false);
      this.chewyTop?.setVisible(false);
      this.slothBubble?.setVisible(false);
      return;
    }
    const drop = paintedWithSloth(this.choice) ? HELMET.chewyDrop * this.helmetBaseH : 0;
    const dx = ((sp.flipX ? sp.frame.realWidth - o.x : o.x) - sp.originX * sp.frame.realWidth) * sp.scaleX;
    const dy = (o.y + drop - sp.originY * sp.frame.realHeight) * sp.scaleY;
    const c = Math.cos(sp.rotation);
    const n = Math.sin(sp.rotation);
    const tall = HELMET.size[this.choice.species === 'cat' ? 'cat' : 'dog'] * this.helmetBaseH * Math.abs(sp.scaleY);
    hm.setOrigin(sp.flipX ? 1 - HELMET.seat.x : HELMET.seat.x, HELMET.seat.y)
      .setPosition(sp.x + dx * c - dy * n, sp.y + dx * n + dy * c)
      .setRotation(sp.rotation)
      .setFlipX(sp.flipX)
      .setScale(tall / hm.height)
      .setDepth(sp.depth + 0.04)
      .setAlpha(sp.alpha)
      .setVisible(true);
    // Chewy's own sloth: the part above his head is drawn again over the helmet, and gets its bubble
    // (a brought-along sloth gets it in syncSloth)
    const top = this.chewyTop;
    if (top) {
      top.setTexture(sp.texture.key, sp.frame.name)
        .setOrigin(sp.originX, sp.originY)
        .setPosition(sp.x, sp.y)
        .setScale(sp.scaleX, sp.scaleY)
        .setRotation(sp.rotation)
        .setFlipX(sp.flipX)
        .setDepth(sp.depth + 0.05)
        .setAlpha(sp.alpha)
        .setVisible(true);
      const w = HELMET.chewyDrop * this.helmetBaseH * 1.6;
      const fx = sp.flipX ? sp.frame.realWidth - o.x : o.x;
      top.setCrop(fx - w / 2, 0, w, o.y + drop * 1.05);
    }
    if (paintedWithSloth(this.choice) && this.slothBubble) {
      this.slothBubble
        .setPosition(sp.x + (dx + 0.02 * tall * (sp.flipX ? -1 : 1)) * c - (dy - drop * sp.scaleY + 0.12 * tall) * n, sp.y + dx * n + (dy - drop * sp.scaleY + 0.12 * tall) * c)
        .setScale((0.36 * tall) / this.slothBubble.height)
        .setDepth(sp.depth + 0.06)
        .setVisible(true);
    }
  },
  // ---------- The worlds' new levels (3 December) ----------
  /** Ice (Frozen Pond): a skid on landing, with a spray of ice. */
  skid(this: GameScene): void {
    this.iceTween?.stop();
    this.iceFactor = ICE.skid;
    this.iceTween = this.tweens.addCounter({ from: ICE.skid, to: 1, duration: ICE.ms, ease: 'Quad.easeIn', onUpdate: (tw) => (this.iceFactor = tw.getValue() ?? 1) });
    sfx.slide();
    const x = this.pet.x + this.petW / 3;
    const y = this.pet.y + this.pet.height / 2 - 2;
    for (let i = 0; i < 7; i++) {
      const bit = this.add.circle(x + Phaser.Math.Between(-6, 10), y, Phaser.Math.FloatBetween(1.2, 2.6), 0xffffff, 0.95).setDepth(1.5);
      this.tweens.add({ targets: bit, x: bit.x + Phaser.Math.Between(10, 50), y: y - Phaser.Math.Between(4, 18), alpha: 0, duration: Phaser.Math.Between(260, 460), onComplete: () => bit.destroy() });
    }
    this.hint('ice-skid', 'Slippery! You skid after landing, so jump a little early');
  },
  /** Ice: now and then a fish swims by under the ice, in front of the trail. */
  updateIce(this: GameScene, deltaMs: number): void {
    if (!this.level.ice || this.state !== 'playing' || !this.textures.exists('ice-fish')) return;
    this.iceFishAt -= deltaMs;
    if (this.iceFishAt > 0) return;
    this.iceFishAt = Phaser.Math.Between(ICE.fishMs[0], ICE.fishMs[1]);
    const y = Phaser.Math.Between(GROUND_Y + 60, GAME_HEIGHT - 20);
    const fish = this.art(this.add.image(GAME_WIDTH + 40, y, 'ice-fish'), Phaser.Math.FloatBetween(0.8, 1.3)).setDepth(0.91).setAlpha(0.6);
    this.addDecor(fish);
    // (it swims along, a little slower than the trail goes by)
    (fish.body as Body).setVelocityX(-this.speed * 0.7);
    this.tweens.add({ targets: fish, y: y + 6, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  },
  /** Something cleared clean (jumped, slid or dove): the judges at a dog show score it; the print press prints a shirt. */
  onCleared(this: GameScene, o: Img): void {
    const key = o.texture.key;
    if (this.level.judges && AGILITY.has(key)) this.judgeCard();
    if (key === 'press') this.freshPrint(o);
  },
  /** A judge holds up a score card over the trail, and the score goes on the run. */
  judgeCard(this: GameScene): void {
    const scores = ['9.0', '9.5', '9.5', '10', '10'];
    const score = Phaser.Utils.Array.GetRandom(scores);
    const x = this.pet.x + Phaser.Math.Between(60, 160);
    const y = GROUND_Y - 150;
    const card = this.add.container(x, y + 30).setDepth(10).setAlpha(0);
    card.add(this.art(this.add.image(0, 0, 'judge-card')));
    card.add(
      this.add
        .text(0, -5, score, { fontFamily: 'Arial, sans-serif', fontSize: '20px', fontStyle: 'bold', color: score === '10' ? '#d6402b' : '#1d2b1f', resolution: RENDER_SCALE })
        .setOrigin(0.5),
    );
    this.bonus += score === '10' ? 10 : 5;
    this.updateHud();
    this.tweens.add({ targets: card, y, alpha: 1, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({ targets: card, alpha: 0, y: y - 20, delay: 900, duration: 380, onComplete: () => card.destroy() });
    if (score === '10') sfx.ding();
    this.hint('judges', 'The judges score every course piece you clear without a bump!');
  },
  /** Under the press: a fresh shirt with the pet's own picture on it pops out (and points). */
  freshPrint(this: GameScene, o: Img): void {
    const x = o.x;
    const y = o.y + 30;
    const shirt = this.add.container(x, y).setDepth(9.5);
    shirt.add(this.art(this.add.image(0, 0, 'print-shirt'), 1.2));
    const sp = this.petSprite;
    const pic = this.add.image(0, 6, sp.texture.key, sp.frame.name).setFlipX(false);
    pic.setScale(Math.min(30 / pic.width, 26 / pic.height));
    shirt.add(pic);
    this.bonus += PRESS_BONUS;
    this.updateHud();
    sfx.ding();
    this.tweens.add({ targets: shirt, y: y - 120, x: x - 60, angle: -12, duration: 900, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: shirt, alpha: 0, delay: 1100, duration: 400, onComplete: () => shirt.destroy() });
    this.toast(`Fresh print! +${PRESS_BONUS}`, this.darkSky ? '#fff8e8' : '#1f6f2a');
    this.challengeEvent('print');
  },
  /** The cable a hanging ride runs on: across the screen for the zip-line, up to the roof for the lift. */
  drawRideCable(this: GameScene, def: RideDef, img: Img): void {
    const g = this.rideCable;
    if (!g || !def.hang) return;
    g.clear();
    const k = img.displayWidth / def.w;
    const top = img.y - img.displayHeight;
    if (def.hang === 'zip') {
      // (the cable runs a little downhill, to the next tree)
      const y = top + 6 * k;
      g.lineStyle(2, 0x2a2a2a, 0.9).lineBetween(-20, y - 18, GAME_WIDTH + 20, y + 18);
    } else {
      g.lineStyle(1.6, 0x2a2a2a, 0.9);
      for (const px of [14, 186]) g.lineBetween(img.x + px * k, 0, img.x + px * k, top + 2);
    }
  },
  // ---------- Daily Trail (daily.ts) ----------
  /** The end of a Daily Trail: the first finish today pays the streak reward; the trail's own scores aren't touched. */
  endDaily(this: GameScene, reason: string, won: boolean, finished: boolean): void {
    const p = this.progress;
    const reward = won ? finishDaily(p) : 0;
    p.bonusTreats += this.treatCount + this.extraTreats;
    saveProgress(p);
    this.updateHud();
    const score = this.score();
    const goals = {
      finish: won,
      treats: this.treatsSpawned > 0 && this.treatCount >= Math.ceil(this.treatsSpawned * TREAT_STAR_SHARE),
      clean: !this.bumped,
    };
    const stars = won ? 1 + Number(goals.treats) + Number(goals.clean) : 0;
    this.time.delayedCall(won ? (finished ? 450 : 1100) : 650, () => {
      openEnd(this.cardHost(), {
        level: this.level.id,
        won,
        reason,
        score,
        best: score,
        newBest: false,
        meters: this.meters(),
        treats: this.treatCount,
        treatsTotal: this.treatsSpawned,
        goals,
        stars,
        bestStars: stars,
        daily: { goalMeters: this.level.goalMeters, reward, streak: dailyStreak(p) },
      });
    });
  },
  // ---------- Mini-challenges (challenges.ts) and warning signs ----------
  /** This level's two challenges, and their counter at the top right (shown once the run starts). */
  setupChallenges(this: GameScene): void {
    this.chalHud.forEach((c) => c.destroy());
    this.chalHud = [];
    this.chalReady?.destroy();
    this.chalReady = undefined;
    const id = this.level.id;
    const list = this.boss || this.daily || this.endless ? [] : challengesFor(this.level.name);
    this.chal = list.map((c, i) => ({ c, n: 0, done: false, before: challengeDone(this.progress, id, i) }));
    const right = GAME_WIDTH - SAFE_X - 20;
    this.chal.forEach((_, i) => {
      const box = this.add.container(right, CHALLENGE_HUD.y + i * CHALLENGE_HUD.gap).setDepth(20).setVisible(false);
      const bg = this.add.rectangle(0, 0, CHALLENGE_HUD.width, 22, 0x16202a, 0.55).setOrigin(1, 0.5);
      const text = this.add
        .text(-8, 0, '', { fontFamily: 'Arial, sans-serif', fontSize: fontPx(14), fontStyle: 'bold', color: '#fff8e8', resolution: RENDER_SCALE })
        .setOrigin(1, 0.5);
      box.add([bg, text]);
      box.setData('bg', bg).setData('text', text);
      this.chalHud.push(box);
    });
    this.refreshChallenges();
  },
  refreshChallenges(this: GameScene, popped?: number): void {
    this.chal.forEach((ch, i) => {
      const box = this.chalHud[i];
      if (!box) return;
      const bg = box.getData('bg') as Rect;
      const text = box.getData('text') as Phaser.GameObjects.Text;
      const tick = ch.done || ch.before;
      text.setText(`${tick ? '✔' : '\u{1F3AF}'} ${ch.c.text}   ${Math.min(ch.n, ch.c.count)}/${ch.c.count}`).setAlpha(ch.before && !ch.done ? 0.75 : 1);
      bg.setSize(text.width + 16, 22).setFillStyle(ch.done ? 0x2f7d32 : 0x16202a, ch.done ? 0.85 : ch.before ? 0.35 : 0.55);
      if (i === popped) this.tweens.add({ targets: box, scale: { from: ch.done ? 1.35 : 1.15, to: 1 }, duration: 300, ease: 'Back.easeOut' });
    });
  },
  /** Under "Tap to run": what this level's challenges are. */
  showChallengesReady(this: GameScene): void {
    this.chalReady?.destroy();
    this.chalReady = undefined;
    if (!this.chal.length || (this.level.id === 1 && !tutorialDone())) return;
    const line = this.chal.map((ch) => `${ch.before ? '✔' : '\u{1F3AF}'} ${ch.c.text}`).join('      ');
    this.chalReady = this.add
      .text(GAME_WIDTH / 2, 356, `Challenges:   ${line}`, {
        fontFamily: 'Arial, sans-serif',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#fff8e8',
        backgroundColor: 'rgba(22,32,42,0.6)',
        padding: { x: 12, y: 5 },
        resolution: RENDER_SCALE,
      })
      .setOrigin(0.5)
      .setDepth(20);
  },
  /** Something happened that a challenge might count (see the list in challenges.ts). */
  challengeEvent(this: GameScene, ev: string): void {
    if (this.state !== 'playing' || this.tut) return;
    this.chal.forEach((ch, i) => {
      if (ch.done || !counts(ch.c, ev)) return;
      const say = this.countChallenge(i);
      if (say) {
        this.toast(say, '#b8860b');
        if (!ch.before) this.confetti(false);
      }
      this.refreshChallenges(i);
    });
  },
  /** One more toward a mini-challenge; done, it's saved and paid. Returns what to say when that finishes it. */
  countChallenge(this: GameScene, i: number): string | undefined {
    const ch = this.chal[i];
    ch.n += 1;
    if (ch.n < ch.c.count) return undefined;
    ch.done = true;
    sfx.ding();
    if (ch.before) return 'Challenge done again!';
    markChallenge(this.progress, this.level.id, i);
    this.progress.bonusTreats += CHALLENGE_TREATS;
    saveProgress(this.progress);
    return `Challenge done! +${CHALLENGE_TREATS} treats`;
  },
};
