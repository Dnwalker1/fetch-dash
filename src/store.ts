// The treat store (4 Dec 2026): free treats for videos, treat packs and
// Remove ads, and the $3 treat coupon.
//
// Videos use the game's one rewarded ad (ads.ts, the same one as Save me).
// Purchases happen in the phone app (mobile/store.ts, RevenueCat over Google
// Play and the App Store); this file asks for them and is told the result.
// Treats from a pack arrive as a "grant" with the store's transaction ID. The
// game adds them once, remembers the ID, and says "granted", and the app keeps
// re-sending until it hears that, so a pack is never lost or counted twice.
// On the web there are no purchases or videos; the card says so.

import { saveProgress, type Progress } from './levels';
import { rewardedReady, showRewarded } from './ads';
import { HeroError, LIVE, messageFor, requestCoupon } from './hero/api';
import { grantItem } from './wardrobe';
import { track } from './analytics';
import { remoteBool, remoteNum } from './remote';

// ---------------------------------------------------------------------------
// Videos for treats. Don's rule (Dec 6): a video is worth 1 cent to the
// player. Treats are worth about 0.1 cent each (1,000 for $0.99; 3,000 make a
// $3 coupon), so a video gives 10 treats, about what the video earns.

export const VIDEO_REWARDS = {
  /** treats for one "watch a video" (Treats card and the run end card); 10, or Remote Config video_treats */
  get freeTreats(): number {
    return remoteNum('video_treats');
  },
  /** videos a day on the Treats card; 5, or Remote Config videos_per_day */
  get perDay(): number {
    return remoteNum('videos_per_day');
  },
};

const FREE_KEY = 'fetch-dash-free-videos';

function today(now = new Date()): string {
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

function videosToday(): number {
  try {
    const raw = JSON.parse(localStorage.getItem(FREE_KEY) ?? 'null') as { day?: string; n?: number } | null;
    return raw?.day === today() ? Math.max(0, Number(raw.n) || 0) : 0;
  } catch {
    return 0;
  }
}

function countVideo(): void {
  try {
    localStorage.setItem(FREE_KEY, JSON.stringify({ day: today(), n: videosToday() + 1 }));
  } catch {
    // private mode: the day's limit resets with the page
  }
}

export function freeVideosLeft(): number {
  return Math.max(0, VIDEO_REWARDS.perDay - videosToday());
}

/** A video is ready to watch (only in the phone app). */
export function videoReady(): boolean {
  return rewardedReady();
}

/** Watch a video for free treats. `cb` gets the treats added (0 if it wasn't watched through). */
export function watchForTreats(p: Progress, cb: (got: number) => void): void {
  if (!freeVideosLeft()) return cb(0);
  showRewarded((earned) => {
    track('video_reward', { placement: 'treats', earned });
    if (!earned) return cb(0);
    countVideo();
    p.bonusTreats += VIDEO_REWARDS.freeTreats;
    saveProgress(p);
    cb(VIDEO_REWARDS.freeTreats);
  }, 'treats');
}

// ---------------------------------------------------------------------------
// A free start bonus for a video, offered when retrying a level just lost
// (checklist a5). A bonus is worth 150-250 treats in the jar, more than Don's
// 1 cent a video, so it is only for the retry, and a few a day.

export const FREE_BONUS_PER_DAY = 3;
const BONUS_KEY = 'fetch-dash-free-bonus';

function bonusesToday(): number {
  try {
    const raw = JSON.parse(localStorage.getItem(BONUS_KEY) ?? 'null') as { day?: string; n?: number } | null;
    return raw?.day === today() ? Math.max(0, Number(raw.n) || 0) : 0;
  } catch {
    return 0;
  }
}

export function freeBonusLeft(): number {
  return Math.max(0, FREE_BONUS_PER_DAY - bonusesToday());
}

/** Watch a video for a free start bonus. `cb(true)` once it was watched through. */
export function watchForBonus(cb: (earned: boolean) => void): void {
  if (!freeBonusLeft()) return cb(false);
  showRewarded((earned) => {
    track('video_reward', { placement: 'bonus', earned });
    if (earned) {
      try {
        localStorage.setItem(BONUS_KEY, JSON.stringify({ day: today(), n: bonusesToday() + 1 }));
      } catch {
        // private mode: the day's limit resets with the page
      }
    }
    cb(earned);
  }, 'bonus');
}

/** A video for an extra hero portrait (one a week; the server keeps the count). */
export function watchForPortrait(cb: (earned: boolean) => void): void {
  showRewarded((earned) => {
    track('video_reward', { placement: 'portrait', earned });
    cb(earned);
  }, 'portrait');
}

/**
 * Watch a video on the run end card for bonus treats. Doubling the run's
 * treats was the first idea, but a run's 40-120 treats are worth 4-12 cents,
 * well over Don's 1 cent a video, so it's the same 10 treats as the Treats card.
 */
export function runBonusTreats(p: Progress, cb: (got: number) => void): void {
  showRewarded((earned) => {
    track('video_reward', { placement: 'run_end', earned });
    if (!earned) return cb(0);
    p.bonusTreats += VIDEO_REWARDS.freeTreats;
    saveProgress(p);
    cb(VIDEO_REWARDS.freeTreats);
  }, 'double');
}

// ---------------------------------------------------------------------------
// Purchases (in the phone app)

export interface Product {
  id: string;
  label: string;
  /** treats a pack adds; 0 for Remove ads */
  treats: number;
  /** Wardrobe items a pack adds too (wardrobe.ts UNLOCKS ids) */
  items?: string[];
  /** offered once per player: gone from the Treats card after it's bought */
  once?: boolean;
  /** the line under its name on the Treats card */
  blurb?: string;
}

/** The store product IDs Don creates in Play Console, App Store Connect and RevenueCat. */
export const PRODUCTS: Product[] = [
  { id: 'fd_treats_1000', label: '1,000 treats', treats: 1000 },
  { id: 'fd_treats_3000', label: '3,000 treats', treats: 3000 },
  { id: 'fd_treats_10000', label: '10,000 treats', treats: 10000 },
  { id: 'fd_remove_ads', label: 'Remove ads', treats: 0 },
  // One-time packs (13 Dec 2026, review action 5). Hidden until Don creates the
  // products in Play Console, App Store Connect and RevenueCat (no price, no row).
  {
    id: 'fd_starter_pack',
    label: 'Starter pack',
    treats: 2500,
    items: ['color-gold', 'ball-cap'],
    once: true,
    blurb: '2,500 treats, the gold color and the ball cap. Once per player.',
  },
  {
    id: 'fd_hero_pack',
    label: 'Hero pack',
    treats: 6000,
    items: ['color-orange', 'color-teal', 'color-navy', 'color-black', 'color-white', 'color-gold', 'sunglasses'],
    once: true,
    blurb: '6,000 treats, all 6 special colors and the sunglasses. Once per player.',
  },
];

const PACKS_KEY = 'fetch-dash-packs';

/** The one-time packs this player has bought. */
export function packsBought(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(PACKS_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function addPackBought(id: string): void {
  try {
    localStorage.setItem(PACKS_KEY, JSON.stringify([...new Set([...packsBought(), id])]));
  } catch {
    // shown again; buying it again still adds what it says
  }
}

export interface StoreStatus {
  /** the app's store is set up and answering */
  ready: boolean;
  /** local prices, by product ID, as the store shows them ("$0.99") */
  prices: Record<string, string>;
  /** Remove ads was bought (it stays across phones with Restore purchases) */
  removeAds: boolean;
}

export type BuyResult = 'ok' | 'cancelled' | 'pending' | 'failed';

interface Grant {
  txn: string;
  product: string;
}

interface StoreWindow {
  ReactNativeWebView?: { postMessage(msg: string): void };
  __FETCH_DASH_STORE?: StoreStatus;
  __fetchDashStore?: {
    status(s: StoreStatus): void;
    done(id: number, result: BuyResult): void;
    grant(g: Grant): void;
  };
}

const w = window as unknown as StoreWindow;
const NO_ANSWER_MS = 4000;
/** A store sheet can stay open a long time while the player decides. */
const BUY_MAX_MS = 10 * 60_000;
const SEEN_KEY = 'fetch-dash-purchases';

let seq = 0;
const waiting = new Map<number, { cb: (r: BuyResult) => void; timer: number }>();
const listeners = new Set<(s: StoreStatus) => void>();
/** Treats added by a pack, for the card to say thank you */
const grantListeners = new Set<(p: Product) => void>();
let progressRef: (() => Progress) | undefined;

function send(msg: Record<string, unknown>): boolean {
  const bridge = w.ReactNativeWebView;
  if (!bridge) return false;
  try {
    bridge.postMessage(JSON.stringify({ fd: 'store', ...msg }));
    return true;
  } catch {
    return false;
  }
}

export function storeStatus(): StoreStatus {
  return w.__FETCH_DASH_STORE ?? { ready: false, prices: {}, removeAds: false };
}

export function inAppStore(): boolean {
  return !!w.ReactNativeWebView;
}

export function onStoreStatus(fn: (s: StoreStatus) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function onGrant(fn: (p: Product) => void): () => void {
  grantListeners.add(fn);
  return () => grantListeners.delete(fn);
}

function finish(id: number, r: BuyResult): void {
  const wait = waiting.get(id);
  if (!wait) return;
  window.clearTimeout(wait.timer);
  waiting.delete(id);
  wait.cb(r);
}

function ask(type: 'buy' | 'restore', extra: Record<string, unknown>, cb: (r: BuyResult) => void): void {
  const id = ++seq;
  // the app says "showing" by answering nothing until the sheet closes; a long wait is fine
  waiting.set(id, { cb, timer: window.setTimeout(() => finish(id, 'failed'), type === 'buy' ? BUY_MAX_MS : NO_ANSWER_MS * 5) });
  if (!send({ type, id, ...extra })) finish(id, 'failed');
}

export function buy(productId: string, cb: (r: BuyResult) => void): void {
  track('store_tap', { product: productId });
  ask('buy', { product: productId }, (r) => {
    track('store_result', { product: productId, result: r });
    cb(r);
  });
}

/** Brings back Remove ads on a new phone (Apple requires the button). */
export function restorePurchases(cb: (r: BuyResult) => void): void {
  ask('restore', {}, cb);
}

function seenTxns(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function addSeen(txn: string): boolean {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seenTxns(), txn].slice(-200)));
    return true;
  } catch {
    return false;
  }
}

/** Adds a pack's treats once per transaction. Returns whether it's safe to say "granted". */
function applyGrant(g: Grant): boolean {
  const product = PRODUCTS.find((x) => x.id === g.product);
  if (!product || !g.txn) return true; // nothing to add (Remove ads, or not ours)
  if (seenTxns().includes(g.txn)) return true;
  const p = progressRef?.();
  if (!p) return false; // the game isn't up yet: the app sends it again
  // remember the transaction first, so a crash between the two can't add it twice
  if (!addSeen(g.txn)) return false;
  p.bonusTreats += product.treats;
  product.items?.forEach(grantItem);
  if (product.once) addPackBought(product.id);
  saveProgress(p);
  [...grantListeners].forEach((fn) => fn(product));
  return true;
}

/** Called once at start-up with the game's progress, so packs can be added to it. */
export function connectStore(progress: () => Progress): void {
  progressRef = progress;
  send({ type: 'hello' });
}

w.__fetchDashStore = {
  status(s) {
    w.__FETCH_DASH_STORE = s;
    [...listeners].forEach((fn) => fn(s));
  },
  done(id, result) {
    finish(id, result);
  },
  grant(g) {
    if (applyGrant(g)) send({ type: 'granted', txn: g.txn });
  },
};

// ---------------------------------------------------------------------------
// The treat coupon: 3,000 treats for $3 off at goodwookie.com (Don, Nov 28)

export const COUPON = { treats: 3000, dollars: 3, minimum: 25 };

/**
 * Coupons are live: Don added the server part (wix-backend/backend/fetchDashCoupon.js)
 * and testGameCoupon made a real code on 8 Dec 2026. A build with VITE_COUPONS=0
 * switches them back to "Coming soon".
 */
/** Coupons are on (Remote Config coupons_on can switch them off, never on in a build without them). */
export const couponsOn = (): boolean => LIVE && import.meta.env.VITE_COUPONS !== '0' && remoteBool('coupons_on');

export interface SavedCoupon {
  code: string;
  expires: string;
  /** "2026-12": the month (UTC) it counts against */
  month: string;
}

const COUPON_KEY = 'fetch-dash-coupons';

export function savedCoupons(): SavedCoupon[] {
  try {
    const v = JSON.parse(localStorage.getItem(COUPON_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((c): c is SavedCoupon => !!c && typeof c.code === 'string' && typeof c.expires === 'string') : [];
  } catch {
    return [];
  }
}

function saveCoupon(c: SavedCoupon): void {
  try {
    localStorage.setItem(COUPON_KEY, JSON.stringify([c, ...savedCoupons().filter((x) => x.code !== c.code)].slice(0, 24)));
  } catch {
    // shown on screen at least; the player can copy it now
  }
}

const monthNow = () => new Date().toISOString().slice(0, 7);

/** This month's coupon, if the player already has it. */
export function couponThisMonth(): SavedCoupon | undefined {
  return savedCoupons().find((c) => c.month === monthNow());
}

/** The first day of next month, for "Your next coupon: January 1". */
export function nextCouponDate(): Date {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 1));
}

/**
 * Spends 3,000 treats on this month's coupon. The treats only go once the
 * server has made the code; asking again after a dropped connection gets the
 * same code back without spending twice.
 */
export async function getCoupon(p: Progress): Promise<{ coupon: SavedCoupon; spent: boolean }> {
  const had = couponThisMonth();
  if (had) return { coupon: had, spent: false };
  if (p.bonusTreats < COUPON.treats) throw new HeroError('short', `You need ${COUPON.treats.toLocaleString()} treats.`);
  if (!couponsOn()) throw new HeroError('coupon_unavailable', messageFor('coupon_unavailable'));
  track('coupon_request');
  const a = await requestCoupon();
  const known = savedCoupons().some((c) => c.code === a.code);
  const coupon = { code: a.code, expires: a.expires, month: monthNow() };
  saveCoupon(coupon);
  let spent = false;
  if (!known) {
    p.bonusTreats = Math.max(0, p.bonusTreats - COUPON.treats);
    saveProgress(p);
    spent = true;
  }
  // The GoodWookie bandana comes with a coupon (wardrobe.ts)
  grantItem('goodwookie');
  return { coupon, spent };
}
