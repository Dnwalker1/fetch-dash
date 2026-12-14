// The first-run tutorial and the neighbors holding out a treat.
// Part of GameScene: these methods are added to its prototype (see the end of
// GameScene.ts), so `this` is the running level and they can use all of it.
import { track } from '../../analytics';
import * as sfx from '../../audio/sfx';
import { DISTRACTION, GAME_WIDTH, GREET, RENDER_SCALE } from '../../config';
import { setTutorialDone } from '../../tutorial';
import type { GameScene } from '../GameScene';
import { Img, TUTORIAL_OBSTACLES, TUTORIAL_STOP_PX, TutorialMove } from './shared';

export const tutorial = {
  // ---------- First-run tutorial ----------
  /** Stops the game at the right moment for the next tutorial move. */
  checkTutorial(this: GameScene): void {
    const t = this.tut!;
    if (t.step < TUTORIAL_OBSTACLES.length) {
      let near = false;
      this.obstacles.children.each((c) => {
        const o = c as Img;
        const d = o.x - o.displayWidth / 2 - this.pet.x;
        if (o.texture.key === TUTORIAL_OBSTACLES[t.step] && d > 0 && d < TUTORIAL_STOP_PX) near = true;
        return true;
      });
      if (near) this.tutorialHold(t.step === 0 ? 'tap' : 'down');
    } else if (!this.distraction && this.grounded && !this.sliding) {
      this.startChase();
      this.tutorialHold('up');
    }
  },
  /** Holds the game still and shows the hand and the move to make. */
  tutorialHold(this: GameScene, want: TutorialMove): void {
    const t = this.tut!;
    t.want = want;
    t.since = performance.now();
    this.physics.pause();
    this.tweens.pauseAll();
    this.time.paused = true;
    this.petSprite.anims.pause();
    const touch = this.sys.game.device.input.touch;
    const words = {
      tap: touch ? 'Tap anywhere to jump the fence!' : 'Press Space to jump the fence!',
      down: touch ? 'Swipe down to slide under the branch!' : 'Press \u2193 to slide under the branch!',
      up: touch ? 'Swipe up to call your pet back!' : 'Press \u2191 to call your pet back!',
    }[want];
    const ui = this.add.container(0, 0).setDepth(30);
    const font = { fontFamily: 'Arial, sans-serif', fontStyle: 'bold', resolution: RENDER_SCALE };
    const label = this.add
      .text(GAME_WIDTH / 2, 150, words, { ...font, fontSize: '28px', color: '#fff8e8', backgroundColor: 'rgba(22,32,42,0.78)', padding: { x: 16, y: 9 } })
      .setOrigin(0.5);
    ui.add(label);
    if (want !== 'tap') {
      // a ghost arrow showing the swipe
      const g = this.add.graphics();
      const x = 640;
      const [y0, y1] = want === 'down' ? [240, 380] : [380, 240];
      const dir = Math.sign(y1 - y0);
      g.lineStyle(14, 0xffffff, 0.35).lineBetween(x, y0, x, y1 - dir * 18);
      g.fillStyle(0xffffff, 0.45).fillTriangle(x, y1 + dir * 10, x - 24, y1 - dir * 22, x + 24, y1 - dir * 22);
      ui.add(g);
    }
    t.hand = this.add.text(640, 300, '\u{1F446}', { fontSize: '64px', resolution: RENDER_SCALE }).setOrigin(0.3, 0.1);
    ui.add(t.hand);
    t.ui = ui;
  },
  /** The hand taps or swipes over and over while the game waits. */
  animateTutorial(this: GameScene): void {
    const t = this.tut!;
    const hand = t.hand;
    if (!hand) return;
    const ms = performance.now() - t.since;
    if (t.want === 'tap') {
      const k = (ms % 900) / 900;
      const press = k < 0.25 ? k / 0.25 : k < 0.45 ? 1 : Math.max(0, 1 - (k - 0.45) / 0.3);
      hand.setPosition(640, 300 + press * 14).setScale(1 - press * 0.12);
    } else {
      const k = (ms % 1100) / 1100;
      const [y0, y1] = t.want === 'down' ? [230, 370] : [370, 230];
      hand.setPosition(640, y0 + (y1 - y0) * Math.min(1, k / 0.7)).setAlpha(k < 0.85 ? 1 : 1 - (k - 0.85) / 0.15);
    }
  },
  /**
   * During the tutorial only the move it asks for works, and it lets the game
   * go on. Returns false when the move should be ignored.
   */
  tutorialMove(this: GameScene, move: TutorialMove): boolean {
    const t = this.tut;
    if (!t?.want) return true;
    if (t.want !== move) return false;
    t.ui?.destroy();
    t.ui = undefined;
    t.hand = undefined;
    t.want = undefined;
    this.physics.resume();
    this.tweens.resumeAll();
    this.time.paused = false;
    this.petSprite.anims.resume();
    t.step += 1;
    if (t.step > TUTORIAL_OBSTACLES.length) {
      // all done: from here on it's a normal run
      this.tut = undefined;
      setTutorialDone(true);
      track('tutorial_complete');
      this.time.delayedCall(900, () => this.toast('You\u2019re ready. Fetch that ball!', this.darkSky ? '#fff8e8' : '#1d2b1f'));
      this.scheduleDistraction(DISTRACTION.firstAfterMs);
    }
    return true;
  },
  // ---------- A neighbor with a treat ----------
  /** A neighbor stands by the trail holding out a treat. Hold to stop next to them and the pet gets it. */
  startGreet(this: GameScene): void {
    const x = GAME_WIDTH + 50;
    const person = this.art(this.add.sprite(x, this.groundAt(x) + 2, 'person-0').setOrigin(0.5, 1).setDepth(0.85), 1.25).play('person-wave');
    const treat = this.art(this.add.image(x - 14, 0, this.choice.species === 'cat' ? 'fish' : 'bone').setDepth(1.1), 1.2);
    treat.setTint(0xffe08a);
    this.tweens.add({ targets: treat, scale: treat.scale * 1.18, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const touch = this.sys.game.device.input.touch;
    const label = this.add
      .text(x, 0, touch ? 'Hold to stop!' : 'Hold \u2190 to stop!', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#fff8e8',
        backgroundColor: 'rgba(31,111,42,0.85)',
        padding: { x: 7, y: 3 },
        resolution: RENDER_SCALE,
      })
      .setOrigin(0.5, 1)
      .setDepth(10);
    const zone = this.add.ellipse(x, 0, GREET.reach * 2, 16, 0xffe08a, 0.45).setStrokeStyle(2, 0xffffff, 0.8).setDepth(0.99);
    this.tweens.add({ targets: zone, alpha: 0.55, duration: 400, yoyo: true, repeat: -1 });
    this.greet = { person, treat, label, zone, done: false };
    this.placeGreet();
    sfx.chitter();
    this.hint('greet', touch ? 'A treat! Hold your finger down to stop by the neighbor' : 'A treat! Hold \u2190 to stop by the neighbor');
  },
  placeGreet(this: GameScene): void {
    const g = this.greet;
    if (!g) return;
    const top = g.person.y - g.person.displayHeight;
    g.treat.setPosition(g.person.x - 16, top + 22);
    g.label.setPosition(g.person.x, top - 6).setVisible(!g.done);
    g.zone.setPosition(g.person.x, this.groundAt(g.person.x) + 4).setVisible(!g.done);
  },
  /** The neighbor stays put on the sidewalk (moves with the trail); stopping beside them earns the treat. */
  updateGreet(this: GameScene, dx: number): void {
    const g = this.greet;
    if (!g) return;
    g.person.x -= dx;
    g.person.y = this.groundAt(g.person.x) + 2;
    this.placeGreet();
    const near = Math.abs(g.person.x - this.pet.x) < GREET.reach;
    if (!g.done && near && this.speed < GREET.stopSpeed && this.grounded && !this.chasing) {
      g.done = true;
      this.tweens.killTweensOf(g.treat);
      // the treat hops from the neighbor's hand to the pet
      this.tweens.add({
        targets: g.treat,
        x: this.pet.x,
        y: this.pet.y - 10,
        duration: 320,
        ease: 'Quad.easeOut',
        onComplete: () => {
          this.treatPop(this.pet.x, this.pet.y - 20);
          g.treat.setVisible(false);
        },
      });
      this.bonus += GREET.bonus;
      this.treatCount += 1;
      this.treatsSpawned += 1;
      this.toast(`${this.choice.species === 'cat' ? 'Good kitty!' : 'Good pup!'} +${GREET.bonus}`, '#1f6f2a');
      sfx.ding();
      this.petSound(1);
    } else if (!g.done && g.person.x < this.pet.x - GREET.reach) {
      g.done = true;
      g.treat.setVisible(false);
      this.toast('Missed the treat!', this.darkSky ? '#fff8e8' : '#1d2b1f');
    }
    if (g.person.x < -60) {
      g.person.destroy();
      g.treat.destroy();
      g.label.destroy();
      g.zone.destroy();
      this.greet = undefined;
    }
  },
};
