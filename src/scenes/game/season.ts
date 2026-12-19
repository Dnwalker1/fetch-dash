// Seasonal events on the trail (season.ts): the event's item turns up in
// place of some treats, and catching one adds it to the event.
// Part of GameScene: these methods are added to its prototype (see the end of
// GameScene.ts), so `this` is the running level and they can use all of it.
import Phaser from 'phaser';
import { activeEvent, addEventItems, eventWorth, startEventRun } from '../../season';
import * as sfx from '../../audio/sfx';
import { RENDER_SCALE } from '../../config';
import type { GameScene } from '../GameScene';
import type { Img } from './shared';

/** Share of treats that become the event's item, until the run's share is out. */
const CHANCE = 0.35;

export const season = {
  /** The event item's picture, with the level's pictures. */
  eventPreload(this: GameScene): void {
    const ev = activeEvent();
    if (!ev) return;
    const key = `ev-${ev.pack.id}`;
    if (!this.textures.exists(key)) this.load.image(key, ev.base + ev.pack.item.art);
  },

  /** At the start of a run: how many of the event's item it can bring. */
  eventRunStart(this: GameScene): void {
    const ev = activeEvent();
    const key = ev ? `ev-${ev.pack.id}` : undefined;
    // (a picture that didn't come means no items, rather than a blank square)
    this.evKey = key && this.textures.exists(key) ? key : undefined;
    // (packs are painted at twice game size, like the other painted pictures)
    if (this.evKey) (this.textures.get(this.evKey).customData as { res?: number }).res ??= 2;
    // a Zoomies Run's legs add up to one run on its end card
    if (!this.endless || this.endless.leg === 0) startEventRun();
    if (!ev || !this.evKey) {
      this.evLeft = this.evTotal = 0;
      return;
    }
    const share = this.endless ? 0.6 : 1;
    this.evLeft = this.evTotal = Math.round(ev.pack.perRun * share * Phaser.Math.FloatBetween(0.85, 1.2));
  },

  /** The event item's picture if this treat should be one instead. */
  eventItemDue(this: GameScene): string | undefined {
    if (!this.evKey || this.evLeft <= 0 || this.tut || Math.random() > CHANCE) return undefined;
    // spread over the whole run: a horizon stretch lays out all its treats at
    // once, and without this it took the run's whole share in one go
    const goal = this.goalPx();
    const far = Number.isFinite(goal) && goal > 0 ? this.distancePx / goal : 1;
    if (this.evTotal - this.evLeft >= Math.ceil(this.evTotal * Math.min(1, far + 0.15))) return undefined;
    this.evLeft -= 1;
    return this.evKey;
  },

  /** Makes a treat just placed on the trail the event's item. */
  eventInto(this: GameScene, t: Phaser.GameObjects.Image, key: string): void {
    t.setTexture(key).clearTint().setData('evItem', true);
    this.art(t, 1.1);
    this.roomyTreat(t as Img);
    this.tweens.add({ targets: t, angle: { from: -12, to: 12 }, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  },

  /** Caught one: it counts for the event at once (twice on the Daily Trail and in a Zoomies Run). */
  collectEventItem(this: GameScene, x: number, y: number): void {
    const worth = eventWorth(this.boss ? 'boss' : this.daily ? 'daily' : this.endless ? 'endless' : 'level');
    if (!worth) return;
    addEventItems(worth);
    const ring = this.add.circle(x, y, 12, 0xffffff, 0).setStrokeStyle(4, 0xf29bbd).setDepth(5);
    this.tweens.add({ targets: ring, scale: 3.2, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
    const pop = this.add
      .text(x, y - 18, `+${worth}`, { fontFamily: 'Arial, sans-serif', fontSize: '22px', fontStyle: 'bold', color: '#ffe3ee', stroke: '#a8315f', strokeThickness: 4, resolution: RENDER_SCALE })
      .setOrigin(0.5)
      .setDepth(12);
    this.tweens.add({ targets: pop, y: y - 60, alpha: 0, duration: 700, ease: 'Quad.easeOut', onComplete: () => pop.destroy() });
    sfx.ding();
  },

  /** A 3-star finish: the event's bonus. */
  eventStarBonus(this: GameScene): number {
    const ev = activeEvent();
    if (!ev?.pack.starBonus || !this.evKey) return 0;
    addEventItems(ev.pack.starBonus);
    return ev.pack.starBonus;
  },
};
