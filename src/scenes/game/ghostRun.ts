// The ghost run: racing your own best time.
// Part of GameScene: these methods are added to its prototype (see the end of
// GameScene.ts), so `this` is the running level and they can use all of it.
import Phaser from 'phaser';
import { GHOST_STEP_MS, ghostAt, loadGhost, offerGhost, runTime } from '../../ghost';
import { raceGhost, racer } from '../../race';
import { GAME_WIDTH, PET, RENDER_SCALE } from '../../config';
import type { GameScene } from '../GameScene';

export const ghostRun = {
  // ---------- Ghost run: race your own best (ghost.ts) ----------
  /** A level run (not the tutorial, a boss chase or the Daily Trail) records itself, and races the best one so far. */
  startGhost(this: GameScene): void {
    this.ghost?.sprite.destroy();
    this.ghost?.label.destroy();
    this.ghost = undefined;
    this.ghostRec = undefined;
    this.lastRun = undefined;
    if (this.tut || this.boss || this.daily || this.endless) return;
    this.ghostRec = { ms: 0, d: [], h: [] };
    // a friend race (race.ts): the friend's pace is the ghost, in pink, with their pet's name
    const run = this.race ? raceGhost(this.race, this.goalPx()) : loadGhost(this.level.id);
    if (!run) return;
    const tint = this.race ? 0xffc8e4 : 0xcfe8ff;
    const sprite = this.add.sprite(-200, 0, this.petSprite.texture.key, this.petSprite.frame.name).setOrigin(this.petSprite.originX, 1).setAlpha(this.race ? 0.5 : 0.38).setTint(tint).setDepth(1.95).setVisible(false);
    const label = this.add
      .text(-200, 0, this.race ? `${racer(this.race)} ${runTime(run.ms)}` : `Best ${runTime(run.ms)}`, { fontFamily: 'Arial, sans-serif', fontSize: '12px', fontStyle: 'bold', color: '#ffffff', resolution: RENDER_SCALE })
      .setOrigin(0.5, 1)
      .setAlpha(0.8)
      .setShadow(0, 1, 'rgba(0,0,0,0.5)', 2)
      .setDepth(1.96)
      .setVisible(false);
    this.ghost = { run, sprite, label };
  },
  /** Each frame of a run: a sample every GHOST_STEP_MS, and the ghost moved to where the best run was at this time. */
  updateGhost(this: GameScene, deltaMs: number): void {
    const rec = this.ghostRec;
    if (!rec) return;
    rec.ms += deltaMs;
    const air = Math.max(0, this.groundAt(this.pet.x) - (this.pet.y + this.pet.height / 2));
    while (rec.d.length * GHOST_STEP_MS <= rec.ms) {
      rec.d.push(Math.round(this.distancePx));
      rec.h.push(Math.round(air));
    }
    const g = this.ghost;
    if (!g) return;
    const at = ghostAt(g.run, rec.ms);
    const x = at ? PET.homeX + (at.d - this.distancePx) : NaN;
    // only on the plain trail: in the 3D horizon runs, the rocket pack or the sky it would be in the wrong place
    const show = !!at && x > -80 && x < GAME_WIDTH + 80 && !this.horizon && !this.rocket && !this.inSky && Math.abs(x - this.pet.x) > 6;
    g.sprite.setVisible(show);
    g.label.setVisible(show);
    if (!show || !at) return;
    // The level's obstacles and ledges are drawn fresh every run, so the best
    // run's jumps and slides would happen in front of things that aren't there
    // (Don, Dec 14). The ghost is a pace runner instead: it runs (or swims) its
    // own steady cycle along the ground, see-through, passing through things
    // the way a ghost would, and only says where the best run was.
    const sp = this.petSprite;
    const anim = this.swimming && this.extra.swim ? this.extra.swim : this.look.anim;
    const ga = g.sprite.anims;
    if (ga.currentAnim?.key !== anim || !ga.isPlaying) g.sprite.play(anim);
    // its legs keep pace with how fast the best run was going here
    const ahead = ghostAt(g.run, rec.ms + GHOST_STEP_MS);
    const pace = ahead ? (ahead.d - at.d) / (GHOST_STEP_MS / 1000) : 0;
    ga.timeScale = Phaser.Math.Clamp(pace / Math.max(1, this.level.speed.start), 0.6, 2);
    const y = this.groundAt(x) + Math.sin(rec.ms / 260) * 2;
    g.sprite.setPosition(x, y).setScale(sp.scaleX, sp.scaleY).setFlipX(false);
    g.label.setPosition(x, y - sp.displayHeight - 4);
  },
  /** At the end of a run: a faster finish becomes the level's ghost. */
  endGhost(this: GameScene, won: boolean): void {
    const rec = this.ghostRec;
    this.ghostRec = undefined;
    this.ghost?.sprite.setVisible(false);
    this.ghost?.label.setVisible(false);
    if (!rec || !won || rec.d.length < 20) return;
    // kept for "Challenge a friend" on the end card
    this.lastRun = { ms: Math.round(rec.ms), d: rec.d };
    // (a race's ghost is the friend's, not a best of the player's own)
    const had = this.race ? loadGhost(this.level.id) : this.ghost?.run;
    if (offerGhost(this.level.id, { ms: Math.round(rec.ms), d: rec.d, h: rec.h }) && had) {
      this.toast(`New best time ${runTime(rec.ms)}! (${((had.ms - rec.ms) / 1000).toFixed(1)} s faster than your ghost)`, this.darkSky ? '#fff8e8' : '#1d2b1f');
    }
  },
};
