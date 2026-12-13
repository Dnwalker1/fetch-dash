// Purchases in the phone app (4 Dec 2026): treat packs and Remove ads.
//
// RevenueCat sits over Google Play Billing and Apple's StoreKit: it checks
// receipts, finishes consumable purchases and restores Remove ads on a new
// phone. The game (src/store.ts) asks to buy or restore; we answer, and send
// each pack's treats as a "grant" with its transaction ID. A grant is kept on
// the phone until the game says "granted", and sent again at every hello, so
// a pack bought just before the app closed still arrives.
//
// Turned on by the RevenueCat public SDK keys (public by design; eas.json):
//   EXPO_PUBLIC_RC_ANDROID_KEY, EXPO_PUBLIC_RC_IOS_KEY
// Without a key the game's Treats card says the store is loading and nothing
// can be bought (every test build until Don creates the RevenueCat project).

import { Platform } from 'react-native';
import Purchases, { PURCHASES_ERROR_CODE, type CustomerInfo, type PurchasesStoreProduct } from 'react-native-purchases';
import * as SecureStore from 'expo-secure-store';

/** Product IDs, as the game knows them (src/store.ts); the same in the stores and RevenueCat, except below. */
export const PACKS: Record<string, number> = {
  fd_treats_1000: 1000,
  fd_treats_3000: 3000,
  fd_treats_10000: 10000,
  // one-time packs (13 Dec 2026): treats plus Wardrobe items, which the game adds (src/store.ts)
  fd_starter_pack: 2500,
  fd_hero_pack: 6000,
};
export const REMOVE_ADS = 'fd_remove_ads';
/**
 * Where a store's ID differs from the game's. On the App Store, Remove ads is
 * fd_remove_ads2: the first fd_remove_ads was deleted (6 Dec 2026) and Apple
 * never lets a deleted product ID be used again. Both are on the Remove ads
 * entitlement in RevenueCat, which is what turns ads off.
 */
const STORE_IDS: Record<string, string> = Platform.OS === 'ios' ? { [REMOVE_ADS]: 'fd_remove_ads2' } : {};
const storeId = (gameId: string) => STORE_IDS[gameId] ?? gameId;
const gameId = (store: string) => Object.keys(STORE_IDS).find((k) => STORE_IDS[k] === store) ?? store;
/**
 * The RevenueCat entitlement that Remove ads unlocks. The project's is named
 * fetch_dash_revenue (Don, 8 Dec 2026); no_ads is the name in the setup notes,
 * kept so either works.
 */
export const NO_ADS_ENTITLEMENTS = ['fetch_dash_revenue', 'no_ads'];

/** Remove ads product IDs in either store. */
const REMOVE_ADS_IDS = [REMOVE_ADS, 'fd_remove_ads2'];

/**
 * Remove ads is owned when its entitlement is active, or, as a backstop
 * if the product isn't attached to the entitlement in RevenueCat (7 Dec 2026:
 * a Play purchase went through but the row still said $2.99), when the
 * customer has bought the Remove ads product itself. It's one-time, so once
 * bought it stays; a refund takes it out of RevenueCat's list.
 */
function ownsRemoveAds(info: CustomerInfo): boolean {
  if (NO_ADS_ENTITLEMENTS.some((e) => info.entitlements.active[e])) return true;
  const ids = [...info.allPurchasedProductIdentifiers, ...info.nonSubscriptionTransactions.map((t) => t.productIdentifier)];
  // Play can report an ID with a ":base-plan" part
  return ids.some((id) => REMOVE_ADS_IDS.includes(id.split(':')[0]));
}

const KEY = Platform.select({
  android: process.env.EXPO_PUBLIC_RC_ANDROID_KEY,
  ios: process.env.EXPO_PUBLIC_RC_IOS_KEY,
  default: undefined,
});

export interface StoreStatus {
  ready: boolean;
  prices: Record<string, string>;
  removeAds: boolean;
}

interface Grant {
  txn: string;
  product: string;
}

type GameMessage =
  | { fd: 'store'; type: 'hello' }
  | { fd: 'store'; type: 'buy'; id: number; product: string }
  | { fd: 'store'; type: 'restore'; id: number }
  | { fd: 'store'; type: 'granted'; txn: string };

type Reply = (script: string) => void;

const call = (fn: string, ...args: unknown[]) =>
  `window.__fetchDashStore && window.__fetchDashStore.${fn}(${args.map((a) => JSON.stringify(a)).join(',')}); true;`;

const PENDING_KEY = 'fetch-dash-pending-grants';
const NO_ADS_KEY = 'fetch-dash-no-ads';
/** The newest pack purchase already turned into a grant: { at: ms, ids: [...] } */
const SEEN_KEY = 'fetch-dash-seen-packs';

interface Seen {
  at: number;
  /** transaction IDs at exactly `at` (or after it), so a tie isn't granted twice */
  ids: string[];
}

class Store {
  private started: Promise<void> | undefined;
  private products = new Map<string, PurchasesStoreProduct>();
  private status: StoreStatus = { ready: false, prices: {}, removeAds: false };
  private listeners = new Set<(s: StoreStatus) => void>();
  private pending: Grant[] = [];
  private reply: Reply | undefined;
  private busy = false;
  private seen: Seen | undefined;

  /** Once, at launch. Remove ads is known from the last launch straight away, before the store answers. */
  start(): Promise<void> {
    this.started ??= this.startOnce();
    return this.started;
  }

  private async startOnce(): Promise<void> {
    try {
      this.pending = JSON.parse((await SecureStore.getItemAsync(PENDING_KEY)) ?? '[]') as Grant[];
      const seen = await SecureStore.getItemAsync(SEEN_KEY);
      if (seen) this.seen = JSON.parse(seen) as Seen;
      if ((await SecureStore.getItemAsync(NO_ADS_KEY)) === '1') this.set({ removeAds: true });
    } catch {
      this.pending = [];
    }
    if (!KEY) return;
    try {
      Purchases.configure({ apiKey: KEY });
      Purchases.addCustomerInfoUpdateListener((info) => void this.takeInfo(info));
      const [info, list] = await Promise.all([
        Purchases.getCustomerInfo(),
        Purchases.getProducts([...Object.keys(PACKS), REMOVE_ADS].map(storeId), Purchases.PRODUCT_CATEGORY.NON_SUBSCRIPTION),
      ]);
      // kept and priced under the game's IDs
      list.forEach((p) => this.products.set(gameId(p.identifier), p));
      await this.takeInfo(info);
      this.set({ ready: true, prices: Object.fromEntries(list.map((p) => [gameId(p.identifier), p.priceString])) });
    } catch {
      // Offline or not set up: the card says the store is loading; try again next launch
    }
  }

  onStatus(fn: (s: StoreStatus) => void): () => void {
    this.listeners.add(fn);
    fn(this.status);
    return () => this.listeners.delete(fn);
  }

  get removeAds(): boolean {
    return this.status.removeAds;
  }

  private set(s: Partial<StoreStatus>) {
    this.status = { ...this.status, ...s };
    this.listeners.forEach((fn) => fn(this.status));
    this.reply?.(call('status', this.status));
  }

  /**
   * Remove ads, and any pack bought since the last one we know of (a purchase
   * that was waiting for approval arrives here later). The first time, every
   * earlier purchase counts as known, so a reinstall doesn't hand packs out again.
   */
  private async takeInfo(info: CustomerInfo): Promise<void> {
    const noAds = ownsRemoveAds(info);
    if (noAds !== this.status.removeAds) this.set({ removeAds: noAds });
    const packs = info.nonSubscriptionTransactions
      .filter((t) => t.productIdentifier in PACKS)
      .map((t) => ({ txn: t.transactionIdentifier, product: t.productIdentifier, at: Date.parse(t.purchaseDate) || 0 }));
    const newest = packs.reduce((m, t) => Math.max(m, t.at), 0);
    const fresh = this.seen ? packs.filter((t) => t.at > this.seen!.at || (t.at === this.seen!.at && !this.seen!.ids.includes(t.txn))) : [];
    const known = new Set(this.pending.map((g) => g.txn));
    const add = fresh.filter((t) => !known.has(t.txn));
    if (!this.seen || newest > this.seen.at || add.length) {
      const at = Math.max(newest, this.seen?.at ?? 0);
      this.seen = { at, ids: packs.filter((t) => t.at === at).map((t) => t.txn) };
    }
    add.forEach((t) => this.pending.push({ txn: t.txn, product: t.product }));
    try {
      await SecureStore.setItemAsync(NO_ADS_KEY, noAds ? '1' : '0');
      await SecureStore.setItemAsync(SEEN_KEY, JSON.stringify(this.seen));
      if (add.length) await this.savePending();
    } catch {
      // known again from RevenueCat next launch
    }
    if (add.length) this.sendGrants();
  }

  /** The store says Remove ads is bought: turn ads off and remember it. */
  private async noAdsOwned(): Promise<void> {
    this.set({ removeAds: true });
    try {
      await SecureStore.setItemAsync(NO_ADS_KEY, '1');
    } catch {
      // known again from RevenueCat next launch
    }
  }

  private async savePending(): Promise<void> {
    try {
      await SecureStore.setItemAsync(PENDING_KEY, JSON.stringify(this.pending.slice(-50)));
    } catch {
      // kept in memory for this launch
    }
  }

  private sendGrants() {
    this.pending.forEach((g) => this.reply?.(call('grant', g)));
  }

  /** A message from the game's WebView. Anything not for us is ignored. */
  handle(data: string, reply: Reply): void {
    let msg: GameMessage;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    if (!msg || msg.fd !== 'store') return;
    this.reply = reply;
    if (msg.type === 'hello') {
      void this.start().then(() => {
        reply(call('status', this.status));
        this.sendGrants();
      });
    } else if (msg.type === 'buy') {
      void this.buy(msg.id, msg.product, reply);
    } else if (msg.type === 'restore') {
      void this.restore(msg.id, reply);
    } else if (msg.type === 'granted') {
      this.pending = this.pending.filter((g) => g.txn !== msg.txn);
      void this.savePending();
    }
  }

  private async buy(id: number, productId: string, reply: Reply): Promise<void> {
    const done = (r: 'ok' | 'cancelled' | 'pending' | 'failed') => reply(call('done', id, r));
    const product = this.products.get(productId);
    if (!product || this.busy) return done('failed');
    this.busy = true;
    // The store never answered at launch: count only purchases from now on
    this.seen ??= { at: Date.now() - 60_000, ids: [] };
    try {
      // the pack's grant goes out from takeInfo, with any other new purchase
      const { customerInfo } = await Purchases.purchaseStoreProduct(product);
      await this.takeInfo(customerInfo);
      // the store took the money: Remove ads is on, even before RevenueCat's info says so
      if (productId === REMOVE_ADS && !this.status.removeAds) await this.noAdsOwned();
      done('ok');
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR && productId === REMOVE_ADS) {
        // "You already own this item": bought before (another phone, or the row didn't update)
        try {
          await this.takeInfo(await Purchases.restorePurchases());
        } catch {
          // the store said it's owned; that's enough
        }
        if (!this.status.removeAds) await this.noAdsOwned();
        done('ok');
      } else if ((e as { userCancelled?: boolean }).userCancelled || code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) done('cancelled');
      else if (code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) done('pending');
      else done('failed');
    } finally {
      this.busy = false;
    }
  }

  private async restore(id: number, reply: Reply): Promise<void> {
    if (!KEY) return reply(call('done', id, 'failed'));
    try {
      await this.takeInfo(await Purchases.restorePurchases());
      reply(call('done', id, 'ok'));
    } catch {
      reply(call('done', id, 'failed'));
    }
  }
}

export const store = new Store();

/** The store line for the game, set before its page loads. */
export function storeStatusScript(s: StoreStatus): string {
  return `window.__FETCH_DASH_STORE = ${JSON.stringify(s)};`;
}
