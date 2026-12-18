// Zoomies Run, the endless run (endless.ts): moving on from trail to trail, and the end.
// Part of GameScene: these methods are added to its prototype (see the end of
// GameScene.ts), so `this` is the running level and they can use all of it.
import { finishEndless, LEG_M, legId, type EndlessRun } from '../../endless';
import { levelById, saveProgress } from '../../levels';
import { openEnd } from '../../ui/cards';
import type { GameScene } from '../GameScene';

export const endless = {
  /** Meters for the whole run so far (the legs before, and this one). */
  endlessMeters(this: GameScene): number {
    return (this.endless?.metersBefore ?? 0) + this.meters();
  },

  /** Halfway along a leg, the next trail's pictures start coming, so the next leg starts at once. */
  endlessPrefetch(this: GameScene): void {
    const z = this.endless;
    if (!z || this.endlessFetched || this.meters() < LEG_M * 0.3) return;
    this.endlessFetched = true;
    this.prefetch(legId(z, z.leg + 1));
  },

  /** The end of a leg: on to the next trail, carrying the run along. */
  endlessNextLeg(this: GameScene): void {
    const z = this.endless;
    if (!z || this.state !== 'playing') return;
    this.state = 'over';
    const next: EndlessRun = {
      ...z,
      leg: z.leg + 1,
      metersBefore: z.metersBefore + this.meters(),
      treatsBefore: z.treatsBefore + this.treatCount + this.extraTreats,
      scoreBefore: z.scoreBefore + this.score(),
      paws: this.paws,
      bumped: z.bumped || this.bumped,
      saveUsed: z.saveUsed || this.saveOffered,
      speed: this.baseSpeed,
      calls: z.calls + this.runCalls,
      powers: z.powers + this.runPowers,
    };
    // this leg's treats go in the jar now, so they're kept whatever happens next
    this.progress.bonusTreats += this.treatCount + this.extraTreats;
    saveProgress(this.progress);
    const lvl = levelById(legId(next));
    this.clearBonuses();
    this.toast(`⚡ Trail ${next.leg + 1}  ·  ${lvl.name}`, '#fff8e8');
    this.cameras.main.fadeOut(380, 251, 246, 234);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.restart({ level: lvl.id, endless: next, auto: true }));
  },

  /** The run is over: the meters are the score. Treats go in the jar; the end card shows how far it got. */
  endEndless(this: GameScene, reason: string): void {
    const z = this.endless!;
    const p = this.progress;
    const meters = this.endlessMeters();
    const treats = z.treatsBefore + this.treatCount + this.extraTreats;
    const { best, newBest } = finishEndless(p, meters);
    // (the legs before put theirs in the jar as each one ended)
    p.bonusTreats += this.treatCount + this.extraTreats;
    saveProgress(p);
    this.updateHud();
    this.time.delayedCall(650, () => {
      openEnd(this.cardHost(), {
        level: this.level.id,
        won: false,
        reason,
        score: z.scoreBefore + this.score(),
        best,
        newBest,
        meters,
        treats,
        treatsTotal: 0,
        goals: { finish: false, treats: false, clean: !(z.bumped || this.bumped) },
        stars: 0,
        bestStars: 0,
        endless: { meters, best, newBest, trails: z.leg + 1, last: this.level.name },
      });
    });
  },
};
