import { LEVELS, saveProgress, type Progress } from './levels';
import type { PetChoice } from './art/pets';
import { wornTopper } from './art/topper';

/**
 * How each Wardrobe item is earned (Don's list, Nov 28; wardrobe-for-elon.md).
 * Treat items are bought from the treat jar. The others open by themselves
 * when the player gets there. Seasonal hats can be claimed during their month
 * and are kept after it. The colored bandanas and the sloth are always free.
 */
export type Unlock =
  | { kind: 'treats'; price: number }
  | { kind: 'stars'; count: number }
  | { kind: 'bosses'; count: number }
  | { kind: 'allLevels' }
  | { kind: 'allStars' }
  | { kind: 'coupon' }
  | { kind: 'month'; month: number; name: string }
  /** a seasonal event's reward (season.ts): earned on its track, never sold */
  | { kind: 'event'; name: string };

export const UNLOCKS: Record<string, Unlock> = {
  bowtie: { kind: 'treats', price: 600 },
  scarf: { kind: 'treats', price: 900 },
  'ball-cap': { kind: 'treats', price: 1000 },
  'flower-crown': { kind: 'treats', price: 1200 },
  sunglasses: { kind: 'treats', price: 1500 },
  collar: { kind: 'stars', count: 15 },
  /** Rank 5: a rank for each boss beaten */
  'party-hat': { kind: 'bosses', count: 5 },
  cape: { kind: 'allLevels' },
  'gold-crown': { kind: 'allStars' },
  goodwookie: { kind: 'coupon' },
  'santa-hat': { kind: 'month', month: 11, name: 'December' },
  // special colors (specialColors.ts): bought once, then on everything that takes a color
  'color-orange': { kind: 'treats', price: 300 },
  'color-teal': { kind: 'treats', price: 300 },
  'color-navy': { kind: 'treats', price: 300 },
  'color-black': { kind: 'treats', price: 500 },
  'color-white': { kind: 'treats', price: 500 },
  'color-gold': { kind: 'treats', price: 1500 },
  'color-blossom': { kind: 'event', name: 'Spring Fling' },
  'witch-hat': { kind: 'month', month: 9, name: 'October' },
  'propeller-cap': { kind: 'treats', price: 1200 },
  'cowboy-hat': { kind: 'treats', price: 1500 },
  'pirate-hat': { kind: 'treats', price: 2000 },
  'unicorn-horn': { kind: 'treats', price: 2000 },
  'top-hat': { kind: 'treats', price: 2500 },
  'viking-helmet': { kind: 'treats', price: 3000 },
  'winter-beanie': { kind: 'month', month: 0, name: 'January' },
  'heart-headband': { kind: 'month', month: 1, name: 'February' },
  'shamrock-headband': { kind: 'month', month: 2, name: 'March' },
  'bunny-ears': { kind: 'month', month: 3, name: 'April' },
  'grad-cap': { kind: 'month', month: 4, name: 'May' },
  'sun-hat': { kind: 'month', month: 5, name: 'June' },
  'star-headband': { kind: 'month', month: 6, name: 'July' },
  'sailor-hat': { kind: 'month', month: 7, name: 'August' },
  'leaf-crown': { kind: 'month', month: 8, name: 'September' },
  'chef-hat': { kind: 'month', month: 10, name: 'November' },
};

const OWNED_KEY = 'fetch-dash-wardrobe';

interface Saved {
  owned: string[];
}

function read(): Saved | undefined {
  try {
    const raw = JSON.parse(localStorage.getItem(OWNED_KEY) ?? 'null') as unknown;
    if (!raw || typeof raw !== 'object' || !Array.isArray((raw as Saved).owned)) return undefined;
    return { owned: (raw as Saved).owned.filter((x): x is string => typeof x === 'string') };
  } catch {
    return undefined;
  }
}

function write(s: Saved): void {
  try {
    localStorage.setItem(OWNED_KEY, JSON.stringify(s));
  } catch {
    // private mode: bought items last until the page closes
  }
}

let memory: Saved | undefined;

/**
 * The items this player has bought or claimed. The first time it's read (the
 * update that ended free-while-testing), whatever the pet is already wearing
 * is kept, so no tester loses an outfit.
 */
export function ownedItems(c?: PetChoice): Set<string> {
  memory ??= read();
  if (!memory) {
    const keep = [wornTopper()?.id, c?.neck?.id, c?.face?.id, c?.back?.id].filter((x): x is string => !!x && x in UNLOCKS);
    memory = { owned: keep };
    write(memory);
  }
  return new Set(memory.owned);
}

function addOwned(id: string): void {
  const s = ownedItems();
  s.add(id);
  memory = { owned: [...s] };
  write(memory);
}

export function totalStars(p: Progress): number {
  return Object.values(p.stars).reduce((a, b) => a + (Number(b) || 0), 0);
}

/** Opened by the player's own progress (not bought or claimed). */
function earned(u: Unlock, p: Progress): boolean {
  switch (u.kind) {
    case 'stars':
      return totalStars(p) >= u.count;
    case 'bosses':
      return p.bosses.length >= u.count;
    case 'allLevels':
      return LEVELS.every((l) => p.done.includes(l.id));
    case 'allStars':
      return LEVELS.every((l) => (p.stars[l.id] ?? 0) >= 3);
    default:
      return false;
  }
}

/** Whether the item can be worn now. Items with no rule (colored bandanas) are free. */
export function isUnlocked(id: string, p: Progress, c?: PetChoice): boolean {
  const u = UNLOCKS[id];
  if (!u) return true;
  return ownedItems(c).has(id) || earned(u, p);
}

/** A seasonal hat that can be claimed today. */
export function inSeason(id: string, now = new Date()): boolean {
  const u = UNLOCKS[id];
  return u?.kind === 'month' && now.getMonth() === u.month;
}

/** Short line under a locked item: what it takes, and how close the player is. */
export function unlockHint(id: string, p: Progress, now = new Date()): string {
  const u = UNLOCKS[id];
  if (!u) return '';
  switch (u.kind) {
    case 'treats':
      return `${u.price.toLocaleString()} treats`;
    case 'stars':
      return `${Math.min(totalStars(p), u.count)} of ${u.count} ★`;
    case 'bosses':
      return `Rank ${Math.min(p.bosses.length, u.count)} of ${u.count}`;
    case 'allLevels':
      return `${LEVELS.filter((l) => p.done.includes(l.id)).length} of ${LEVELS.length} levels`;
    case 'allStars':
      return `3 ★ on ${LEVELS.filter((l) => (p.stars[l.id] ?? 0) >= 3).length} of ${LEVELS.length}`;
    case 'coupon':
      return 'Redeem a coupon';
    case 'month':
      return inSeason(id, now) ? 'Free this month' : `${u.name} only`;
    case 'event':
      return `${u.name} reward`;
  }
}

/** The longer line shown when a locked item is tapped. */
export function unlockHow(id: string, label: string, p: Progress, now = new Date()): string {
  const u = UNLOCKS[id];
  if (!u) return '';
  switch (u.kind) {
    case 'treats': {
      const short = u.price - p.bonusTreats;
      return short > 0 ? `${label} costs ${u.price.toLocaleString()} treats. You need ${short.toLocaleString()} more.` : `${label} costs ${u.price.toLocaleString()} treats.`;
    }
    case 'stars':
      return `${label} opens at ${u.count} stars. You have ${totalStars(p)}.`;
    case 'bosses':
      return `${label} opens at Rank ${u.count}. You go up a rank for each boss you beat (${p.bosses.length} so far).`;
    case 'allLevels':
      return `${label} is for finishing every level on the trail map.`;
    case 'allStars':
      return `${label} is for 3 stars on every level.`;
    case 'coupon':
      return `${label} is yours when you redeem a Design Your Pet treat coupon. Coupons are coming soon.`;
    case 'month':
      return inSeason(id, now) ? `${label} is free this month. Keep it for good.` : `${label} can be claimed in ${u.name}.`;
    case 'event':
      return `${label} is a ${u.name} reward. Collect enough during the event to earn it.`;
  }
}

export type BuyResult = 'ok' | 'short' | 'locked';

/** Buys a treat item from the jar, or claims a seasonal hat in its month. */
export function claimItem(id: string, p: Progress, now = new Date()): BuyResult {
  const u = UNLOCKS[id];
  if (!u) return 'ok';
  if (ownedItems().has(id)) return 'ok';
  if (u.kind === 'treats') {
    if (p.bonusTreats < u.price) return 'short';
    p.bonusTreats -= u.price;
    saveProgress(p);
    addOwned(id);
    return 'ok';
  }
  if (u.kind === 'month' && inSeason(id, now)) {
    addOwned(id);
    return 'ok';
  }
  return 'locked';
}

/** For the coupon flow, once it exists: the GoodWookie bandana comes with a redeemed coupon. */
export function grantItem(id: string): void {
  addOwned(id);
}
