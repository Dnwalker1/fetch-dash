// Ad breaks (27 Nov 2026).
//
// The game shows no ads itself. In the phone app, Google AdMob runs natively
// (mobile/ads.ts) and this file only tells it when the player is at a natural
// break: tapping on from the end-of-run or bonus card. The next run waits
// until the app says the ad is done, so an ad never covers a run. On the web
// (and in an app build without ads) every break carries straight on.
//
// The app decides whether an ad is due (at most one every few minutes, none
// in the first runs of a session) and where it's needed shows a "Privacy
// choices" button, so players can change their ad consent.
//
// While a full-screen ad is up (between runs or a "watch a video" reward),
// the game's music and sound effects are held, and come back when it closes
// (8 Dec 2026: Don heard the music playing on under the rewarded video).

import { adSilence } from './audio/music';
import { ageAsked, loadAgeBand } from './hero/age';

interface AdStatus {
  privacy: boolean;
  /** a "watch a video" ad is loaded and ready (for Save me, see GameScene) */
  rewarded?: boolean;
}

interface AdsWindow {
  ReactNativeWebView?: { postMessage(msg: string): void };
  __FETCH_DASH_ADS?: AdStatus;
  __fetchDashAds?: {
    status(s: AdStatus): void;
    showing(id: number): void;
    done(id: number): void;
    rewardDone?(id: number, earned: boolean): void;
  };
}

const w = window as unknown as AdsWindow;

/** How long to wait for the app to answer before going on without it. */
const NO_ANSWER_MS = 1500;
/** Longest an ad may hold the game, in case the app never says it closed. */
const AD_MAX_MS = 90_000;

let seq = 0;
let pending: { id: number; finish: () => void; timer: number } | undefined;

function send(msg: Record<string, unknown>): boolean {
  const bridge = w.ReactNativeWebView;
  if (!bridge) return false;
  try {
    bridge.postMessage(JSON.stringify({ fd: 'ads', ...msg }));
    return true;
  } catch {
    return false;
  }
}

/** The age screen's answer (hero/age.ts), so players under 18 only get
 * non-personalised ads. No answer yet counts as under 13 (13 Dec 2026): G-rated,
 * child-directed, never personalised, until the player says otherwise. */
function ageBand(): string {
  try {
    return localStorage.getItem('fetch-dash-age') ?? 'under13';
  } catch {
    return 'under13';
  }
}

/**
 * A natural break: the app may show an ad here. `next` runs once it's done,
 * or right away when there's no ad.
 */
export function adBreak(next: () => void): void {
  // A second tap while the first is still waiting does nothing
  if (pending) return;
  const id = ++seq;
  const finish = () => {
    if (pending?.id !== id) return;
    window.clearTimeout(pending.timer);
    pending = undefined;
    adSilence(false);
    next();
  };
  pending = { id, finish, timer: window.setTimeout(finish, NO_ANSWER_MS) };
  if (!send({ type: 'break', id, at: Date.now(), age: ageBand() })) finish();
}

/** Whether the app has a "watch a video" ad ready (never on the web). */
export function rewardedReady(): boolean {
  return !!w.ReactNativeWebView && !!w.__FETCH_DASH_ADS?.rewarded;
}

let rewardPending: { id: number; cb: (earned: boolean) => void; timer: number } | undefined;

/**
 * Shows a "watch a video" ad. `cb(true)` once the player has watched it
 * through; `cb(false)` if they closed it early, there was none, or the app
 * didn't answer. `placement` says what it's for (Save me, free treats,
 * double treats, a free start bonus), for the app's reports; every placement uses the same video.
 */
export function showRewarded(cb: (earned: boolean) => void, placement: 'saveme' | 'treats' | 'double' | 'bonus' | 'portrait' = 'saveme'): void {
  if (rewardPending) return;
  const id = ++seq;
  const end = (earned: boolean) => {
    if (rewardPending?.id !== id) return;
    window.clearTimeout(rewardPending.timer);
    rewardPending = undefined;
    adSilence(false);
    cb(earned);
  };
  rewardPending = { id, cb: end, timer: window.setTimeout(() => end(false), NO_ANSWER_MS) };
  if (!send({ type: 'rewarded', id, age: ageBand(), placement })) end(false);
}

/** Adds the "Privacy choices" button to a row of buttons, where the app says it's needed. */
export function addPrivacyButton(row: Element | null): void {
  if (!row || !w.__FETCH_DASH_ADS?.privacy || row.querySelector('.adprivacy')) return;
  const b = document.createElement('button');
  b.className = 'btn ghost adprivacy';
  b.textContent = 'Privacy choices';
  b.addEventListener('click', () => send({ type: 'privacy' }));
  row.appendChild(b);
}

// Answers from the app
w.__fetchDashAds = {
  status(s) {
    w.__FETCH_DASH_ADS = s;
    // The home card may already be open
    addPrivacyButton(document.querySelector('#ui .card.home .headbtns'));
  },
  showing(id) {
    // a video ad is up: hush the game and wait for it to close
    if (rewardPending?.id === id) {
      adSilence(true);
      window.clearTimeout(rewardPending.timer);
      const end = rewardPending.cb;
      rewardPending.timer = window.setTimeout(() => end(false), AD_MAX_MS);
      return;
    }
    // The ad is up: hush the game and wait for it to close
    if (pending?.id !== id) return;
    adSilence(true);
    window.clearTimeout(pending.timer);
    pending.timer = window.setTimeout(pending.finish, AD_MAX_MS);
  },
  done(id) {
    if (pending?.id === id) pending.finish();
  },
  rewardDone(id, earned) {
    if (rewardPending?.id === id) rewardPending.cb(earned);
  },
};

/**
 * The first launch's age screen was answered (or closed with "Not now"). The
 * iPhone app waits for this before it asks Apple's tracking question (players
 * 18 and over only) and before it loads any ad (mobile/ads.ts).
 */
export function adsAge(): void {
  send({ type: 'age', age: ageBand() });
}

// `asking`: the age screen is still to come on this launch, and adsAge() follows it
send({ type: 'hello', age: ageBand(), asking: !loadAgeBand() && !ageAsked() });
