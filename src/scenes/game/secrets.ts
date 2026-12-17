// Secrets: the F-E-T-C-H letters and the sniff (dig) spots.
// Part of GameScene: these methods are added to its prototype (see the end of
// GameScene.ts), so `this` is the running level and they can use all of it.
import Phaser from 'phaser';
import * as sfx from '../../audio/sfx';
import { BRAKE, CLIMB, GREET, RENDER_SCALE, SAFE_X, SCORE } from '../../config';
import { allLetters, saveProgress, LETTER_CHEST, LETTER_REPLAY_CHEST, LETTERS, takeReplayChest } from '../../levels';
import type { GameScene } from '../GameScene';
import { Img, LETTER_AT, SNIFF_PAST, SNIFF_PRIZE_AT, SNIFF_QUICK_S, SNIFF_REACH, SniffPrize } from './shared';

export const secrets = {
  // ---------- Secrets: the F-E-T-C-H letters and sniff spots ----------
  /** Where this run's letters and sniff spots go. */
  planSecrets(this: GameScene): void {
    const goal = this.level.goalMeters * SCORE.pixelsPerMeter;
    this.letterPlan = [...LETTERS].map((ch, i) => ({ ch, at: goal * LETTER_AT[i] }));
    this.sniffPlan = [];
    // On a level with plain trail to stop on, one letter is buried under a sniff spot
    const plain = !this.level.dig?.burrow && !(this.level.horizon && this.level.horizon.lengthM > 400) && !this.level.gravity;
    if (plain) {
      const [l] = this.letterPlan.splice(Phaser.Math.Between(1, 3), 1);
      this.sniffPlan.push({ at: l.at, prize: { kind: 'letter', ch: l.ch } });
      this.sniffPlan.push({ at: goal * SNIFF_PRIZE_AT, prize: Math.random() < 0.5 ? { kind: 'gold' } : { kind: 'power' } });
      this.sniffPlan.sort((a, b) => a.at - b.at);
    }
  },
  /** The five letters along the top, gold once found. */
  addLetterHud(this: GameScene): void {
    this.letterIcons = [...LETTERS].map((ch, i) =>
      this.add
        .text(SAFE_X + 232 + i * 25, 70, ch, { fontFamily: 'Arial, sans-serif', fontSize: '16px', fontStyle: 'bold', padding: { x: 5, y: 2 }, resolution: RENDER_SCALE })
        .setOrigin(0.5)
        .setDepth(20),
    );
    this.refreshLetterHud();
  },
  refreshLetterHud(this: GameScene, popped?: string): void {
    this.letterIcons.forEach((t, i) => {
      const ch = LETTERS[i];
      const got = this.lettersFound.includes(ch);
      // on a replay with the chest on, letters found before show pale gold until grabbed again
      const pale = got && this.lettersAgain !== undefined && !this.lettersAgain.includes(ch);
      t.setColor(got ? '#fffbe8' : 'rgba(255,255,255,0.8)').setBackgroundColor(pale ? 'rgba(184,134,11,0.4)' : got ? 'rgba(184,134,11,0.95)' : 'rgba(22,32,42,0.35)');
      if (ch === popped) this.tweens.add({ targets: t, scale: { from: 1.8, to: 1 }, duration: 380, ease: 'Back.easeOut' });
    });
  },
  /** Letters come due as the run goes on; a buried one that never got its sniff spot rides on the treats instead. */
  updateSecrets(this: GameScene): void {
    while (this.letterPlan.length && this.distancePx >= this.letterPlan[0].at) this.lettersDue.push(this.letterPlan.shift()!.ch);
    const sp = this.sniffPlan[0];
    if (sp && this.distancePx > sp.at + 220 * SCORE.pixelsPerMeter) {
      this.sniffPlan.shift();
      if (sp.prize.kind === 'letter') this.lettersDue.push(sp.prize.ch);
    }
  },
  /** Turns a treat into the next letter that's due. */
  letterInto(this: GameScene, t?: Img): void {
    if (!t?.active || this.tut || !this.lettersDue.length) return;
    const ch = this.lettersDue.shift()!;
    t.setTexture(`letter-${ch}`).clearTint().setData('letter', ch);
    this.art(t, 1.05);
    this.roomyTreat(t);
    this.treatsSpawned -= 1;
    // one found on an earlier run shows faintly (still worth a few points)
    // (on a replay with the daily replay chest still to win, it shows bright: it counts again)
    if (this.lettersFound.includes(ch) && this.lettersAgain === undefined) t.setAlpha(0.55);
    this.tweens.add({ targets: t, y: t.y - 6, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.hint('letter', 'A letter! Find all of F-E-T-C-H on this level');
  },
  /** The trail's treats are left behind (a tunnel or a run into the screen begins): they don't count, and their letters come again. */
  leaveTreatsBehind(this: GameScene): void {
    this.treats.children.each((c) => {
      const t = c as Img;
      const ch = t.getData('letter') as string | undefined;
      if (ch) this.lettersDue.unshift(ch);
      else if (!t.getData('golden') && !t.getData('power') && !t.getData('evItem')) this.treatsSpawned -= 1;
      return true;
    });
  },
  collectLetter(this: GameScene, ch: string, x: number, y: number): void {
    const ring = this.add.circle(x, y, 12, 0xffffff, 0).setStrokeStyle(4, 0xf2c14e).setDepth(5);
    this.tweens.add({ targets: ring, scale: 3.5, alpha: 0, duration: 400, onComplete: () => ring.destroy() });
    if (this.lettersFound.includes(ch)) {
      this.bonus += SCORE.treat;
      if (this.lettersAgain === undefined || this.lettersAgain.includes(ch)) {
        sfx.crunch();
        return;
      }
      // a replay: the letter lights up again, and all five in one run win the daily replay chest
      this.lettersAgain += ch;
      this.refreshLetterHud(ch);
      sfx.ding();
      if ([...LETTERS].every((c) => this.lettersAgain!.includes(c))) {
        this.lettersAgain = undefined;
        takeReplayChest(this.level.id);
        this.progress.bonusTreats += LETTER_REPLAY_CHEST;
        saveProgress(this.progress);
        this.refreshLetterHud();
        this.toast(`F-E-T-C-H again! Today's replay chest: +${LETTER_REPLAY_CHEST} treats`, '#b8860b');
        this.confetti(false);
        this.petSound(2);
      } else {
        this.toast(`${ch} again! Grab all five this run for a treat chest`, '#b8860b');
      }
      return;
    }
    this.lettersFound += ch;
    this.progress.letters[this.level.id] = [...LETTERS].filter((c) => this.lettersFound.includes(c)).join('');
    this.refreshLetterHud(ch);
    sfx.ding();
    if (allLetters(this.progress, this.level.id)) {
      this.progress.bonusTreats += LETTER_CHEST;
      this.toast(`F-E-T-C-H! A treat chest: +${LETTER_CHEST} treats`, '#b8860b');
      // (mid-run: it lands, then fades away)
      this.confetti(false);
      this.petSound(2);
    } else {
      this.toast(`You found the letter ${ch}!`, '#b8860b');
    }
    saveProgress(this.progress);
  },
  /** A sniff spot on the trail: stop on it (hold) and the pet digs up what's buried there. */
  spawnSniff(this: GameScene, x: number, prize: SniffPrize): void {
    const gy = this.groundAt(x);
    const img = this.art(this.add.image(x, gy + 4, 'sniff-spot').setOrigin(0.5, 1).setDepth(1.02), 1.4);
    this.tweens.add({ targets: img, alpha: { from: 0.6, to: 1 }, scaleY: img.scaleY * 1.12, duration: 380, yoyo: true, repeat: -1 });
    const touch = this.sys.game.device.input.touch;
    const label = this.add
      .text(x, 0, touch ? 'Hold to sniff!' : 'Hold ← to sniff!', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#fff8e8',
        backgroundColor: 'rgba(150,104,20,0.9)',
        padding: { x: 7, y: 3 },
        resolution: RENDER_SCALE,
      })
      .setOrigin(0.5, 1)
      .setDepth(10);
    // the glow covers everywhere a stop counts: a little short of the spot and further past it
    const zone = this.add.ellipse(x, gy + 2, SNIFF_REACH + SNIFF_PAST, 14, 0xffe08a, 0.35).setStrokeStyle(2, 0xffffff, 0.8).setDepth(0.99);
    this.sniff = { img, label, zone, prize, done: false, cue: false };
    this.hint('sniff', touch ? 'Something smells good! Hold your finger down to stop on the sparkles' : 'Something smells good! Hold ← to stop on the sparkles');
  },
  updateSniff(this: GameScene, dx: number): void {
    const sn = this.sniff;
    if (!sn) return;
    sn.img.x -= dx;
    sn.img.y = this.groundAt(sn.img.x) + 4;
    sn.label.setPosition(sn.img.x, sn.img.y - 34 + Math.sin(performance.now() / 130) * 3).setVisible(!sn.done);
    sn.zone.setPosition(sn.img.x + (SNIFF_PAST - SNIFF_REACH) / 2, sn.img.y - 2).setVisible(!sn.done);
    // An early cue: "Hold now!" once it's time to put a finger down to stop on it
    if (!sn.done) {
      const ahead = sn.img.x - this.pet.x;
      const touch = this.sys.game.device.input.touch;
      const lead = this.speed * (BRAKE.stopS / 2 + (touch ? 0.45 : 0.3));
      const cue = !this.braking && ahead < lead + SNIFF_REACH && ahead > -SNIFF_PAST * 0.5;
      if (cue !== sn.cue) {
        sn.cue = cue;
        sn.label.setText(cue ? (touch ? 'Hold now!' : 'Hold \u2190 now!') : touch ? 'Hold to sniff!' : 'Hold \u2190 to sniff!');
        sn.label.setBackgroundColor(cue ? 'rgba(200,60,30,0.95)' : 'rgba(150,104,20,0.9)');
        sn.zone.setFillStyle(0xffe08a, cue ? 0.6 : 0.35);
      }
    }
    if (!sn.done && this.inSniffZone(sn.img.x) && this.speed < GREET.stopSpeed && this.grounded && !this.chasing) {
      sn.done = true;
      this.digUp(sn.img.x, sn.img.y, sn.prize);
    } else if (!sn.done && sn.img.x < this.pet.x - SNIFF_PAST) {
      sn.done = true;
      // a missed letter isn't lost: it turns up on the trail later
      if (sn.prize.kind === 'letter') this.lettersDue.push(sn.prize.ch);
      this.toast('Missed the sniff spot!', this.darkSky ? '#fff8e8' : '#1d2b1f');
    }
    if (sn.img.x < -80) {
      sn.img.destroy();
      sn.label.destroy();
      sn.zone.destroy();
      this.sniff = undefined;
    }
  },
  /** Is the pet where a stop counts for the sniff spot at x (a little short of it, or further past it)? */
  inSniffZone(this: GameScene, x: number): boolean {
    const d = this.pet.x - x;
    return d > -SNIFF_REACH && d < SNIFF_PAST;
  },
  /**
   * A finger going down now should slow the pet at once: a sniff spot is
   * coming up (or the pet is on it) and there's nothing to jump in between.
   */
  sniffBrakeNow(this: GameScene): boolean {
    const sn = this.sniff;
    if (!sn || sn.done || this.chasing || this.horizon || this.rocket || this.brakeSpent) return false;
    const ahead = sn.img.x - this.pet.x;
    if (ahead < -SNIFF_PAST || ahead > this.speed * SNIFF_QUICK_S + SNIFF_REACH) return false;
    let blocked = false;
    this.obstacles.children.each((c) => {
      const o = c as Img;
      if (o.x + o.displayWidth / 2 > this.pet.x - this.petW / 2 && o.x - o.displayWidth / 2 < sn.img.x) blocked = true;
      return true;
    });
    return !blocked;
  },
  /** Sniff, sniff, dig: the prize pops up out of the ground. */
  digUp(this: GameScene, x: number, y: number, prize: SniffPrize): void {
    this.dust(8);
    sfx.slide();
    this.petSound(1);
    const key = prize.kind === 'letter' ? `letter-${prize.ch}` : prize.kind === 'gold' ? (this.choice.species === 'cat' ? 'fish' : 'bone') : 'power-bone';
    const img = this.art(this.add.image(x, y - 8, key).setDepth(5), prize.kind === 'gold' ? 1.6 : 1.1);
    if (prize.kind === 'gold') img.setTint(0xffd24a);
    this.tweens.add({ targets: img, y: y - 80, duration: 420, ease: 'Quad.easeOut', onComplete: () => this.tweens.add({ targets: img, alpha: 0, scale: img.scale * 1.4, duration: 300, onComplete: () => img.destroy() }) });
    this.time.delayedCall(300, () => {
      if (this.state !== 'playing') return;
      if (prize.kind === 'letter') this.collectLetter(prize.ch, x, y - 60);
      else if (prize.kind === 'gold') {
        this.bonus += CLIMB.goldenBonus;
        this.toast(`Buried treasure! +${CLIMB.goldenBonus}`, '#b8860b');
        sfx.ding();
      } else this.startPower(this.nextPowerKind());
    });
  },
};
