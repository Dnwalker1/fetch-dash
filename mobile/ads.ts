// Ads in the phone app (27 Nov 2026).
//
// Google AdMob runs here, natively, never inside the game's WebView. The game
// only says when the player has reached a natural break (tapping on from the
// end-of-run or bonus card, see src/ads.ts), and waits until we say "done".
// So an ad never covers a run.
//
// Rules Don approved: a standard 13+ app (not Families), ad content rated PG
// at most, Google's consent form (UMP) on first launch where the law needs
// it, no ads mid-run, and test ads in every test build.

import { Platform } from 'react-native';
import mobileAds, {
  AdEventType,
  AdsConsent,
  AdsConsentPrivacyOptionsRequirementStatus,
  InterstitialAd,
  MaxAdContentRating,
  RewardedAd,
  RewardedAdEventType,
  TestIds,
  type PaidEvent,
} from 'react-native-google-mobile-ads';
import { PermissionStatus, getTrackingPermissionsAsync, requestTrackingPermissionsAsync } from 'expo-tracking-transparency';
import { stats } from './analytics';
import { remote } from './remote';

/** How often the between-runs ad may show. Both can be changed in Firebase
 * Remote Config (remote.ts: ad_min_gap_seconds, ad_free_breaks); these are
 * the limits a typo there can't get past. */
export const AD_RULES = {
  /** At least this long between two ads (3 minutes; 1 to 30 minutes from Remote Config). */
  get minGapMs(): number {
    const s = remote.values.ad_min_gap_seconds;
    return Math.min(1800, Math.max(60, Number.isFinite(s) ? s : 180)) * 1000;
  },
  /** Breaks each time the app opens before the first ad can show (2; 1 to 10). */
  get freeBreaks(): number {
    const n = Math.round(remote.values.ad_free_breaks);
    return Math.min(10, Math.max(1, Number.isFinite(n) ? n : 2));
  },
};

/** An ad's earnings for that one showing (AdMob's paid event), as Analytics'
 * standard ad_impression event, so Firebase can show ad revenue per player. */
function paid(format: 'interstitial' | 'rewarded', unit: string, e: PaidEvent): void {
  if (!remote.values.ad_revenue_events || !REAL_ADS) return;
  const value = Number(e.value);
  if (!Number.isFinite(value) || value <= 0) return;
  stats.event('ad_impression', { ad_platform: 'AdMob', ad_source: 'AdMob', ad_format: format, ad_unit_name: unit, value, currency: e.currency || 'USD', precision: e.precision });
}

/**
 * Don's "Between runs" interstitial unit from AdMob, per platform (iOS
 * added 6 December). Empty would mean no ads in store builds on that platform.
 */
const BETWEEN_RUNS_UNIT = {
  android: 'ca-app-pub-3611997283952590/9764409914',
  ios: 'ca-app-pub-3611997283952590/1525200503',
};

/**
 * Real ads only in store builds: eas.json's production profile sets
 * EXPO_PUBLIC_REAL_ADS=1. Every other build shows Google's test ads, which
 * are safe to tap (tapping your own real ads can get the AdMob account shut).
 */
export const REAL_ADS = process.env.EXPO_PUBLIC_REAL_ADS === '1';

/**
 * The "watch a video" ad for Save me: Don's rewarded "Save me" unit from
 * AdMob (Android 2 December, iOS 6 December). Empty means store builds offer no video on that
 * platform yet (test builds use Google's test video).
 */
const SAVE_ME_UNIT = {
  android: 'ca-app-pub-3611997283952590/1491764695',
  ios: 'ca-app-pub-3611997283952590/7432133301',
};

function rewardUnitId(): string | null {
  if (!REAL_ADS) return TestIds.REWARDED;
  return Platform.select({ android: SAVE_ME_UNIT.android, ios: SAVE_ME_UNIT.ios, default: '' }) || null;
}

function unitId(): string | null {
  if (!REAL_ADS) return TestIds.INTERSTITIAL;
  return Platform.select({ android: BETWEEN_RUNS_UNIT.android, ios: BETWEEN_RUNS_UNIT.ios, default: '' }) || null;
}

/** The game's age-screen answer (src/hero/age.ts), when it has one. */
type AgeBand = 'under13' | '13-17' | '18+';
const isAgeBand = (v: unknown): v is AgeBand => v === 'under13' || v === '13-17' || v === '18+';

/** What the game is told, so it can show a "Privacy choices" button. */
export interface AdStatus {
  privacy: boolean;
  /** a video ad is loaded (Save me, free treats, double treats all use it) */
  rewarded?: boolean;
}

/** Messages from the game (src/ads.ts). */
type GameMessage =
  | { fd: 'ads'; type: 'hello'; age?: string }
  | { fd: 'ads'; type: 'break'; id: number; at?: number; age?: string }
  | { fd: 'ads'; type: 'privacy' }
  | { fd: 'ads'; type: 'rewarded'; id: number; age?: string; placement?: string };

/** Script lines sent back into the game. */
export type Reply = (script: string) => void;

const call = (fn: string, ...args: unknown[]) =>
  `window.__fetchDashAds && window.__fetchDashAds.${fn}(${args.map((a) => JSON.stringify(a)).join(',')}); true;`;

class Ads {
  private started = false;
  /** Settles when the consent step at launch is over (answered, skipped or failed). */
  private consentDone: Promise<void> | undefined;
  private trackingAsked = false;
  private canRequest = false;
  private status: AdStatus = { privacy: false };
  private statusListeners = new Set<(s: AdStatus) => void>();

  private age: AgeBand | undefined;
  private ad: InterstitialAd | undefined;
  /** The age settings the held ad was loaded with. */
  private adFor: string | undefined;
  private loaded = false;
  private loading = false;
  private showing = false;
  private retryMs = 30_000;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;

  private breaks = 0;
  private lastShown = 0;
  /** Remove ads was bought (store.ts): no ads between runs; videos for rewards stay */
  private noAds = false;

  setNoAds(on: boolean): void {
    this.noAds = on;
  }

  /** Save me's video ad (see showReward) */
  private reward: RewardedAd | undefined;
  private rewardFor: string | undefined;
  private rewardLoaded = false;
  private rewardLoading = false;
  private rewardShowing = false;
  private rewardRetryMs = 30_000;

  /** Consent first, then the SDK, then the first ad loads. Called once, at launch. */
  start(): Promise<void> {
    if (!this.started) {
      this.started = true;
      this.consentDone = this.startOnce();
    }
    return this.consentDone ?? Promise.resolve();
  }

  private async startOnce(): Promise<void> {
    try {
      // Shows Google's consent form only where it's required (EEA, UK, some US states)
      // and only until it has been answered. AdMob sets the form up (Privacy & messaging).
      await AdsConsent.gatherConsent();
    } catch {
      // Offline or the form couldn't load: fall back to what the phone already knows
    }
    try {
      const info = await AdsConsent.getConsentInfo();
      this.canRequest = info.canRequestAds;
      this.setStatus({ ...this.status, privacy: info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED });
    } catch {
      this.canRequest = false;
    }
    if (!this.canRequest) return;
    try {
      await this.configure();
      await mobileAds().initialize();
      this.load();
      this.loadReward();
    } catch {
      this.canRequest = false;
    }
  }

  onStatus(fn: (s: AdStatus) => void): () => void {
    this.statusListeners.add(fn);
    fn(this.status);
    return () => this.statusListeners.delete(fn);
  }

  /** A message from the game's WebView. Anything not for us is ignored. */
  handle(data: string, reply: Reply): void {
    let msg: GameMessage;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    if (!msg || msg.fd !== 'ads') return;
    if (msg.type === 'hello') {
      this.setAge(msg.age);
      reply(call('status', this.status));
      void this.askTracking();
    } else if (msg.type === 'break') {
      this.setAge(msg.age);
      void this.adBreak(msg.id, reply, msg.at);
    } else if (msg.type === 'privacy') {
      void this.privacyOptions();
    } else if (msg.type === 'rewarded') {
      this.setAge(msg.age);
      void this.showReward(msg.id, reply);
    }
  }

  private setStatus(s: AdStatus) {
    this.status = s;
    this.statusListeners.forEach((fn) => fn(s));
  }

  private setAge(v: unknown) {
    if (isAgeBand(v)) this.age = v;
  }

  /** The request settings for the player's age, as one comparable key. */
  private ageKey(): string {
    return this.age ?? 'unknown';
  }

  private async configure(): Promise<void> {
    // No age answer yet counts as under 13 (13 Dec 2026)
    const under13 = this.age === undefined || this.age === 'under13';
    const minor = under13 || this.age === '13-17';
    await mobileAds().setRequestConfiguration({
      // PG at most for everyone; G if the player is (or may be) under 13
      maxAdContentRating: under13 ? MaxAdContentRating.G : MaxAdContentRating.PG,
      // Not a children's app, but a player who says they're under 13 (or hasn't said) is treated as one
      tagForChildDirectedTreatment: under13,
      tagForUnderAgeOfConsent: minor,
    });
  }

  private load() {
    const id = unitId();
    if (!this.canRequest || !id || this.loading || this.loaded) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    this.loading = true;
    const key = this.ageKey();
    const minor = this.age !== '18+'; // (no answer yet counts as under 13)
    void this.configure()
      .catch(() => undefined)
      .then(() => {
        this.ad?.destroy();
        // Players under 18 only get ads that aren't based on their activity
        const ad = InterstitialAd.createForAdRequest(id, { requestNonPersonalizedAdsOnly: minor });
        ad.addAdEventListener(AdEventType.PAID, (e) => paid('interstitial', id, e));
        ad.addAdEventListener(AdEventType.LOADED, () => {
          this.loading = false;
          this.loaded = true;
          this.retryMs = 30_000;
        });
        ad.addAdEventListener(AdEventType.ERROR, () => {
          this.loading = false;
          this.loaded = false;
          if (this.showing) return; // handled by the show
          // No ad (often just no fill): try again later, less often each time
          this.retryTimer = setTimeout(() => this.load(), this.retryMs);
          this.retryMs = Math.min(this.retryMs * 2, 10 * 60_000);
        });
        this.ad = ad;
        this.adFor = key;
        ad.load();
      });
  }

  /** Loads Save me's video ad, and tells the game when one is ready. */
  private loadReward() {
    const id = rewardUnitId();
    if (!this.canRequest || !id || this.rewardLoading || this.rewardLoaded) return;
    this.rewardLoading = true;
    const key = this.ageKey();
    const minor = this.age !== '18+'; // (no answer yet counts as under 13)
    void this.configure()
      .catch(() => undefined)
      .then(() => {
        const ad = RewardedAd.createForAdRequest(id, { requestNonPersonalizedAdsOnly: minor });
        ad.addAdEventListener(AdEventType.PAID, (e) => paid('rewarded', id, e));
        ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
          this.rewardLoading = false;
          this.rewardLoaded = true;
          this.rewardRetryMs = 30_000;
          this.setStatus({ ...this.status, rewarded: true });
        });
        ad.addAdEventListener(AdEventType.ERROR, () => {
          this.rewardLoading = false;
          this.rewardLoaded = false;
          if (this.rewardShowing) return;
          setTimeout(() => this.loadReward(), this.rewardRetryMs);
          this.rewardRetryMs = Math.min(this.rewardRetryMs * 2, 10 * 60_000);
        });
        this.reward = ad;
        this.rewardFor = key;
        ad.load();
      });
  }

  /** Save me: the player asked to watch a video to keep going. Answers whether they watched it through. */
  private async showReward(id: number, reply: Reply): Promise<void> {
    const ad = this.reward;
    const answer = (earned: boolean) => reply(call('rewardDone', id, earned));
    if (!ad || !this.rewardLoaded || this.rewardShowing || this.rewardFor !== this.ageKey()) {
      answer(false);
      this.rewardLoaded = false;
      this.setStatus({ ...this.status, rewarded: false });
      this.loadReward();
      return;
    }
    this.rewardShowing = true;
    reply(call('showing', id));
    let earned = false;
    const finish = () => {
      if (!this.rewardShowing) return;
      this.rewardShowing = false;
      this.rewardLoaded = false;
      offEarned();
      offClosed();
      offError();
      this.setStatus({ ...this.status, rewarded: false });
      answer(earned);
      this.loadReward();
    };
    const offEarned = ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
      earned = true;
    });
    const offClosed = ad.addAdEventListener(AdEventType.CLOSED, finish);
    const offError = ad.addAdEventListener(AdEventType.ERROR, finish);
    try {
      await ad.show();
    } catch {
      finish();
    }
  }

  /** The player is between runs. Shows an ad if one is ready and the rules allow it. */
  private async adBreak(id: number, reply: Reply, at?: number): Promise<void> {
    const done = () => reply(call('done', id));
    this.breaks++;
    // The game goes on by itself after 1.5 s without an answer, so a late
    // message never gets an ad: it could cover the next run.
    const late = typeof at === 'number' && Math.abs(Date.now() - at) > 1000;
    const due = !this.noAds && !late && this.breaks > AD_RULES.freeBreaks && Date.now() - this.lastShown >= AD_RULES.minGapMs;
    const ad = this.ad;
    // An ad loaded for another age answer isn't shown; the right one loads for next time
    if (ad && this.loaded && this.adFor !== this.ageKey()) {
      this.loaded = false;
      this.load();
    }
    if (!due || !ad || !this.loaded || this.showing) {
      done();
      this.load();
      return;
    }
    this.showing = true;
    reply(call('showing', id));
    const finish = () => {
      if (!this.showing) return;
      this.showing = false;
      this.loaded = false;
      offClosed();
      offError();
      done();
      this.load();
    };
    const offClosed = ad.addAdEventListener(AdEventType.CLOSED, () => {
      this.lastShown = Date.now();
      stats.event('ad_between_runs');
      finish();
    });
    const offError = ad.addAdEventListener(AdEventType.ERROR, finish);
    try {
      await ad.show();
    } catch {
      finish();
    }
  }

  /**
   * iPhone only: Apple's "Allow Fetch Dash to track your activity?" question
   * (App Tracking Transparency). Asked once, and only of players who told the
   * game they're 18 or over; everyone else is never asked, so their ads never
   * use the phone's advertising ID. It comes at the title screen (the game's
   * "hello" on page load), never during a run, and after Google's consent form
   * so the two never overlap. A player who says 18+ later is asked on the next
   * launch. "Ask App Not to Track" changes nothing in the game.
   */
  private async askTracking(): Promise<void> {
    if (Platform.OS !== 'ios' || this.trackingAsked || this.age !== '18+') return;
    this.trackingAsked = true;
    await this.start();
    if (!this.canRequest) return; // no ads at all for this player, so nothing to ask
    try {
      const { status, canAskAgain } = await getTrackingPermissionsAsync();
      if (status === PermissionStatus.UNDETERMINED && canAskAgain) await requestTrackingPermissionsAsync();
    } catch {
      // Not available (older iOS): ads go on without the advertising ID
    }
  }

  /** The "Privacy choices" button in the game: Google's form to change consent. */
  private async privacyOptions(): Promise<void> {
    try {
      const info = await AdsConsent.showPrivacyOptionsForm();
      this.canRequest = info.canRequestAds;
      if (this.canRequest) {
        await mobileAds().initialize();
        this.load();
      }
    } catch {
      // The form couldn't open (offline); the button stays for another try
    }
  }
}

export const ads = new Ads();

/** The status line for the game, set before its page loads. */
export function adStatusScript(s: AdStatus): string {
  return `window.__FETCH_DASH_ADS = ${JSON.stringify(s)}; ${call('status', s)}`;
}
